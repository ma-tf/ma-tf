import { CDN_BASE } from "@lib/cdn";
import { sfxClip, type SfxClip } from "@lib/sfx";
import { useEffect, useRef } from "react";

const ROLL = "animate-rock-roll";

export function GreetingIcon() {
  const button = useRef<HTMLButtonElement>(null);
  const sound = useRef<SfxClip | null>(null);

  useEffect(() => {
    const clip = sfxClip(`${CDN_BASE}/misc/rock.ogg`);
    sound.current = clip;
    void clip.duration().then((seconds) => {
      if (seconds === undefined) return;
      button.current?.style.setProperty("--rock-duration", `${seconds * 800}ms`);
    });
    return () => clip.stop();
  }, []);

  const roll = () => {
    const element = button.current;
    if (!element) return;
    sound.current?.play();
    element.classList.remove(ROLL);
    element.getBoundingClientRect();
    element.classList.add(ROLL);
  };

  return (
    <button
      ref={button}
      type="button"
      aria-label="Roll the sphere"
      onClick={roll}
      onAnimationEnd={(event) => event.currentTarget.classList.remove(ROLL)}
      className="block cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <img src="/favicon.png" width="58" height="58" alt="" className="size-14.5" />
    </button>
  );
}
