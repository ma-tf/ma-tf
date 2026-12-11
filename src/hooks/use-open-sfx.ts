import { playSfx } from "@lib/sfx";
import { useEffect, useRef } from "react";

const OPEN_CENTS = 25;

export function useOpenSfx(open: boolean) {
  const previous = useRef(open);

  useEffect(() => {
    if (previous.current === open) return;
    previous.current = open;
    playSfx("clickAlt", { cents: open ? OPEN_CENTS : -OPEN_CENTS });
  }, [open]);
}
