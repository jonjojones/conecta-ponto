// Hand-drawn wobble for map outlines, worked out once when the map loads.
// SVG noise filters gave the same look but had to be recomputed on every frame of a drag or zoom,
// which made the map slow; bending the lines themselves costs nothing after the first draw.

// Smooth pseudo-random noise in [-1, 1]: a few sine waves at unrelated angles and frequencies.
function noise(x, y, seed) {
  return (Math.sin(x * 1.07 + y * 0.31 + seed) * Math.cos(y * 0.93 - x * 0.27 + seed * 1.7)
    + 0.5 * Math.sin((x * 0.6 - y * 1.9) * 1.3 + seed * 2.3)
    + 0.35 * Math.cos((x * 2.7 + y * 2.2) + seed * 3.1)) / 1.85;
}

const round = value => Math.round(value * 10) / 10;

// Wobble a path made only of M, L and Z commands. Each segment is cut into pieces about `step`
// units long and every point is pushed by up to `amount` units, following noise with features
// about 1/frequency units wide, so the two edges of a street (drawn from the same path) wobble together.
export function sketchPath(d, { amount = 1.3, frequency = 0.05, step = 5, seed = 4 } = {}) {
  const shift = (x, y) => [round(x + amount * noise(x * frequency, y * frequency, seed)),
    round(y + amount * noise(x * frequency, y * frequency, seed + 11))];
  const out = [];
  let start = null;
  let last = null;
  for (const [, command, args] of d.matchAll(/([MLZ])([^MLZ]*)/gi)) {
    const upper = command.toUpperCase();
    if (upper === 'Z') {
      if (start && last) addLine(last, start, false);
      out.push('Z');
      last = start;
      continue;
    }
    const numbers = args.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    for (let index = 0; index + 1 < numbers.length; index += 2) {
      const point = [numbers[index], numbers[index + 1]];
      if (upper === 'M' && index === 0) {
        out.push(`M${shift(...point).join(' ')}`);
        start = point;
      } else addLine(last, point, true);
      last = point;
    }
  }
  return out.join('');

  function addLine(from, to, includeEnd) {
    const pieces = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / step));
    for (let piece = 1; piece <= (includeEnd ? pieces : pieces - 1); piece += 1) {
      const t = piece / pieces;
      out.push(`L${shift(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t).join(' ')}`);
    }
  }
}
