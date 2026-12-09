import { frameAt, type FlightFrame, type FlightRoute } from "@features/home/runtime/flight-path";

export type FlightPhase = "planned" | "prepared" | "swapped" | "animating" | "landed" | "abandoned";

export type Flight<T> = {
  readonly route: FlightRoute;
  readonly detail: T;
  readonly phase: FlightPhase;
};

type Entry<T> = { route: FlightRoute; detail: T; phase: FlightPhase; launchedAt?: number };

export type FlightSession<T> = {
  begin(route: FlightRoute, detail: T): Flight<T>;
  current(): Flight<T> | undefined;
  flying(): Flight<T> | undefined;
  prepared(flight: Flight<T>): boolean;
  swapped(flight: Flight<T>): boolean;
  ready(flight: Flight<T>): boolean;
  advance(flight: Flight<T>, time: number): number | undefined;
  failed(flight: Flight<T>): boolean;
  land(flight?: Flight<T>): Flight<T> | undefined;
  frame(time: number): FlightFrame | undefined;
};

export function createFlightSession<T>(): FlightSession<T> {
  let current: Entry<T> | undefined;

  const move = (flight: Flight<T>, from: FlightPhase, to: FlightPhase) => {
    if (flight !== current || current.phase !== from) return false;
    current.phase = to;
    return true;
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
    current?.phase === "swapped" || current?.phase === "animating" ? current : undefined;

  return {
    begin(route, detail) {
      end(undefined, "abandoned");
      current = { route, detail, phase: "planned" };
      return current;
    },
    current: () => current,
    flying,
    prepared: (flight) => move(flight, "planned", "prepared"),
    swapped: (flight) => move(flight, "prepared", "swapped"),
    ready: (flight) => move(flight, "swapped", "animating"),
    advance(flight, time) {
      if (flight !== current || current.phase !== "animating") return undefined;
      current.launchedAt ??= time;
      return elapsed(current, time);
    },
    failed: (flight) => end(flight, "abandoned") !== undefined,
    land: (flight) => end(flight, "landed"),
    frame(time) {
      const flight = flying();
      return flight && frameAt(flight.route, elapsed(flight, time) / flight.route.ms);
    },
  };
}
