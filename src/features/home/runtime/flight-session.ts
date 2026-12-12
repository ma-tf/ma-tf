import { frameAt, type FlightFrame, type FlightRoute } from "@features/home/runtime/flight-path";

type FlightPhase = "planned" | "prepared" | "swapping" | "animating" | "landed" | "abandoned";

export type Flight<T> = {
  readonly route: FlightRoute;
  readonly detail: T;
  readonly phase: FlightPhase;
};

type Entry<T> = { route: FlightRoute; detail: T; phase: FlightPhase; launchedAt?: number };

type FlightSession<T> = {
  begin(route: FlightRoute, detail: T): Flight<T>;
  current(): Flight<T> | undefined;
  flying(): Flight<T> | undefined;
  prepare(flight: Flight<T>): Flight<T> | undefined;
  swap(flight: Flight<T>): Flight<T> | undefined;
  animate(flight: Flight<T>): Flight<T> | undefined;
  advance(flight: Flight<T>, time: number): number | undefined;
  abandon(flight?: Flight<T>): Flight<T> | undefined;
  land(flight?: Flight<T>): Flight<T> | undefined;
  progress(time: number): { flight: Flight<T>; t: number } | undefined;
  frame(time: number): FlightFrame | undefined;
};

export function createFlightSession<T>(): FlightSession<T> {
  let current: Entry<T> | undefined;

  // Refusing any flight but the current one makes a stale navigation's swap, ready or landing
  // a no-op.
  const move = (flight: Flight<T>, from: FlightPhase, to: FlightPhase) => {
    if (flight !== current || current.phase !== from) return undefined;
    current.phase = to;
    return current;
  };

  const end = (flight: Flight<T> | undefined, phase: "landed" | "abandoned") => {
    if (!current || (flight && flight !== current)) return undefined;
    const ended = current;
    ended.phase = phase;
    current = undefined;
    return ended;
  };

  const elapsed = ({ route, launchedAt }: Entry<T>, time: number) =>
    launchedAt === undefined ? 0 : Math.min(Math.max(time - launchedAt, 0), route.ms);

  const flying = () =>
    current?.phase === "swapping" || current?.phase === "animating" ? current : undefined;

  return {
    begin(route, detail) {
      end(undefined, "abandoned");
      current = { route, detail, phase: "planned" };
      return current;
    },
    current: () => current,
    flying,
    prepare: (flight) => move(flight, "planned", "prepared"),
    swap: (flight) => move(flight, "prepared", "swapping"),
    animate: (flight) => move(flight, "swapping", "animating"),
    advance(flight, time) {
      if (flight !== current || current.phase !== "animating") return undefined;
      current.launchedAt ??= time;
      return elapsed(current, time);
    },
    abandon: (flight) => end(flight, "abandoned"),
    land: (flight) => end(flight, "landed"),
    progress(time) {
      const flight = flying();
      return flight && { flight, t: elapsed(flight, time) / flight.route.ms };
    },
    frame(time) {
      const flight = flying();
      return flight && frameAt(flight.route, elapsed(flight, time) / flight.route.ms);
    },
  };
}
