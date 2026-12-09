import { type LoopSfx, loopSeconds, loopSfx, type SfxName } from "@lib/sfx";

type LoopName = Extract<SfxName, "resolve" | "typewriter">;

const loops = new Map<LoopName, { active: number; sound: LoopSfx | undefined }>();

export function loopMs(name: LoopName): number {
  return (loopSeconds(name) ?? 0) * 1000;
}

export function holdLoopSfx(name: LoopName): () => void {
  const loop = loops.get(name) ?? { active: 0, sound: undefined };
  loops.set(name, loop);
  loop.active += 1;
  if (!loop.sound?.playing()) {
    loop.sound?.stop();
    loop.sound = loopSfx(name);
  }
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    loop.active -= 1;
    if (loop.active > 0) return;
    loop.sound?.stop();
    loop.sound = undefined;
  };
}
