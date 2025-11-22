const mongoose = require("mongoose");

const answerLogSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true },
    sessionId: { type: String },
    roundIndex: { type: Number }, // 第几轮
    word: { type: String }, // 本轮题目
    // 是否有玩家答对
    hasWinner: { type: Boolean, default: false },
    winnerPlayerId: { type: String },
    winnerName: { type: String },
    // AI 评分（目前前端还没真的打分，可以先留空）
    aiScore: { type: Number }
  },
  { timestamps: true }
);

const AnswerLog = mongoose.model("AnswerLog", answerLogSchema);

module.exports = { AnswerLog };
