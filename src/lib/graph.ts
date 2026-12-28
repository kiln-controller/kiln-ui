import type { KilnState, Schedule } from "./stores";

// timestamps, temperatures of the schedule, temperature of the kiln (only at the current time)
export type KilnGraph = [number[], (number | null)[], (number | null)[]];

// The graph of a schedule as planned, from the given time and temperature
export function scheduleGraph(steps: Schedule, start: number, temperature: number): [number[], number[]] {
  const x = [start];
  const y = [temperature];
  for (const [ramp, target, hold] of steps) {
    // don't break when dividing by zero
    const ramp_seconds = ramp === 0 ? 0 : (Math.abs(target - y[y.length - 1]) / ramp) * 3600;
    const reached = x[x.length - 1] + ramp_seconds;
    x.push(reached, reached + hold * 60);
    y.push(target, target);
  }
  return [x, y];
}

// The graph of the running schedule, with a marker where the kiln is
export function kilnGraph(state: KilnState, now: number): KilnGraph {
  const plan = scheduleGraph(state.schedule.steps, now - state.runtime, state.start_temperature);
  return addMarker(plan, now, state.temperature);
}

// Adds a series with a single point to the graph: where the kiln is now
function addMarker([x, y]: [number[], number[]], now: number, temperature: number | null): KilnGraph {
  // the first planned point after now, there is none when the kiln takes longer than planned
  const next = x.findIndex((time) => time > now);
  const index = next === -1 ? x.length : next;
  // planned temperature at this moment, on the line between the points around it
  let planned: number | null = null;
  if (index > 0 && index < x.length) {
    const progress = (now - x[index - 1]) / (x[index] - x[index - 1]);
    planned = y[index - 1] + progress * (y[index] - y[index - 1]);
  }
  const marker: (number | null)[] = x.map(() => null);
  marker.splice(index, 0, temperature);
  return [x.toSpliced(index, 0, now), [...y.slice(0, index), planned, ...y.slice(index)], marker];
}
