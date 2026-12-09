import type { MouseEvent } from "react";

import { NavButton } from "@components/nav-button";
import { prefersReducedMotion } from "@lib/client/reduced-motion";
import { navigate } from "astro:transitions/client";

const LEAVE_FALLBACK_MS = 900;

export function GreetingEnter() {
  const leave = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const page = event.currentTarget.closest<HTMLElement>("[data-greeting-page]");
    if (!page || prefersReducedMotion()) return;
    event.preventDefault();

    let left = false;
    const go = () => {
      if (left) return;
      left = true;
      void navigate("/");
    };
    page.addEventListener("transitionend", (end) => {
      if (end.target === page && end.propertyName === "opacity") go();
    });
    window.setTimeout(go, LEAVE_FALLBACK_MS);
    page.setAttribute("data-leaving", "");
  };

  return (
    <NavButton href="/" variant="outline" data-greeting-enter="" onClick={leave}>
      Enter
    </NavButton>
  );
}
