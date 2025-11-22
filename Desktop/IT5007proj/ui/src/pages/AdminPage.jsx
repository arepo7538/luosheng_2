import React, { useState } from "react";
import { useQuery, useMutation, gql } from "@apollo/client";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

const WORDS_QUERY = gql`
  query Words {
    words {
      id
      text
      playCount
      correctCount
      avgAiScore
    }
  }
`;

const ADD_WORD = gql`
  mutation AddWord($text: String!) {
    addWord(text: $text) {
      id
      text
      playCount
      correctCount
      avgAiScore
    }
  }
`;

const DELETE_WORD = gql`
  mutation DeleteWord($id: ID!) {
    deleteWord(id: $id)
  }
`;

// 日志查询：只拿需要的字段 + 房间名
const ANSWER_LOGS_BY_DATE = gql`
  query AnswerLogsByDate($date: String!) {
    answerLogsByDate(date: $date) {
      id
      word
      hasWinner
      aiScore
      createdAt
      room {
        name
      }
    }
  }
`;

// 安全格式化日期，兼容多种 createdAt 格式
function formatLogDate(createdAt) {
  if (!createdAt) return "-";

  // 如果是 Date 对象
  if (createdAt instanceof Date) {
    const t = createdAt.getTime();
    if (Number.isNaN(t)) return "-";
    return createdAt.toLocaleString();
  }

  // 如果是数字时间戳
  if (typeof createdAt === "number") {
    const d = new Date(createdAt);
    const t = d.getTime();
    if (Number.isNaN(t)) return "-";
    return d.toLocaleString();
  }

  // 如果是字符串：可能是 ISO 字符串，也可能是数字字符串
  if (typeof createdAt === "string") {
    // 先尝试当成数字时间戳
    const num = Number(createdAt);
    if (!Number.isNaN(num) && num > 0) {
      const dNum = new Date(num);
      if (!Number.isNaN(dNum.getTime())) {
        return dNum.toLocaleString();
      }
    }
    // 再尝试当成正常日期字符串
    const dStr = new Date(createdAt);
    if (!Number.isNaN(dStr.getTime())) {
      return dStr.toLocaleString();
    }
  }

  return "-";
}



export function AdminPage({ onExit }) {
  const [activeTab, setActiveTab] = useState("words"); // words | logs
  const [newWord, setNewWord] = useState("");

  // 用 Date 类型保存用户在日历控件中选中的日期
  const [logDateObj, setLogDateObj] = useState(null); // Date | null
  const [logsDateToQuery, setLogsDateToQuery] = useState("");

  const { data: wordsData, refetch: refetchWords } = useQuery(WORDS_QUERY);
  const [addWord] = useMutation(ADD_WORD);
  const [deleteWord] = useMutation(DELETE_WORD);

  const {
    data: logsData,
    refetch: refetchLogs,
    loading: logsLoading
  } = useQuery(ANSWER_LOGS_BY_DATE, {
    variables: { date: logsDateToQuery || "1970-01-01" },
    skip: !logsDateToQuery
  });

  const handleAddWord = async () => {
    const text = newWord.trim();
    if (!text) return;
    try {
      await addWord({ variables: { text } });
      setNewWord("");
      refetchWords();
    } catch (e) {
      alert("添加词语失败：" + e.message);
    }
  };

  const handleDeleteWord = async (id) => {
    if (!window.confirm("确定要删除这个词语吗？")) return;
    try {
      await deleteWord({ variables: { id } });
      refetchWords();
    } catch (e) {
      alert("删除失败：" + e.message);
    }
  };

  // 点击“查询”按钮时，把 Date 转成 YYYY-MM-DD 再去查
  const handleSearchLogs = () => {
    if (!logDateObj) {
      alert("请先选择日期");
      return;
    }
    const y = logDateObj.getFullYear();
    const m = String(logDateObj.getMonth() + 1).padStart(2, "0");
    const d = String(logDateObj.getDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${d}`;

    setLogsDateToQuery(dateStr);
    refetchLogs({ date: dateStr });
  };

  const words = wordsData?.words || [];
  const logs = logsData?.answerLogsByDate || [];

  return (
    <div className="admin-page">
      <div className="admin-header">
        <h2>后台管理</h2>
        <button className="button-secondary" onClick={onExit}>
          返回首页
        </button>
      </div>

      <div className="admin-tabs">
        <button
          className={
            activeTab === "words" ? "tab-button active" : "tab-button"
          }
          onClick={() => setActiveTab("words")}
        >
          词库管理
        </button>
        <button
          className={
            activeTab === "logs" ? "tab-button active" : "tab-button"
          }
          onClick={() => setActiveTab("logs")}
        >
          作答记录
        </button>
      </div>

      {activeTab === "words" && (
        <div className="admin-section">
          <h3>词库管理</h3>
          <div className="admin-card">
            <div className="admin-form-row">
              <input
                placeholder="输入要添加的词语"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
              />
              <button className="button-primary" onClick={handleAddWord}>
                添加词语
              </button>
            </div>
          </div>
          <div className="admin-card">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>词语</th>
                  <th>作答次数</th>
                  <th>正确次数</th>
                  <th>正确率</th>
                  <th>平均 AI 评分</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {words.map((w) => {
                  const play = w.playCount || 0;
                  const correct = w.correctCount || 0;
                  const acc =
                    play === 0 ? "-" : ((correct / play) * 100).toFixed(1) + "%";
                  const avg =
                    w.avgAiScore != null
                      ? w.avgAiScore.toFixed(1)
                      : "-";
                  return (
                    <tr key={w.id}>
                      <td>{w.text}</td>
                      <td>{play}</td>
                      <td>{correct}</td>
                      <td>{acc}</td>
                      <td>{avg}</td>
                      <td>
                        <button
                          className="button-secondary"
                          onClick={() => handleDeleteWord(w.id)}
                        >
                          删除
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {words.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center" }}>
                      暂无词语
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "logs" && (
        <div className="admin-section">
          <h3>作答记录</h3>
          <div className="admin-card">
            <div className="admin-form-row">
              {/* 使用 react-datepicker 的日历控件 */}
              <DatePicker
                selected={logDateObj}
                onChange={(date) => setLogDateObj(date)}
                dateFormat="yyyy-MM-dd"
                placeholderText="选择日期"
                className="date-input"
              />
              <button className="button-primary" onClick={handleSearchLogs}>
                查询
              </button>
            </div>
          </div>
          <div className="admin-card">
            {logsLoading && <div>加载中…</div>}
            {!logsLoading && (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>房间名</th>
                    <th>题目</th>
                    <th>AI 评分</th>
                    <th>是否有胜者</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td>{formatLogDate(log.createdAt)}</td>
                      <td>{log.room?.name || "-"}</td>
                      <td>{log.word || "-"}</td>
                      <td>
                        {typeof log.aiScore === "number"
                          ? log.aiScore
                          : "-"}
                      </td>
                      <td>{log.hasWinner ? "是" : "否"}</td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center" }}>
                        暂无记录，请先选择日期并查询。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
