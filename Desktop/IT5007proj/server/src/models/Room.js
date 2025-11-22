const mongoose = require("mongoose");

const roomSchema = new mongoose.Schema({
  name: { type: String, required: true },
  passwordHash: { type: String, required: true },
  ownerName: { type: String, required: true },
  status: {
    type: String,
    enum: ["waiting", "playing", "closed"],
    default: "waiting"
  },
  createdAt: { type: Date, default: Date.now }
});

const Room = mongoose.model("Room", roomSchema);

module.exports = { Room };
