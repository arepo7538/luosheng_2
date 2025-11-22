const mongoose = require("mongoose");

const gameSessionSchema = new mongoose.Schema({
  roomId: { type: mongoose.Types.ObjectId, ref: "Room", required: true },
  targetScore: { type: Number, default: 5 },
  winnerPlayerId: { type: mongoose.Types.ObjectId, ref: "RoomPlayer" },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date }
});

const GameSession = mongoose.model("GameSession", gameSessionSchema);

module.exports = { GameSession };
