const COUNTED_KEY = "hits-counted";
const HEARTBEAT_MS = 30_000;

function post(apiOrigin: string, path: string): void {
  // A typed body: Astro's checkOrigin refuses a cross-site POST with no Content-Type as a form.
  void fetch(`${apiOrigin}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    keepalive: true,
  }).catch(() => {});
}

export function startHitsTracking(apiOrigin: string): void {
  if (navigator.webdriver) return;

  if (sessionStorage.getItem(COUNTED_KEY) === null) {
    sessionStorage.setItem(COUNTED_KEY, "true");
    post(apiOrigin, "/api/hits");
  }

  let timer: number | undefined;

  function stop(): void {
    if (timer === undefined) return;

    window.clearInterval(timer);
    timer = undefined;
  }

  function start(): void {
    stop();
    post(apiOrigin, "/api/presence");
    timer = window.setInterval(() => post(apiOrigin, "/api/presence"), HEARTBEAT_MS);
  }

  if (document.visibilityState === "visible") start();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      start();
    } else {
      stop();
    }
  });
}
