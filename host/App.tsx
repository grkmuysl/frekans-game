/**
 * FREKANS — Host (Ana Ekran)
 * Odayi olusturur, oda kodunu gosterir ve oyunu (kadran + fazlar) yonetir.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Line, Circle, G } from 'react-native-svg';
import { Client, Room } from 'colyseus.js';
import { SERVER, JOIN_URL } from './src/config';

type ConnState = 'connecting' | 'connected' | 'error';

type PlayerView = {
  id: string;
  name: string;
  connected: boolean;
  needle: number;
  role: string;
};

type GameView = {
  phase: string;
  roundNumber: number;
  totalRounds: number;
  leftLabel: string;
  rightLabel: string;
  clueText: string;
  clueGiverId: string;
  captainId: string;
  lockedNeedle: number;
  revealTarget: number;
  lastRoundScore: number;
  totalScore: number;
  players: PlayerView[];
};

const EMPTY_GAME: GameView = {
  phase: 'LOBBY',
  roundNumber: 0,
  totalRounds: 6,
  leftLabel: '',
  rightLabel: '',
  clueText: '',
  clueGiverId: '',
  captainId: '',
  lockedNeedle: -1,
  revealTarget: -1,
  lastRoundScore: 0,
  totalScore: 0,
  players: [],
};

function App(): React.JSX.Element {
  const [conn, setConn] = useState<ConnState>('connecting');
  const [code, setCode] = useState<string>('----');
  const [game, setGame] = useState<GameView>(EMPTY_GAME);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [attempt, setAttempt] = useState(0);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    let cancelled = false;
    const client = new Client(SERVER);

    async function connect() {
      setConn('connecting');
      setErrorMsg('');
      try {
        const room = await client.create('frekans', { host: true });
        if (cancelled) {
          room.leave();
          return;
        }
        roomRef.current = room;
        setCode(room.roomId);
        setConn('connected');

        const sync = () => {
          const s: any = room.state;
          const players: PlayerView[] = [];
          s.players.forEach((p: any) => {
            players.push({
              id: p.id,
              name: p.name,
              connected: p.connected,
              needle: p.needle,
              role: p.role,
            });
          });
          setGame({
            phase: s.phase,
            roundNumber: s.roundNumber,
            totalRounds: s.totalRounds,
            leftLabel: s.leftLabel,
            rightLabel: s.rightLabel,
            clueText: s.clueText,
            clueGiverId: s.clueGiverId,
            captainId: s.captainId,
            lockedNeedle: s.lockedNeedle,
            revealTarget: s.revealTarget,
            lastRoundScore: s.lastRoundScore,
            totalScore: s.totalScore,
            players,
          });
        };
        room.onStateChange(sync);
        sync();

        room.onError((c, message) => {
          setConn('error');
          setErrorMsg(message ?? `Hata kodu ${c}`);
        });
        room.onLeave(() => {
          if (!cancelled) setConn('error');
        });
      } catch (e: any) {
        if (!cancelled) {
          setConn('error');
          setErrorMsg(e?.message ?? 'Sunucuya baglanilamadi');
        }
      }
    }

    connect();
    return () => {
      cancelled = true;
      roomRef.current?.leave();
      roomRef.current = null;
    };
  }, [attempt]);

  const send = (type: string, payload?: any) => roomRef.current?.send(type, payload);

  const inGame =
    game.phase === 'CLUE' ||
    game.phase === 'DISCUSSION' ||
    game.phase === 'REVEAL';

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      <SafeAreaView style={styles.screen}>
        {conn !== 'connected' ? (
          <ConnectingView
            conn={conn}
            errorMsg={errorMsg}
            onRetry={() => setAttempt(a => a + 1)}
          />
        ) : game.phase === 'LOBBY' ? (
          <LobbyView code={code} game={game} onStart={() => send('startGame')} />
        ) : inGame ? (
          <GameScreen game={game} onNext={() => send('nextRound')} />
        ) : (
          <GameEndView game={game} onPlayAgain={() => send('playAgain')} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// ---------- Baglanti / Lobi ----------

function ConnectingView({
  conn,
  errorMsg,
  onRetry,
}: {
  conn: ConnState;
  errorMsg: string;
  onRetry: () => void;
}) {
  return (
    <View style={styles.centerFill}>
      <Text style={styles.title}>FREKANS</Text>
      {conn === 'connecting' ? (
        <>
          <ActivityIndicator color={COLORS.accent} style={{ marginTop: 24 }} />
          <Text style={styles.muted}>Sunucuya baglaniliyor…</Text>
        </>
      ) : (
        <>
          <Text style={[styles.muted, { marginTop: 24, color: COLORS.red }]}>
            Baglanti yok{errorMsg ? ` (${errorMsg})` : ''}
          </Text>
          <TouchableOpacity style={styles.btn} onPress={onRetry}>
            <Text style={styles.btnText}>Yeniden dene</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

function LobbyView({
  code,
  game,
  onStart,
}: {
  code: string;
  game: GameView;
  onStart: () => void;
}) {
  return (
    <View style={styles.flex}>
      <View style={styles.header}>
        <Text style={styles.title}>FREKANS</Text>
        <Text style={styles.subtitle}>Zihin Okuyucu</Text>
      </View>
      <View style={styles.codeCard}>
        <Text style={styles.codeLabel}>ODA KODU</Text>
        <Text style={styles.codeValue}>{code}</Text>
        <Text style={styles.joinHint}>
          Katilmak icin tarayicidan{' '}
          <Text style={styles.joinUrl}>{JOIN_URL}</Text> adresine gir
        </Text>
      </View>

      <View style={styles.playersBox}>
        <Text style={styles.playersTitle}>Oyuncular ({game.players.length})</Text>
        {game.players.length === 0 ? (
          <Text style={styles.emptyText}>Henuz kimse katilmadi…</Text>
        ) : (
          <View style={styles.chips}>
            {game.players.map(p => (
              <View
                key={p.id}
                style={[styles.chip, !p.connected && styles.chipOffline]}>
                <Text style={styles.chipText}>{p.name || 'Oyuncu'}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <TouchableOpacity
        style={[styles.btnPrimary, game.players.length === 0 && styles.btnDisabled]}
        disabled={game.players.length === 0}
        onPress={onStart}>
        <Text style={styles.btnPrimaryText}>Oyunu Başlat</Text>
      </TouchableOpacity>
    </View>
  );
}

// ---------- Oyun ekrani ----------

function GameScreen({
  game,
  onNext,
}: {
  game: GameView;
  onNext: () => void;
}) {
  const clueGiver = game.players.find(p => p.id === game.clueGiverId);
  const captain = game.players.find(p => p.id === game.captainId);

  return (
    <View style={styles.flex}>
      <View style={styles.gameHeader}>
        <Text style={styles.roundText}>
          Tur {game.roundNumber}/{game.totalRounds}
        </Text>
        <Text style={styles.scoreText}>Skor: {game.totalScore}</Text>
      </View>

      {/* İpucu alani */}
      <View style={styles.cluePanel}>
        {game.phase === 'CLUE' ? (
          <Text style={styles.clueWaiting}>
            <Text style={styles.bold}>{clueGiver?.name ?? 'İpucu veren'}</Text>{' '}
            gizli hedefi görüyor ve ipucu yazıyor…
          </Text>
        ) : (
          <>
            <Text style={styles.clueLabel}>İPUCU</Text>
            <Text style={styles.clueValue}>“{game.clueText}”</Text>
            <Text style={styles.clueBy}>— {clueGiver?.name ?? 'İpucu veren'}</Text>
          </>
        )}
      </View>

      {/* Kadran */}
      <ArcDial game={game} />

      {/* Alt bilgi / aksiyon */}
      {game.phase === 'DISCUSSION' && (
        <Text style={styles.hintText}>
          Takım ibreyi çekiştiriyor · Kaptan{' '}
          <Text style={styles.bold}>{captain?.name ?? '—'}</Text> kilitleyecek
        </Text>
      )}
      {game.phase === 'REVEAL' && (
        <View style={styles.revealBox}>
          <Text style={styles.revealScore}>+{game.lastRoundScore} puan!</Text>
          <TouchableOpacity style={styles.btnPrimary} onPress={onNext}>
            <Text style={styles.btnPrimaryText}>
              {game.roundNumber < game.totalRounds ? 'Sonraki Tur' : 'Sonuçlar'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// ---------- Kadran (yarim daire / arc) ----------

const DIAL_W = 320;
const CX = 160;
const CY = 150;
const R = 135; // bandin orta yaricapi
const BAND_W = 30; // band kalinligi

const clampV = (v: number) => Math.max(0, Math.min(100, v));
// value (0-100) → aci: 0 → sol (180°), 100 → sag (0°)
const angleRad = (v: number) => Math.PI * (1 - clampV(v) / 100);
const pointOnArc = (v: number, r: number) => {
  const a = angleRad(v);
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) };
};
// v1(sol) → v2(sag), ust yaridan (sweep 1 = saat yonu = ust yarim daire)
const arcPath = (v1: number, v2: number, r: number) => {
  const p1 = pointOnArc(v1, r);
  const p2 = pointOnArc(v2, r);
  return `M ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y}`;
};

function ArcDial({ game }: { game: GameView }) {
  const reveal = game.phase === 'REVEAL' && game.revealTarget >= 0;
  const discussion = game.phase === 'DISCUSSION';
  const guessers = game.players.filter(p => p.role !== 'clue');

  const [progress, setProgress] = useState(reveal ? 1 : 0);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (game.phase === 'REVEAL') {
      anim.setValue(0);
      const id = anim.addListener(({ value }) => setProgress(value));
      Animated.timing(anim, {
        toValue: 1,
        duration: 750,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      return () => anim.removeListener(id);
    }
    setProgress(0);
    return undefined;
  }, [game.phase, game.roundNumber, anim]);

  // Kilitli ibre REVEAL'de merkezden (50) kilit degerine suzulur
  const needleVal =
    game.lockedNeedle >= 0 ? 50 + (game.lockedNeedle - 50) * progress : -1;

  const targetTick = () => {
    const inner = pointOnArc(game.revealTarget, R - BAND_W / 2);
    const outer = pointOnArc(game.revealTarget, R + BAND_W / 2);
    return { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y };
  };

  return (
    <View style={styles.dialWrap}>
      <Svg width="100%" height={210} viewBox={`0 0 ${DIAL_W} 164`}>
        {/* Track */}
        <Path
          d={arcPath(0, 100, R)}
          stroke="#39426B"
          strokeWidth={BAND_W}
          fill="none"
          strokeLinecap="round"
        />

        {/* REVEAL: hedef bantlari (±12 / ±8 / ±4) */}
        {reveal && (
          <G opacity={progress}>
            <Path
              d={arcPath(clampV(game.revealTarget - 12), clampV(game.revealTarget + 12), R)}
              stroke={COLORS.band12}
              strokeWidth={BAND_W}
              fill="none"
            />
            <Path
              d={arcPath(clampV(game.revealTarget - 8), clampV(game.revealTarget + 8), R)}
              stroke={COLORS.band8}
              strokeWidth={BAND_W}
              fill="none"
            />
            <Path
              d={arcPath(clampV(game.revealTarget - 4), clampV(game.revealTarget + 4), R)}
              stroke={COLORS.band4}
              strokeWidth={BAND_W}
              fill="none"
            />
            <Line
              {...targetTick()}
              stroke={COLORS.green}
              strokeWidth={3}
              strokeLinecap="round"
            />
          </G>
        )}

        {/* DISCUSSION: oyuncularin canli ibreleri */}
        {discussion &&
          guessers.map(p => {
            const t = pointOnArc(p.needle, R - 6);
            return (
              <Line
                key={p.id}
                x1={CX}
                y1={CY}
                x2={t.x}
                y2={t.y}
                stroke={COLORS.amber}
                strokeWidth={3}
                strokeLinecap="round"
                opacity={0.85}
              />
            );
          })}

        {/* Kilitli ibre */}
        {needleVal >= 0 &&
          (() => {
            const t = pointOnArc(needleVal, R - 2);
            return (
              <Line
                x1={CX}
                y1={CY}
                x2={t.x}
                y2={t.y}
                stroke={COLORS.text}
                strokeWidth={5}
                strokeLinecap="round"
              />
            );
          })()}

        {/* Merkez gobek */}
        <Circle cx={CX} cy={CY} r={9} fill={COLORS.text} />
      </Svg>

      <View style={styles.dialLabels}>
        <Text style={styles.dialLabelLeft}>{game.leftLabel}</Text>
        <Text style={styles.dialLabelRight}>{game.rightLabel}</Text>
      </View>
    </View>
  );
}

// ---------- Oyun sonu ----------

function GameEndView({
  game,
  onPlayAgain,
}: {
  game: GameView;
  onPlayAgain: () => void;
}) {
  const max = game.totalRounds * 4;
  return (
    <View style={styles.centerFill}>
      <Text style={styles.subtitle}>OYUN BİTTİ</Text>
      <Text style={styles.finalScore}>{game.totalScore}</Text>
      <Text style={styles.muted}>{max} üzerinden</Text>
      <TouchableOpacity
        style={[styles.btnPrimary, { marginTop: 32 }]}
        onPress={onPlayAgain}>
        <Text style={styles.btnPrimaryText}>Tekrar Oyna</Text>
      </TouchableOpacity>
    </View>
  );
}

// ---------- Stiller ----------

const COLORS = {
  bg: '#0B1020',
  card: '#151B33',
  accent: '#5EC2FF',
  text: '#F2F5FF',
  muted: '#8B93B0',
  chip: '#222A4A',
  track: '#1E2542',
  green: '#3DD68C',
  red: '#FF6B6B',
  amber: '#FFC24B',
  band12: 'rgba(94,194,255,0.18)',
  band8: 'rgba(94,194,255,0.35)',
  band4: 'rgba(61,214,140,0.8)',
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg, paddingHorizontal: 24 },
  flex: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: { alignItems: 'center', marginTop: 24, marginBottom: 12 },
  title: {
    color: COLORS.text,
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: 6,
  },
  subtitle: {
    color: COLORS.accent,
    fontSize: 16,
    letterSpacing: 3,
    marginTop: 2,
  },
  muted: { color: COLORS.muted, fontSize: 15, marginTop: 8 },
  bold: { fontWeight: '800', color: COLORS.text },

  codeCard: {
    backgroundColor: COLORS.card,
    borderRadius: 24,
    paddingVertical: 24,
    alignItems: 'center',
    marginTop: 8,
  },
  codeLabel: { color: COLORS.muted, fontSize: 14, letterSpacing: 4 },
  codeValue: {
    color: COLORS.text,
    fontSize: 64,
    fontWeight: '900',
    letterSpacing: 10,
    marginVertical: 4,
  },
  joinHint: {
    color: COLORS.muted,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
  },
  joinUrl: { color: COLORS.accent, fontWeight: '700' },

  playersBox: { marginTop: 24, flex: 1 },
  playersTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  emptyText: { color: COLORS.muted, fontSize: 15, fontStyle: 'italic' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    backgroundColor: COLORS.chip,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
  },
  chipOffline: { opacity: 0.4 },
  chipText: { color: COLORS.text, fontSize: 15, fontWeight: '600' },

  // Oyun ekrani
  gameHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
  },
  roundText: { color: COLORS.muted, fontSize: 16, fontWeight: '700' },
  scoreText: { color: COLORS.accent, fontSize: 18, fontWeight: '800' },

  cluePanel: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 20,
    marginTop: 20,
    alignItems: 'center',
    minHeight: 120,
    justifyContent: 'center',
  },
  clueWaiting: {
    color: COLORS.muted,
    fontSize: 17,
    textAlign: 'center',
    lineHeight: 24,
  },
  clueLabel: { color: COLORS.muted, fontSize: 13, letterSpacing: 3 },
  clueValue: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: '800',
    marginTop: 6,
    textAlign: 'center',
  },
  clueBy: { color: COLORS.muted, fontSize: 14, marginTop: 6 },

  hintText: {
    color: COLORS.muted,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 24,
  },

  revealBox: { alignItems: 'center', marginTop: 24 },
  revealScore: {
    color: COLORS.green,
    fontSize: 32,
    fontWeight: '900',
    marginBottom: 16,
  },

  // Kadran
  dialWrap: { marginTop: 40 },
  dialLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  dialLabelLeft: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    maxWidth: '45%',
  },
  dialLabelRight: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'right',
    maxWidth: '45%',
  },
  track: {
    height: 28,
    backgroundColor: COLORS.track,
    borderRadius: 14,
    position: 'relative',
  },
  targetLine: {
    position: 'absolute',
    top: -6,
    bottom: -6,
    width: 3,
    marginLeft: -1.5,
    backgroundColor: COLORS.green,
    borderRadius: 2,
  },
  playerNeedle: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: 4,
    marginLeft: -2,
    backgroundColor: COLORS.amber,
    borderRadius: 2,
    opacity: 0.9,
  },
  lockedNeedle: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    width: 5,
    marginLeft: -2.5,
    backgroundColor: COLORS.text,
    borderRadius: 3,
  },
  needleLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
    justifyContent: 'center',
  },
  legendItem: { color: COLORS.amber, fontSize: 13, fontWeight: '600' },

  finalScore: {
    color: COLORS.text,
    fontSize: 96,
    fontWeight: '900',
    marginTop: 8,
  },

  // Butonlar
  btn: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: COLORS.card,
    borderRadius: 14,
  },
  btnText: { color: COLORS.accent, fontWeight: '700', fontSize: 15 },
  btnPrimary: {
    backgroundColor: COLORS.accent,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 16,
  },
  btnDisabled: { opacity: 0.35 },
  btnPrimaryText: { color: '#06213A', fontWeight: '800', fontSize: 18 },
});

export default App;
