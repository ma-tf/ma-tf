import type { CSSProperties } from "react";

import { CDN_BASE } from "@lib/cdn";
import { CaretLeftIcon, CaretRightIcon, PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { useCallback, useEffect, useRef, useState } from "react";

const AUDIO_SRC = `${CDN_BASE}/music/bg_2.ogg`;
const ONE_SHOT_SRCS = [`${CDN_BASE}/music/bg3.ogg`, `${CDN_BASE}/music/bg4.ogg`] as const;
const ONE_SHOT_INTERVAL_S = 15;
const SCHEDULE_AHEAD_S = 1;
const SCHEDULER_TICK_MS = 250;
const SAMPLE_RATE = 48_000;
const FADE_SAMPLES = 48;
const RAMP_S = 0.01;
const SUSPEND_DELAY_MS = 20;
const VOLUME_TIME_CONSTANT_S = 0.015;
const DEFAULT_VOLUME = 0.3;
const PAUSED_KEY = "audio-paused";
const VOLUME_KEY = "audio-volume";
const VOLUME_HIDDEN_KEY = "audio-volume-hidden";

function readPaused(): boolean {
  try {
    return window.localStorage.getItem(PAUSED_KEY) === "true";
  } catch {
    return false;
  }
}

function writePaused(paused: boolean): void {
  try {
    if (paused) window.localStorage.setItem(PAUSED_KEY, "true");
    else window.localStorage.removeItem(PAUSED_KEY);
  } catch {
    return;
  }
}

function readVolume(): number | null {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    if (raw === null) return null;
    const stored = Number(raw);
    if (!Number.isFinite(stored)) return null;
    return Math.min(1, Math.max(0, stored));
  } catch {
    return null;
  }
}

function writeVolume(volume: number): void {
  try {
    window.localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    return;
  }
}

function readVolumeHidden(): boolean {
  try {
    return window.localStorage.getItem(VOLUME_HIDDEN_KEY) === "true";
  } catch {
    return false;
  }
}

function writeVolumeHidden(hidden: boolean): void {
  try {
    if (hidden) window.localStorage.setItem(VOLUME_HIDDEN_KEY, "true");
    else window.localStorage.removeItem(VOLUME_HIDDEN_KEY);
  } catch {
    return;
  }
}

function useVolumeHidden() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => setHidden(readVolumeHidden()), []);

  const toggleHidden = () => {
    writeVolumeHidden(!hidden);
    setHidden(!hidden);
  };

  return { hidden, toggleHidden };
}

export function applyLoopFade(
  buffer: Pick<AudioBuffer, "numberOfChannels" | "length" | "getChannelData">,
  samples = FADE_SAMPLES,
): void {
  const fade = Math.min(samples, Math.floor(buffer.length / 2));
  if (fade === 0) return;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    const last = data.length - 1;
    data[0] = 0;
    data[last] = 0;
    for (let index = 1; index < fade; index += 1) {
      const gain = (1 - Math.cos((Math.PI * index) / fade)) / 2;
      data[index] = (data[index] ?? 0) * gain;
      data[last - index] = (data[last - index] ?? 0) * gain;
    }
  }
}

function createContext(): AudioContext | null {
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

async function loadBuffer(context: AudioContext, src: string): Promise<AudioBuffer> {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`${src} ${response.status}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

async function loadLoop(context: AudioContext): Promise<AudioBuffer> {
  const buffer = await loadBuffer(context, AUDIO_SRC);
  applyLoopFade(buffer);
  return buffer;
}

type Loop = {
  context: AudioContext;
  gain: GainNode;
  buffer: Promise<AudioBuffer>;
  source: AudioBufferSourceNode | null;
  wanted: boolean;
  suspendTimer: number | undefined;
  shots: AudioBuffer[] | null;
  shotSources: Set<AudioBufferSourceNode>;
  nextShotAt: number;
  shotIndex: number;
  schedulerTimer: number | undefined;
};

function playShot(loop: Loop, buffer: AudioBuffer, at: number): void {
  const source = loop.context.createBufferSource();
  source.buffer = buffer;
  source.connect(loop.gain);
  source.onended = () => loop.shotSources.delete(source);
  loop.shotSources.add(source);
  source.start(at);
}

function scheduleShots(loop: Loop): void {
  const shots = loop.shots;
  if (!shots || shots.length === 0 || !loop.wanted || loop.context.state !== "running") return;
  const now = loop.context.currentTime;
  while (loop.nextShotAt < now) {
    loop.nextShotAt += ONE_SHOT_INTERVAL_S;
    loop.shotIndex += 1;
  }
  while (loop.nextShotAt <= now + SCHEDULE_AHEAD_S) {
    const buffer = shots[loop.shotIndex % shots.length];
    if (buffer) playShot(loop, buffer, loop.nextShotAt);
    loop.nextShotAt += ONE_SHOT_INTERVAL_S;
    loop.shotIndex += 1;
  }
}

function startShots(loop: Loop): void {
  loop.nextShotAt = loop.context.currentTime + ONE_SHOT_INTERVAL_S;
  loop.shotIndex = 0;
  void Promise.all(ONE_SHOT_SRCS.map((src) => loadBuffer(loop.context, src)))
    .then((buffers) => {
      loop.shots = buffers;
      scheduleShots(loop);
    })
    .catch(() => {});
  loop.schedulerTimer = window.setInterval(() => scheduleShots(loop), SCHEDULER_TICK_MS);
}

function holdGain(loop: Loop): number {
  const at = loop.context.currentTime;
  const param = loop.gain.gain;
  param.cancelScheduledValues(at);
  param.setValueAtTime(param.value, at);
  return at;
}

function rampGain(loop: Loop, target: number): void {
  const at = holdGain(loop);
  loop.gain.gain.linearRampToValueAtTime(target, at + RAMP_S);
}

function releaseLoop(loop: Loop): void {
  window.clearTimeout(loop.suspendTimer);
  window.clearInterval(loop.schedulerTimer);
  loop.context.onstatechange = null;
  loop.wanted = false;
  try {
    loop.source?.stop();
  } catch {
    loop.source = null;
  }
  for (const shot of loop.shotSources) {
    try {
      shot.stop();
    } catch {
      continue;
    }
  }
  loop.shotSources.clear();
  void loop.context.close().catch(() => {});
}

function useLoopingAudio() {
  const loopRef = useRef<Loop | null>(null);
  const volumeRef = useRef(DEFAULT_VOLUME);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolumeState] = useState(DEFAULT_VOLUME);

  const sync = useCallback(() => {
    const loop = loopRef.current;
    setPlaying(
      loop !== null && loop.wanted && loop.source !== null && loop.context.state === "running",
    );
  }, []);

  const ensureLoop = useCallback((): Loop | null => {
    if (loopRef.current) return loopRef.current;
    const context = createContext();
    if (!context) return null;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(context.destination);
    const buffer = loadLoop(context);
    buffer.catch(() => {});
    const loop: Loop = {
      context,
      gain,
      buffer,
      source: null,
      wanted: false,
      suspendTimer: undefined,
      shots: null,
      shotSources: new Set(),
      nextShotAt: 0,
      shotIndex: 0,
      schedulerTimer: undefined,
    };
    context.onstatechange = sync;
    loopRef.current = loop;
    return loop;
  }, [sync]);

  const play = useCallback(async (): Promise<void> => {
    const loop = ensureLoop();
    if (!loop) return;
    loop.wanted = true;
    window.clearTimeout(loop.suspendTimer);
    const resumed = loop.context.resume();
    const buffer = await loop.buffer;
    if (loopRef.current !== loop || !loop.wanted) return;
    if (!loop.source) {
      const source = loop.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(loop.gain);
      source.start();
      loop.source = source;
      startShots(loop);
    }
    rampGain(loop, volumeRef.current);
    sync();
    await resumed;
    sync();
  }, [ensureLoop, sync]);

  const pause = useCallback(() => {
    const loop = loopRef.current;
    if (!loop) return;
    loop.wanted = false;
    rampGain(loop, 0);
    window.clearTimeout(loop.suspendTimer);
    loop.suspendTimer = window.setTimeout(() => {
      if (!loop.wanted) void loop.context.suspend().catch(() => {});
    }, SUSPEND_DELAY_MS);
    sync();
  }, [sync]);

  useEffect(() => {
    volumeRef.current = volume;
    const loop = loopRef.current;
    if (!loop?.wanted || !loop.source) return;
    const at = holdGain(loop);
    loop.gain.gain.setTargetAtTime(volume, at, VOLUME_TIME_CONSTANT_S);
  }, [volume]);

  const setVolume = useCallback((next: number) => {
    setVolumeState(next);
    writeVolume(next);
  }, []);

  useEffect(() => {
    const stored = readVolume();
    if (stored !== null) {
      volumeRef.current = stored;
      setVolumeState(stored);
    }

    const unlock = (event: Event) => {
      if (readPaused()) return;
      const loop = loopRef.current;
      if (loop?.wanted && loop.source && loop.context.state === "running") return;
      const target = event.target;
      if (target instanceof Element && target.closest("[data-header-audio]")) return;
      void play().catch(() => {});
    };

    if (!readPaused()) void play().catch(() => {});
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      const loop = loopRef.current;
      loopRef.current = null;
      if (!loop) return;
      releaseLoop(loop);
    };
  }, [play]);

  const toggle = useCallback(() => {
    const loop = loopRef.current;
    if (loop?.wanted && loop.source && loop.context.state === "running") {
      writePaused(true);
      pause();
      return;
    }
    writePaused(false);
    void play().catch(() => {
      writePaused(true);
      const current = loopRef.current;
      if (current) current.wanted = false;
      sync();
    });
  }, [pause, play, sync]);

  return { playing, volume, toggle, setVolume };
}

function VolumeSlider({
  volume,
  onChange,
  className,
}: {
  volume: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const setFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width === 0) return;
    const next = (clientX - rect.left) / rect.width;
    onChange(Math.min(1, Math.max(0, next)));
  };

  const nudge = (step: number) => onChange(Math.min(1, Math.max(0, volume + step)));
  const percent = Math.round(volume * 100);

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Music volume"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}%`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragging.current = true;
        setFromClientX(event.clientX);
      }}
      onPointerMove={(event) => {
        if (!dragging.current) return;
        setFromClientX(event.clientX);
      }}
      onPointerUp={(event) => {
        dragging.current = false;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      onKeyDown={(event) => {
        const steps: Record<string, number> = {
          ArrowLeft: -0.05,
          ArrowDown: -0.05,
          ArrowRight: 0.05,
          ArrowUp: 0.05,
        };
        if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          onChange(event.key === "Home" ? 0 : 1);
          return;
        }
        const step = steps[event.key];
        if (step === undefined) return;
        event.preventDefault();
        nudge(step);
      }}
      className={cn("relative flex h-4 w-16 cursor-pointer touch-none items-center", className)}
      style={{ "--volume": `${volume * 100}%` } as CSSProperties}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-foreground/20 md:h-px dark:bg-background/20"
      />
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-0 h-1 w-(--volume) -translate-y-1/2 bg-foreground md:h-px dark:bg-background"
      />
    </div>
  );
}

export function HeaderAudio() {
  const { playing, volume, toggle, setVolume } = useLoopingAudio();
  const { hidden, toggleHidden } = useVolumeHidden();

  return (
    <div
      data-header-audio
      data-volume={hidden ? "hidden" : "shown"}
      className="flex h-full items-center justify-center pr-2 md:justify-start"
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause music" : "Play music"}
        className="grid h-full w-6 cursor-pointer place-items-center text-muted-foreground transition-colors duration-150 hover:text-foreground md:w-auto md:px-1 dark:text-background/80 dark:hover:text-background"
      >
        {playing ? (
          <PauseIcon size={12} weight="fill" aria-hidden="true" />
        ) : (
          <PlayIcon size={12} weight="fill" aria-hidden="true" />
        )}
      </button>
      <VolumeSlider volume={volume} onChange={setVolume} className={cn(hidden && "md:hidden")} />
      <button
        type="button"
        onClick={toggleHidden}
        data-sfx="click"
        aria-label={hidden ? "Show volume" : "Hide volume"}
        aria-expanded={!hidden}
        title={hidden ? "Show volume" : "Hide volume"}
        className="hidden h-full w-4 cursor-pointer place-items-center text-muted-foreground transition-colors duration-150 hover:text-foreground md:grid md:w-3 dark:text-background/80 dark:hover:text-background"
      >
        {hidden ? (
          <CaretRightIcon size={10} weight="bold" aria-hidden="true" />
        ) : (
          <CaretLeftIcon size={10} weight="bold" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
