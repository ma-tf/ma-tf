import { flightRoute } from "@features/home/runtime/flight";
import { frameAt } from "@features/home/runtime/flight-path";
import { createFlightSession } from "@features/home/runtime/flight-session";
import { describe, expect, it } from "vite-plus/test";

const viewport = { width: 1920, height: 1080 };
const route = (from: string, to: string) => {
  const planned = flightRoute({
    from: new URL(from, "https://m4t.tf"),
    to: new URL(to, "https://m4t.tf"),
    reducedMotion: false,
    viewport,
  });
  if (!planned) throw new Error(`${from} to ${to} does not fly`);
  return planned;
};
const forward = route("/", "/blog");
const back = route("/blog", "/");

const swappedFlight = () => {
  const session = createFlightSession<string>();
  const flight = session.begin(forward, "first");
  session.prepared(flight);
  session.swapped(flight);
  return { session, flight };
};

describe("createFlightSession", () => {
  it("flies a planned flight through each stage to its landing", () => {
    const session = createFlightSession<string>();
    const flight = session.begin(forward, "detail");

    expect(flight).toMatchObject({ route: forward, detail: "detail", phase: "planned" });
    expect(session.current()).toBe(flight);
    expect(session.frame(0)).toBeUndefined();

    expect(session.prepared(flight)).toBe(true);
    expect(session.flying()).toBeUndefined();
    expect(session.swapped(flight)).toBe(true);
    expect(session.flying()).toBe(flight);
    expect(session.frame(100)).toEqual(frameAt(forward, 0));
    expect(session.ready(flight)).toBe(true);
    expect(flight.phase).toBe("animating");

    expect(session.advance(flight, 1000)).toBe(0);
    expect(session.advance(flight, 1000 + forward.ms / 2)).toBe(forward.ms / 2);
    expect(session.frame(1000 + forward.ms / 2)).toEqual(frameAt(forward, 0.5));
    expect(session.advance(flight, 1000 + forward.ms * 2)).toBe(forward.ms);
    expect(session.frame(1000 + forward.ms * 2)).toEqual(frameAt(forward, 1));

    expect(session.land(flight)).toBe(flight);
    expect(flight.phase).toBe("landed");
    expect(session.current()).toBeUndefined();
    expect(session.frame(1000)).toBeUndefined();
    expect(session.advance(flight, 2000)).toBeUndefined();
  });

  it("starts the clock on the first frame after ready, not at the stale time ready sees", () => {
    const { session, flight } = swappedFlight();
    session.ready(flight);

    expect(session.frame(5000)).toEqual(frameAt(forward, 0));
    expect(session.advance(flight, 5400)).toBe(0);
    expect(session.frame(5400)).toEqual(frameAt(forward, 0));
    expect(session.advance(flight, 5850)).toBe(450);
    expect(session.frame(5850)).toEqual(frameAt(forward, 450 / forward.ms));
  });

  it("never runs the clock backwards from a frame stamped before the launch", () => {
    const { session, flight } = swappedFlight();
    session.ready(flight);
    session.advance(flight, 3000);

    expect(session.frame(2990)).toEqual(frameAt(forward, 0));
  });

  it("refuses stages out of order", () => {
    const session = createFlightSession<string>();
    const flight = session.begin(forward, "first");

    expect(session.swapped(flight)).toBe(false);
    expect(session.ready(flight)).toBe(false);
    expect(session.advance(flight, 0)).toBeUndefined();
    session.prepared(flight);
    expect(session.prepared(flight)).toBe(false);
    expect(flight.phase).toBe("prepared");
  });

  it("supersedes an older flight, so its stale ready, frames and landing do nothing", () => {
    const { session, flight: older } = swappedFlight();
    const newer = session.begin(back, "second");

    expect(older.phase).toBe("abandoned");
    expect(session.ready(older)).toBe(false);
    expect(session.advance(older, 100)).toBeUndefined();
    expect(session.land(older)).toBeUndefined();
    expect(session.current()).toBe(newer);
    expect(newer.phase).toBe("planned");
  });

  it("ignores an older flight that fails after a newer one begins", () => {
    const { session, flight: older } = swappedFlight();
    const newer = session.begin(back, "second");
    session.prepared(newer);
    session.swapped(newer);

    expect(session.failed(older)).toBe(false);
    expect(session.flying()).toBe(newer);
    expect(session.frame(0)).toEqual(frameAt(back, 0));
  });

  it("abandons a flight that fails before or after its ready", () => {
    for (const ready of [false, true]) {
      const { session, flight } = swappedFlight();
      if (ready) session.ready(flight);

      expect(session.failed(flight)).toBe(true);
      expect(flight.phase).toBe("abandoned");
      expect(session.current()).toBeUndefined();
      expect(session.failed(flight)).toBe(false);
      expect(session.land(flight)).toBeUndefined();
    }
  });

  it("lands whatever is current when no flight is named", () => {
    const { session, flight } = swappedFlight();

    expect(session.land()).toBe(flight);
    expect(session.land()).toBeUndefined();
  });
});
