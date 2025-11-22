import React, { useEffect, useState } from "react";
import { socket } from "../api/socket";

export function ChatBox({ mode }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");

  useEffect(() => {
    const onChat = (msg) => {
      setMessages((prev) => [...prev, msg]);
    };
    const onSystem = (msg) => {
      setMessages((prev) => [...prev, { system: true, ...msg }]);
    };
    socket.on("chat-message", onChat);
    socket.on("system-message", onSystem);
    return () => {
      socket.off("chat-message", onChat);
      socket.off("system-message", onSystem);
    };
  }, []);

  const handleSend = () => {
    if (!input.trim()) return;
    socket.emit("chat-message", {
      text: input,
      mode
    });
    setInput("");
  };

  return (
    <div className="sidebar-card chat-box">
      <div style={{ marginBottom: 4 }}>聊天区</div>
      <div className="chat-messages">
        {messages.map((m, i) => (
          <div key={i} style={{ marginBottom: 3 }}>
            {m.system ? (
              <span className="small-text" style={{ opacity: 0.7 }}>
                [系统] {m.text}
              </span>
            ) : (
              <>
                <strong>{m.username}：</strong>
                <span>{m.text}</span>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="chat-input-row">
        <input
          placeholder={
            mode === "answer" ? "请输入你的答案..." : "可以自由聊天..."
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
        />
        <button className="button-secondary" onClick={handleSend}>
          发送
        </button>
      </div>
    </div>
  );
}
