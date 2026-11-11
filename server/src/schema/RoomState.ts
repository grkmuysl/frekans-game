import { Schema, MapSchema, type } from "@colyseus/schema";

/**
 * Bir oyuncu (kumanda cihazi). Host (Ana Ekran) bir oyuncu DEGILDIR;
 * ayri olarak takip edilir.
 */
export class Player extends Schema {
  @type("string") id = "";
  @type("string") name = "";
  @type("boolean") connected = true;
  // "idle" | "clue" (ipucu veren) | "captain" (kaptan)
  @type("string") role = "idle";
  // Oyuncunun anlik ibre konumu (0-100)
  @type("number") needle = 50;
  // "" (co-op) | "A" | "B"  (2 takim modu)
  @type("string") team = "";
}

/**
 * Odanin paylasilan (tum istemcilere senkron) durumu.
 * DIKKAT: Gizli hedef (secretTarget) burada TUTULMAZ; sadece sunucu
 * bellekte tutar ve yalnizca ipucu verene gonderir.
 */
export class RoomState extends Schema {
  @type("string") phase = "LOBBY";
  @type("string") hostId = "";

  // "coop" | "teams"
  @type("string") mode = "coop";

  @type("number") roundNumber = 0;
  @type("number") totalRounds = 6;

  // 2 takim modu
  @type("string") activeTeam = ""; // "" | "A" | "B"
  @type("number") teamAScore = 0;
  @type("number") teamBScore = 0;
  @type("string") opponentGuess = ""; // "" | "left" | "right"
  @type("boolean") opponentCorrect = false;

  // Kadranin iki ucundaki zit kavramlar
  @type("string") leftLabel = "";
  @type("string") rightLabel = "";

  @type("string") clueText = "";
  @type("string") clueGiverId = "";
  @type("string") captainId = "";

  // Kilitlenmeden once -1
  @type("number") lockedNeedle = -1;
  // REVEAL fazina kadar -1 (gizli!)
  @type("number") revealTarget = -1;

  @type("number") lastRoundScore = 0;
  @type("number") totalScore = 0;

  @type({ map: Player }) players = new MapSchema<Player>();
}
