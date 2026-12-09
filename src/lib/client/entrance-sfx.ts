import { afterFlight, entranceDeclined } from "@lib/client/entrance";
import { playSfx, type SfxName } from "@lib/sfx";

const ENTRANCE_SOUNDS: Record<string, SfxName> = {
  fadeUpFade: "fadeUp",
  flickerIn: "flicker",
};
const FLIGHT_ATTRIBUTE = "data-flight";

type Cleanup = () => void;

export function startEntranceSfx(root: Document = document): Cleanup {
  let stopWaiting: Cleanup | undefined;
  const held = new Set<SfxName>();

  const onAnimationStart = (event: Event) => {
    const { animationName, target } = event as AnimationEvent;
    const name = ENTRANCE_SOUNDS[animationName];
    if (!name || entranceDeclined(root)) return;
    const timing = (target as Element)
      .getAnimations?.()
      .find((item) => (item as CSSAnimation).animationName === animationName)
      ?.effect?.getTiming();
    if (timing?.duration === 0) return;
    if (!root.documentElement.hasAttribute(FLIGHT_ATTRIBUTE)) {
      playSfx(name);
      return;
    }
    held.add(name);
    stopWaiting ??= afterFlight(() => {
      stopWaiting = undefined;
      for (const sound of held) playSfx(sound);
      held.clear();
    }, root);
  };

  root.addEventListener("animationstart", onAnimationStart, true);
  return () => {
    root.removeEventListener("animationstart", onAnimationStart, true);
    stopWaiting?.();
    stopWaiting = undefined;
    held.clear();
  };
}
