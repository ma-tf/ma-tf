import { gateEntrance } from "@lib/client/entrance";
import { playSfx, type SfxName } from "@lib/sfx";

// Keyed on the fade, not the move, so a `fade-move-delay-*` element still sounds once.
const ENTRANCE_SOUNDS: Record<string, SfxName> = {
  fadeUpFade: "fadeUp",
  flickerIn: "flicker",
};

type Cleanup = () => void;

export function startEntranceSfx(root: Document = document): Cleanup {
  const waits = new Map<SfxName, Cleanup>();

  const onAnimationStart = (event: Event) => {
    const { animationName, target } = event as AnimationEvent;
    const name = ENTRANCE_SOUNDS[animationName];
    if (!name) return;
    const timing = (target as Element)
      .getAnimations?.()
      .find((item) => (item as CSSAnimation).animationName === animationName)
      ?.effect?.getTiming();
    // A revisit finishes entrances at zero duration, yet animationstart still fires.
    if (timing?.duration === 0) return;
    // In a sphere flight undelayed fade-ups fire before landing; they collapse into one sound.
    if (waits.has(name)) return;
    let gated = false;
    const forget = () => {
      gated = true;
      waits.delete(name);
    };
    const wait = gateEntrance(
      () => {
        forget();
        playSfx(name);
      },
      { declined: "drop", dropped: forget },
      root,
    );
    if (!gated) waits.set(name, wait);
  };

  root.addEventListener("animationstart", onAnimationStart, true);
  return () => {
    root.removeEventListener("animationstart", onAnimationStart, true);
    for (const wait of waits.values()) wait();
    waits.clear();
  };
}
