import { isSfxMuted, sfxAudio } from "@lib/sfx";

const SHAKE_SELECTOR = "[data-shake]";
const SHAKE_CLASS = "animate-bird-shake";

const bound = new WeakSet<Element>();

export function startShakeButtons(root: ParentNode = document): () => void {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(SHAKE_SELECTOR)).filter(
    (button) => !bound.has(button),
  );
  if (buttons.length === 0) return () => {};

  const sounds = new Map<string, HTMLAudioElement>();

  for (const button of buttons) {
    bound.add(button);
    const src = button.dataset.shakeSound;
    if (src && !sounds.has(src)) {
      const audio = sfxAudio(src);
      audio.preload = "auto";
      audio.preservesPitch = false;
      sounds.set(src, audio);
    }

    button.addEventListener("click", () => {
      const audio = src ? sounds.get(src) : undefined;
      if (audio) {
        audio.currentTime = 0;
        audio.playbackRate = Number(button.dataset.playbackRate ?? 1);
        if (!isSfxMuted()) void audio.play().catch(() => {});
      }

      const target = button.querySelector<HTMLElement>(":scope > *");
      if (!target) return;
      target.classList.remove(SHAKE_CLASS);
      void target.getBoundingClientRect();
      target.classList.add(SHAKE_CLASS);
    });
  }

  return () => {
    for (const audio of sounds.values()) audio.pause();
  };
}
