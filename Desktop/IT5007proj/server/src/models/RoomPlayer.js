const mongoose = require("mongoose");

const roomPlayerSchema = new mongoose.Schema({
  roomId: { type: mongoose.Types.ObjectId, ref: "Room", required: true },
  username: { type: String, required: true },
  role: {
    type: String,
    enum: ["owner", "player", "spectator"],
    default: "player"
  },
  totalWins: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

const RoomPlayer = mongoose.model("RoomPlayer", roomPlayerSchema);

module.exports = { RoomPlayer };
