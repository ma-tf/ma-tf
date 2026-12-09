import { type SfxClip, sfxClip } from "@lib/sfx";

const SHAKE_SELECTOR = "[data-shake]";
const SHAKE_CLASS = "animate-bird-shake";

const bound = new WeakSet<Element>();

export function startShakeButtons(root: ParentNode = document): () => void {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(SHAKE_SELECTOR)).filter(
    (button) => !bound.has(button),
  );
  if (buttons.length === 0) return () => {};

  const sounds = new Map<string, SfxClip>();

  for (const button of buttons) {
    bound.add(button);
    const src = button.dataset.shakeSound;
    if (src && !sounds.has(src)) {
      sounds.set(src, sfxClip(src, { preservesPitch: false }));
    }

    button.addEventListener("click", () => {
      if (src) sounds.get(src)?.play(Number(button.dataset.playbackRate ?? 1));

      const target = button.querySelector<HTMLElement>(":scope > *");
      if (!target) return;
      target.classList.remove(SHAKE_CLASS);
      void target.getBoundingClientRect();
      target.classList.add(SHAKE_CLASS);
    });
  }

  return () => {
    for (const sound of sounds.values()) sound.stop();
  };
}
