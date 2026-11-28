import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PlayerEngine, type Snapshot } from "../player/engine";
import { loadSettings } from "../settings";

export function App() {
  const engine = useMemo(() => new PlayerEngine(loadSettings()), []);
  const snap = useSyncExternalStore(
    (fn) => engine.subscribe(fn),
    () => engine.snap,
  );
  const [diag, setDiag] = useState(false);

  const inPlayer = snap.phase === "playing" || snap.phase === "rotate";

  return (
    <div className={`app ${inPlayer ? "is-player" : ""}`} data-phase={snap.phase}>
      {snap.phase === "explain" && <Explain onContinue={() => engine.acceptExplanation()} />}

      {(snap.phase === "idle" || snap.phase === "stopped" || snap.phase === "error" || snap.phase === "starting") && (
        <Home snap={snap} onStart={() => engine.start()} />
      )}

      {inPlayer && (
        <div className="player">
          {snap.phase === "playing" && snap.ad && <AdView key={snap.playKey} snap={snap} />}
          {snap.phase === "rotate" && (
            <div className="rotate" data-testid="rotate-prompt">
              <div className="rotate-icon" aria-hidden>⟳</div>
              <p>Rotate your device to landscape</p>
              <p className="muted">Ads only play in landscape.</p>
            </div>
          )}
          <div className="controls">
            <button className="chip" onClick={() => setDiag((d) => !d)} data-testid="toggle-diagnostics">
              {diag ? "Hide info" : "Info"}
            </button>
            <button className="chip stop" onClick={() => void engine.stop()} data-testid="stop">
              Stop
            </button>
          </div>
        </div>
      )}

      {(diag || !inPlayer) && snap.phase !== "explain" && <Diagnostics snap={snap} compact={!inPlayer} />}
    </div>
  );
}

function Home({ snap, onStart }: { snap: Snapshot; onStart: () => void }) {
  const starting = snap.phase === "starting";
  return (
    <main className="home">
      <div className="home-card">
        <p className="eyebrow">Test build · Day 1</p>
        <h1>Turn this screen into an ad screen</h1>
        <p className="lead">Keep the device in landscape with the screen facing people. Tap Start; tap Stop when you are done.</p>
        {snap.message && (
          <p className={`notice ${snap.phase === "error" ? "is-error" : ""}`} data-testid="message">
            {snap.message}
          </p>
        )}
        <button className="primary" onClick={onStart} disabled={starting} data-testid="start">
          {starting ? "Starting…" : "Start"}
        </button>
        <p className="muted small" data-testid="plays-saved-home">
          Plays saved on this device: {snap.playsSaved}
        </p>
      </div>
    </main>
  );
}

function Explain({ onContinue }: { onContinue: () => void }) {
  return (
    <main className="home">
      <div className="home-card" data-testid="explain">
        <p className="eyebrow">Before you start</p>
        <h1>Two permissions</h1>
        <ul className="perm-list">
          <li>
            <strong>Front camera</strong> — counts how many people are in front of the screen, on this device only.
            No photos or video are ever recorded or sent.
          </li>
          <li>
            <strong>Location</strong> — matches ads to the area you are in.
          </li>
        </ul>
        <p className="muted small">Only display ads where you are allowed to, and keep the device placed safely.</p>
        <button className="primary" onClick={onContinue} data-testid="explain-continue">
          Continue
        </button>
      </div>
    </main>
  );
}

function AdView({ snap }: { snap: Snapshot }) {
  const ad = snap.ad!;
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    // Muted inline autoplay; a clip shorter than the slot holds its last frame (never looped into an extra play).
    void videoRef.current?.play().catch(() => undefined);
  }, []);
  return (
    <div className="ad" data-testid="ad" data-ad-id={ad.id}>
      {ad.type === "image" ? (
        <img src={ad.objectUrl} alt="" draggable={false} />
      ) : (
        <video ref={videoRef} src={ad.objectUrl} muted playsInline autoPlay loop={false} />
      )}
    </div>
  );
}

function Diagnostics({ snap, compact }: { snap: Snapshot; compact: boolean }) {
  const loc = snap.location;
  const rows: [string, string, string][] = [
    ["phase", "Status", snap.phase],
    ["ad", "Current ad", snap.ad ? `${snap.ad.id} (${snap.ad.type})` : "—"],
    ["slot", "Slot timer", snap.phase === "playing" ? `${(snap.slotElapsedMs / 1000).toFixed(1)} s` : "—"],
    ["orientation", "Orientation", snap.orientation],
    ["wakelock", "Screen kept awake", snap.wakeLockHeld ? "yes" : "no"],
    ["camera", "Camera", snap.camera],
    ["camera-released", "Camera released", snap.cameraReleased ? "yes" : "no"],
    ["fresh", "Fresh frames (this play)", `${Math.round(snap.freshRatio * 100)}%`],
    ["location", "Location", loc ? `±${Math.round(loc.accuracy_m)} m · ${Math.round(loc.age_ms / 1000)} s old · ${loc.source}` : "—"],
    ["location-watching", "Location on", snap.locationWatching ? "yes" : "no"],
    ["online", "Connection", snap.online ? "online" : "offline"],
    ["plays", "Plays saved", String(snap.playsSaved)],
    ["ads", "Ads ready", snap.adsRejected.length ? `${snap.adsReady} (rejected: ${snap.adsRejected.join(", ")})` : String(snap.adsReady)],
  ];
  return (
    <aside className={`diagnostics ${compact ? "compact" : ""}`} data-testid="diagnostics">
      <dl>
        {rows.map(([id, label, value]) => (
          <div key={id} className="row">
            <dt>{label}</dt>
            <dd data-testid={`diag-${id}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {!compact && snap.lastRecord && (
        <details>
          <summary>Last record</summary>
          <pre data-testid="diag-last-record">{JSON.stringify(snap.lastRecord, null, 2)}</pre>
        </details>
      )}
    </aside>
  );
}
