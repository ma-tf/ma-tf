import { gateEntrance } from "@lib/client/entrance";
import { playSfx, type SfxName } from "@lib/sfx";

const ENTRANCE_SOUNDS: Record<string, SfxName> = {
  fadeUpFade: "fadeUp",
  flickerIn: "flicker",
};

type Cleanup = () => void;

export function startEntranceSfx(root: Document = document): Cleanup {
  const owed = new Set<SfxName>();
  const waits = new Set<Cleanup>();

  const onAnimationStart = (event: Event) => {
    const { animationName, target } = event as AnimationEvent;
    const name = ENTRANCE_SOUNDS[animationName];
    if (!name) return;
    const timing = (target as Element)
      .getAnimations?.()
      .find((item) => (item as CSSAnimation).animationName === animationName)
      ?.effect?.getTiming();
    if (timing?.duration === 0) return;
    if (owed.has(name)) return;
    owed.add(name);
    let wait: Cleanup | undefined;
    wait = gateEntrance(
      () => {
        if (wait) waits.delete(wait);
        if (owed.delete(name)) playSfx(name);
      },
      { declined: "drop" },
      root,
    );
    if (owed.has(name)) waits.add(wait);
  };

  root.addEventListener("animationstart", onAnimationStart, true);
  return () => {
    root.removeEventListener("animationstart", onAnimationStart, true);
    for (const wait of waits) wait();
    waits.clear();
    owed.clear();
  };
}
