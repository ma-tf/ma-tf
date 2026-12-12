// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const starts = vi.fn();
const stops = vi.fn();
const resume = vi.fn(() => Promise.resolve());
let state: AudioContextState = "running";
let now = 0;

const played: unknown[] = [];
const looped: unknown[] = [];
const sources: {
  loop: boolean;
  loopEnd: number;
  detune: { value: number };
  onended: (() => void) | null;
}[] = [];
const sampleRates: number[] = [];
const gains: { gain: { value: number }; connected: unknown[] }[] = [];

class FakeOfflineAudioContext {
  constructor(_channels: number, _length: number, sampleRate: number) {
    sampleRates.push(sampleRate);
  }
  decodeAudioData(data: ArrayBuffer) {
    return Promise.resolve({ id: data.byteLength, duration: 1.7 } as unknown as AudioBuffer);
  }
}

class FakeAudioContext {
  currentTime = 0;
  destination = {};
  resume = resume;
  get state() {
    return state;
  }
  createGain() {
    const node = {
      gain: {
        value: 1,
        cancelScheduledValues: () => {},
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
      },
      connected: [] as unknown[],
      connect: (target: unknown) => {
        node.connected.push(target);
      },
    };
    gains.push(node);
    return node;
  }
  decodeAudioData(data: ArrayBuffer) {
    return Promise.resolve({ id: data.byteLength });
  }
  createConvolver() {
    return { buffer: null as { id: number } | null, connect: () => {} };
  }
  createBufferSource() {
    const source = {
      buffer: null as { id: number } | null,
      loop: false,
      loopStart: 0,
      loopEnd: 0,
      detune: { value: 0 },
      connect: () => {},
      onended: null as (() => void) | null,
      start: () => {
        starts();
        played.push(source.buffer?.id);
        if (source.loop) looped.push(source.buffer?.id);
      },
      stop: (at?: number) => stops(source.buffer?.id, at),
    };
    sources.push(source);
    return source;
  }
}

function setActivation(hasBeenActive: boolean) {
  Object.defineProperty(navigator, "userActivation", {
    value: { hasBeenActive },
    configurable: true,
  });
}

function wait(ms = 1000) {
  now += ms;
}

function spyClips() {
  const played: HTMLMediaElement[] = [];
  const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    played.push(this);
    return Promise.resolve();
  });
  const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  return { played, play, pause };
}

async function setup(markup: string) {
  const sfx = await import("@lib/sfx");
  const root = document.createElement("div");
  root.innerHTML = markup;
  document.body.append(root);
  sfx.startSfx(root);
  await new Promise((resolve) => setTimeout(resolve));
  const find = (id: string) => {
    const element = root.querySelector<HTMLElement>(`#${id}`);
    if (!element) throw new Error(`#${id} missing`);
    return element;
  };
  return { ...sfx, root, find };
}

function over(target: HTMLElement, from: Element | null = null, pointerType = "mouse", x = 0) {
  const event = new PointerEvent("pointerover", { bubbles: true, pointerType, clientX: x });
  Object.defineProperty(event, "relatedTarget", { value: from });
  target.dispatchEvent(event);
}

function focus(target: HTMLElement, visible: boolean) {
  Object.defineProperty(target, "matches", {
    value: (selector: string) => selector === ":focus-visible" && visible,
    configurable: true,
  });
  target.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
}

beforeEach(() => {
  vi.resetModules();
  window.localStorage.clear();
  starts.mockClear();
  stops.mockClear();
  played.length = 0;
  looped.length = 0;
  sources.length = 0;
  sampleRates.length = 0;
  gains.length = 0;
  resume.mockClear();
  state = "running";
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("AudioContext", FakeAudioContext);
  window.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
  window.OfflineAudioContext = FakeOfflineAudioContext as unknown as typeof OfflineAudioContext;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        new Response(
          new ArrayBuffer(
            {
              "https://cdn.m4t.tf/misc/menu3up.ogg": 2,
              "https://cdn.m4t.tf/misc/menu3down.ogg": 3,
              "https://cdn.m4t.tf/misc/hover.ogg": 4,
              "https://cdn.m4t.tf/misc/pill.ogg": 9,
              "https://cdn.m4t.tf/misc/strange-bells.ogg": 5,
              "https://cdn.m4t.tf/misc/fade-up.ogg": 6,
              "https://cdn.m4t.tf/misc/resolve.ogg": 7,
              "https://cdn.m4t.tf/misc/typewrite.ogg": 8,
              "https://cdn.m4t.tf/misc/click1.ogg": 11,
              "https://cdn.m4t.tf/misc/click2.ogg": 12,
              "https://cdn.m4t.tf/misc/click3.ogg": 13,
              "https://cdn.m4t.tf/misc/click4.ogg": 14,
              "https://cdn.m4t.tf/misc/plate-reverb.ogg": 10,
              "https://cdn.m4t.tf/misc/ps1-studio-reverb.ogg": 16,
              "https://cdn.m4t.tf/misc/alt-click.ogg": 15,
            }[url] ?? 1,
          ),
        ),
      ),
    ),
  );
  setActivation(true);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("playSfx", () => {
  it("starts the sound once", async () => {
    const { playSfx } = await setup("");

    playSfx("up");

    expect(starts).toHaveBeenCalledTimes(1);
  });

  it("stays silent while muted and plays again once unmuted", async () => {
    const { playSfx, setSfxMuted } = await setup("");

    setSfxMuted(true);
    playSfx("up");

    expect(starts).not.toHaveBeenCalled();

    setSfxMuted(false);
    playSfx("up");

    expect(starts).toHaveBeenCalledTimes(1);
  });

  it("stays silent before user activation", async () => {
    setActivation(false);
    const { playSfx } = await setup("");

    playSfx("up");

    expect(starts).not.toHaveBeenCalled();
  });

  it("drops the sound rather than queueing it on a suspended context", async () => {
    state = "suspended";
    const { playSfx } = await setup("");

    playSfx("up");
    await Promise.resolve();

    expect(resume).toHaveBeenCalledTimes(1);
    expect(starts).not.toHaveBeenCalled();
  });

  it("wakes a suspended context so a later sound plays", async () => {
    state = "suspended";
    const { playSfx, wakeSfx } = await setup("");

    wakeSfx();

    expect(resume).toHaveBeenCalledTimes(1);

    state = "running";
    playSfx("flight");

    expect(played).toEqual([5]);
  });

  it("plays the fade-up sound from public", async () => {
    const { playSfx } = await setup("");

    playSfx("fadeUp");

    expect(fetch).toHaveBeenCalledWith("https://cdn.m4t.tf/misc/fade-up.ogg");
    expect(played).toEqual([6]);
  });

  it("decodes the resolve and the flicker at 24 kHz and only the flight sound at 48 kHz", async () => {
    await setup("");

    expect(sampleRates.toSorted((a, b) => a - b)).toEqual([
      16_000, 16_000, 16_000, 16_000, 16_000, 16_000, 16_000, 16_000, 16_000, 16_000, 16_000,
      24_000, 24_000, 48_000,
    ]);
  });

  it("lets the sound still playing ring on when the next one starts", async () => {
    const { find } = await setup(
      '<div id="host" data-sfx="hover leave" data-sfx-enter="up" data-sfx-leave="down"></div>',
    );

    over(find("host"));
    out(find("host"), document.body);

    expect(played).toEqual([2, 3]);
    expect(stops).not.toHaveBeenCalled();
  });

  it("fades out the oldest voice when a fifth sound starts", async () => {
    const { playSfx } = await setup("");

    for (const name of ["up", "down", "hover", "pill"] as const) {
      playSfx(name);
      wait(100);
    }

    expect(stops).not.toHaveBeenCalled();

    playSfx("up");

    expect(played).toEqual([2, 3, 4, 9, 2]);
    expect(stops).toHaveBeenCalledTimes(1);
    expect(stops).toHaveBeenCalledWith(2, 0.04);
  });

  it("collapses triggers inside the minimum interval", async () => {
    const { playSfx } = await setup("");

    playSfx("up");
    wait(20);
    playSfx("up");
    wait(100);
    playSfx("up");

    expect(starts).toHaveBeenCalledTimes(2);
  });

  it("stays silent when the sound file cannot be loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(null, { status: 404 }))),
    );
    const { playSfx } = await setup("");

    playSfx("up");

    expect(starts).not.toHaveBeenCalled();
  });

  it("does nothing without Web Audio", async () => {
    window.AudioContext = undefined as unknown as typeof AudioContext;
    const { playSfx } = await setup("");

    expect(() => playSfx("up")).not.toThrow();
    expect(starts).not.toHaveBeenCalled();
  });
});

describe("volume", () => {
  it("scales every sound effect by the master volume", async () => {
    const { playSfx, sfxClip, SFX_VOLUME } = await setup("");
    const clips = spyClips();

    playSfx("up");
    sfxClip("/bird.ogg").play();

    expect(gains[0]?.gain.value).toBeCloseTo(0.2 * SFX_VOLUME);
    expect(clips.played[0]?.volume).toBeCloseTo(SFX_VOLUME);
  });
});

describe("silenced sounds", () => {
  it("neither fetches nor plays the preview open and close", async () => {
    const { playSfx } = await setup("");

    playSfx("previewOpen");
    playSfx("previewClose");

    expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining("preview"));
    expect(played).toEqual([]);
  });
});

describe("reverb", () => {
  it("sends each sound through its own reverb and leaves the rest dry", async () => {
    const { playSfx } = await setup("");
    playSfx("hover");
    await new Promise((resolve) => setTimeout(resolve));
    const reverbOf = () =>
      gains
        .at(-1)
        ?.connected.map((target) => (target as { buffer?: { id: number } }).buffer?.id)
        .filter((id) => id !== undefined);

    playSfx("click1");
    const click = reverbOf();
    playSfx("clickAlt");
    const clickAlt = reverbOf();
    now += 100;
    playSfx("hover");
    const hover = reverbOf();

    expect([click, clickAlt, hover]).toEqual([[10], [16], []]);
  });
});

describe("detune", () => {
  it("shifts a sound by the cents it is played at", async () => {
    const { playSfx } = await setup("");

    playSfx("clickAlt", { cents: 50 });
    now += 100;
    playSfx("clickAlt", { cents: -50 });

    expect(sources.map((source) => source.detune.value)).toEqual([50, -50]);
  });

  it("gives each entrance sound its own fixed pitch within two semitones", async () => {
    const random = vi
      .spyOn(Math, "random")
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(0.75);
    const { playSfx, holdLoop } = await setup("");

    playSfx("fadeUp");
    holdLoop("resolve");
    playSfx("flicker");

    expect(sources.map((source) => source.detune.value)).toEqual([-200, 200, 100]);
    random.mockRestore();
  });

  it("leaves interaction sounds at their pitch", async () => {
    const { playSfx } = await setup("");

    playSfx("up");

    expect(sources[0]?.detune.value).toBe(0);
  });
});

describe("holdLoop", () => {
  it("loops the resolve's first quarter second and rings out into its tail when released", async () => {
    const { holdLoop, loopMs } = await setup("");

    const release = holdLoop("resolve");
    const [source] = sources;

    expect(fetch).toHaveBeenCalledWith("https://cdn.m4t.tf/misc/resolve.ogg");
    expect(looped).toEqual([7]);
    expect(source?.loopEnd).toBe(6002 / 24_000);
    expect(loopMs("resolve")).toBe((source?.loopEnd ?? 0) * 1000);

    release();
    release();

    expect(source?.loop).toBe(false);
    expect(stops).not.toHaveBeenCalled();
  });

  it("loops the typewriter's first 0.29s at a fixed detune", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.75);
    const { holdLoop, loopMs } = await setup("");

    holdLoop("typewriter");
    const [source] = sources;

    expect(fetch).toHaveBeenCalledWith("https://cdn.m4t.tf/misc/typewrite.ogg");
    expect(looped).toEqual([8]);
    expect(source?.loopEnd).toBe(4645 / 16_000);
    expect(loopMs("typewriter")).toBe((4645 / 16_000) * 1000);
    expect(source?.detune.value).toBe(100);
    random.mockRestore();
  });

  it("shares one voice between overlapping holds and stops after the last release", async () => {
    const { holdLoop } = await setup("");

    const title = holdLoop("resolve");
    const fragment = holdLoop("resolve");

    expect(looped).toEqual([7]);

    title();
    title();

    expect(sources[0]?.loop).toBe(true);

    fragment();

    expect(sources[0]?.loop).toBe(false);
  });

  it("starts a fresh voice once every hold has been released", async () => {
    const { holdLoop } = await setup("");

    holdLoop("resolve")();
    holdLoop("resolve")();

    expect(looped).toEqual([7, 7]);
  });

  it("counts each sound on its own", async () => {
    const { holdLoop } = await setup("");

    const resolve = holdLoop("resolve");
    const typing = holdLoop("typewriter");

    expect(looped).toEqual([7, 8]);

    typing();

    expect(sources[1]?.loop).toBe(false);
    expect(sources[0]?.loop).toBe(true);

    resolve();

    expect(sources[0]?.loop).toBe(false);
  });

  it("fades out a ringing tail when muted, and forgets it once it ends", async () => {
    const { holdLoop, setSfxMuted } = await setup("");

    holdLoop("resolve")();
    setSfxMuted(true);
    setSfxMuted(false);

    expect(stops).toHaveBeenCalledWith(7, 0.04);

    stops.mockClear();
    holdLoop("resolve")();
    sources[1]?.onended?.();
    setSfxMuted(true);
    setSfxMuted(false);

    expect(stops).not.toHaveBeenCalled();
  });

  it("stays silent while muted and before user activation", async () => {
    const { holdLoop, setSfxMuted } = await setup("");

    setSfxMuted(true);
    holdLoop("resolve")();
    setSfxMuted(false);
    setActivation(false);
    holdLoop("resolve")();

    expect(starts).not.toHaveBeenCalled();
    expect(stops).not.toHaveBeenCalled();
  });

  it("retries a hold that came before user activation when another arrives", async () => {
    setActivation(false);
    const { holdLoop } = await setup("");

    const early = holdLoop("typewriter");
    setActivation(true);
    const late = holdLoop("typewriter");

    expect(looped).toEqual([8]);

    early();
    expect(sources[0]?.loop).toBe(true);

    late();
    expect(sources[0]?.loop).toBe(false);
  });

  it("starts once a suspended context resumes, unless released or still suspended", async () => {
    state = "suspended";
    const { holdLoop } = await setup("");

    const waiting = holdLoop("resolve");
    await Promise.resolve();
    waiting();

    holdLoop("resolve")();
    state = "running";
    holdLoop("resolve");
    await Promise.resolve();

    expect(looped).toEqual([7]);
  });

  it("does not retry a voice still waiting on its context", async () => {
    state = "suspended";
    const { holdLoop } = await setup("");

    holdLoop("resolve");
    holdLoop("resolve");
    state = "running";
    await Promise.resolve();

    expect(looped).toEqual([7]);
  });

  it("retries a voice left silent by a context that never resumed", async () => {
    state = "suspended";
    const { holdLoop } = await setup("");

    const first = holdLoop("resolve");
    await Promise.resolve();
    expect(looped).toEqual([]);

    state = "running";
    const second = holdLoop("resolve");
    const third = holdLoop("resolve");

    expect(looped).toEqual([7]);

    first();
    second();
    expect(sources[0]?.loop).toBe(true);
    third();
    expect(sources[0]?.loop).toBe(false);
  });

  it("fades out a held voice when muted", async () => {
    const { holdLoop, setSfxMuted } = await setup("");

    const release = holdLoop("resolve");
    setSfxMuted(true);
    setSfxMuted(false);
    release();

    expect(stops).toHaveBeenCalledTimes(1);
    expect(stops).toHaveBeenCalledWith(7, 0.04);
  });

  it("restarts a held voice cut by mute once a later hold arrives", async () => {
    const { holdLoop, setSfxMuted } = await setup("");

    const first = holdLoop("resolve");
    setSfxMuted(true);
    setSfxMuted(false);
    const second = holdLoop("resolve");

    expect(looped).toEqual([7, 7]);

    first();
    expect(sources[1]?.loop).toBe(true);
    second();
    expect(sources[1]?.loop).toBe(false);
  });

  it("restarts a voice that rang out while still held", async () => {
    const { holdLoop } = await setup("");

    const first = holdLoop("resolve");
    sources[0]?.onended?.();
    const second = holdLoop("resolve");

    expect(looped).toEqual([7, 7]);

    first();
    second();
    expect(sources[1]?.loop).toBe(false);
  });

  it("holds a voice that one-shots fade out around but never evict until it rings out", async () => {
    const { holdLoop, playSfx } = await setup("");

    const release = holdLoop("resolve");
    for (const name of ["up", "down", "hover", "pill"] as const) {
      playSfx(name);
      wait(100);
    }

    expect(stops).toHaveBeenCalledTimes(1);
    expect(stops).toHaveBeenCalledWith(2, 0.04);

    release();
    playSfx("up");

    expect(stops).toHaveBeenLastCalledWith(7, 0.04);
  });
});

describe("sfxClip", () => {
  it("plays at the given rate and pitch", async () => {
    const { sfxClip } = await setup("");
    const clips = spyClips();

    sfxClip("/shutter.ogg", { preservesPitch: false }).play(0.98);

    const [audio] = clips.played;
    expect(audio?.playbackRate).toBe(0.98);
    expect(audio?.preservesPitch).toBe(false);
    expect(audio?.preload).toBe("auto");
  });

  it("does not play while muted", async () => {
    const { setSfxMuted, sfxClip } = await setup("");
    const clips = spyClips();

    setSfxMuted(true);
    sfxClip("/bird.ogg").play();

    expect(clips.play).not.toHaveBeenCalled();
  });

  it("swallows a play the browser refuses", async () => {
    const { sfxClip } = await setup("");
    const clips = spyClips();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    clips.play.mockImplementationOnce(() => Promise.reject(new Error("NotSupportedError")));

    sfxClip("/missing.ogg").play();
    await new Promise((resolve) => setTimeout(resolve));
    process.off("unhandledRejection", unhandled);

    expect(unhandled).not.toHaveBeenCalled();
  });

  it("rewinds to the start on every play", async () => {
    const { sfxClip } = await setup("");
    const clips = spyClips();
    const clip = sfxClip("/rock.ogg");

    clip.play();
    const [audio] = clips.played;
    if (audio) audio.currentTime = 0.9;
    clip.play();

    expect(clips.play).toHaveBeenCalledTimes(2);
    expect(audio?.currentTime).toBe(0);
  });

  it("pauses a playing clip when muted, but not a stopped one", async () => {
    const { setSfxMuted, sfxClip } = await setup("");
    const clips = spyClips();
    const playing = sfxClip("/rock.ogg");
    const stopped = sfxClip("/bird.ogg");

    playing.play();
    stopped.play();
    stopped.stop();
    clips.pause.mockClear();
    setSfxMuted(true);

    expect(clips.pause).toHaveBeenCalledTimes(1);
    expect(clips.pause.mock.contexts).toEqual([clips.played[0]]);
  });

  it("reports its duration once the metadata loads", async () => {
    const { sfxClip } = await setup("");
    const clips = spyClips();
    const clip = sfxClip("/rock.ogg");
    clip.play();
    const [audio] = clips.played;
    if (!audio) throw new Error("expected a played clip");

    const duration = clip.duration();
    Object.defineProperty(audio, "duration", { value: 1.25 });
    audio.dispatchEvent(new Event("loadedmetadata"));

    await expect(duration).resolves.toBe(1.25);
  });

  it("asks for the metadata once however often its duration is read", async () => {
    const { sfxClip } = await setup("");
    const clips = spyClips();
    const listen = vi.spyOn(HTMLMediaElement.prototype, "addEventListener");
    const clip = sfxClip("/rock.ogg");
    clip.play();
    const [audio] = clips.played;
    if (!audio) throw new Error("expected a played clip");
    listen.mockClear();

    const first = clip.duration();
    const second = clip.duration();

    expect(second).toBe(first);
    expect(listen.mock.calls.filter(([type]) => type === "loadedmetadata")).toHaveLength(1);
  });

  it("settles without a duration when the file fails to load", async () => {
    const { sfxClip } = await setup("");
    const clips = spyClips();
    const clip = sfxClip("/missing.ogg");
    clip.play();
    const [audio] = clips.played;
    if (!audio) throw new Error("expected a played clip");

    const duration = clip.duration();
    audio.dispatchEvent(new Event("error"));

    await expect(duration).resolves.toBeUndefined();
  });

  it("settles without a duration when the metadata gives none", async () => {
    const { sfxClip } = await setup("");
    const clips = spyClips();
    const clip = sfxClip("/stream.ogg");
    clip.play();
    const [audio] = clips.played;
    if (!audio) throw new Error("expected a played clip");

    const duration = clip.duration();
    Object.defineProperty(audio, "duration", { value: Number.POSITIVE_INFINITY });
    audio.dispatchEvent(new Event("loadedmetadata"));

    await expect(duration).resolves.toBeUndefined();
  });
});

describe("startSfx hover", () => {
  const markup =
    '<div id="host" data-sfx="hover" data-sfx-enter="hover"><span id="child">a</span></div>';

  it("plays once per entry and ignores moves between descendants", async () => {
    const { find } = await setup(markup);

    over(find("child"));
    wait();
    over(find("host"), find("child"));

    expect(starts).toHaveBeenCalledTimes(1);
  });

  it("ignores a re-hit of the same host under a stationary pointer", async () => {
    const { find } = await setup(markup);

    over(find("host"), null, "mouse", 10);
    wait();
    over(find("child"), document.documentElement, "mouse", 10);

    expect(starts).toHaveBeenCalledTimes(1);

    wait();
    over(find("host"), null, "mouse", 11);

    expect(starts).toHaveBeenCalledTimes(2);
  });

  it("ignores touch pointers", async () => {
    const { find } = await setup(markup);

    over(find("host"), null, "touch");

    expect(starts).not.toHaveBeenCalled();
  });

  it("does not bind a root twice", async () => {
    const { find, root, startSfx } = await setup(markup);
    startSfx(root);

    over(find("host"));

    expect(starts).toHaveBeenCalledTimes(1);
  });
});

describe("startSfx focus and click", () => {
  it("plays on focus only for focus-visible targets with the focus token", async () => {
    const { find } = await setup(
      '<button id="both" data-sfx="hover focus" data-sfx-enter="hover"></button><button id="hover" data-sfx="hover" data-sfx-enter="hover"></button>',
    );

    focus(find("both"), false);
    focus(find("hover"), true);

    expect(starts).not.toHaveBeenCalled();

    focus(find("both"), true);

    expect(starts).toHaveBeenCalledTimes(1);
  });

  it("plays on a click inside a click host only", async () => {
    const { find } = await setup(
      '<button data-sfx="click"><span id="inside">a</span></button><button id="other" data-sfx="hover" data-sfx-enter="hover"></button>',
    );

    find("other").click();
    find("inside").click();

    expect(starts).toHaveBeenCalledTimes(1);
  });

  it("plays the click sound on a click inside a click host", async () => {
    const { find } = await setup('<button data-sfx="click"><span id="inside">a</span></button>');

    find("inside").click();

    expect(played).toEqual([15]);
  });

  it("plays one of the four clicks at random on a click inside a press host", async () => {
    const { find } = await setup(
      '<a data-sfx="hover press" data-sfx-enter="hover"><span id="inside">a</span></a>',
    );
    const random = vi.spyOn(Math, "random");

    random.mockReturnValue(0);
    find("inside").click();
    wait();
    random.mockReturnValue(0.99);
    find("inside").click();

    expect(played).toEqual([11, 14]);
    random.mockRestore();
  });

  it("cuts a click still sounding when the next click starts", async () => {
    const { find } = await setup('<a data-sfx="press"><span id="inside">a</span></a>');

    find("inside").click();
    wait();
    find("inside").click();

    expect(stops).toHaveBeenCalledTimes(1);
  });
});

function out(target: HTMLElement, to: Element | null = null, pointerType = "mouse") {
  const event = new PointerEvent("pointerout", { bubbles: true, pointerType });
  Object.defineProperty(event, "relatedTarget", { value: to });
  target.dispatchEvent(event);
}

function blur(target: HTMLElement, to: Element | null = null) {
  const event = new FocusEvent("focusout", { bubbles: true });
  Object.defineProperty(event, "relatedTarget", { value: to });
  target.dispatchEvent(event);
}

describe("startSfx named sounds and leave", () => {
  const markup =
    '<div id="host" data-sfx="hover focus leave" data-sfx-enter="up" data-sfx-leave="down"><span id="child">a</span></div><div id="plain" data-sfx="hover focus leave"></div><div id="next" data-sfx="hover" data-sfx-enter="hover"></div>';

  it("plays the up sound on hover and the down sound on leaving", async () => {
    const { find } = await setup(markup);

    over(find("host"));
    wait();
    out(find("child"), find("host"));
    out(find("host"), document.body);

    expect(played).toEqual([2, 3]);
  });

  it("plays the leave sound only after a matching enter", async () => {
    const { find } = await setup(markup);

    out(find("host"), document.body);
    blur(find("host"), document.body);

    expect(played).toEqual([]);
  });

  it("pairs keyboard focus with blur", async () => {
    const { find } = await setup(markup);

    focus(find("host"), true);
    wait();
    blur(find("child"), find("host"));
    blur(find("host"), document.body);

    expect(played).toEqual([2, 3]);
  });

  it("stays silent on a host with no enter or leave sound", async () => {
    const { find } = await setup(markup);

    over(find("plain"));
    wait();
    out(find("plain"), document.body);
    wait();
    focus(find("plain"), true);
    wait();
    blur(find("plain"), document.body);

    expect(starts).not.toHaveBeenCalled();
  });

  it("ignores touch enters and leaves", async () => {
    const { find } = await setup(markup);

    over(find("host"), null, "touch");
    out(find("host"), document.body, "touch");

    expect(starts).not.toHaveBeenCalled();
  });

  it("plays a leave and an enter within the interval on adjacent hosts", async () => {
    const { find } = await setup(markup);

    over(find("host"));
    out(find("host"), find("next"));
    over(find("next"), find("host"));

    expect(played).toEqual([2, 3, 4]);
  });
});

describe("startSfx hover sound", () => {
  it("plays the hover sound on enter and the click sound on click", async () => {
    const { find } = await setup(
      '<button id="host" data-sfx="hover click" data-sfx-enter="hover"></button>',
    );

    over(find("host"));
    wait();
    find("host").click();

    expect(played).toEqual([4, 15]);
  });

  it("plays the pill sound on entering a pill host", async () => {
    const { find } = await setup('<a id="host" data-sfx="hover" data-sfx-enter="pill"></a>');

    over(find("host"));

    expect(played).toEqual([9]);
  });
});

describe("startSfx max duration", () => {
  it("stops a capped host's sounds at the cap and leaves others whole", async () => {
    const { find } = await setup(
      '<div id="host" data-sfx="hover leave" data-sfx-enter="up" data-sfx-max="500"></div><div id="plain" data-sfx="hover" data-sfx-enter="hover"></div>',
    );

    over(find("host"));

    expect(stops).toHaveBeenCalledWith(2, 0.5);

    stops.mockClear();
    wait();
    over(find("plain"), document.body);

    expect(played).toEqual([2, 4]);
    expect(stops).not.toHaveBeenCalled();
  });
});

describe("startSfx settle delay", () => {
  const markup =
    '<div id="host" data-sfx="hover leave" data-sfx-enter="up" data-sfx-settle></div><div id="plain" data-sfx="hover" data-sfx-enter="hover"></div>';

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.style.removeProperty("--open-delay");
  });

  it("defers the enter sound by the open delay and plays it while still hovered", async () => {
    const { find } = await setup(markup);
    vi.useFakeTimers();
    document.documentElement.style.setProperty("--open-delay", "150ms");

    over(find("host"));

    expect(played).toEqual([]);

    vi.advanceTimersByTime(150);

    expect(played).toEqual([2]);
  });

  it("reads a minified open delay in seconds as the same wait", async () => {
    const { find } = await setup(markup);
    vi.useFakeTimers();
    document.documentElement.style.setProperty("--open-delay", ".15s");

    over(find("host"));
    vi.advanceTimersByTime(149);

    expect(played).toEqual([]);

    vi.advanceTimersByTime(1);

    expect(played).toEqual([2]);
  });

  it("drops a deferred sound when the pointer has already left", async () => {
    const { find } = await setup(markup);
    vi.useFakeTimers();
    document.documentElement.style.setProperty("--open-delay", "150ms");

    over(find("host"));
    out(find("host"), document.body);
    vi.advanceTimersByTime(150);

    expect(played).not.toContain(2);
  });

  it("plays at once without a delay, and never defers a host without the settle mark", async () => {
    const { find } = await setup(markup);

    over(find("host"));
    wait();
    document.documentElement.style.setProperty("--open-delay", "150ms");
    over(find("plain"));

    expect(played).toEqual([2, 4]);
  });
});
