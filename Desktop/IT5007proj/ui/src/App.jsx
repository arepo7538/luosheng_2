import React, { useState } from "react";
import { ApolloProvider } from "@apollo/client";
import { client } from "./api/graphqlClient.js";
import { LoginPage } from "./pages/LoginPage.jsx";
import { GameRoomPage } from "./pages/GameRoomPage.jsx";
import { AdminPage } from "./pages/AdminPage.jsx";
import { gql, useMutation } from "@apollo/client";

const ADMIN_LOGIN = gql`
  mutation AdminLogin($password: String!) {
    adminLogin(password: $password)
  }
`;

function AppInner() {
  const [view, setView] = useState("login"); // login | game | admin
  const [room, setRoom] = useState(null);
  const [player, setPlayer] = useState(null);
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [adminLogin] = useMutation(ADMIN_LOGIN);
  const [adminError, setAdminError] = useState("");

  const handleEnterRoom = (room, player) => {
    setRoom(room);
    setPlayer(player);
    setView("game");
  };

  const handleEnterAdmin = async (password) => {
    setAdminError("");
    try {
      const res = await adminLogin({ variables: { password } });
      if (res.data.adminLogin) {
        setAdminAuthed(true);
        setView("admin");
      } else {
        setAdminError("后台密码错误");
      }
    } catch (e) {
      setAdminError(e.message);
    }
  };

  const handleBackToLogin = () => {
    setView("login");
  };

  return (
    <>
      {view === "login" && (
        <>
          <LoginPage
            onEnterRoom={handleEnterRoom}
            onEnterAdmin={handleEnterAdmin}
          />
          {adminError && (
            <div
              style={{
                position: "fixed",
                right: 16,
                bottom: 40,
                fontSize: 12,
                color: "#ff8080"
              }}
            >
              {adminError}
            </div>
          )}
        </>
      )}
      {view === "game" && room && player && (
        <GameRoomPage
          room={room}
          player={player}
          onExit={handleBackToLogin}
        />
      )}
      {view === "admin" && adminAuthed && (
        <AdminPage onBack={handleBackToLogin} />
      )}
    </>
  );
}

export default function App() {
  return (
    <ApolloProvider client={client}>
      <AppInner />
    </ApolloProvider>
  );
}
