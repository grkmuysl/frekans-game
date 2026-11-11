import http from "http";
import express from "express";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { monitor } from "@colyseus/monitor";
import { FrekansRoom } from "./rooms/FrekansRoom";

const port = Number(process.env.PORT) || 2567;

const app = express();
app.use(express.json());

// Basit saglik kontrolu
app.get("/", (_req, res) => {
  res.send("FREKANS sunucusu calisiyor ✔");
});

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

// Oyun odasi tipi
gameServer.define("frekans", FrekansRoom);

// Gelistirme paneli: http://localhost:2567/colyseus
app.use("/colyseus", monitor());

gameServer.listen(port);
console.log(`FREKANS sunucusu dinliyor → ws://localhost:${port}`);
