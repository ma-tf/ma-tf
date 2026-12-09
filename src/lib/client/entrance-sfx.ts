import { afterFlight, entranceDeclined } from "@lib/client/entrance";
import { playSfx } from "@lib/sfx";

const FADE_UP_KEYFRAME = "fadeUpFade";
const FLIGHT_ATTRIBUTE = "data-flight";

type Cleanup = () => void;

export function startEntranceSfx(root: Document = document): Cleanup {
  let stopWaiting: Cleanup | undefined;

  const onAnimationStart = (event: Event) => {
    const { animationName, target } = event as AnimationEvent;
    if (animationName !== FADE_UP_KEYFRAME || entranceDeclined(root)) return;
    const timing = (target as Element)
      .getAnimations?.()
      .find((item) => (item as CSSAnimation).animationName === FADE_UP_KEYFRAME)
      ?.effect?.getTiming();
    if (timing?.duration === 0) return;
    if (!root.documentElement.hasAttribute(FLIGHT_ATTRIBUTE)) {
      playSfx("fadeUp");
      return;
    }
    stopWaiting ??= afterFlight(() => {
      stopWaiting = undefined;
      playSfx("fadeUp");
    }, root);
  };

  root.addEventListener("animationstart", onAnimationStart, true);
  return () => {
    root.removeEventListener("animationstart", onAnimationStart, true);
    stopWaiting?.();
    stopWaiting = undefined;
  };
}
