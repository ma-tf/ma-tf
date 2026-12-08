# Flight route and timing

How a [sphere flight](motion-transitions.md#sphere-flight) picks the spheres it
passes, how long it takes and how it moves along the way. The code is
`flightRoute` in `src/features/home/runtime/flight.ts` and `flight-path.ts`
beside it.

## Route

The pages' places form one graph, and a flight follows it:

- The homepage is the hub. Section pages and views hang off it, and posts hang
  off Blog.
- The supplementary pages form a row through the homepage: CV to its left;
  About, Contact, Privacy and Developers to its right.
- Two sections join directly, so a section pan crosses the ring without a
  detour through the homepage.

The spheres of the pages in between are the flight's waypoints. Blog to About
and Blog to CV pass the homepage's; Blog to Developers passes the homepage's,
About's, Contact's and Privacy's; About to CV runs straight through the
homepage's; a post to Music passes Blog's. A forward or back
flight keeps its own curve, so the homepage to a post flies through Blog's
sphere. The sideways flight and the section pan pass each waypoint at a
pulled-back view ([Sideways flight and section pan](motion-sideways.md#path)).

`flightFrame()` returns each waypoint's sphere in `passing`, beside the leaving
and arriving ones, and the sphere driver draws it. A passing sphere has no
content card. It fades in as the eye comes within four pulled-back eye
distances and is full from two, so the fade keeps its place on any screen
shape, and it is hidden while the eye is inside the sphere being left or the
destination's, or once its centre is behind the eye.

## Timing

A flight moves at one speed (`FLIGHT_SPEED`) along a perceptual length, after
van Wijk and Nuij's smooth zoom:

- Depth counts as the logarithm of the ratio of eye distances.
- A pan counts in widths of the sphere canvas's longer side at the pulled-back
  eye distance, weighted by `PAN_WEIGHT` (3.5).

Each straight run between turns counts the hypotenuse of its depth and pan.
A run's pan grows sublinearly, measured in steps along the row
(`sidewaysSpacing`): the first step counts in full, and the `n` steps beyond it
add `RUN_EXTRA × n ^ 0.75` (`RUN_EXPONENT`). A move to the next sphere keeps its
duration (1380ms on a desktop, 1120ms on a phone), and on any screen each
further sphere along the row adds about 230, 150 and then 130ms, so the camera
cruises faster on longer runs. The
duration is the length over the speed, stretched by the time the corners add
(below), and kept between 900ms and 2800ms. Without `PAN_WEIGHT`, the homepage
to a section and to About come out the same length, and the second would lose
its pan.

The 2800ms limit is set by Blog to About and Blog to CV (2640ms on a desktop),
whose homepage corner should keep its full braking; only the longest routes,
such as Blog to Developers and a post to Developers on a desktop, reach it.

## Speed profile

Forward and back keep their cubic curve. The sideways flight and the section
pan set a speed for each point along the curve's perceptual length, like a car
braking for bends:

- They start at 30% of cruise speed (`LAUNCH_SPEED`), so the cards move in the
  first frames, and reach cruise over the first 30% of the length.
- They brake at each sphere passed in proportion to how sharply the path turns
  there: a turn of 90° or more, such as back out of Blog and then right at the
  homepage, dips to 25% of cruise (`CORNER_SPEED`); a straight pass along the
  row keeps cruising. The dip is a cosine bump about 1.2 units of length wide
  (`CORNER_REACH`), narrowed so it never reaches past a neighbouring sphere.
- They slow to a stop over the last 30% of the length.

Each leg of the curve is measured by arc length, and the camera's world speed
is matched on both sides of every waypoint, so it carries through a waypoint
without a jump. The speed and its slope are continuous, so the camera never
jerks. A route's
clock integrates the inverse of that speed, so a corner adds time; a flight
with no corner takes as long as before. On a capped route the whole
profile speeds up evenly, so the corner keeps its depth.

## Jostle

The camera shakes slightly, as through light turbulence. Each axis sums three
sines (0.7, 1.3 and 2.3 Hz) with phases seeded from the two pages' paths, so a
route always shakes the same way. The amplitude is `JOSTLE_ANGLE` (0.006 rad)
of the distance to the nearest sphere ahead, times the current speed and
`sin(πt)`, so it calms at a corner. The speed counts as a share of cruise, so
a faster cruise on a long run does not shake harder. It is zero at both ends,
so a flight starts and lands exactly. Cards
and spheres read the same camera, so they shake together: up to about 4px at
1920×1080 and under 2px on a phone.
