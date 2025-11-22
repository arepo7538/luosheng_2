const mongoose = require("mongoose");

const wordSchema = new mongoose.Schema(
  {
    text: { type: String, unique: true, required: true },
    // 玩过多少次（作答次数）
    playCount: { type: Number, default: 0 },
    // 有玩家答对的次数（正确次数）
    correctCount: { type: Number, default: 0 },
    // 累计 AI 评分，用于计算平均分
    totalAiScore: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const Word = mongoose.model("Word", wordSchema);

module.exports = { Word };
