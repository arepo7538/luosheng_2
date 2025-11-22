const { gql } = require("apollo-server-express");
const bcrypt = require("bcrypt");

const { Room } = require("./models/Room");
const { RoomPlayer } = require("./models/RoomPlayer");
const { Word } = require("./models/Word");
const { GameSession } = require("./models/GameSession");
const { AnswerLog } = require("./models/AnswerLog");

const typeDefs = gql`
  type Room {
    id: ID!
    name: String!
    ownerName: String!
    status: String!
    createdAt: String!
    updatedAt: String!
  }

  type RoomPlayer {
    id: ID!
    roomId: ID!
    username: String!
    role: String!  # owner / player / spectator
    totalWins: Int!
    createdAt: String!
    updatedAt: String!
  }

  type Word {
    id: ID!
    text: String!
    playCount: Int!
    correctCount: Int!
    avgAiScore: Float!
    createdAt: String!
    updatedAt: String!
  }

  type GameSession {
    id: ID!
    roomId: ID!
    targetScore: Int
    winnerPlayerId: ID
    startedAt: String!
    endedAt: String
  }

  type AnswerLog {
    id: ID!
    roomId: ID!
    sessionId: ID
    roundIndex: Int
    word: String
    hasWinner: Boolean!
    winnerPlayerId: ID
    winnerName: String
    aiScore: Int
    createdAt: String!
    room: Room
  }

  type CreateRoomPayload {
    room: Room!
    player: RoomPlayer!
  }

  type JoinRoomPayload {
    room: Room!
    player: RoomPlayer!
  }

  input RoundResultInput {
    roomId: ID!
    sessionId: ID
    roundIndex: Int
    word: String!
    winnerPlayerId: ID
    winnerName: String
    aiScore: Int
  }

  type RoundResultPayload {
    id: ID!
  }

  type Query {
    rooms: [Room!]!
    roomPlayers(roomId: ID!): [RoomPlayer!]!
    words: [Word!]!
    gameSessions(roomId: ID!): [GameSession!]!
    answerLogsByDate(date: String!): [AnswerLog!]!
    answerLogsBySession(sessionId: ID!): [AnswerLog!]!
  }

  type Mutation {
    createRoom(
      name: String!
      password: String!
      username: String!
    ): CreateRoomPayload!

    joinRoom(
      roomId: ID!
      password: String!
      username: String!
    ): JoinRoomPayload!

    startGame(roomId: ID!, targetScore: Int): GameSession!

    endGame(sessionId: ID!, winnerPlayerId: ID): GameSession!

    addWord(text: String!): Word!
    deleteWord(id: ID!): Boolean!

    adminLogin(password: String!): String!

    recordRoundResult(input: RoundResultInput!): RoundResultPayload!

    deleteRoom(roomId: ID!): Boolean!
  }
`;

const resolvers = {
  Query: {
    rooms: async () => {
      // 只返回未关闭的房间
      return await Room.find({ status: { $ne: "closed" } })
        .sort({ createdAt: -1 })
        .exec();
    },
    roomPlayers: async (_parent, { roomId }) => {
      return await RoomPlayer.find({ roomId })
        .sort({ totalWins: -1, createdAt: 1 })
        .exec();
    },
    words: async () => {
      return await Word.find({}).sort({ text: 1 }).exec();
    },
    gameSessions: async (_parent, { roomId }) => {
      return await GameSession.find({ roomId })
        .sort({ startedAt: -1 })
        .exec();
    },
    answerLogsByDate: async (_parent, { date }) => {
      // date: "YYYY-MM-DD"，按本地时间构造一天的范围
      const parts = date.split("-").map(Number);
      const year = parts[0];
      const month = parts[1];
      const day = parts[2];
      if (!year || !month || !day) {
        throw new Error("日期格式不正确，应为 YYYY-MM-DD");
      }
      const start = new Date(year, month - 1, day, 0, 0, 0, 0);
      const end = new Date(year, month - 1, day + 1, 0, 0, 0, 0);

      return await AnswerLog.find({
        createdAt: { $gte: start, $lt: end }
      })
        .sort({ createdAt: -1 })
        .exec();
    },
    answerLogsBySession: async (_parent, { sessionId }) => {
      return await AnswerLog.find({ sessionId })
        .sort({ roundIndex: 1, createdAt: 1 })
        .exec();
    }
  },

  Word: {
    avgAiScore: (word) => {
      if (!word.playCount) return 0;
      const total = word.totalAiScore || 0;
      return total / word.playCount;
    }
  },

  AnswerLog: {
    room: async (log) => {
      if (!log.roomId) return null;
      return await Room.findById(log.roomId).exec();
    }
  },

  Mutation: {
    // 创建房间 + 房主
    createRoom: async (_parent, { name, password, username }) => {
      const existing = await Room.findOne({ name }).exec();
      if (existing) {
        throw new Error("房间名已存在");
      }

      const hash = await bcrypt.hash(password, 10);
      const room = await Room.create({
        name,
        passwordHash: hash,
        ownerName: username,
        status: "waiting"
      });

      const player = await RoomPlayer.create({
        roomId: room.id,
        username,
        role: "owner",
        totalWins: 0
      });

      return { room, player };
    },

    // 加入房间
    joinRoom: async (_parent, { roomId, password, username }) => {
      const room = await Room.findById(roomId).exec();
      if (!room) {
        throw new Error("房间不存在");
      }

      const ok = await bcrypt.compare(password, room.passwordHash);
      if (!ok) {
        throw new Error("房间密码错误");
      }

      const player = await RoomPlayer.create({
        roomId,
        username,
        role: "player",
        totalWins: 0
      });

      return { room, player };
    },

    // 开始游戏：创建 GameSession
    startGame: async (_parent, { roomId, targetScore }) => {
      const session = await GameSession.create({
        roomId,
        targetScore: typeof targetScore === "number" ? targetScore : 5,
        startedAt: new Date(),
        winnerPlayerId: null
      });

      await Room.findByIdAndUpdate(roomId, { status: "playing" }).exec();

      return session;
    },

    // 结束游戏：设置胜者 + 结束时间 + 房间状态
    endGame: async (_parent, { sessionId, winnerPlayerId }) => {
      const session = await GameSession.findById(sessionId).exec();
      if (!session) {
        throw new Error("找不到对局");
      }

      session.winnerPlayerId = winnerPlayerId || null;
      session.endedAt = new Date();
      await session.save();

      if (winnerPlayerId) {
        const winner = await RoomPlayer.findById(winnerPlayerId).exec();
        if (winner) {
          winner.totalWins = (winner.totalWins || 0) + 1;
          await winner.save();
        }
      }

      await Room.findByIdAndUpdate(session.roomId, {
        status: "waiting"
      }).exec();

      return session;
    },

    addWord: async (_parent, { text }) => {
      const existing = await Word.findOne({ text }).exec();
      if (existing) {
        return existing;
      }
      const word = await Word.create({ text });
      return word;
    },

    deleteWord: async (_parent, { id }) => {
      const res = await Word.findByIdAndDelete(id).exec();
      return !!res;
    },

    adminLogin: async (_parent, { password }) => {
      const real = process.env.ADMIN_PASSWORD || "changeme";
      if (password !== real) {
        throw new Error("后台密码错误");
      }
      return "ok";
    },

    // 记录每一轮结果 + 更新词库统计
    recordRoundResult: async (_parent, { input }) => {
      const {
        roomId,
        sessionId,
        roundIndex,
        word,
        winnerPlayerId,
        winnerName,
        aiScore
      } = input;

      const hasWinner = !!winnerPlayerId;

      const log = await AnswerLog.create({
        roomId,
        sessionId: sessionId || null,
        roundIndex: typeof roundIndex === "number" ? roundIndex : null,
        word,
        hasWinner,
        winnerPlayerId: winnerPlayerId || null,
        winnerName: winnerName || null,
        aiScore: typeof aiScore === "number" ? aiScore : null
      });

      if (word) {
        const w = await Word.findOne({ text: word }).exec();
        if (w) {
          w.playCount = (w.playCount || 0) + 1;
          if (hasWinner) {
            w.correctCount = (w.correctCount || 0) + 1;
          }
          if (typeof aiScore === "number") {
            w.totalAiScore = (w.totalAiScore || 0) + aiScore;
          }
          await w.save();
        }
      }

      return { id: log.id };
    },

    // 解散房间：把 status 标记为 closed，rooms 查询不会再返回
    deleteRoom: async (_parent, { roomId }) => {
      const room = await Room.findById(roomId).exec();
      if (!room) return false;

      room.status = "closed";
      await room.save();

      // 如需清理玩家数据，可视需要开启
      // await RoomPlayer.deleteMany({ roomId }).exec();

      return true;
    }
  }
};

module.exports = { typeDefs, resolvers };
