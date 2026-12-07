// @vitest-environment happy-dom
import { applyLoopFade, HeaderAudio } from "@components/header-audio";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

function fakeBuffer(channels: number, length: number, fill = 0.5) {
  const data = Array.from({ length: channels }, () => new Float32Array(length).fill(fill));
  return {
    numberOfChannels: channels,
    length,
    getChannelData: (channel: number) => {
      const found = data[channel];
      if (!found) throw new Error(`channel ${channel} missing`);
      return found;
    },
    data,
  };
}

describe("applyLoopFade", () => {
  it("fades both ends of every channel to exactly zero and leaves the interior", () => {
    const buffer = fakeBuffer(2, 1000, -0.25);
    applyLoopFade(buffer);

    for (const channel of buffer.data) {
      expect(channel).toHaveLength(1000);
      expect(channel[0]).toBe(0);
      expect(channel[999]).toBe(0);
      expect(channel[48]).toBeCloseTo(-0.25);
      expect(channel[951]).toBeCloseTo(-0.25);
      expect(channel.slice(48, 952).every((sample) => sample === Math.fround(-0.25))).toBe(true);
    }
  });

  it("follows a raised-cosine curve mirrored at each end", () => {
    const buffer = fakeBuffer(1, 200, 1);
    applyLoopFade(buffer);
    const [channel] = buffer.data;
    if (!channel) throw new Error("channel missing");

    for (let index = 0; index < 48; index += 1) {
      const gain = (1 - Math.cos((Math.PI * index) / 48)) / 2;
      expect(channel[index]).toBeCloseTo(gain, 6);
      expect(channel[199 - index]).toBeCloseTo(gain, 6);
    }
    expect(channel[24]).toBeCloseTo(0.5, 6);
  });
});

type FakeParam = {
  value: number;
  events: { kind: string; value: number; at: number }[];
  cancelScheduledValues: (at: number) => void;
  setValueAtTime: (value: number, at: number) => void;
  linearRampToValueAtTime: (value: number, at: number) => void;
  setTargetAtTime: (value: number, at: number, constant: number) => void;
};

type FakeSource = {
  buffer: unknown;
  loop: boolean;
  started: number;
  startedAt: number | null;
  stopped: number;
  onended: (() => void) | null;
  connect: () => void;
  start: (at?: number) => void;
  stop: () => void;
};

const contexts: FakeAudioContext[] = [];
let autoplayAllowed = true;

class FakeAudioContext extends EventTarget {
  currentTime = 0;
  destination = {};
  state: AudioContextState = autoplayAllowed ? "running" : "suspended";
  gains: { gain: FakeParam; connect: () => void }[] = [];
  sources: FakeSource[] = [];
  closed = false;
  onstatechange: ((event: Event) => void) | null = null;

  constructor() {
    super();
    contexts.push(this);
  }

  private setState(next: AudioContextState) {
    this.state = next;
    const event = new Event("statechange");
    this.dispatchEvent(event);
    this.onstatechange?.(event);
  }

  resume() {
    if (autoplayAllowed) this.setState("running");
    return Promise.resolve();
  }

  suspend() {
    this.setState("suspended");
    return Promise.resolve();
  }

  close() {
    this.closed = true;
    this.setState("closed");
    return Promise.resolve();
  }

  decodeAudioData(data: ArrayBuffer) {
    return Promise.resolve({ ...fakeBuffer(2, 4800), id: data.byteLength });
  }

  createGain() {
    const param: FakeParam = {
      value: 1,
      events: [],
      cancelScheduledValues: () => {},
      setValueAtTime: (value, at) => param.events.push({ kind: "set", value, at }),
      linearRampToValueAtTime: (value, at) => {
        param.events.push({ kind: "ramp", value, at });
        param.value = value;
      },
      setTargetAtTime: (value, at) => {
        param.events.push({ kind: "target", value, at });
        param.value = value;
      },
    };
    const gain = { gain: param, connect: () => {} };
    this.gains.push(gain);
    return gain;
  }

  createBufferSource() {
    const source: FakeSource = {
      buffer: null,
      loop: false,
      started: 0,
      startedAt: null,
      stopped: 0,
      onended: null,
      connect: () => {},
      start: (at = 0) => {
        source.started += 1;
        source.startedAt = at;
      },
      stop: () => {
        source.stopped += 1;
      },
    };
    this.sources.push(source);
    return source;
  }
}

const SOURCE_IDS: Record<string, number> = {
  "https://cdn.m4t.tf/music/bg_2.ogg": 8,
  "https://cdn.m4t.tf/music/bg3.ogg": 3,
  "https://cdn.m4t.tf/music/bg4.ogg": 4,
};

function shots() {
  return context()
    .sources.filter((source) => !source.loop)
    .map((source) => ({ id: (source.buffer as { id: number }).id, at: source.startedAt }));
}

async function tick() {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 300)));
}

let root: Root | null = null;
let host: HTMLElement;

async function flush() {
  await act(async () => {
    for (let round = 0; round < 5; round += 1) await new Promise((resolve) => setTimeout(resolve));
  });
}

async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(<HeaderAudio />));
  await flush();
}

function transport() {
  const button = host.querySelector<HTMLButtonElement>('button[aria-label$="music"]');
  if (!button) throw new Error("transport missing");
  return button;
}

function playTab() {
  const tab = host.querySelector<HTMLButtonElement>("button[data-play-tab]");
  if (!tab) throw new Error("play tab missing");
  return tab;
}

function tabShown() {
  return playTab().dataset.playTab === "out";
}

async function settle() {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 900)));
}

function context() {
  const [found] = contexts;
  if (!found) throw new Error("no AudioContext");
  return found;
}

function gain() {
  const [found] = context().gains;
  if (!found) throw new Error("no gain");
  return found.gain;
}

beforeEach(() => {
  contexts.length = 0;
  autoplayAllowed = true;
  window.localStorage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => Promise.resolve(new Response(new ArrayBuffer(SOURCE_IDS[url] ?? 8)))),
  );
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("Header audio", () => {
  it("renders the transport and volume bar at the default level", () => {
    const html = renderToStaticMarkup(<HeaderAudio />);

    expect(html).toContain('aria-label="Play music"');
    expect(html).toContain('aria-label="Music volume"');
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-label="Hide volume"');
    expect(html).toContain('aria-valuenow="30"');
    expect(html).not.toContain("<audio");
  });

  it("autoplays a looping buffer source through a gain at the stored volume", async () => {
    window.localStorage.setItem("audio-volume", "0.6");
    await mount();

    expect(fetch).toHaveBeenCalledWith("https://cdn.m4t.tf/music/bg_2.ogg");
    const [source] = context().sources;
    expect(source?.loop).toBe(true);
    expect(source?.started).toBe(1);
    expect(gain().value).toBe(0.6);
    expect(transport().getAttribute("aria-label")).toBe("Pause music");
  });

  it("glides the gain when the volume changes", async () => {
    await mount();
    const slider = host.querySelector<HTMLElement>('[role="slider"]');
    if (!slider) throw new Error("slider missing");

    await act(async () => {
      slider.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    });

    expect(gain().events.at(-1)).toMatchObject({ kind: "target", value: 1 });
    expect(window.localStorage.getItem("audio-volume")).toBe("1");
  });

  it("fades out before suspending and resumes from the same source", async () => {
    await mount();

    await act(async () => transport().click());
    expect(gain().events.at(-1)).toMatchObject({ kind: "ramp", value: 0 });
    expect(transport().getAttribute("aria-label")).toBe("Play music");
    expect(window.localStorage.getItem("audio-paused")).toBe("true");
    await act(async () => new Promise((resolve) => setTimeout(resolve, 40)));
    expect(context().state).toBe("suspended");

    await act(async () => transport().click());
    await flush();
    expect(context().state).toBe("running");
    expect(context().sources).toHaveLength(1);
    expect(gain().events.at(-1)).toMatchObject({ kind: "ramp", value: 0.3 });
    expect(transport().getAttribute("aria-label")).toBe("Pause music");
    expect(window.localStorage.getItem("audio-paused")).toBeNull();
  });

  it("stays silent on load when audio-paused is set", async () => {
    window.localStorage.setItem("audio-paused", "true");
    await mount();

    expect(contexts).toHaveLength(0);
    expect(transport().getAttribute("aria-label")).toBe("Play music");
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(contexts).toHaveLength(0);
  });

  it("starts on the first gesture outside the player when autoplay is refused", async () => {
    autoplayAllowed = false;
    await mount();
    expect(transport().getAttribute("aria-label")).toBe("Play music");

    autoplayAllowed = true;
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    await flush();
    expect(context().state).toBe("running");
    expect(transport().getAttribute("aria-label")).toBe("Pause music");
  });

  it("slides the play tab out after the grace delay while autoplay stays refused", async () => {
    autoplayAllowed = false;
    await mount();
    expect(tabShown()).toBe(false);
    expect(playTab().getAttribute("aria-hidden")).toBe("true");
    expect(playTab().inert).toBe(true);

    await settle();
    expect(tabShown()).toBe(true);
    expect(playTab().getAttribute("aria-hidden")).toBeNull();
    expect(playTab().inert).toBe(false);
    expect(playTab().getAttribute("aria-label")).toBe("Play music");
  });

  it("keeps the play tab in when autoplay runs", async () => {
    await mount();
    await settle();
    expect(tabShown()).toBe(false);
  });

  it("keeps the play tab in when audio-paused is set", async () => {
    autoplayAllowed = false;
    window.localStorage.setItem("audio-paused", "true");
    await mount();
    await settle();
    expect(tabShown()).toBe(false);
  });

  it("starts playback from the play tab and slides it back in", async () => {
    autoplayAllowed = false;
    await mount();
    await settle();

    autoplayAllowed = true;
    await act(async () => {
      playTab().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      playTab().click();
    });
    await flush();
    expect(context().state).toBe("running");
    expect(contexts).toHaveLength(1);
    expect(transport().getAttribute("aria-label")).toBe("Pause music");
    expect(tabShown()).toBe(false);
  });

  it("slides the play tab back in when a gesture elsewhere starts the music", async () => {
    autoplayAllowed = false;
    await mount();
    await settle();

    autoplayAllowed = true;
    await act(async () => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
    });
    await flush();
    expect(tabShown()).toBe(false);
  });

  it("does not show the play tab when playback is resumed after a pause", async () => {
    await mount();
    await act(async () => transport().click());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 40)));
    await act(async () => transport().click());
    await settle();
    expect(tabShown()).toBe(false);
  });

  it("alternates bg3 and bg4 every fifteen seconds on the audio clock", async () => {
    await mount();
    expect(shots()).toEqual([]);

    context().currentTime = 14.5;
    await tick();
    expect(shots()).toEqual([{ id: 3, at: 15 }]);

    context().currentTime = 29.5;
    await tick();
    context().currentTime = 44.5;
    await tick();
    expect(shots()).toEqual([
      { id: 3, at: 15 },
      { id: 4, at: 30 },
      { id: 3, at: 45 },
    ]);
  });

  it("schedules no one-shots while paused and skips the ones it missed", async () => {
    await mount();
    await act(async () => transport().click());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 40)));

    context().currentTime = 14.5;
    await tick();
    expect(shots()).toEqual([]);

    await act(async () => transport().click());
    await flush();
    context().currentTime = 32;
    await tick();
    expect(shots()).toEqual([]);
    context().currentTime = 44.5;
    await tick();
    expect(shots()).toEqual([{ id: 3, at: 45 }]);
  });

  it("stops the source and closes the context on unmount", async () => {
    await mount();
    await act(async () => root?.unmount());
    root = null;

    expect(context().sources[0]?.stopped).toBe(1);
    expect(context().closed).toBe(true);
  });

  it("renders an inert transport without Web Audio", async () => {
    Reflect.deleteProperty(window, "AudioContext");
    await mount();

    await act(async () => transport().click());
    expect(transport().getAttribute("aria-label")).toBe("Play music");
  });

  it("hides the volume bar only from md up and keeps the toggle off mobile", async () => {
    window.localStorage.setItem("audio-volume-hidden", "true");
    await mount();

    const slider = host.querySelector('[aria-label="Music volume"]');
    const toggle = host.querySelector('button[aria-label="Show volume"]');
    expect(slider?.classList.contains("md:hidden")).toBe(true);
    expect(toggle?.classList.contains("hidden")).toBe(true);
    expect(toggle?.classList.contains("md:grid")).toBe(true);
  });
});
