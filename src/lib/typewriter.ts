import { startScriptedEntrance, TYPEWRITER_SELECTOR } from "@lib/client/entrance";
import { fontsReady, SETTLED_FOLD_SELECTOR, settleFold } from "@lib/fold";
import { holdLoop } from "@lib/sfx";

const CHAR_INTERVAL = 6;
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const TYPEWRITER_CHAR_CLASS = "typewriter-char";
const TYPED_CLASS = "typewriter-char-typed";
const ACTIVE_CLASS = "typewriter-active";
const CARET_CLASS = "typewriter-caret";

type TypewriterOptions = {
  interval?: number;
  startDelay?: number;
  caret?: boolean;
  sound?: boolean;
  onFinish?: () => void;
};

type TypewriterHandle = {
  finish: () => void;
  cancel: () => void;
};

function split(node: Node, chars: HTMLElement[]) {
  if (node.nodeType === TEXT_NODE) {
    const fragment = document.createDocumentFragment();
    for (const character of (node.textContent ?? "").replace(/\s+/g, " ")) {
      const span = document.createElement("span");
      span.className = TYPEWRITER_CHAR_CLASS;
      span.textContent = character;
      fragment.append(span);
      chars.push(span);
    }
    node.parentNode?.replaceChild(fragment, node);
    return;
  }

  if (node.nodeType !== ELEMENT_NODE) return;

  for (const child of Array.from(node.childNodes)) split(child, chars);
}

export function finishTypeText(element: HTMLElement) {
  for (const character of Array.from(
    element.querySelectorAll<HTMLElement>(`.${TYPEWRITER_CHAR_CLASS}`),
  )) {
    character.classList.add(TYPED_CLASS);
  }

  for (const caret of Array.from(element.querySelectorAll(`.${CARET_CLASS}`))) caret.remove();
}

export function hideTypeText(element: HTMLElement) {
  element.classList.add(ACTIVE_CLASS);
  const chars = Array.from(element.querySelectorAll<HTMLElement>(`.${TYPEWRITER_CHAR_CLASS}`));
  if (chars.length === 0) split(element, chars);
  for (const character of chars) character.classList.remove(TYPED_CLASS);
  return chars;
}

export function typeText(element: HTMLElement, options: TypewriterOptions = {}): TypewriterHandle {
  const interval = options.interval ?? CHAR_INTERVAL;
  const caret = options.caret ?? true;

  const chars = hideTypeText(element);

  const caretNode = caret ? document.createElement("span") : null;
  if (caretNode) caretNode.className = CARET_CLASS;

  let index = 0;
  let timer = 0;
  let finished = false;
  let releaseSfx: (() => void) | undefined;
  const sounding = options.sound ?? false;

  const silence = () => {
    releaseSfx?.();
    releaseSfx = undefined;
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    for (let remaining = index; remaining < chars.length; remaining += 1) {
      chars[remaining]?.classList.add(TYPED_CLASS);
    }
    caretNode?.remove();
    silence();
    options.onFinish?.();
  };

  const cancel = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    caretNode?.remove();
    silence();
  };

  const reveal = () => {
    const character = chars[index];
    if (!character) {
      finish();
      return;
    }
    if (sounding && !releaseSfx) releaseSfx = holdLoop("typewriter");
    character.classList.add(TYPED_CLASS);
    if (caretNode) character.after(caretNode);
    index += 1;
    timer = window.setTimeout(reveal, interval);
  };

  timer = window.setTimeout(reveal, options.startDelay ?? 0);
  return { finish, cancel };
}

export function startTypewriter(): () => void {
  return startScriptedEntrance(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>(TYPEWRITER_SELECTOR));
    if (targets.length === 0 || targets.some((target) => target.classList.contains(ACTIVE_CLASS))) {
      return undefined;
    }

    for (const target of targets) hideTypeText(target);

    let current: TypewriterHandle | null = null;
    let waited = 0;
    let done = false;

    const settle = (target: HTMLElement) => {
      finishTypeText(target);
      target.dataset.typewriterDone = "";
    };

    // Measured only once the fonts load, since they change where a row falls.
    const measured = fontsReady().then(() => {
      if (done) return;
      settleFold();
      for (const target of targets) if (target.closest(SETTLED_FOLD_SELECTOR)) settle(target);
    });

    const typeFrom = (index: number, typed: () => void, first: boolean) => {
      if (done) return;
      const target = targets[index];
      if (!target) {
        done = true;
        typed();
        return;
      }
      if (target.dataset.typewriterDone !== undefined) {
        typeFrom(index + 1, typed, first);
        return;
      }
      const delay = Number(target.dataset.typewriterDelay ?? 0) || 0;
      current = typeText(target, {
        startDelay: first ? Math.max(0, delay - waited) : 0,
        caret: target.dataset.typewriterCaret !== "off",
        sound: true,
        onFinish: () => {
          target.dataset.typewriterDone = "";
          typeFrom(index + 1, typed, false);
        },
      });
    };

    return {
      play: () => {
        const playedAt = performance.now();
        return measured.then(() => {
          waited = performance.now() - playedAt;
          return new Promise<void>((typed) => typeFrom(0, typed, true));
        });
      },
      finish: () => {
        if (done) return;
        done = true;
        current?.cancel();
        for (const target of targets) settle(target);
      },
      cancel: () => {
        done = true;
        current?.cancel();
      },
    };
  });
}
