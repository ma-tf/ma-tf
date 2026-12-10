import type { CSSProperties, ComponentProps, ReactNode, RefObject } from "react";

import { useOrbit } from "@features/tags/orbit-context";
import { frontItemIndex } from "@features/tags/orbit-engine";
import { OrbitScrollbar } from "@features/tags/orbit-scrollbar";
import { useItemRefs } from "@features/tags/use-item-refs";
import { useOrbitEngine } from "@features/tags/use-orbit-engine";
import { useStageRef } from "@features/tags/use-stage-ref";
import { playSfx } from "@lib/sfx";
import { cn } from "cn";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

const SCROLLBAR_OFFSET = -64;
const TOUCH_SENSITIVITY = 4;

type OrbitProps<T> = {
  renderItem: (item: T, index: number) => ReactNode;
  onSelect: (item: T) => void;
  onRotate?: (rotation: number) => void;
} & Omit<ComponentProps<"div">, "onSelect">;

function useOrbitInput({
  stageRef,
  applyWheel,
}: {
  stageRef: RefObject<HTMLDivElement | null>;
  applyWheel: (delta: number) => void;
}) {
  const touchStartY = useRef(0);

  const onWheelEvent = useEffectEvent((e: WheelEvent) => {
    e.preventDefault();
    applyWheel(e.deltaY);
  });

  const onTouchStart = useEffectEvent((e: TouchEvent) => {
    if (e.touches.length > 1) return;
    touchStartY.current = e.touches[0]?.clientY ?? 0;
  });

  const onTouchMove = useEffectEvent((e: TouchEvent) => {
    if (e.touches.length > 1) return;
    e.preventDefault();
    const clientY = e.touches[0]?.clientY ?? 0;
    const deltaY = clientY - touchStartY.current;
    applyWheel(deltaY * TOUCH_SENSITIVITY);
    touchStartY.current = clientY;
  });

  useEffect(() => {
    const el = stageRef.current;
    window.addEventListener("wheel", onWheelEvent, { passive: false });
    if (el) {
      el.addEventListener("touchstart", onTouchStart, { passive: true });
      el.addEventListener("touchmove", onTouchMove, { passive: false });
    }
    return () => {
      window.removeEventListener("wheel", onWheelEvent);
      if (el) {
        el.removeEventListener("touchstart", onTouchStart);
        el.removeEventListener("touchmove", onTouchMove);
      }
    };
  }, [stageRef]);
}

function useOrbitKeyboard<T>({
  nudge,
  getFrontIndex,
  onSelect,
}: {
  nudge: (delta: number) => void;
  getFrontIndex: () => number;
  onSelect: (item: T) => void;
}) {
  const { items, step } = useOrbit<T>();

  return useCallback(
    (e: React.KeyboardEvent) => {
      const activateFront = () => {
        const tag = items[getFrontIndex()];
        if (tag) onSelect(tag);
      };

      const handlers: Record<string, () => void> = {
        ArrowLeft: () => nudge(-step),
        ArrowRight: () => nudge(step),
        Enter: activateFront,
        " ": activateFront,
      };

      const handler = handlers[e.key];
      if (handler) {
        e.preventDefault();
        handler();
      }
    },
    [nudge, getFrontIndex, items, step, onSelect],
  );
}

export function Orbit<T>({
  renderItem,
  onSelect,
  onRotate,
  children,
  style,
  className,
  ...props
}: OrbitProps<T>) {
  const { startAngle, arcSize, step, items, getKey } = useOrbit<T>();
  const { itemRefs, setRef } = useItemRefs();
  const totalSpan = items.length * step;

  const { stageRef, radius } = useStageRef();
  const [rotation, setRotation] = useState(0);
  const frontRef = useRef<number | null>(null);

  const render = (rotation: number) => {
    const front = frontItemIndex(rotation, step, items.length);
    if (frontRef.current !== null && front !== frontRef.current) playSfx("pill");
    frontRef.current = front;
    stageRef.current?.style.setProperty("--rotation", `${rotation}rad`);
    setRotation(rotation);
    onRotate?.(rotation);
    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const raw = i * step + rotation;
      const wrapped = ((raw % totalSpan) + totalSpan) % totalSpan;
      const angle = -Math.PI / 2 + startAngle + wrapped;
      const depth = (Math.sin(angle) + 1) / 2;
      el.style.zIndex = String(Math.round(depth * items.length));
      el.style.visibility = wrapped < arcSize ? "visible" : "hidden";
    });
  };

  const { nudge, applyWheel, getFrontIndex } = useOrbitEngine(render);
  useOrbitInput({ stageRef, applyWheel });
  const onKeyDown = useOrbitKeyboard({ nudge, getFrontIndex, onSelect });

  return (
    <div
      {...props}
      ref={stageRef}
      className={cn(
        "orbit-stage relative h-svh w-full outline-none md:h-dvh",
        "focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      style={style}
      tabIndex={0}
      role="group"
      aria-label="Orbit. Use arrow keys to rotate, Enter to select."
      onKeyDown={onKeyDown}
    >
      {children}
      <OrbitScrollbar
        rotation={rotation}
        totalSpan={totalSpan}
        radius={radius}
        offset={SCROLLBAR_OFFSET}
      />
      {items.map((item, i) => (
        <div
          key={getKey(item, i)}
          ref={setRef(i)}
          style={{ "--index": i } as CSSProperties}
          className="orbit-item absolute top-0 left-0"
        >
          {renderItem(item, i)}
        </div>
      ))}
    </div>
  );
}
