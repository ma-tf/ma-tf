import {
  afterFlight,
  createScriptedEntrance,
  entranceDeclined,
  TYPEWRITER_SELECTOR,
} from "@lib/client/entrance";
import { prefersReducedMotion } from "@lib/client/reduced-motion";
import { holdLoopSfx } from "@lib/loop-sfx";

const CHAR_INTERVAL = 6;
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
export const TYPEWRITER_CHAR_CLASS = "typewriter-char";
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

function hideText(element: HTMLElement) {
  element.classList.add(ACTIVE_CLASS);
  const chars = Array.from(element.querySelectorAll<HTMLElement>(`.${TYPEWRITER_CHAR_CLASS}`));
  if (chars.length === 0) split(element, chars);
  for (const character of chars) character.classList.remove(TYPED_CLASS);
  return chars;
}

export function typeText(element: HTMLElement, options: TypewriterOptions = {}): TypewriterHandle {
  const interval = options.interval ?? CHAR_INTERVAL;
  const caret = options.caret ?? true;

  const chars = hideText(element);

  const caretNode = caret ? document.createElement("span") : null;
  if (caretNode) caretNode.className = CARET_CLASS;

  let index = 0;
  let timer = 0;
  let finished = false;
  let stopWaiting = () => {};
  let releaseSfx: (() => void) | undefined;
  const sounding = !prefersReducedMotion() && (options.sound ?? !entranceDeclined());

  const silence = () => {
    releaseSfx?.();
    releaseSfx = undefined;
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    stopWaiting();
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
    stopWaiting();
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
    if (sounding && !releaseSfx) releaseSfx = holdLoopSfx("typewriter");
    character.classList.add(TYPED_CLASS);
    if (caretNode) character.after(caretNode);
    index += 1;
    timer = window.setTimeout(reveal, interval);
  };

  stopWaiting = afterFlight(() => {
    timer = window.setTimeout(reveal, options.startDelay ?? 0);
  });
  return { finish, cancel };
}

export function startTypewriter(): () => void {
  if (entranceDeclined()) return () => {};

  const targets = Array.from(document.querySelectorAll<HTMLElement>(TYPEWRITER_SELECTOR));
  if (targets.length === 0 || targets.some((target) => target.classList.contains(ACTIVE_CLASS))) {
    return () => {};
  }

  for (const target of targets) hideText(target);

  let index = 0;
  let current: TypewriterHandle | null = null;
  let done = false;

  const end = () => {
    done = true;
    entrance.end();
  };

  const next = () => {
    if (done) return;
    const target = targets[index];
    if (!target) {
      end();
      return;
    }
    index += 1;
    current = typeText(target, {
      startDelay: index === 1 ? Number(target.dataset.typewriterDelay ?? 0) || 0 : 0,
      caret: target.dataset.typewriterCaret !== "off",
      onFinish: () => {
        target.dataset.typewriterDone = "";
        next();
      },
    });
  };

  const finish = () => {
    if (done) return;
    done = true;
    current?.cancel();
    for (const target of targets) {
      finishTypeText(target);
      target.dataset.typewriterDone = "";
    }
    end();
  };

  const entrance = createScriptedEntrance(finish);
  entrance.start();
  next();

  return () => {
    done = true;
    current?.cancel();
    entrance.cancel();
  };
}
