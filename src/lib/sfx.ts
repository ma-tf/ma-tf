import { CDN_BASE } from "@lib/cdn";

type SfxToken = "hover" | "focus" | "click" | "leave";
type SfxName = "default" | "up" | "down" | "hover" | "flight";

const SOUND_URLS: Record<SfxName, string> = {
  default: "/menu2.ogg",
  up: `${CDN_BASE}/misc/menu3up.ogg`,
  down: `${CDN_BASE}/misc/menu3down.ogg`,
  hover: `${CDN_BASE}/misc/hover.ogg`,
  flight: `${CDN_BASE}/misc/flight.ogg`,
};

const MIN_INTERVAL_MS = 80;
const SAMPLE_RATE = 16_000;
const FLIGHT_SAMPLE_RATE = 48_000;
const VOLUME = 0.2;
const MUTED_KEY = "sfx-muted";
const FADE_S = 0.04;
const MAX_VOICES = 4;

let context: AudioContext | null = null;
const lastPlayed = new Map<SfxName, number>();
const startedRoots = new WeakSet<EventTarget>();
const hovered = new WeakSet<Element>();
const focused = new WeakSet<Element>();
const buffers = new Map<SfxName, AudioBuffer>();
let lastHover: { host: Element; x: number; y: number } | null = null;

async function loadSound(name: SfxName) {
  if (typeof window.OfflineAudioContext !== "function") return;

  try {
    const response = await fetch(SOUND_URLS[name]);
    if (!response.ok) return;
    const sampleRate = name === "flight" ? FLIGHT_SAMPLE_RATE : SAMPLE_RATE;
    const decoder = new window.OfflineAudioContext(1, 1, sampleRate);
    buffers.set(name, await decoder.decodeAudioData(await response.arrayBuffer()));
  } catch {
    return;
  }
}

type Voice = { source: AudioBufferSourceNode; gain: GainNode };

const voices: Voice[] = [];

function fadeOut(current: Voice, audio: AudioContext) {
  const at = audio.currentTime;
  current.gain.gain.cancelScheduledValues(at);
  current.gain.gain.setValueAtTime(current.gain.gain.value, at);
  current.gain.gain.linearRampToValueAtTime(0, at + FADE_S);
  current.source.stop(at + FADE_S);
}

function play(audio: AudioContext, sound: AudioBuffer, maxMs?: number) {
  if (voices.length >= MAX_VOICES) {
    const oldest = voices.shift();
    if (oldest) fadeOut(oldest, audio);
  }

  const source = audio.createBufferSource();
  source.buffer = sound;
  const gain = audio.createGain();
  gain.gain.value = VOLUME;
  source.connect(gain);
  gain.connect(audio.destination);
  const next = { source, gain };
  voices.push(next);
  source.onended = () => {
    const index = voices.indexOf(next);
    if (index !== -1) voices.splice(index, 1);
  };
  source.start();
  if (maxMs === undefined || maxMs / 1000 >= sound.duration) return;
  const end = audio.currentTime + Math.max(maxMs / 1000, FADE_S);
  gain.gain.setValueAtTime(VOLUME, end - FADE_S);
  gain.gain.linearRampToValueAtTime(0, end);
  source.stop(end);
}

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
}

function wakeContext(): AudioContext | null {
  if (typeof window === "undefined" || typeof window.AudioContext !== "function") return null;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  if (isSfxMuted()) return null;

  try {
    context ??= new window.AudioContext();
    if (context.state !== "running") void context.resume().catch(() => {});
    return context;
  } catch {
    return null;
  }
}

export function wakeSfx() {
  wakeContext();
}

export function playSfx(name: SfxName = "default", maxMs?: number) {
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? Number.NEGATIVE_INFINITY) < MIN_INTERVAL_MS) return;

  const audio = wakeContext();
  const buffer = buffers.get(name);
  if (audio?.state !== "running" || !buffer) return;

  try {
    play(audio, buffer, maxMs);
    lastPlayed.set(name, now);
  } catch {
    return;
  }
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

function soundOf(host: Element, direction: "enter" | "leave"): SfxName {
  const name = host.getAttribute(`data-sfx-${direction}`);
  return name === "up" || name === "down" || name === "hover" ? name : "default";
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

function cssTimeMs(raw: string): number {
  const value = raw.trim();
  const amount = Number.parseFloat(value);
  if (!Number.isFinite(amount)) return 0;
  return value.endsWith("ms") ? amount : value.endsWith("s") ? amount * 1000 : 0;
}

function enterDelay(host: Element): number {
  if (!host.hasAttribute("data-sfx-settle")) return 0;
  return cssTimeMs(
    window.getComputedStyle(document.documentElement).getPropertyValue("--open-delay"),
  );
}

function playEntering(host: Element) {
  const name = soundOf(host, "enter");
  const max = maxDuration(host);
  const delay = enterDelay(host);
  if (delay <= 0) {
    playSfx(name, max);
    return;
  }
  window.setTimeout(() => {
    if (hovered.has(host) || focused.has(host)) playSfx(name, max);
  }, delay);
}

function onPointerOver(event: Event) {
  const pointer = event as PointerEvent;
  if (pointer.pointerType === "touch") return;
  const host = enteredHost(pointer, "hover");
  if (!host) return;
  hovered.add(host);
  const { clientX: x, clientY: y } = pointer;
  const stationary = lastHover?.host === host && lastHover.x === x && lastHover.y === y;
  lastHover = { host, x, y };
  if (!stationary) playEntering(host);
}

function onPointerOut(event: Event) {
  const pointer = event as PointerEvent;
  if (pointer.pointerType === "touch") return;
  const host = leftHost(pointer);
  if (!host || !hovered.delete(host)) return;
  playSfx(soundOf(host, "leave"), maxDuration(host));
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
  playSfx(soundOf(host, "leave"), maxDuration(host));
}

function onClick(event: Event) {
  if (sfxHost(event.target, "click")) playSfx();
}

export function startSfx(root: Document | HTMLElement = document) {
  if (startedRoots.has(root)) return;
  startedRoots.add(root);
  for (const name of Object.keys(SOUND_URLS) as SfxName[]) void loadSound(name);

  root.addEventListener("pointerover", onPointerOver, true);
  root.addEventListener("pointerout", onPointerOut, true);
  root.addEventListener("focusin", onFocusIn, true);
  root.addEventListener("focusout", onFocusOut, true);
  root.addEventListener("click", onClick, true);
}
