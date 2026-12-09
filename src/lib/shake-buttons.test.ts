import { startShakeButtons } from "@lib/shake-buttons";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

function fakeImage() {
  const classes = new Set<string>();
  return {
    getBoundingClientRect: () => ({ width: 128, height: 128 }),
    classList: {
      add: (name: string) => {
        classes.add(name);
      },
      remove: (name: string) => {
        classes.delete(name);
      },
      contains: (name: string) => classes.has(name),
    },
  };
}

const SOUND = "/shutter.ogg";

function fakeButton(
  image: { getBoundingClientRect: () => unknown } | null,
  dataset: Record<string, string> = {},
) {
  let handler: (() => void) | undefined;
  return {
    dataset,
    querySelector: () => image,
    addEventListener: (_type: string, next: () => void) => {
      handler = next;
    },
    click: () => handler?.(),
  };
}

type FakeAudio = {
  src: string;
  preload: string;
  currentTime: number;
  playbackRate: number;
  preservesPitch: boolean;
  play: () => Promise<void>;
};

let instances: FakeAudio[] = [];

function onlyInstance(): FakeAudio {
  const [instance] = instances;
  if (!instance) throw new Error("expected one audio element");
  return instance;
}

beforeEach(() => {
  instances = [];
  class StubAudio implements FakeAudio {
    src: string;
    preload = "";
    currentTime = 0;
    playbackRate = 1;
    preservesPitch = true;
    play = vi.fn(() => Promise.resolve());
    addEventListener = vi.fn();

    constructor(src: string) {
      this.src = src;
      instances.push(this);
    }
  }
  vi.stubGlobal("Audio", StubAudio);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("startShakeButtons", () => {
  it("replays the shake on every click", () => {
    const image = fakeImage();
    const button = fakeButton(image);
    const root = { querySelectorAll: () => [button] };
    startShakeButtons(root as unknown as ParentNode);

    button.click();
    expect(image.classList.contains("animate-bird-shake")).toBe(true);

    image.classList.remove("animate-bird-shake");
    button.click();
    expect(image.classList.contains("animate-bird-shake")).toBe(true);
  });

  it("plays the sound from the first click", () => {
    const button = fakeButton(fakeImage(), { shakeSound: SOUND });
    const root = { querySelectorAll: () => [button] };
    startShakeButtons(root as unknown as ParentNode);

    button.click();

    const audio = onlyInstance();
    expect(audio.src).toBe(SOUND);
    expect(audio.preload).toBe("auto");
    expect(audio.play).toHaveBeenCalledOnce();
  });

  it("restarts the sound when clicked again", () => {
    const button = fakeButton(fakeImage(), { shakeSound: SOUND });
    const root = { querySelectorAll: () => [button] };
    startShakeButtons(root as unknown as ParentNode);

    button.click();
    onlyInstance().currentTime = 0.9;
    button.click();

    expect(onlyInstance().currentTime).toBe(0);
    expect(onlyInstance().play).toHaveBeenCalledTimes(2);
  });

  it("plays each button at its own rate and pitch", () => {
    const tuned = fakeButton(fakeImage(), { shakeSound: SOUND, playbackRate: "0.98" });
    const untuned = fakeButton(fakeImage(), { shakeSound: SOUND });
    const root = { querySelectorAll: () => [tuned, untuned] };
    startShakeButtons(root as unknown as ParentNode);

    tuned.click();
    expect(onlyInstance().playbackRate).toBe(0.98);
    expect(onlyInstance().preservesPitch).toBe(false);

    untuned.click();
    expect(onlyInstance().playbackRate).toBe(1);
  });

  it("shares one audio element per sound", () => {
    const root = {
      querySelectorAll: () => [
        fakeButton(fakeImage(), { shakeSound: SOUND }),
        fakeButton(fakeImage(), { shakeSound: SOUND }),
      ],
    };
    startShakeButtons(root as unknown as ParentNode);

    expect(instances).toHaveLength(1);
  });

  it("shakes silently when the button has no sound", () => {
    const image = fakeImage();
    const button = fakeButton(image);
    const root = { querySelectorAll: () => [button] };
    startShakeButtons(root as unknown as ParentNode);

    button.click();

    expect(instances).toHaveLength(0);
    expect(image.classList.contains("animate-bird-shake")).toBe(true);
  });

  it("binds each button once when started again", () => {
    const button = fakeButton(fakeImage(), { shakeSound: SOUND });
    const root = { querySelectorAll: () => [button] };
    startShakeButtons(root as unknown as ParentNode);
    startShakeButtons(root as unknown as ParentNode);

    button.click();

    expect(onlyInstance().play).toHaveBeenCalledOnce();
  });

  it("does nothing when the page has no shake buttons", () => {
    startShakeButtons({ querySelectorAll: () => [] } as unknown as ParentNode);

    expect(instances).toHaveLength(0);
  });

  it("ignores clicks when the button has no child", () => {
    const button = fakeButton(null);
    const root = { querySelectorAll: () => [button] };
    startShakeButtons(root as unknown as ParentNode);

    expect(() => button.click()).not.toThrow();
  });
});
