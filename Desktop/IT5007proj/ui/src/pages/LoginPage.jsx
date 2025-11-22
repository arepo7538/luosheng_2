import React, { useState } from "react";
import { useQuery, useMutation, gql } from "@apollo/client";

const ROOMS_QUERY = gql`
  query Rooms {
    rooms {
      id
      name
      ownerName
      status
    }
  }
`;

const CREATE_ROOM = gql`
  mutation CreateRoom($name: String!, $password: String!, $username: String!) {
    createRoom(name: $name, password: $password, username: $username) {
      room {
        id
        name
      }
      player {
        id
        username
        role
      }
    }
  }
`;

const JOIN_ROOM = gql`
  mutation JoinRoom(
    $roomId: ID!
    $password: String!
    $username: String!
  ) {
    joinRoom(roomId: $roomId, password: $password, username: $username) {
      room {
        id
        name
      }
      player {
        id
        username
        role
      }
    }
  }
`;

export function LoginPage({ onEnterRoom, onEnterAdmin }) {
  const { data, refetch } = useQuery(ROOMS_QUERY, {
    pollInterval: 3000
  });
  const [createRoom] = useMutation(CREATE_ROOM);
  const [joinRoom] = useMutation(JOIN_ROOM);

  const [username, setUsername] = useState("");
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomPassword, setNewRoomPassword] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminInput, setShowAdminInput] = useState(false);
  const [error, setError] = useState("");

  const handleCreateRoom = async () => {
    setError("");
    if (!username.trim() || !newRoomName.trim() || !newRoomPassword.trim()) {
      setError("请输入用户名、房间名和房间密码");
      return;
    }
    try {
      const res = await createRoom({
        variables: {
          name: newRoomName,
          password: newRoomPassword,
          username
        }
      });
      const { room, player } = res.data.createRoom;
      onEnterRoom(room, player, username);
    } catch (e) {
      console.error(e);
      setError(e.message);
    }
  };

  const handleJoinRoom = async (roomId) => {
    setError("");
    if (!username.trim() || !joinPassword.trim()) {
      setError("请输入用户名和房间密码");
      return;
    }
    try {
      const res = await joinRoom({
        variables: {
          roomId,
          password: joinPassword,
          username
        }
      });
      const { room, player } = res.data.joinRoom;
      onEnterRoom(room, player, username);
    } catch (e) {
      console.error(e);
      setError(e.message);
    }
  };

  const handleAdminClick = () => {
    setShowAdminInput(true);
  };

  const handleAdminEnter = () => {
    onEnterAdmin(adminPassword);
  };

  return (
    <div className="login-page">
      {/* 背景视频：请将你的小组背景视频放在 /public 或自行修改路径 */}
      <video
        className="login-bg-video"
        autoPlay
        loop
        muted
        src="/assets/background.mp4"
      />
      <div className="login-content">
        <div className="login-header">
          {/* 小组 Logo 预留位置：替换 src 即可 */}
          <img
            src="/assets/logo.png"
            alt="小组 Logo"
            style={{ width: 240, height: 240, borderRadius: 8 }}
          />
          <h2>你画我猜 - IT5007 课程项目</h2>
        </div>

        <div style={{ textAlign: "center", marginTop: 16 }}>
          <button className="button-primary" onClick={() => refetch()}>
            Play / 刷新房间列表
          </button>
        </div>

        <div className="login-main">
          <div className="login-card">
            <h3>创建房间</h3>
            <label>用户名</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入你的昵称"
            />
            <label>房间名</label>
            <input
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="例如：周五晚上的局"
            />
            <label>房间密码</label>
            <input
              type="password"
              value={newRoomPassword}
              onChange={(e) => setNewRoomPassword(e.target.value)}
              placeholder="请输入房间密码"
            />
            <button className="button-primary" onClick={handleCreateRoom}>
              新建房间
            </button>
            {error && (
              <div style={{ marginTop: 8, color: "#ff8080", fontSize: 13 }}>
                {error}
              </div>
            )}
          </div>

          <div className="login-room-list">
            <h3>已存在的房间</h3>
            <label>加入房间前的用户名</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入你的昵称"
            />
            <label>加入房间密码</label>
            <input
              type="password"
              value={joinPassword}
              onChange={(e) => setJoinPassword(e.target.value)}
              placeholder="请输入房间密码"
            />
            <div
              style={{
                maxHeight: 260,
                overflowY: "auto",
                borderTop: "1px solid #333",
                marginTop: 8,
                paddingTop: 8
              }}
            >
              {data?.rooms?.length ? (
                data.rooms.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 6
                    }}
                  >
                    <div>
                      <div>
                        {r.name}{" "}
                        <span className="small-text">
                          ({r.status === "waiting" ? "等待开始" : "游戏中"})
                        </span>
                      </div>
                      <div className="small-text">
                        房主：{r.ownerName}
                      </div>
                    </div>
                    <button
                      className="button-secondary"
                      onClick={() => {
                        setSelectedRoomId(r.id);
                        handleJoinRoom(r.id);
                      }}
                    >
                      加入 +
                    </button>
                  </div>
                ))
              ) : (
                <div className="small-text">暂时没有房间，可以新建一个</div>
              )}
            </div>
          </div>
        </div>

        {/* 右下角不明显后台入口 */}
        <div
          style={{
            position: "absolute",
            right: 12,
            bottom: 8,
            fontSize: 11,
            opacity: 0.6
          }}
        >
          {!showAdminInput ? (
            <button
              className="button-secondary"
              style={{ fontSize: 11, padding: "4px 8px" }}
              onClick={handleAdminClick}
            >
              后台管理
            </button>
          ) : (
            <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
              <input
                type="password"
                style={{ width: 120, margin: 0 }}
                placeholder="输入后台密码"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAdminEnter()}
              />
              <button
                className="button-secondary"
                style={{ fontSize: 11, padding: "4px 8px" }}
                onClick={handleAdminEnter}
              >
                进入
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
