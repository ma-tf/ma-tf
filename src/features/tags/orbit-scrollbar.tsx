import { useOrbit } from "@features/tags/orbit-context";

const BASE_ANGLE = -Math.PI / 2;
const FLATNESS = 0.62;
const THUMB_RADIUS = 1;

type OrbitScrollbarProps = {
  rotation: number;
  totalSpan: number;
  radius: number;
  offset: number;
};

export function OrbitScrollbar({ rotation, totalSpan, radius, offset }: OrbitScrollbarProps) {
  const { startAngle, arcSize } = useOrbit();
  const trackRadius = radius + offset;
  const rx = trackRadius;
  const ry = trackRadius * FLATNESS;

  const progress = (((rotation % totalSpan) + totalSpan) % totalSpan) / totalSpan;
  const thumbAngle = BASE_ANGLE + startAngle + progress * arcSize;
  const thumbX = Math.cos(thumbAngle) * rx;
  const thumbY = Math.sin(thumbAngle) * ry;

  const startAngleDeg = BASE_ANGLE + startAngle;
  const endAngle = BASE_ANGLE + startAngle + arcSize;
  const startX = Math.cos(startAngleDeg) * rx;
  const startY = Math.sin(startAngleDeg) * ry;
  const endX = Math.cos(endAngle) * rx;
  const endY = Math.sin(endAngle) * ry;

  const largeArc = arcSize > Math.PI ? 1 : 0;
  const pathD = `M ${startX} ${startY} A ${rx} ${ry} 0 ${largeArc} 1 ${endX} ${endY}`;

  return (
    <svg
      className="pointer-events-none absolute inset-0 animate-fade-in overflow-visible animation-delay-1000"
      aria-hidden
    >
      <path d={pathD} fill="none" stroke="var(--border)" strokeWidth={2} opacity={0.4} />
      <circle cx={thumbX} cy={thumbY} r={THUMB_RADIUS} fill="var(--foreground)" />
    </svg>
  );
}
