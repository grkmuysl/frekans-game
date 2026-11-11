import { Room, Client, matchMaker } from "colyseus";
import { RoomState, Player } from "../schema/RoomState";
import { randomCard, Card } from "../cards";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;

/**
 * Fazlar:
 *   co-op : LOBBY → CLUE → DISCUSSION → REVEAL → (sonraki tur | GAME_END)
 *   2 takim: LOBBY → CLUE → DISCUSSION → OPPONENT → REVEAL → (sonraki tur | GAME_END)
 */
function scoreForDistance(d: number): number {
  if (d <= 4) return 4;
  if (d <= 8) return 3;
  if (d <= 12) return 2;
  return 0;
}

function clampNeedle(v: any): number {
  const n = Math.round(Number(v));
  if (isNaN(n)) return 50;
  return Math.max(0, Math.min(100, n));
}

export class FrekansRoom extends Room<RoomState> {
  maxClients = 16;

  private secretTarget = -1;
  private currentCard?: Card;
  // Takim modu rol rotasyonu icin tur sayaclari
  private turnA = 0;
  private turnB = 0;

  async onCreate() {
    this.roomId = await this.generateRoomCode();
    this.setState(new RoomState());
    this.setMetadata({ code: this.roomId });

    this.onMessage("setName", (client, msg: { name?: string }) => {
      const p = this.state.players.get(client.sessionId);
      if (p && msg?.name) p.name = this.cleanName(msg.name);
    });

    // Host mod secer (LOBBY'de): "coop" | "teams"
    this.onMessage("setMode", (client, msg: { mode?: string }) => {
      if (client.sessionId !== this.state.hostId) return;
      if (this.state.phase !== "LOBBY") return;
      const m = msg?.mode === "teams" ? "teams" : "coop";
      this.state.mode = m;
      if (m === "teams") this.assignTeams();
      else this.clearTeams();
    });

    this.onMessage("startGame", (client, msg: { totalRounds?: number }) => {
      if (client.sessionId !== this.state.hostId) return;
      if (this.state.phase !== "LOBBY" && this.state.phase !== "GAME_END") return;

      if (this.state.mode === "teams") {
        const a = this.teamPlayers("A").length;
        const b = this.teamPlayers("B").length;
        if (a < 2 || b < 2) {
          client.send("notice", { msg: "Her takimda en az 2 oyuncu olmali." });
          return;
        }
      } else if (this.state.players.size < 1) {
        return;
      }

      if (msg?.totalRounds) {
        this.state.totalRounds = Math.max(1, Math.min(20, Math.round(msg.totalRounds)));
      }
      this.state.totalScore = 0;
      this.state.teamAScore = 0;
      this.state.teamBScore = 0;
      this.turnA = 0;
      this.turnB = 0;
      this.state.roundNumber = 1;
      this.state.activeTeam = this.state.mode === "teams" ? "A" : "";
      this.setupRound();
    });

    this.onMessage("submitClue", (client, msg: { clue?: string }) => {
      if (this.state.phase !== "CLUE") return;
      if (client.sessionId !== this.state.clueGiverId) return;
      const clue = (msg?.clue ?? "").toString().trim().slice(0, 60);
      if (!clue) return;
      this.state.clueText = clue;
      this.state.phase = "DISCUSSION";
    });

    this.onMessage("moveNeedle", (client, msg: { value?: number }) => {
      if (this.state.phase !== "DISCUSSION") return;
      if (client.sessionId === this.state.clueGiverId) return;
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      // Takim modunda sadece aktif takim ibre cekebilir
      if (this.state.mode === "teams" && p.team !== this.state.activeTeam) return;
      p.needle = clampNeedle(msg?.value);
    });

    this.onMessage("lockNeedle", (client, msg: { value?: number }) => {
      if (this.state.phase !== "DISCUSSION") return;
      if (client.sessionId !== this.state.captainId) return;
      const v = clampNeedle(msg?.value);
      this.state.lockedNeedle = v;

      if (this.state.mode === "teams") {
        // Karsi takim tahminine gec
        this.state.phase = "OPPONENT";
        console.log(`[${this.roomId}] kilit=${v} → karsi takim tahmini bekleniyor`);
      } else {
        this.revealCoop(v);
      }
    });

    // Takim modu: pasif takim SOL/SAG tahmini yapar
    this.onMessage("opponentGuess", (client, msg: { side?: string }) => {
      if (this.state.mode !== "teams" || this.state.phase !== "OPPONENT") return;
      if (this.state.opponentGuess) return; // ilk tahmin gecerli
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      const passive = this.state.activeTeam === "A" ? "B" : "A";
      if (p.team !== passive) return;
      const side = msg?.side === "left" ? "left" : msg?.side === "right" ? "right" : "";
      if (!side) return;
      this.state.opponentGuess = side;
      this.revealTeams();
    });

    this.onMessage("nextRound", (client) => {
      if (client.sessionId !== this.state.hostId) return;
      if (this.state.phase !== "REVEAL") return;
      if (this.state.roundNumber < this.state.totalRounds) {
        this.state.roundNumber++;
        if (this.state.mode === "teams") {
          this.state.activeTeam = this.state.activeTeam === "A" ? "B" : "A";
        }
        this.setupRound();
      } else {
        this.state.phase = "GAME_END";
      }
    });

    this.onMessage("playAgain", (client) => {
      if (client.sessionId !== this.state.hostId) return;
      this.resetToLobby();
    });

    this.onMessage("requestSecret", (client) => {
      if (
        client.sessionId === this.state.clueGiverId &&
        (this.state.phase === "CLUE" || this.state.phase === "DISCUSSION")
      ) {
        client.send("secretTarget", { value: this.secretTarget });
      }
    });

    console.log(`[FrekansRoom] olusturuldu — kod: ${this.roomId}`);
  }

  onJoin(client: Client, options: any) {
    if (options?.host) {
      this.state.hostId = client.sessionId;
      console.log(`[${this.roomId}] Host baglandi (${client.sessionId})`);
      return;
    }
    const p = new Player();
    p.id = client.sessionId;
    p.name = this.cleanName(options?.name) || "Oyuncu";
    // Takim modundaysa kucuk takima ekle (denge)
    if (this.state.mode === "teams") {
      p.team =
        this.teamPlayers("A").length <= this.teamPlayers("B").length ? "A" : "B";
    }
    this.state.players.set(client.sessionId, p);
    console.log(
      `[${this.roomId}] ${p.name} katildi (${p.team || "-"}) — toplam ${this.state.players.size}`
    );
  }

  async onLeave(client: Client, consented: boolean) {
    if (client.sessionId === this.state.hostId) {
      console.log(`[${this.roomId}] Host ayrildi`);
      return;
    }
    const p = this.state.players.get(client.sessionId);
    if (p) p.connected = false;
    try {
      await this.allowReconnection(client, 30);
      if (p) p.connected = true;
      if (
        client.sessionId === this.state.clueGiverId &&
        (this.state.phase === "CLUE" || this.state.phase === "DISCUSSION")
      ) {
        client.send("secretTarget", { value: this.secretTarget });
      }
    } catch {
      this.state.players.delete(client.sessionId);
      console.log(`[${this.roomId}] oyuncu cikti — toplam ${this.state.players.size}`);
    }
  }

  onDispose() {
    console.log(`[${this.roomId}] oda kapandi`);
  }

  // --- Tur kurulumu ---
  private setupRound() {
    if (this.state.mode === "teams") this.setupTeamRound();
    else this.setupCoopRound();
  }

  private setupCoopRound() {
    const ids = Array.from(this.state.players.keys());
    const n = ids.length;
    if (n === 0) return;
    const idx = (this.state.roundNumber - 1) % n;
    const clueGiverId = ids[idx];
    const captainId = n > 1 ? ids[(idx + 1) % n] : ids[idx];
    this.beginRound(clueGiverId, captainId, ids);
  }

  private setupTeamRound() {
    const ids = this.teamPlayers(this.state.activeTeam);
    const n = ids.length;
    if (n === 0) return;
    const turn = this.state.activeTeam === "A" ? this.turnA++ : this.turnB++;
    const clueGiverId = ids[turn % n];
    const captainId = n > 1 ? ids[(turn + 1) % n] : ids[turn % n];
    this.beginRound(clueGiverId, captainId, ids);
  }

  // Ortak tur baslatma
  private beginRound(clueGiverId: string, captainId: string, activeIds: string[]) {
    this.currentCard = randomCard(this.currentCard);
    this.secretTarget = Math.floor(Math.random() * 101);

    this.state.leftLabel = this.currentCard.left;
    this.state.rightLabel = this.currentCard.right;
    this.state.clueGiverId = clueGiverId;
    this.state.captainId = captainId;
    this.state.clueText = "";
    this.state.lockedNeedle = -1;
    this.state.revealTarget = -1;
    this.state.lastRoundScore = 0;
    this.state.opponentGuess = "";
    this.state.opponentCorrect = false;

    const activeSet = new Set(activeIds);
    this.state.players.forEach((p) => {
      p.needle = 50;
      if (p.id === clueGiverId) p.role = "clue";
      else if (p.id === captainId) p.role = "captain";
      else p.role = "idle";
      // Takim modunda pasif takim rol almaz (idle)
      if (this.state.mode === "teams" && !activeSet.has(p.id)) p.role = "idle";
    });

    this.state.phase = "CLUE";

    const clueClient = this.clients.find((c) => c.sessionId === clueGiverId);
    clueClient?.send("secretTarget", { value: this.secretTarget });

    console.log(
      `[${this.roomId}] Tur ${this.state.roundNumber}${
        this.state.mode === "teams" ? ` (Takim ${this.state.activeTeam})` : ""
      } — ${this.currentCard.left}/${this.currentCard.right}`
    );
  }

  private revealCoop(locked: number) {
    this.state.revealTarget = this.secretTarget;
    const d = Math.abs(this.secretTarget - locked);
    this.state.lastRoundScore = scoreForDistance(d);
    this.state.totalScore += this.state.lastRoundScore;
    this.state.phase = "REVEAL";
    console.log(`[${this.roomId}] kilit=${locked} hedef=${this.secretTarget} puan=${this.state.lastRoundScore}`);
  }

  private revealTeams() {
    const locked = this.state.lockedNeedle;
    this.state.revealTarget = this.secretTarget;
    const d = Math.abs(this.secretTarget - locked);
    const activePoints = scoreForDistance(d);
    this.state.lastRoundScore = activePoints;

    // Aktif takim mesafe puani
    if (this.state.activeTeam === "A") this.state.teamAScore += activePoints;
    else this.state.teamBScore += activePoints;

    // Pasif takim tahmini: hedef kilidin hangi tarafinda?
    const actualSide =
      this.secretTarget > locked ? "right" : this.secretTarget < locked ? "left" : "none";
    const correct = this.state.opponentGuess === actualSide;
    this.state.opponentCorrect = correct;
    if (correct) {
      const passive = this.state.activeTeam === "A" ? "B" : "A";
      if (passive === "A") this.state.teamAScore += 1;
      else this.state.teamBScore += 1;
    }

    this.state.phase = "REVEAL";
    console.log(
      `[${this.roomId}] kilit=${locked} hedef=${this.secretTarget} aktif(${this.state.activeTeam})+${activePoints} | tahmin=${this.state.opponentGuess} (${actualSide}) ${correct ? "DOGRU +1" : "yanlis"}`
    );
  }

  private resetToLobby() {
    this.state.phase = "LOBBY";
    this.state.roundNumber = 0;
    this.state.totalScore = 0;
    this.state.teamAScore = 0;
    this.state.teamBScore = 0;
    this.state.activeTeam = "";
    this.state.clueText = "";
    this.state.leftLabel = "";
    this.state.rightLabel = "";
    this.state.clueGiverId = "";
    this.state.captainId = "";
    this.state.lockedNeedle = -1;
    this.state.revealTarget = -1;
    this.state.lastRoundScore = 0;
    this.state.opponentGuess = "";
    this.state.opponentCorrect = false;
    this.secretTarget = -1;
    this.turnA = 0;
    this.turnB = 0;
    this.state.players.forEach((p) => {
      p.needle = 50;
      p.role = "idle";
    });
  }

  // --- Takim yardimcilari ---
  private teamPlayers(team: string): string[] {
    const ids: string[] = [];
    this.state.players.forEach((p, id) => {
      if (p.team === team) ids.push(id);
    });
    return ids;
  }

  private assignTeams() {
    let i = 0;
    this.state.players.forEach((p) => {
      p.team = i % 2 === 0 ? "A" : "B";
      i++;
    });
  }

  private clearTeams() {
    this.state.players.forEach((p) => {
      p.team = "";
    });
  }

  private cleanName(name?: string): string {
    return (name ?? "").trim().slice(0, 20);
  }

  private async generateRoomCode(): Promise<string> {
    let code = "";
    do {
      code = Array.from({ length: CODE_LENGTH }, () =>
        CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
      ).join("");
    } while ((await matchMaker.query({ roomId: code })).length > 0);
    return code;
  }
}
