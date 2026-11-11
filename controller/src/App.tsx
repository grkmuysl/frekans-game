/**
 * FREKANS — Web Kumanda (Controller)
 * Oyuncu tarayicidan oda koduyla girer; role gore oyun ekrani gosterilir.
 */
import { useEffect, useRef, useState } from 'react';
import { Client, Room } from 'colyseus.js';
import { SERVER_URL } from './config';

type Screen = 'join' | 'connecting' | 'game';

type PlayerView = { id: string; name: string; role: string; needle: number };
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

export default function App() {
  const [screen, setScreen] = useState<Screen>('join');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const [game, setGame] = useState<GameView | null>(null);
  const [myId, setMyId] = useState('');
  const [secret, setSecret] = useState<number | null>(null);
  const [myNeedle, setMyNeedle] = useState(50);
  const [clueDraft, setClueDraft] = useState('');

  const roomRef = useRef<Room | null>(null);
  const lastSent = useRef(0);

  async function join() {
    const c = code.trim().toUpperCase();
    const n = name.trim();
    if (c.length < 4) return setError('Oda kodu 4 karakter olmalı');
    if (!n) return setError('Bir isim gir');
    setError('');
    setScreen('connecting');
    try {
      const client = new Client(SERVER_URL);
      const room = await client.joinById(c, { name: n });
      roomRef.current = room;
      setMyId(room.sessionId);

      const sync = () => {
        const s: any = room.state;
        const players: PlayerView[] = [];
        s.players.forEach((p: any) =>
          players.push({ id: p.id, name: p.name, role: p.role, needle: p.needle }),
        );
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

      room.onMessage('secretTarget', (m: any) => setSecret(m.value));
      room.onError((_c, msg) => {
        setError(msg ?? 'Bağlantı hatası');
        setScreen('join');
      });
      room.onLeave(() => {
        roomRef.current = null;
        setScreen('join');
      });

      setScreen('game');
    } catch (e: any) {
      setError(joinErrorMessage(e));
      setScreen('join');
    }
  }

  // Yeni tur: yerel durumu sifirla, ipucu verensem gizli hedefi iste
  const round = game?.roundNumber ?? 0;
  const phase = game?.phase ?? '';
  const amClueGiver = !!game && game.clueGiverId === myId;
  useEffect(() => {
    setMyNeedle(50);
    setClueDraft('');
    if (!amClueGiver) setSecret(null);
    if (amClueGiver && (phase === 'CLUE' || phase === 'DISCUSSION')) {
      roomRef.current?.send('requestSecret');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  function onNeedle(v: number) {
    setMyNeedle(v);
    const now = Date.now();
    if (now - lastSent.current > 60) {
      lastSent.current = now;
      roomRef.current?.send('moveNeedle', { value: v });
    }
  }
  function onNeedleCommit(v: number) {
    roomRef.current?.send('moveNeedle', { value: v });
  }

  function submitClue() {
    const clue = clueDraft.trim();
    if (!clue) return;
    roomRef.current?.send('submitClue', { clue });
  }
  function lock() {
    roomRef.current?.send('lockNeedle', { value: myNeedle });
  }
  function leave() {
    roomRef.current?.leave();
    roomRef.current = null;
    setScreen('join');
  }

  // ---------- Render ----------
  if (screen === 'join') {
    return (
      <Shell subtitle="Kumanda">
        <div className="card">
          <label className="label">ODA KODU</label>
          <input
            className="code-input"
            value={code}
            onChange={e =>
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))
            }
            placeholder="----"
            autoCapitalize="characters"
            autoCorrect="off"
            maxLength={4}
          />
          <label className="label">ADIN</label>
          <input
            className="text-input"
            value={name}
            onChange={e => setName(e.target.value.slice(0, 20))}
            placeholder="Takma adın"
            onKeyDown={e => e.key === 'Enter' && join()}
          />
          {error ? <p className="error">{error}</p> : null}
          <button className="btn" onClick={join}>
            Katıl
          </button>
        </div>
      </Shell>
    );
  }

  if (screen === 'connecting' || !game) {
    return (
      <Shell subtitle="Kumanda">
        <div className="card center">
          <div className="spinner" />
          <p className="muted">Bağlanılıyor…</p>
        </div>
      </Shell>
    );
  }

  const amCaptain = game.captainId === myId;
  const me = game.players.find(p => p.id === myId);

  // LOBBY: oyunun baslamasini bekle
  if (game.phase === 'LOBBY') {
    return (
      <Shell subtitle="Kumanda">
        <div className="card center">
          <div className="dot-online" />
          <p className="connected">Bağlandın!</p>
          <p className="muted">
            Oda <b>{code || '—'}</b> · <b>{name}</b>
          </p>
          <p className="muted small">
            {game.players.length} oyuncu hazır. Ana ekrandan oyun başlatılınca
            kumandan aktif olacak.
          </p>
          <button className="btn ghost" onClick={leave}>
            Odadan çık
          </button>
        </div>
      </Shell>
    );
  }

  if (game.phase === 'GAME_END') {
    return (
      <Shell subtitle="Oyun Bitti">
        <div className="card center">
          <p className="muted small">Toplam skor</p>
          <p className="final">{game.totalScore}</p>
          <button className="btn ghost" onClick={leave}>
            Odadan çık
          </button>
        </div>
      </Shell>
    );
  }

  // Oyun ici (CLUE / DISCUSSION / REVEAL)
  return (
    <Shell subtitle={`Tur ${game.roundNumber}/${game.totalRounds}`}>
      <div className="card">
        <RoleBadge amClueGiver={amClueGiver} amCaptain={amCaptain} />

        {/* CLUE fazi */}
        {game.phase === 'CLUE' &&
          (amClueGiver ? (
            <>
              <p className="muted small">
                Gizli hedefi <b>sadece sen</b> görüyorsun. Takımını oraya
                yönlendirecek bir ipucu yaz.
              </p>
              <Dial
                left={game.leftLabel}
                right={game.rightLabel}
                secret={secret}
              />
              <input
                className="text-input"
                value={clueDraft}
                onChange={e => setClueDraft(e.target.value.slice(0, 60))}
                placeholder="Tek kelime / kısa ipucu"
                onKeyDown={e => e.key === 'Enter' && submitClue()}
              />
              <button className="btn" onClick={submitClue}>
                İpucunu Gönder
              </button>
            </>
          ) : (
            <div className="center" style={{ padding: '20px 0' }}>
              <div className="spinner" />
              <p className="muted">İpucu veren düşünüyor…</p>
              <Dial left={game.leftLabel} right={game.rightLabel} secret={null} />
            </div>
          ))}

        {/* DISCUSSION fazi */}
        {game.phase === 'DISCUSSION' &&
          (amClueGiver ? (
            <div className="center" style={{ padding: '24px 0' }}>
              <p className="silence">🤫</p>
              <p className="connected">Sessiz kal!</p>
              <p className="muted small">
                İpucunu verdin. Sonuç açıklanana kadar konuşamaz, yönlendiremezsin.
              </p>
            </div>
          ) : (
            <>
              <p className="clue-line">
                İpucu: <b>“{game.clueText}”</b>
              </p>
              <Dial
                left={game.leftLabel}
                right={game.rightLabel}
                myNeedle={myNeedle}
              />
              <input
                className="range"
                type="range"
                min={0}
                max={100}
                value={myNeedle}
                onChange={e => onNeedle(Number(e.target.value))}
                onMouseUp={e => onNeedleCommit(Number((e.target as HTMLInputElement).value))}
                onTouchEnd={e =>
                  onNeedleCommit(Number((e.target as HTMLInputElement).value))
                }
              />
              {amCaptain ? (
                <button className="btn" onClick={lock}>
                  Kararı Onayla (kilitle)
                </button>
              ) : (
                <p className="muted small center">
                  İbreni ayarla · Kaptan kilitleyecek
                </p>
              )}
            </>
          ))}

        {/* REVEAL fazi */}
        {game.phase === 'REVEAL' && (
          <div className="center" style={{ paddingTop: 8 }}>
            <Dial
              left={game.leftLabel}
              right={game.rightLabel}
              secret={game.revealTarget}
              locked={game.lockedNeedle}
            />
            <p className="reveal-score">+{game.lastRoundScore} puan</p>
            <p className="muted small">Toplam: {game.totalScore}</p>
            <p className="muted small">Ana ekrandan sonraki tura geçilecek…</p>
          </div>
        )}
      </div>
      {me ? null : null}
    </Shell>
  );
}

// ---------- Alt bilesenler ----------

function Shell({
  subtitle,
  children,
}: {
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="app">
      <header className="header">
        <h1 className="title">FREKANS</h1>
        <p className="subtitle">{subtitle}</p>
      </header>
      {children}
    </div>
  );
}

function RoleBadge({
  amClueGiver,
  amCaptain,
}: {
  amClueGiver: boolean;
  amCaptain: boolean;
}) {
  if (amClueGiver)
    return <div className="role role-clue">🔮 İpucu Veren</div>;
  if (amCaptain) return <div className="role role-captain">⚓ Kaptan</div>;
  return <div className="role role-idle">Takım Üyesi</div>;
}

function Dial({
  left,
  right,
  secret,
  myNeedle,
  locked,
}: {
  left: string;
  right: string;
  secret?: number | null;
  myNeedle?: number;
  locked?: number;
}) {
  const clamp = (v: number) => Math.max(0, Math.min(100, v));
  return (
    <div className="dial">
      <div className="dial-labels">
        <span>{left}</span>
        <span>{right}</span>
      </div>
      <div className="dial-track">
        {typeof secret === 'number' && secret >= 0 && (
          <>
            <span
              className="band band12"
              style={bandStyle(secret, 12)}
            />
            <span className="band band8" style={bandStyle(secret, 8)} />
            <span className="band band4" style={bandStyle(secret, 4)} />
            <span className="target-line" style={{ left: `${clamp(secret)}%` }} />
          </>
        )}
        {typeof myNeedle === 'number' && (
          <span className="my-needle" style={{ left: `${clamp(myNeedle)}%` }} />
        )}
        {typeof locked === 'number' && locked >= 0 && (
          <span className="locked-needle" style={{ left: `${clamp(locked)}%` }} />
        )}
      </div>
    </div>
  );
}

function bandStyle(center: number, half: number) {
  const left = Math.max(0, center - half);
  const right = Math.min(100, center + half);
  return { left: `${left}%`, width: `${right - left}%` };
}

function joinErrorMessage(e: any): string {
  const msg = e?.message ?? '';
  if (/not found|no rooms|not_found/i.test(msg))
    return 'Oda bulunamadı. Kodu kontrol et.';
  if (/locked/i.test(msg)) return 'Bu oda dolu ya da kilitli.';
  return msg || 'Bağlanılamadı. Sunucu çalışıyor mu?';
}
