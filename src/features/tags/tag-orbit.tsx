import type { Tag } from "@features/tags/tag-data";

import { Orbit } from "@features/tags/orbit";
import { OrbitProvider } from "@features/tags/orbit-context";
import { readStoredRotation, writeStoredRotation } from "@features/tags/orbit-storage";
import { TagLink } from "@features/tags/tags";
import { navigate } from "astro:transitions/client";
import { cn } from "cn";
import { useCallback, useMemo, useRef } from "react";

const ORBIT_ITEM_DELAYS = [
  "animation-delay-1100",
  "animation-delay-1150",
  "animation-delay-1200",
  "animation-delay-1250",
  "animation-delay-1300",
  "animation-delay-1350",
  "animation-delay-1400",
];

type TagOrbitProps = {
  tags: Tag[];
  selected: Tag | null;
};

export function TagOrbit({ tags, selected }: TagOrbitProps) {
  const rotationRef = useRef(0);
  const initialRotation = useMemo(() => readStoredRotation(), []);

  const openTag = useCallback(
    (tag: Tag | null) => {
      if (!tag) return;
      writeStoredRotation(rotationRef.current);
      void navigate(selected?.tag === tag.tag ? "/blog" : `/blog/${tag.tag}`);
    },
    [selected],
  );

  return (
    <OrbitProvider
      startAngle={95}
      endAngle={175}
      stepAngle={12.5}
      items={tags}
      getKey={(tag) => tag.tag}
      initialRotation={initialRotation}
    >
      <Orbit
        data-parallax={60}
        className="md:top-5 md:left-16"
        onSelect={openTag}
        onRotate={(rotation) => {
          rotationRef.current = rotation;
        }}
        renderItem={(tag: Tag, index) => (
          <TagLink
            className={cn("animate-fade-up", ORBIT_ITEM_DELAYS[index % ORBIT_ITEM_DELAYS.length])}
            data-sfx="hover click"
            data-sfx-enter="hover"
            href={selected?.tag === tag.tag ? "/blog" : `/blog/${tag.tag}`}
            onClick={(e) => {
              e.preventDefault();
              openTag(tag);
            }}
          >
            {tag.tag} ({tag.count})
          </TagLink>
        )}
      />
    </OrbitProvider>
  );
}
