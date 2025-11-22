import React, { useEffect, useState } from "react";
import {
  useMutation,
  useQuery,
  useLazyQuery,
  gql
} from "@apollo/client";
import { CanvasBoard } from "../components/CanvasBoard.jsx";
import { ChatBox } from "../components/ChatBox.jsx";
import { PlayerList } from "../components/PlayerList.jsx";
import { Scoreboard } from "../components/Scoreboard.jsx";
import { socket } from "../api/socket.js";

const START_GAME = gql`
  mutation StartGame($roomId: ID!, $targetScore: Int) {
    startGame(roomId: $roomId, targetScore: $targetScore) {
      id
      roomId
      targetScore
    }
  }
`;

const END_GAME = gql`
  mutation EndGame($sessionId: ID!, $winnerPlayerId: ID) {
    endGame(sessionId: $sessionId, winnerPlayerId: $winnerPlayerId) {
      id
      roomId
      winnerPlayerId
    }
  }
`;

// 房间内玩家
const ROOM_PLAYERS = gql`
  query RoomPlayers($roomId: ID!) {
    roomPlayers(roomId: $roomId) {
      id
      username
      role
      totalWins
    }
  }
`;

// 词库，用于出题超时时随机抽题
const WORDS_QUERY = gql`
  query Words {
    words {
      id
      text
    }
  }
`;

// 题目加入词库
const ADD_WORD = gql`
  mutation AddWord($text: String!) {
    addWord(text: $text) {
      id
      text
    }
  }
`;

// 每轮结束时记录本轮结果
const RECORD_ROUND_RESULT = gql`
  mutation RecordRoundResult($input: RoundResultInput!) {
    recordRoundResult(input: $input) {
      id
    }
  }
`;

// 本局结束后用于复盘：按 session 查询所有回合
const ANSWER_LOGS_BY_SESSION = gql`
  query AnswerLogsBySession($sessionId: ID!) {
    answerLogsBySession(sessionId: $sessionId) {
      id
      roundIndex
      word
      hasWinner
      winnerPlayerId
      winnerName
      aiScore
    }
  }
`;

const DELETE_ROOM = gql`
  mutation DeleteRoom($roomId: ID!) {
    deleteRoom(roomId: $roomId)
  }
`;


// 各阶段时长（秒）
const PHASE_DURATION = {
  choosing: 20,
  drawing: 60,
  result: 4
};

export function GameRoomPage({ room, player, onExit }) {
  const [startGame] = useMutation(START_GAME);
  const [endGame] = useMutation(END_GAME);
  const [addWord] = useMutation(ADD_WORD);
  const [recordRoundResult] = useMutation(RECORD_ROUND_RESULT);
  const [deleteRoom] = useMutation(DELETE_ROOM);  

  const { data: roomPlayersData } = useQuery(ROOM_PLAYERS, {
    variables: { roomId: room.id },
    pollInterval: 2000
  });

  const { data: wordsData } = useQuery(WORDS_QUERY);

  const [fetchReviewLogs, { data: reviewData }] =
    useLazyQuery(ANSWER_LOGS_BY_SESSION);

  const [players, setPlayers] = useState([]);

  const [gameState, setGameState] = useState({
    phase: "waiting",
    currentDrawerId: null,
    currentWord: null,
    isCustomWord: false,
    roundWinnerId: null,
    aiScore: null,
    aiComment: null,
    sessionId: null,
    targetScore: 5,
    currentRoundIndex: 0,
    scores: {},
    reason: null,
    gameOver: false
  });

  const [localWordInput, setLocalWordInput] = useState("");
  const [countdown, setCountdown] = useState(null);
  const [resultVisible, setResultVisible] = useState(false);

  // 复盘弹窗
  const [reviewVisible, setReviewVisible] = useState(false);
  // 记录已经为哪一局自动弹出过复盘
  const [lastReviewedSessionId, setLastReviewedSessionId] = useState(null);


  const isOwner = player.role === "owner";
  const isDrawer = gameState.currentDrawerId === player.id;

  // ---------- 1. roomPlayers + scores -> players ----------
  useEffect(() => {
    if (roomPlayersData?.roomPlayers) {
      const scores = gameState.scores || {};
      setPlayers(
        roomPlayersData.roomPlayers.map((rp) => ({
          id: rp.id,
          username: rp.username,
          role: rp.role,
          totalWins: rp.totalWins || 0,
          currentScore: scores[rp.id] || 0
        }))
      );
    }
  }, [roomPlayersData, gameState.scores]);

  // ---------- 2. socket 连接 ----------
  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
    socket.emit("join-room", {
      roomId: room.id,
      playerId: player.id,
      username: player.username
    });

    const onGameState = (state) => {
      setGameState(state);
      if (state.reason === "player-left") {
        alert("有玩家离开，本轮已终止，状态已回到等待开始。");
      }
    };
    socket.on("game-state", onGameState);

    return () => {
      socket.emit("leave-room");
      socket.off("game-state", onGameState);
      socket.disconnect();
    };
  }, [room.id, player.id, player.username]);

  const broadcastState = (updater) => {
    setGameState((prev) => {
      const newState =
        typeof updater === "function" ? updater(prev) : updater;
      socket.emit("game-state-update", newState);
      return newState;
    });
  };

  // ---------- 3. 阶段/回合变化 -> 重置倒计时 ----------
  useEffect(() => {
    const phase = gameState.phase;
    if (!["choosing", "drawing", "result"].includes(phase) || gameState.gameOver) {
      setCountdown(null);
      setResultVisible(false);
      return;
    }

    const startValue = PHASE_DURATION[phase] || 0;
    setCountdown(startValue);
    setResultVisible(phase === "result");

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev == null || prev <= 0) return 0;
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [gameState.phase, gameState.currentRoundIndex, gameState.gameOver]);

  // ---------- 4. 结果阶段倒计时结束 -> 自动关闭结果弹窗 ----------
  useEffect(() => {
    if (gameState.phase === "result" && countdown === 0) {
      setResultVisible(false);
    }
  }, [gameState.phase, countdown]);

  // ---------- 5. 房主：setTimeout 推进阶段 + 自动记录“无人答对”的回合 ----------
  useEffect(() => {
    if (!isOwner) return;
    if (gameState.gameOver) return;

    const phase = gameState.phase;
    const duration = PHASE_DURATION[phase];
    if (!duration) return;

    const words = wordsData?.words || [];
    const timer = setTimeout(() => {
      setGameState((prev) => {
        if (prev.phase !== phase || prev.gameOver) return prev;

        const activePlayers = players.filter(
          (p) => p.role !== "spectator"
        );

        if (phase === "choosing") {
          const raw = (prev.currentWord || "").trim();
          let word = raw;
          let isCustom = !!raw;

          // 如果出题时间到了还没题目，从词库随机抽一个
          if (!word) {
            if (words.length > 0) {
              const idx = Math.floor(Math.random() * words.length);
              word = words[idx].text;
            } else {
              word = "随机题目";
            }
            isCustom = false;
          }

          const nextState = {
            ...prev,
            phase: "drawing",
            currentWord: word,
            isCustomWord: isCustom
          };
          socket.emit("game-state-update", nextState);
          return nextState;
        }

        if (phase === "drawing") {
          // 作画阶段时间到：如果还没有设置 roundWinnerId，就当“无人答对”，自动记录一条
          if (!prev.roundWinnerId) {
            try {
              recordRoundResult({
                variables: {
                  input: {
                    roomId: room.id,
                    sessionId: prev.sessionId,
                    roundIndex: prev.currentRoundIndex,
                    word: prev.currentWord || "（未设置）",
                    winnerPlayerId: null,
                    winnerName: null,
                    aiScore: null
                  }
                }
              });
            } catch (e) {
              console.error("自动记录本轮无人答对失败：", e.message);
            }
          }

          const nextState = {
            ...prev,
            phase: "result",
            roundWinnerId: prev.roundWinnerId || null
          };
          socket.emit("game-state-update", nextState);
          return nextState;
        }

        if (phase === "result") {
          if (prev.gameOver) return prev;

          if (!activePlayers.length) {
            const nextState = { ...prev, phase: "waiting" };
            socket.emit("game-state-update", nextState);
            return nextState;
          }
          const currentIndex = activePlayers.findIndex(
            (p) => p.id === prev.currentDrawerId
          );
          const nextIndex =
            currentIndex === -1
              ? 0
              : (currentIndex + 1) % activePlayers.length;
          const nextDrawerId = activePlayers[nextIndex].id;

          const nextState = {
            ...prev,
            phase: "choosing",
            currentDrawerId: nextDrawerId,
            currentWord: null,
            isCustomWord: false,
            roundWinnerId: null,
            aiScore: null,
            aiComment: null,
            currentRoundIndex: (prev.currentRoundIndex || 0) + 1,
            reason: null
          };
          socket.emit("game-state-update", nextState);
          return nextState;
        }

        return prev;
      });
    }, duration * 1000);

    return () => clearTimeout(timer);
  }, [
    isOwner,
    gameState.phase,
    gameState.currentRoundIndex,
    gameState.gameOver,
    players,
    wordsData,
    room.id,
    recordRoundResult
  ]);

  // ---------- 6. 本局结束 -> 自动拉取复盘记录并弹出 ----------
useEffect(() => {
  if (
    gameState.gameOver &&
    gameState.sessionId &&
    gameState.sessionId !== lastReviewedSessionId
  ) {
    fetchReviewLogs({
      variables: { sessionId: gameState.sessionId }
    });
    setReviewVisible(true);
    setLastReviewedSessionId(gameState.sessionId);
  }
}, [
  gameState.gameOver,
  gameState.sessionId,
  lastReviewedSessionId,
  fetchReviewLogs
]);


  const reviewLogs = reviewData?.answerLogsBySession || [];

  // ---------- 开始游戏 ----------
  const handleStartGame = async () => {
    if (!isOwner) return;
    const activePlayers = players.filter((p) => p.role !== "spectator");
    if (!activePlayers.length) {
      alert("当前没有可参与的玩家，无法开始游戏。");
      return;
    }

    const res = await startGame({
      variables: { roomId: room.id, targetScore: 5 }
    });
    const sessionId = res.data.startGame.id;
    const firstDrawerId = activePlayers[0].id;

    const initialState = {
      phase: "choosing",
      currentDrawerId: firstDrawerId,
      currentWord: null,
      isCustomWord: false,
      roundWinnerId: null,
      aiScore: null,
      aiComment: null,
      sessionId,
      targetScore: 5,
      currentRoundIndex: 0,
      scores: {},
      reason: null,
      gameOver: false
    };
    setGameState(initialState);
    socket.emit("game-state-update", initialState);
    setReviewVisible(false);
  };

  // ---------- 出题人确认题目 ----------
  const handleConfirmWord = async () => {
    if (!isDrawer || !localWordInput.trim()) return;

    try {
      await addWord({ variables: { text: localWordInput.trim() } });
    } catch (e) {
      console.error("添加词库失败（可能已存在）：", e.message);
    }

    broadcastState((prev) => ({
      ...prev,
      phase: "drawing",
      currentWord: localWordInput.trim(),
      isCustomWord: true
    }));
    setLocalWordInput("");
  };

  // ---------- 出题人：本轮无人答对（手动） ----------
  const handleRoundFinishNoWinner = () => {
    try {
      recordRoundResult({
        variables: {
          input: {
            roomId: room.id,
            sessionId: gameState.sessionId,
            roundIndex: gameState.currentRoundIndex,
            word: gameState.currentWord || "（未设置）",
            winnerPlayerId: null,
            winnerName: null,
            aiScore: null
          }
        }
      });
    } catch (e) {
      console.error("记录本轮结果失败：", e.message);
    }

    broadcastState((prev) => ({
      ...prev,
      phase: "result",
      roundWinnerId: null
    }));
  };

  // ---------- 出题人：选择某玩家答对 ----------
  const handleChooseWinner = (winnerId) => {
    const target = gameState.targetScore || 5;
    const prevScores = gameState.scores || {};
    const newScores = { ...prevScores };
    const newScore = (newScores[winnerId] || 0) + 1;
    newScores[winnerId] = newScore;

    const winnerPlayer = players.find((p) => p.id === winnerId);
    const reachedTarget = newScore >= target;

    // 记录本轮结果
    try {
      recordRoundResult({
        variables: {
          input: {
            roomId: room.id,
            sessionId: gameState.sessionId,
            roundIndex: gameState.currentRoundIndex,
            word: gameState.currentWord || "（未设置）",
            winnerPlayerId: winnerId,
            winnerName: winnerPlayer ? winnerPlayer.username : null,
            aiScore: null
          }
        }
      });
    } catch (e) {
      console.error("记录本轮结果失败：", e.message);
    }

    broadcastState({
      ...gameState,
      phase: "result",
      roundWinnerId: winnerId,
      scores: newScores,
      gameOver: reachedTarget || gameState.gameOver
    });

    if (reachedTarget && winnerPlayer) {
      endGame({
        variables: {
          sessionId: gameState.sessionId,
          winnerPlayerId: winnerId
        }
      });
      alert(`本局结束！胜者是：${winnerPlayer.username}`);
    }
  };

  const canDraw = gameState.phase === "drawing" && isDrawer;

  const closeRoom = async () => {
  try {
    if (isOwner) {
      // 房主：解散房间
      await deleteRoom({ variables: { roomId: room.id } });
      // 可选：广播一个房间解散的 socket 事件，让在房间里的其它玩家立刻弹窗提示
      socket.emit("room-destroyed", { roomId: room.id });
    } else {
      // 普通玩家：只离开房间
      socket.emit("leave-room");
    }
  } catch (e) {
    console.error("解散房间失败：", e);
  } finally {
    onExit(); // 返回到登录页 / 大厅
  }
};


  const currentDrawer = players.find(
    (p) => p.id === gameState.currentDrawerId
  );

  const finalWinner = (() => {
    const target = gameState.targetScore || 5;
    const scores = gameState.scores || {};
    const candidate = players.find(
      (p) => (scores[p.id] || 0) >= target
    );
    return candidate || null;
  })();

  // ---------- 渲染 ----------
  return (
    <div className="game-page">
      <div className="game-header">
        <div>
          <div>
            房间：<strong>{room.name}</strong>
          </div>
          <div className="small-text">
            当前玩家：{player.username}（
            {player.role === "owner" ? "房主" : "玩家"}
            )
          </div>
          {currentDrawer && (
            <div className="small-text">
              当前出题玩家：{currentDrawer.username}
            </div>
          )}
        </div>
        <div>
          <div className="small-text">
            当前阶段：
            {gameState.phase === "waiting" && "等待开始"}
            {gameState.phase === "choosing" && "出题中（20 秒）"}
            {gameState.phase === "drawing" && "作画中（60 秒）"}
            {gameState.phase === "result" && "结算与间隔（20 秒）"}
          </div>
          {countdown !== null && (
            <div className="small-text">倒计时：{countdown} 秒</div>
          )}
          {gameState.gameOver && (
            <div className="small-text" style={{ color: "#ffbf47" }}>
              本局已结束，如需重新开始请房主再次点击“开始游戏”。
            </div>
          )}
          {gameState.reason === "player-left" && (
            <div className="small-text" style={{ color: "#ff8080" }}>
              有玩家离开，本轮已终止，请房主重新开始。
            </div>
          )}
        </div>
        <div>
          {isOwner &&
            (gameState.phase === "waiting" || gameState.gameOver) && (
              <button
                className="button-primary"
                onClick={handleStartGame}
              >
                开始游戏
              </button>
            )}
          <button className="button-secondary" onClick={closeRoom}>
            退出房间
          </button>
        </div>
      </div>

      <div className="game-main">
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <CanvasBoard canDraw={canDraw} />

          {isDrawer && gameState.phase === "choosing" && (
            <div className="sidebar-card">
              <div>轮到你出题了（20 秒内）：</div>
              <input
                placeholder="自定义题目（确认后自动加入词库）"
                value={localWordInput}
                onChange={(e) => setLocalWordInput(e.target.value)}
              />
              <div className="small-text">
                骰子随机题目功能暂未实现，这里仅预留入口（当前超时会从词库随机抽题）。
              </div>
              <button
                className="button-primary"
                onClick={handleConfirmWord}
                disabled={!localWordInput.trim()}
              >
                确认题目并开始作画
              </button>
            </div>
          )}

          {!isDrawer && gameState.phase === "choosing" && (
            <div className="sidebar-card small-text">
              正在等待出题玩家选择题目，你可以在下方自由聊天。
            </div>
          )}

          {gameState.phase === "drawing" && (
            <div className="sidebar-card small-text">
              <div>
                本轮题目：
                {isDrawer
                  ? gameState.currentWord || "（尚未设置）"
                  : "？？？（你只能根据画猜）"}
              </div>
              {isDrawer && !gameState.gameOver && (
                <>
                  <div style={{ marginTop: 8 }}>
                    如果有玩家已经答对，请点击下方对应玩家：
                  </div>
                  <div
                    style={{
                      marginTop: 4,
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6
                    }}
                  >
                    {players
                      .filter(
                        (p) =>
                          p.id !== player.id && p.role !== "spectator"
                      )
                      .map((p) => (
                        <button
                          key={p.id}
                          className="button-secondary"
                          onClick={() => handleChooseWinner(p.id)}
                        >
                          {p.username}
                        </button>
                      ))}
                    <button
                      className="button-secondary"
                      onClick={handleRoundFinishNoWinner}
                    >
                      本轮无人答对
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="sidebar">
          <PlayerList
            players={players}
            currentDrawerId={gameState.currentDrawerId}
          />
          <Scoreboard players={players} />
          <ChatBox
            mode={gameState.phase === "drawing" ? "answer" : "chat"}
          />
        </div>
      </div>

      {/* 单轮结果弹窗 */}
      {resultVisible && (
        <div className="modal-mask">
          <div className="modal-card">
            <h3>本轮结果</h3>
            {gameState.roundWinnerId ? (
              <p>
                获胜玩家：
                {
                  players.find(
                    (p) => p.id === gameState.roundWinnerId
                  )?.username
                }
              </p>
            ) : (
              <p>本轮无胜者（无人答对或被终止）</p>
            )}
            <p>
              AI 评分：
              <span className="small-text">
                （此处仅预留展示位，未来可接入真实评分）
              </span>
            </p>
            <p>
              AI 评语：
              <span className="small-text">
                （此处预留未来 AI 评语文本展示）
              </span>
            </p>
            <p className="small-text">
              该弹窗将在 20 秒内自动关闭，也可手动关闭。
            </p>
            <button
              className="button-secondary"
              onClick={() => setResultVisible(false)}
            >
              手动关闭
            </button>
          </div>
        </div>
      )}

      {/* 复盘弹窗：本局结束后显示所有题目 & 自己答对的题目 */}
      {reviewVisible && (
        <div className="modal-mask">
          <div className="modal-card" style={{ maxHeight: "70vh", overflowY: "auto" }}>
            <h3>本局复盘</h3>
            {finalWinner ? (
              <p>
                本局胜者：<strong>{finalWinner.username}</strong>
              </p>
            ) : (
              <p>本局胜者：数据暂不可用</p>
            )}
            <p className="small-text">
              下表为本局所有回合的题目和结果，其中标注“你答对了”的题目是你本局答对的题目。
            </p>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>轮次</th>
                  <th>题目</th>
                  <th>是否有胜者</th>
                  <th>胜者</th>
                  <th>你是否答对</th>
                </tr>
              </thead>
              <tbody>
                {reviewLogs.map((log) => {
                  const youWin =
                    log.winnerPlayerId === player.id;
                  return (
                    <tr key={log.id}>
                      <td>
                        {typeof log.roundIndex === "number"
                          ? log.roundIndex
                          : "-"}
                      </td>
                      <td>{log.word || "-"}</td>
                      <td>{log.hasWinner ? "是" : "否"}</td>
                      <td>{log.winnerName || "-"}</td>
                      <td>
                        {youWin ? (
                          <span style={{ color: "#4caf50" }}>
                            你答对了
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  );
                })}
                {reviewLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center" }}>
                      暂无回合记录。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <button
              className="button-secondary"
              onClick={() => setReviewVisible(false)}
              style={{ marginTop: 12 }}
            >
              关闭复盘
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
