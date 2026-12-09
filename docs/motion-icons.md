# Animated icons

`src/components/icons/**` holds hand-animated Phosphor icons installed as source
through the shadcn registry, so each file is ours to retune.

- Where an icon file lacks a weight, `resolveWeight` falls back to the regular
  geometry while the stroke width still follows the prop, so `weight="bold"` on
  a regular-only file gets a bold stroke over regular paths.
- Inside a padded button, the button runs `trigger="none"` and plays the icon
  through its ref from `onMouseEnter`: an SVG's hit area is its painted strokes,
  so a hover trigger on a 16px icon in a 32px button would leave the middle of
  the glass, the obvious place to aim, inert. Where the icon mounts at the
  moment it should play, `trigger="in-view"` is enough.
- `trigger` defaults to `hover`, which touch layouts never fire; a tap-driven
  call site wants `trigger="click"` or `"in-view"`.
- They are React client components: a `.astro` call site needs its own
  `client:*` directive.
- Icons in React-free hosts (the CV and GitHub chips, the motion control's
  reset icon) run CSS keyframes in `global.css` instead.

## Registry divergences

`shadcn add -o` overwrites these, so re-apply them after a refresh:

- `animated-icon.tsx` imports its React types directly (`SVGProps`,
  `RefAttributes`, `ForwardRefExoticComponent`), because
  `types/no-react-namespace` bans the `React.*` form.
- `animated-icon.tsx` guards the `parts[renderIndex]` and `m[tag]` lookups, and
  passes the built variants object straight to `variants` rather than spreading
  `.rest` and `.active` off it — `noUncheckedIndexedAccess` types both as
  possibly undefined.
- Icon files import the runtime as `@components/icons/animated-icon`; relative
  `./` imports are banned.
- `animated-icon.tsx` renders `m` inside
  `<LazyMotion features={domAnimation} strict>` instead of `motion`.
  `domAnimation` still carries `InViewFeature`, so `trigger="in-view"` works,
  while the layout and drag features drop out — 48kB off the command-menu
  island chunk. If an app-level `LazyMotion` ever appears, delete this one
  rather than nesting.

Installing another icon: the registry lists `animated-icon.json` as a
dependency, so every install prompts to overwrite the runtime (`-y` does not
answer that prompt — say yes, then `git checkout` it back), and each new icon
file imports the runtime as `./animated-icon`, which must be re-pointed.
`src/components/ui/command.tsx` also diverges from the shadcn registry by
rendering the animated glass in place of the static icon in the palette's input.
