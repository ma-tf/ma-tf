# ADR 035: Page Places Decide the Flight

## Context

The sphere flight's routing grew one case at a time: forward only when a
homepage title opened its section, back from any page to the homepage, and right
into or left home from About, Contact, Privacy and Developers. Everything else
faded, which left gaps. A supplementary page to a section faded where its
reverse flew right. CV was outside the sideways group, so its trips did not
reverse. The header or the command palette opened a section with a fade where a
title flew. Section to section always faded, though the sections sit side by
side on the ring.

## Decision

Every page has a place, and the flight depends only on the places of the two
pages, never on the link that was used. The header, the command palette, a title
and browser Back route alike, and the reverse trip plays the reverse flight.

- **Homepage**: `/`.
- **Section pages and section views**: at level 0, where their section sits on
  the ring: `/blog`, `/blog/<tag>`, `/projects`, `/photography`,
  `/vignettes`, `/vignettes/<slug>`, `/graphics` and `/music`.
- **Posts**: `/posts/<slug>`, at level 1, one sphere deeper straight ahead of
  Blog.
- **Supplementary pages**: About, CV, Contact, Privacy, Developers, in that
  order, to the right of every other page.
- 404 and 500 have no client router and never fly.

Reduced motion, a cross-origin navigation and the same page never fly. Otherwise
the first rule that matches wins:

1. Supplementary to supplementary flies sideways, right to a later page in the
   order and left to an earlier one.
2. Anything to a supplementary page flies sideways right (1400ms).
3. A supplementary page to any other page flies sideways left (1400ms).
4. The homepage to a section page, view or post flies forward (900ms) into that
   section's sphere; a post flies into Blog's.
5. A section page, view or post to the homepage flies back (900ms) from its
   section's sphere; any other page flies back from straight ahead.
6. Within a section, a change of level (Blog or a tag to a post, and back) flies
   forward or back (900ms) through the sphere straight ahead. The same level
   (Blog to a tag, tag to tag, vignette to vignette, post to post) keeps the root
   fade (150ms).
7. Between sections, at any level, the section pan (900ms) runs the sideways
   flight's three phases, scaled to 900ms, straight across the ring in the
   direction from where the origin's section sits to the destination's. The
   destination sphere starts just off-screen in that direction, the fog lifts,
   neither page fades, and the arriving page's entrances are finished
   (`data-motion="revisit"`).
8. Anything else keeps the root fade.

Rejected alternatives:

- Forward flights only from homepage titles: the same trip looked different by
  link, and Back from a section flew while the header link there faded.
- Fading between sections: the sections sit side by side on the ring, so a fade
  broke the space the flight builds.
- Leaving CV out of the supplementary group: CV is a page about the owner like
  About, and outside the group its trips did not reverse.
- Posts sharing Blog's sphere: Blog to a post would then fade between pages on
  one sphere, though a post reads one step deeper.

## Consequences

### Positive

- Every trip reverses, and a reader can predict the motion from where they are
  and where they go.
- The routing is one ordered list keyed by place, instead of per-link cases.

### Negative

- Section to section and Blog to a post are frequent navigations, and both now
  take 900ms instead of 150ms.
- Music's opaque background hides the sphere at rest, so its pans need a visual
  check that the pan reads at all.

## Applied To

- `src/features/home/runtime/flight.ts`
- `src/features/home/runtime/flight-path.ts`
- `src/features/home/runtime/flight.test.ts`,
  `src/features/home/runtime/flight-path.test.ts`
