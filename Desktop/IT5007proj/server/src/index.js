const express = require("express");
const http = require("http");
const cors = require("cors");
const dotenv = require("dotenv");
const { ApolloServer } = require("apollo-server-express");
const { Server: SocketIOServer } = require("socket.io");
const { typeDefs, resolvers } = require("./schema");
const { connectDB } = require("./db");

dotenv.config();

const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(
  cors({
    origin: CLIENT_ORIGIN === "*" ? "*" : [CLIENT_ORIGIN]
  })
);
app.use(express.json());

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN === "*" ? "*" : [CLIENT_ORIGIN],
    methods: ["GET", "POST"]
  }
});

// In-memory room state cache
const roomStates = new Map();

io.on("connection", (socket) => {
  console.log("client connected", socket.id);

  socket.on("join-room", ({ roomId, playerId, username }) => {
    socket.join(roomId);
    socket.data.roomId = roomId;
    socket.data.playerId = playerId;
    socket.data.username = username;
    console.log(`join room ${roomId}: ${username}`);

    io.to(roomId).emit("system-message", {
      type: "join",
      text: `${username} joined the room`
    });

    const state = roomStates.get(roomId);
    if (state) {
      socket.emit("game-state", state);
    }
  });

  socket.on("leave-room", () => {
    const roomId = socket.data.roomId;
    const username = socket.data.username;
    if (roomId) {
      socket.leave(roomId);
      io.to(roomId).emit("system-message", {
        type: "leave",
        text: `${username || "A player"} left the room`
      });

      const state = roomStates.get(roomId);
      if (state && state.phase && state.phase !== "waiting") {
        const newState = Object.assign({}, state, {
          phase: "waiting",
          reason: "player-left"
        });
        roomStates.set(roomId, newState);
        io.to(roomId).emit("game-state", newState);
      }
    }
  });

  socket.on("drawing-event", (payload) => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    socket.to(roomId).emit("drawing-event", payload);
  });

  socket.on("chat-message", (payload) => {
    const roomId = socket.data.roomId;
    const username = socket.data.username;
    if (!roomId) return;
    io.to(roomId).emit(
      "chat-message",
      Object.assign(
        {
          username: username || "Anonymous"
        },
        payload
      )
    );
  });

  socket.on("game-state-update", (state) => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    roomStates.set(roomId, state);
    io.to(roomId).emit("game-state", state);
  });

  socket.on("disconnect", () => {
    const roomId = socket.data.roomId;
    const username = socket.data.username;
    console.log("client disconnected", socket.id);
    if (roomId) {
      io.to(roomId).emit("system-message", {
        type: "disconnect",
        text: `${username || "A player"} disconnected`
      });

      const state = roomStates.get(roomId);
      if (state && state.phase && state.phase !== "waiting") {
        const newState = Object.assign({}, state, {
          phase: "waiting",
          reason: "player-left"
        });
        roomStates.set(roomId, newState);
        io.to(roomId).emit("game-state", newState);
      }
    }
  });
});

async function start() {
  await connectDB();

  const server = new ApolloServer({
    typeDefs,
    resolvers,
    playground: true,
    introspection: true
  });
  await server.start();
  server.applyMiddleware({ app, path: "/graphql" });

  httpServer.listen(PORT, () => {
    console.log("GraphQL running at http://localhost:" + PORT + "/graphql");
    console.log("Socket.io running at http://localhost:" + PORT);
  });
}

start().catch((err) => {
  console.error("startup failed:", err);
});
