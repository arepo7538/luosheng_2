const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

// 统一使用一个 mongoUrl，兼容本地 + Docker
const mongoUrl =
  process.env.MONGO_URL || // Docker：由 docker-compose 注入，例如 mongodb://mongo:27017/it5007
  process.env.MONGODB_URI || // 本地：你可以在 .env 里自定义
  "mongodb://127.0.0.1:27017/it5007"; // 本地默认

async function connectDB() {
  await mongoose.connect(mongoUrl, {
    dbName: process.env.MONGO_DB_NAME || "it5007",
    useNewUrlParser: true,
    useUnifiedTopology: true
  });
  console.log("✅ MongoDB 已连接:", mongoUrl);
}

module.exports = { connectDB };
