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

// The graph of the running schedule: what really happened until now, then the rest of the plan
export function kilnGraph(state: KilnState, now: number): KilnGraph {
  const { step, runtime, start_temperature, temperature, step_runtimes, remaining_hold = -1, finished_ago = -1 } = state;
  const { steps } = state.schedule;
  const finished = finished_ago >= 0;
  const start = now - runtime - (finished ? finished_ago : 0);

  // older kiln_api or broken thermocouple, show the original plan
  if (!step_runtimes || (temperature === null && !finished)) {
    return addMarker(scheduleGraph(steps, start, start_temperature), now, temperature);
  }

  const x = [start];
  const y = [start_temperature];

  // finished steps, the hold is at the end of the runtime
  let end = start;
  step_runtimes.slice(0, step).forEach((step_runtime, i) => {
    const [, target, hold] = steps[i];
    end += step_runtime;
    x.push(end - hold * 60, end);
    y.push(target, target);
  });

  if (finished || temperature === null) {
    return [x, y, x.map(() => null)];
  }

  // start of the current hold
  const holding = remaining_hold > 0;
  if (step < steps.length && holding) {
    const [, target, hold] = steps[step];
    x.push(now - (hold * 60 - remaining_hold));
    y.push(target);
  }

  // now
  const marker = x.length;
  x.push(now);
  y.push(temperature);

  // rest of the current step
  if (step < steps.length) {
    const [ramp, target, hold] = steps[step];
    if (holding) {
      x.push(now + remaining_hold);
      y.push(target);
    } else {
      const heating = step === 0 || target >= steps[step - 1][1];
      // 0 when the kiln is already past the target
      const distance = Math.max(0, heating ? target - temperature : temperature - target);
      const reached = now + (distance / ramp) * 3600;
      x.push(reached, reached + hold * 60);
      y.push(target, target);
    }
    // next steps, without their first point which is already there
    const [rest_x, rest_y] = scheduleGraph(steps.slice(step + 1), x[x.length - 1], target);
    x.push(...rest_x.slice(1));
    y.push(...rest_y.slice(1));
  }

  return [x, y, x.map((_, i) => (i === marker ? temperature : null))];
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
