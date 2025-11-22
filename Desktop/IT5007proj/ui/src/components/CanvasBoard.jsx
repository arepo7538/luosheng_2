import React, { useEffect, useRef, useState } from "react";
import { socket } from "../api/socket";

// 画布组件，使用 HTML5 canvas + socket.io 实时同步
// 第三方库：socket.io-client （在 src/api/socket.js 中初始化）

export function CanvasBoard({ canDraw }) {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const lastPoint = useRef({ x: 0, y: 0 });
  const [color, setColor] = useState("#000000");
  const [lineWidth, setLineWidth] = useState(3);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const handleResize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.width = rect.width;
      canvas.height = rect.height;
      ctx.putImageData(imageData, 0, 0);
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    const onRemoteDraw = (payload) => {
      const { type, from, to, color, lineWidth } = payload;
      if (type === "clear") {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(from.x * canvas.width, from.y * canvas.height);
      ctx.lineTo(to.x * canvas.width, to.y * canvas.height);
      ctx.stroke();
    };

    socket.on("drawing-event", onRemoteDraw);
    return () => {
      socket.off("drawing-event", onRemoteDraw);
    };
  }, []);

  const emitDraw = (from, to, penColor, penWidth) => {
    socket.emit("drawing-event", {
      type: "draw",
      from,
      to,
      color: penColor,
      lineWidth: penWidth
    });
  };

  const handlePointerDown = (e) => {
    if (!canDraw) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    drawing.current = true;
    lastPoint.current = { x, y };
  };

  const handlePointerMove = (e) => {
    if (!canDraw || !drawing.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    const from = lastPoint.current;
    const to = { x, y };

    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(from.x * canvas.width, from.y * canvas.height);
    ctx.lineTo(to.x * canvas.width, to.y * canvas.height);
    ctx.stroke();

    emitDraw(from, to, color, lineWidth);
    lastPoint.current = to;
  };

  const handlePointerUp = () => {
    drawing.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    socket.emit("drawing-event", { type: "clear" });
  };

  return (
    <div className="canvas-card">
      <div className="canvas-toolbar">
        <span>画笔颜色：</span>
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          style={{ width: 40, padding: 0, marginRight: 8 }}
        />
        <span>粗细：</span>
        <input
          type="range"
          min="1"
          max="15"
          value={lineWidth}
          onChange={(e) => setLineWidth(Number(e.target.value))}
        />
        <button className="button-secondary" onClick={handleClear}>
          清空画布
        </button>
        {!canDraw && <span className="small-text">当前为旁观/答题阶段</span>}
      </div>
      <div className="canvas-wrapper">
        <canvas
          ref={canvasRef}
          className="canvas-element"
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
        />
      </div>
    </div>
  );
}
