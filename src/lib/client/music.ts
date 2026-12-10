const SAMPLE_RATE = 48_000;
const PAUSED_KEY = "audio-paused";
const START_EVENT = "music:start";

let primed: AudioContext | null = null;

export function readMusicSetting(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeMusicSetting(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    return;
  }
}

export function readMusicPaused(): boolean {
  return readMusicSetting(PAUSED_KEY) === "true";
}

export function writeMusicPaused(paused: boolean): void {
  writeMusicSetting(PAUSED_KEY, paused ? "true" : null);
}

function createMusicContext(): AudioContext | null {
  if (typeof window.AudioContext !== "function") return null;
  try {
    return new window.AudioContext({ sampleRate: SAMPLE_RATE });
  } catch {
    try {
      return new window.AudioContext();
    } catch {
      return null;
    }
  }
}

function releasePrimed(): void {
  window.removeEventListener("pagehide", releasePrimed);
  const context = primed;
  primed = null;
  void context?.close().catch(() => {});
}

export function takeMusicContext(): AudioContext | null {
  const context = primed;
  primed = null;
  window.removeEventListener("pagehide", releasePrimed);
  return context ?? createMusicContext();
}

export function onMusicStart(handler: () => void): () => void {
  const claim = (event: Event) => {
    event.preventDefault();
    handler();
  };
  window.addEventListener(START_EVENT, claim);
  return () => window.removeEventListener(START_EVENT, claim);
}

export function startMusic(): void {
  if (readMusicPaused()) return;
  const claimed = !window.dispatchEvent(new Event(START_EVENT, { cancelable: true }));
  if (claimed || primed) return;
  primed = createMusicContext();
  if (!primed) return;
  window.addEventListener("pagehide", releasePrimed);
  void primed.resume().catch(() => {});
}
