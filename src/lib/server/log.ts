import type { WideEvent } from "@lib/server/wide-event";

const emitted = new WeakSet<WideEvent>();

export function log(event: WideEvent): void {
  if (emitted.has(event)) return;

  emitted.add(event);
  console.log(JSON.stringify(event));
}
