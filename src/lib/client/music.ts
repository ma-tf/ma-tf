const SAMPLE_RATE = 48_000;

export const MUSIC_PAUSED_KEY = "audio-paused";
export const MUSIC_START_EVENT = "music:start";

let primed: AudioContext | null = null;

export function readMusicPaused(): boolean {
  try {
    return window.localStorage.getItem(MUSIC_PAUSED_KEY) === "true";
  } catch {
    return false;
  }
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

export function takeMusicContext(): AudioContext | null {
  const context = primed;
  primed = null;
  return context ?? createMusicContext();
}

export function startMusic(): void {
  if (readMusicPaused()) return;
  const handled = !window.dispatchEvent(new Event(MUSIC_START_EVENT, { cancelable: true }));
  if (handled || primed) return;
  primed = createMusicContext();
  void primed?.resume().catch(() => {});
}
