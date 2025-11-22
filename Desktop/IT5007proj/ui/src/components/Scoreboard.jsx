import React from "react";

export function Scoreboard({ players }) {
  const sorted = [...players].sort(
    (a, b) => (b.currentScore || 0) - (a.currentScore || 0)
  );

  return (
    <div className="sidebar-card">
      <div style={{ marginBottom: 4 }}>本局分数排行榜</div>
      {sorted.length === 0 ? (
        <div className="small-text">暂无分数</div>
      ) : (
        sorted.map((p) => (
          <div
            key={p.id}
            style={{ display: "flex", justifyContent: "space-between" }}
          >
            <span>{p.username}</span>
            <span>{p.currentScore || 0} 分</span>
          </div>
        ))
      )}
    </div>
  );
}
