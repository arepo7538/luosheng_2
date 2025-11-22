import React from "react";

export function PlayerList({ players, currentDrawerId }) {
  const sorted = [...players].sort((a, b) => {
    if (a.role === "owner" && b.role !== "owner") return -1;
    if (b.role === "owner" && a.role !== "owner") return 1;
    return (b.currentScore || 0) - (a.currentScore || 0);
  });

  return (
    <div className="sidebar-card">
      <div style={{ marginBottom: 4 }}>房间玩家</div>
      <div className="player-list">
        {sorted.map((p) => (
          <div
            key={p.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: 4,
              fontSize: 13
            }}
          >
            <div>
              <span>{p.username}</span>
              {p.role === "owner" && <span className="badge">房主</span>}
              {p.id === currentDrawerId && <span className="badge">出题中</span>}
            </div>
            <div>
              <span className="small-text">胜场: {p.totalWins || 0}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
