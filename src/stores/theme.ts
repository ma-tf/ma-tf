import { prefersReducedMotion } from "@lib/client/reduced-motion";
import { atom } from "nanostores";

type Theme = "light" | "dark";

const theme = atom<Theme>(
  typeof localStorage !== "undefined" && localStorage.getItem("theme") === "light"
    ? "light"
    : "dark",
);

function applyTheme(next: Theme) {
  theme.set(next);
  document.documentElement.classList.toggle("dark", next === "dark");
  localStorage.setItem("theme", next);
}

export function toggleTheme() {
  const next: Theme = theme.get() === "light" ? "dark" : "light";
  const reducedMotion = prefersReducedMotion();

  if (reducedMotion || typeof document.startViewTransition !== "function") {
    applyTheme(next);
    return;
  }

  const root = document.documentElement;
  root.dataset.themeSweep = "";
  const sweep = document.startViewTransition(() => applyTheme(next));
  void sweep.finished.finally(() => delete root.dataset.themeSweep);
}
