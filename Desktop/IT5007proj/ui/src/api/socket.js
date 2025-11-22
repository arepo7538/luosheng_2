import { io } from "socket.io-client";

// 注意：第三方库 socket.io-client
export const socket = io("http://localhost:4000", {
  autoConnect: false
});
