import type { ComponentProps } from "react";

import { cn } from "cn";

type ShakeButtonProps = Omit<ComponentProps<"button">, "type"> & {
  sound?: string;
  playbackRate?: number;
};

export function ShakeButton({ sound, playbackRate, className, ...props }: ShakeButtonProps) {
  return (
    <button
      type="button"
      data-shake
      data-shake-sound={sound}
      data-playback-rate={playbackRate}
      className={cn("cursor-pointer", className)}
      {...props}
    />
  );
}
