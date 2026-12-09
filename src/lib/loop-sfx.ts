import { loopSeconds, loopSfx, type SfxName } from "@lib/sfx";

type LoopName = Extract<SfxName, "resolve" | "typewriter">;

const loops = new Map<LoopName, { active: number; stop: () => void }>();

export function loopMs(name: LoopName): number {
  return (loopSeconds(name) ?? 0) * 1000;
}

export function holdLoopSfx(name: LoopName): () => void {
  const loop = loops.get(name) ?? { active: 0, stop: () => {} };
  loops.set(name, loop);
  loop.active += 1;
  if (loop.active === 1) loop.stop = loopSfx(name);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    loop.active -= 1;
    if (loop.active > 0) return;
    loop.stop();
    loop.stop = () => {};
  };
}
