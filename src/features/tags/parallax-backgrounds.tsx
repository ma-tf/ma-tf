import { CDN_BASE } from "@lib/cdn";

export function ParallaxBackgrounds() {
  return (
    <div
      aria-hidden="true"
      data-parallax-scroll
      data-parallax-scroll-distance={1}
      data-parallax-scroll-drift={1}
      className="tag-orbit-backdrop inset-0 -z-10 overflow-hidden md:absolute md:animate-none md:mask-none"
    >
      <div className="absolute -top-2.5 -left-2.5 h-270 w-360">
        <img
          data-parallax={6}
          src={`${CDN_BASE}/blog/tags-bg-1-small.avif`}
          alt=""
          fetchPriority="high"
          decoding="async"
          className="absolute top-0 left-0 max-w-none animate-fade-in animation-delay-100"
        />
        <img
          data-parallax={12}
          src={`${CDN_BASE}/blog/tags-bg-2-small.avif`}
          alt=""
          decoding="async"
          className="absolute top-0 left-0 max-w-none animate-fade-in animation-delay-300"
        />
        <img
          data-parallax={18}
          src={`${CDN_BASE}/blog/tags-bg-3-small.avif`}
          alt=""
          decoding="async"
          className="absolute top-1 left-1.25 max-w-none animate-fade-in animation-delay-500 dark:invert"
        />
        <img
          data-parallax={24}
          src={`${CDN_BASE}/blog/tags-bg-4-small.avif`}
          alt=""
          decoding="async"
          className="absolute top-0 left-0 max-w-none animate-fade-in animation-delay-700 dark:invert"
        />
      </div>
      <img
        data-parallax={30}
        src={`${CDN_BASE}/blog/tags-bg-5-small.avif`}
        alt=""
        decoding="async"
        className="absolute -top-2.5 right-5.25 hidden max-w-none animate-fade-in animation-delay-900 md:block dark:invert"
      />
    </div>
  );
}
