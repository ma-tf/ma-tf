import type { MouseEvent } from "react";

import { NavButton } from "@components/nav-button";
import { startMusic } from "@lib/client/music";
import { prefersReducedMotion } from "@lib/client/reduced-motion";
import { isGreeting, markGreeted } from "@lib/root-state";
import { navigate } from "astro:transitions/client";
import { useEffect } from "react";

const LEAVE_FALLBACK_MS = 900;

function shelter(overlay: Element | null, inert: boolean) {
  for (const element of Array.from(document.body.children)) {
    if (element !== overlay) (element as HTMLElement).inert = inert;
  }
}

export function GreetingEnter({ overlay = false }: { overlay?: boolean }) {
  useEffect(() => {
    if (!overlay || !isGreeting()) return;
    const root = document.querySelector("[data-greeting-overlay]");
    shelter(root, true);
    return () => shelter(root, false);
  }, [overlay]);

  const leave = (event: MouseEvent<HTMLAnchorElement>) => {
    const modified = [
      event.button !== 0,
      event.metaKey,
      event.ctrlKey,
      event.shiftKey,
      event.altKey,
    ].some(Boolean);
    markGreeted();
    if (!overlay && modified) return;
    // This click is the user activation: it primes a resumed AudioContext for the header to adopt.
    startMusic();
    const root = overlay ? event.currentTarget.closest("[data-greeting-overlay]") : null;
    const page = prefersReducedMotion()
      ? null
      : event.currentTarget.closest<HTMLElement>("[data-greeting-page]");
    if (!overlay && !page) return;
    event.preventDefault();

    let fallback = 0;
    const ended = (end: TransitionEvent) => {
      if (end.target === page && end.propertyName === "opacity") go();
    };
    const go = () => {
      window.clearTimeout(fallback);
      page?.removeEventListener("transitionend", ended);
      if (!overlay) {
        void navigate("/");
        return;
      }
      shelter(root, false);
      delete document.documentElement.dataset.greeting;
    };
    if (!page) {
      go();
      return;
    }
    if (page.hasAttribute("data-leaving")) return;
    page.addEventListener("transitionend", ended);
    fallback = window.setTimeout(go, LEAVE_FALLBACK_MS);
    page.setAttribute("data-leaving", "");
  };

  return (
    <NavButton href="/" variant="outline" data-greeting-enter="" onClick={leave}>
      Enter
    </NavButton>
  );
}
