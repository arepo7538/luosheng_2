const mongoose = require("mongoose");

const roundSchema = new mongoose.Schema({
  sessionId: {
    type: mongoose.Types.ObjectId,
    ref: "GameSession",
    required: true
  },
  roundIndex: { type: Number, required: true },
  roomId: { type: mongoose.Types.ObjectId, ref: "Room", required: true },
  drawerPlayerId: { type: mongoose.Types.ObjectId, ref: "RoomPlayer", required: true },
  wordId: { type: mongoose.Types.ObjectId, ref: "Word" },
  customWord: { type: String },
  aiScore: { type: Number },
  aiComment: { type: String },
  winnerPlayerId: { type: mongoose.Types.ObjectId, ref: "RoomPlayer" },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date }
});

const Round = mongoose.model("Round", roundSchema);

module.exports = { Round };
