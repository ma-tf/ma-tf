import { afterAll, vi } from "vite-plus/test";

vi.resetModules();

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  for (const { name } of Array.from(html.attributes)) html.removeAttribute(name);
  document.head.replaceChildren();
  document.body.replaceChildren();
  for (const { name } of Array.from(document.body.attributes)) document.body.removeAttribute(name);
  localStorage.clear();
  sessionStorage.clear();
});
