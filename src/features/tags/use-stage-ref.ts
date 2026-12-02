import { useOrbit } from "@features/tags/orbit-context";
import { useState, useEffect, useRef, useEffectEvent } from "react";

export function useStageRef() {
  const { startAngle, arcSize, step, items } = useOrbit();
  const totalSpan = items.length * step;
  const [radius, setRadius] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);

  // Measure radius on mount.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const styles = getComputedStyle(el);
      const fixedRadius = parseFloat(styles.getPropertyValue("--fixed-radius"));
      if (fixedRadius) {
        setRadius(fixedRadius);
        return;
      }
      const { width, height } = el.getBoundingClientRect();
      const padding = parseFloat(styles.getPropertyValue("--edge-padding")) || 96;
      setRadius(Math.max(0, Math.min(width, height) / 2 - padding));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const configEvent = useEffectEvent(() => {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty("--step", `${step}rad`);
    el.style.setProperty("--arc-size", `${arcSize}rad`);
    el.style.setProperty("--total-span", `${totalSpan}rad`);
    el.style.setProperty("--start-angle", `${startAngle}rad`);
  });

  useEffect(() => {
    stageRef.current?.style.setProperty("--radius", `${radius}px`);
    configEvent();
  }, [radius]);

  return { stageRef, radius };
}
