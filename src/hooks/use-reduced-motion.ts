import { prefersReducedMotion, REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}
