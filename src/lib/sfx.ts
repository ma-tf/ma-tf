import { CDN_BASE } from "@lib/cdn";

type SfxToken = "hover" | "focus" | "click" | "press" | "leave";
export type SfxName =
  | "default"
  | "up"
  | "down"
  | "hover"
  | "pill"
  | "flight"
  | "fadeUp"
  | "resolve"
  | "typewriter"
  | "previewOpen"
  | "previewClose"
  | "flicker"
  | "click1"
  | "click2"
  | "click3"
  | "click4"
  | "clickAlt";

const SOUND_URLS: Record<SfxName, string> = {
  default: `${CDN_BASE}/misc/menu2.ogg`,
  up: `${CDN_BASE}/misc/menu3up.ogg`,
  down: `${CDN_BASE}/misc/menu3down.ogg`,
  hover: `${CDN_BASE}/misc/hover.ogg`,
  pill: `${CDN_BASE}/misc/pill.ogg`,
  flight: `${CDN_BASE}/misc/strange-bells.ogg`,
  fadeUp: `${CDN_BASE}/misc/fade-up.ogg`,
  // Crossed on purpose: resolve.ogg is encoded from typewrite.wav, typewrite.ogg from resolve.wav.
  resolve: `${CDN_BASE}/misc/resolve.ogg`,
  typewriter: `${CDN_BASE}/misc/typewrite.ogg`,
  previewOpen: `${CDN_BASE}/misc/placeholder-preview-open.ogg`,
  previewClose: `${CDN_BASE}/misc/placeholder-preview-close.ogg`,
  flicker: `${CDN_BASE}/misc/flicker-computachat-fade.ogg`,
  click1: `${CDN_BASE}/misc/click1.ogg`,
  click2: `${CDN_BASE}/misc/click2.ogg`,
  click3: `${CDN_BASE}/misc/click3.ogg`,
  click4: `${CDN_BASE}/misc/click4.ogg`,
  clickAlt: `${CDN_BASE}/misc/alt-click.ogg`,
};

const PRESSES: readonly SfxName[] = ["click1", "click2", "click3", "click4"];

const MIN_INTERVAL_MS = 80;
const SAMPLE_RATE = 16_000;
const RESOLVE_SAMPLE_RATE = 24_000;
const SAMPLE_RATES: Partial<Record<SfxName, number>> = {
  flight: 48_000,
  resolve: RESOLVE_SAMPLE_RATE,
  // 4% of this file's energy sits above 8 kHz, which 16 kHz would cut.
  flicker: 24_000,
};
export const SFX_VOLUME = 1;
// Each file has its gain baked in, so one volume serves every sound.
const VOLUME = 0.2 * SFX_VOLUME;
// Placeholders: wired up, but neither fetched nor played until real sounds replace them.
const SILENCED = new Set<SfxName>(["previewOpen", "previewClose"]);
const MUTED_KEY = "sfx-muted";
const FADE_S = 0.04;
const MAX_VOICES = 4;
// Each loop file is the loop then its release, so a stopped loop finishes its pass and plays
// on into the release: the release is part of the asset, not a fade.
const LOOP_END_S: Partial<Record<SfxName, number>> = {
  resolve: 6002 / RESOLVE_SAMPLE_RATE,
  typewriter: 4645 / SAMPLE_RATE,
};
const DETUNE_CENTS = 200;
type ReverbName = "plate" | "ps1Studio";
const REVERB_URLS: Record<ReverbName, string> = {
  plate: `${CDN_BASE}/misc/plate-reverb.ogg`,
  ps1Studio: `${CDN_BASE}/misc/ps1-studio-reverb.ogg`,
};
const REVERB_WET = 0.4;
const REVERB_OF: Partial<Record<SfxName, ReverbName>> = {
  flight: "plate",
  click1: "plate",
  click2: "plate",
  click3: "plate",
  click4: "plate",
  clickAlt: "ps1Studio",
};
const DETUNED = new Set<SfxName>(["fadeUp", "resolve", "typewriter", "flicker"]);

let context: AudioContext | null = null;
const lastPlayed = new Map<SfxName, number>();
const startedRoots = new WeakSet<EventTarget>();
const hovered = new WeakSet<Element>();
const focused = new WeakSet<Element>();
const buffers = new Map<SfxName, AudioBuffer>();
let lastHover: { host: Element; x: number; y: number } | null = null;
let pendingReverbs: Map<ReverbName, Promise<ArrayBuffer | null>> | null = null;
let reverbsFetched = false;
const reverbs = new Map<ReverbName, AudioNode>();

type Voice = { source: AudioBufferSourceNode; gain: GainNode; loop: boolean; name: SfxName };

const voices: Voice[] = [];
const loops = new Set<() => void>();
const clips = new Set<HTMLAudioElement>();

export function isSfxMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_KEY) === "true";
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  try {
    if (muted) window.localStorage.setItem(MUTED_KEY, "true");
    else window.localStorage.removeItem(MUTED_KEY);
  } catch {
    return;
  }
  if (!muted) return;
  for (const silence of Array.from(loops)) silence();
  for (const audio of Array.from(clips)) audio.pause();
  clips.clear();
}

async function addReverb(
  audio: AudioContext,
  name: ReverbName,
  bytes: Promise<ArrayBuffer | null>,
): Promise<void> {
  try {
    const data = await bytes;
    if (!data) return;
    const convolver = audio.createConvolver();
    convolver.buffer = await audio.decodeAudioData(data);
    const wet = audio.createGain();
    wet.gain.value = REVERB_WET;
    convolver.connect(wet);
    wet.connect(audio.destination);
    reverbs.set(name, convolver);
  } catch {
    return;
  }
}

function addPendingReverbs(audio: AudioContext) {
  const pending = pendingReverbs;
  pendingReverbs = null;
  for (const [name, bytes] of pending ?? []) void addReverb(audio, name, bytes);
}

function wakeContext(): AudioContext | null {
  if (typeof globalThis.AudioContext !== "function") return null;
  // Hence a direct landing on `/` has a silent title sweep unless the visitor acts first.
  if (navigator.userActivation?.hasBeenActive === false) return null;
  if (isSfxMuted()) return null;

  try {
    context ??= new AudioContext();
    addPendingReverbs(context);
    if (context.state !== "running") void context.resume().catch(() => {});
    return context;
  } catch {
    return null;
  }
}

export function wakeSfx() {
  wakeContext();
}

function fadeOut(voice: Voice, audio: AudioContext) {
  const at = audio.currentTime;
  voice.gain.gain.cancelScheduledValues(at);
  voice.gain.gain.setValueAtTime(voice.gain.gain.value, at);
  voice.gain.gain.linearRampToValueAtTime(0, at + FADE_S);
  voice.source.stop(at + FADE_S);
}

function startVoice(
  audio: AudioContext,
  buffer: AudioBuffer,
  name: SfxName,
  loopEnd?: number,
  onEnded?: () => void,
  cents = 0,
): Voice {
  if (voices.length >= MAX_VOICES) {
    const index = voices.findIndex((voice) => !voice.loop);
    const [oldest] = voices.splice(index === -1 ? 0 : index, 1);
    if (oldest) fadeOut(oldest, audio);
  }

  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.detune.value = cents;
  if (DETUNED.has(name)) source.detune.value += (Math.random() * 2 - 1) * DETUNE_CENTS;
  if (loopEnd !== undefined) {
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = loopEnd;
  }
  const gain = audio.createGain();
  gain.gain.value = VOLUME;
  source.connect(gain);
  gain.connect(audio.destination);
  const reverbName = REVERB_OF[name];
  const reverb = reverbName && reverbs.get(reverbName);
  if (reverb) gain.connect(reverb);
  const press = PRESSES.includes(name);
  for (const earlier of voices.filter((playing) => press && PRESSES.includes(playing.name))) {
    voices.splice(voices.indexOf(earlier), 1);
    fadeOut(earlier, audio);
  }
  const voice = { source, gain, loop: loopEnd !== undefined, name };
  voices.push(voice);
  source.onended = () => {
    const index = voices.indexOf(voice);
    if (index !== -1) voices.splice(index, 1);
    onEnded?.();
  };
  source.start();
  return voice;
}

type PlayOptions = { maxMs?: number | undefined; fadeMs?: number; cents?: number };

export function playSfx(name: SfxName = "default", { maxMs, fadeMs, cents }: PlayOptions = {}) {
  if (SILENCED.has(name)) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? Number.NEGATIVE_INFINITY) < MIN_INTERVAL_MS) return;

  const audio = wakeContext();
  const buffer = buffers.get(name);
  if (audio?.state !== "running" || !buffer) return;

  try {
    const { source, gain } = startVoice(audio, buffer, name, undefined, undefined, cents);
    if (maxMs !== undefined && maxMs / 1000 < buffer.duration) {
      const fade = Math.min(Math.max((fadeMs ?? 0) / 1000, FADE_S), maxMs / 1000);
      const end = audio.currentTime + Math.max(maxMs / 1000, FADE_S);
      gain.gain.setValueAtTime(VOLUME, end - Math.max(fade, FADE_S));
      gain.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
    }
    lastPlayed.set(name, now);
  } catch {
    return;
  }
}

type LoopName = Extract<SfxName, "resolve" | "typewriter">;
type Loop = { stop: () => void; playing: () => boolean };

const holds = new Map<LoopName, { active: number; sound: Loop | undefined }>();

export function loopMs(name: LoopName): number {
  return (LOOP_END_S[name] ?? 0) * 1000;
}

export function holdLoop(name: LoopName): () => void {
  const hold = holds.get(name) ?? { active: 0, sound: undefined };
  holds.set(name, hold);
  hold.active += 1;
  let held = true;
  const release = () => {
    if (!held) return;
    held = false;
    hold.active -= 1;
    if (hold.active > 0) return;
    hold.sound?.stop();
    hold.sound = undefined;
  };
  if (hold.sound?.playing()) return release;
  hold.sound?.stop();
  hold.sound = undefined;

  const audio = wakeContext();
  const buffer = buffers.get(name);
  if (!audio || !buffer) return release;

  let voice: Voice | undefined;
  let stopped = false;
  const silence = () => {
    loops.delete(silence);
    if (!voice) return;
    const index = voices.indexOf(voice);
    if (index !== -1) voices.splice(index, 1);
    try {
      fadeOut(voice, audio);
    } catch {
      return;
    }
  };
  const begin = () => {
    if (stopped || !loops.has(silence)) return;
    try {
      if (audio.state === "running") {
        voice = startVoice(audio, buffer, name, LOOP_END_S[name] ?? buffer.duration, () =>
          loops.delete(silence),
        );
      }
    } catch {
      voice = undefined;
    }
    if (!voice) loops.delete(silence);
  };

  loops.add(silence);
  if (audio.state === "running") begin();
  else void audio.resume().then(begin, () => loops.delete(silence));

  hold.sound = {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (!voice) {
        loops.delete(silence);
        return;
      }
      voice.loop = false;
      voice.source.loop = false;
    },
    playing: () => !stopped && loops.has(silence),
  };
  return release;
}

export type SfxClip = {
  play: (rate?: number) => void;
  stop: () => void;
  duration: () => Promise<number | undefined>;
};

export function sfxClip(src: string | undefined, { preservesPitch = true } = {}): SfxClip {
  const audio = new Audio(src);
  audio.volume = SFX_VOLUME;
  audio.preload = "auto";
  audio.preservesPitch = preservesPitch;
  const forget = () => clips.delete(audio);
  let duration: Promise<number | undefined> | undefined;
  audio.addEventListener("ended", forget);
  audio.addEventListener("pause", forget);

  return {
    play: (rate = 1) => {
      if (isSfxMuted()) return;
      audio.currentTime = 0;
      audio.playbackRate = rate;
      clips.add(audio);
      void audio.play().catch(forget);
    },
    stop: () => {
      audio.pause();
      forget();
    },
    duration: () => {
      duration ??= new Promise((resolve) => {
        const known = () =>
          Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : undefined;
        if (known() !== undefined || audio.error) {
          resolve(known());
          return;
        }
        const settled = new AbortController();
        const settle = () => {
          settled.abort();
          resolve(known());
        };
        audio.addEventListener("loadedmetadata", settle, { signal: settled.signal });
        audio.addEventListener("error", settle, { signal: settled.signal });
      });
      return duration;
    },
  };
}

function sfxHost(target: EventTarget | null, token: SfxToken): Element | null {
  return target instanceof Element ? target.closest(`[data-sfx~="${token}"]`) : null;
}

function enteredHost(event: PointerEvent | FocusEvent, token: SfxToken): Element | null {
  const host = sfxHost(event.target, token);
  if (!host) return null;
  if (event.relatedTarget instanceof Node && host.contains(event.relatedTarget)) return null;
  return host;
}

const HOST_SOUNDS: ReadonlySet<string> = new Set<SfxName>(["up", "down", "hover", "pill"]);

function soundOf(host: Element, direction: "enter" | "leave"): SfxName {
  const name = host.getAttribute(`data-sfx-${direction}`);
  return name !== null && HOST_SOUNDS.has(name) ? (name as SfxName) : "default";
}

function leftHost(event: PointerEvent | FocusEvent): Element | null {
  const host = sfxHost(event.target, "leave");
  if (!host) return null;
  if (event.relatedTarget instanceof Node && host.contains(event.relatedTarget)) return null;
  return host;
}

function maxDuration(host: Element): number | undefined {
  const max = Number.parseFloat(host.getAttribute("data-sfx-max") ?? "");
  return Number.isFinite(max) && max > 0 ? max : undefined;
}

function playEntering(host: Element) {
  const name = soundOf(host, "enter");
  const max = maxDuration(host);
  let delay = 0;
  // `html[data-switching]` sets --open-delay around a home title opening; waiting for it lands
  // the sound with the delayed open transition.
  if (host.hasAttribute("data-sfx-settle")) {
    const value = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue("--open-delay")
      .trim();
    const amount = Number.parseFloat(value);
    if (Number.isFinite(amount)) {
      delay = value.endsWith("ms") ? amount : value.endsWith("s") ? amount * 1000 : 0;
    }
  }
  if (delay <= 0) {
    playSfx(name, { maxMs: max });
    return;
  }
  window.setTimeout(() => {
    if (hovered.has(host) || focused.has(host)) playSfx(name, { maxMs: max });
  }, delay);
}

function onPointerOver(event: Event) {
  const pointer = event as PointerEvent;
  if (pointer.pointerType === "touch") return;
  const host = enteredHost(pointer, "hover");
  if (!host) return;
  hovered.add(host);
  const { clientX: x, clientY: y } = pointer;
  // Browsers re-fire hover after a view transition without the pointer moving.
  const stationary = lastHover?.host === host && lastHover.x === x && lastHover.y === y;
  lastHover = { host, x, y };
  if (!stationary) playEntering(host);
}

function onPointerOut(event: Event) {
  const pointer = event as PointerEvent;
  if (pointer.pointerType === "touch") return;
  const host = leftHost(pointer);
  if (!host || !hovered.delete(host)) return;
  playSfx(soundOf(host, "leave"), { maxMs: maxDuration(host) });
}

function onFocusIn(event: Event) {
  if (!(event.target instanceof Element) || !event.target.matches(":focus-visible")) return;
  const host = enteredHost(event as FocusEvent, "focus");
  if (!host) return;
  focused.add(host);
  playEntering(host);
}

function onFocusOut(event: Event) {
  const host = leftHost(event as FocusEvent);
  if (!host || !focused.delete(host)) return;
  playSfx(soundOf(host, "leave"), { maxMs: maxDuration(host) });
}

function onClick(event: Event) {
  if (sfxHost(event.target, "press")) {
    playSfx(PRESSES[Math.floor(Math.random() * PRESSES.length)] ?? "click1");
  } else if (sfxHost(event.target, "click")) playSfx("clickAlt");
}

export function startSfx(root: Document | HTMLElement = document) {
  if (startedRoots.has(root)) return;
  startedRoots.add(root);
  if (typeof window.OfflineAudioContext === "function") {
    if (!reverbsFetched) {
      reverbsFetched = true;
      pendingReverbs = new Map(
        (Object.entries(REVERB_URLS) as [ReverbName, string][]).map(([name, url]) => [
          name,
          fetch(url)
            .then((response) => (response.ok ? response.arrayBuffer() : null))
            .catch(() => null),
        ]),
      );
    }
    for (const name of Object.keys(SOUND_URLS) as SfxName[]) {
      if (SILENCED.has(name)) continue;
      void fetch(SOUND_URLS[name])
        .then(async (response) => {
          if (!response.ok) return;
          const sampleRate = SAMPLE_RATES[name] ?? SAMPLE_RATE;
          const decoder = new window.OfflineAudioContext(1, 1, sampleRate);
          buffers.set(name, await decoder.decodeAudioData(await response.arrayBuffer()));
        })
        .catch(() => {});
    }
  }

  root.addEventListener("pointerover", onPointerOver, true);
  root.addEventListener("pointerout", onPointerOut, true);
  root.addEventListener("focusin", onFocusIn, true);
  root.addEventListener("focusout", onFocusOut, true);
  root.addEventListener("click", onClick, true);
}
