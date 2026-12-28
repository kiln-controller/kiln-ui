// Adds a series with a single point to the graph: where the kiln is now
export function addMarker(
  [x, y]: [number[], number[]],
  now: number,
  temperature: number | null
): [number[], (number | null)[], (number | null)[]] {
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
