export type Point = { x: number; y: number };

export const DIGIT_TEMPLATES: Record<string, Point[]> = {
  '2': [{ x: .1, y: .2 }, { x: .28, y: .04 }, { x: .72, y: .04 }, { x: .91, y: .2 }, { x: .84, y: .39 }, { x: .1, y: .94 }, { x: .92, y: .94 }],
  '3': [{ x: .12, y: .08 }, { x: .77, y: .08 }, { x: .9, y: .27 }, { x: .54, y: .49 }, { x: .85, y: .53 }, { x: .92, y: .76 }, { x: .76, y: .94 }, { x: .1, y: .94 }],
  '4': [{ x: .68, y: .96 }, { x: .68, y: .04 }, { x: .08, y: .63 }, { x: .94, y: .63 }],
  '5': [{ x: .9, y: .06 }, { x: .2, y: .06 }, { x: .17, y: .44 }, { x: .72, y: .42 }, { x: .91, y: .58 }, { x: .85, y: .82 }, { x: .67, y: .95 }, { x: .12, y: .93 }],
  '6': [{ x: .82, y: .05 }, { x: .4, y: .16 }, { x: .14, y: .48 }, { x: .16, y: .77 }, { x: .37, y: .94 }, { x: .7, y: .94 }, { x: .88, y: .75 }, { x: .75, y: .57 }, { x: .2, y: .58 }],
  '7': [{ x: .08, y: .06 }, { x: .92, y: .06 }, { x: .4, y: .96 }],
  '8': [{ x: .52, y: .5 }, { x: .22, y: .39 }, { x: .19, y: .19 }, { x: .36, y: .04 }, { x: .68, y: .04 }, { x: .84, y: .2 }, { x: .79, y: .39 }, { x: .52, y: .5 }, { x: .2, y: .64 }, { x: .17, y: .82 }, { x: .35, y: .96 }, { x: .67, y: .96 }, { x: .84, y: .79 }, { x: .79, y: .62 }, { x: .52, y: .5 }],
  '9': [{ x: .78, y: .5 }, { x: .29, y: .49 }, { x: .13, y: .29 }, { x: .25, y: .08 }, { x: .57, y: .05 }, { x: .81, y: .21 }, { x: .8, y: .53 }, { x: .54, y: .85 }, { x: .2, y: .96 }],
};

function resample(points: Point[], count = 32): Point[] {
  let total = 0;
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    distances.push(total);
  }
  if (total < 1e-6) return Array.from({ length: count }, () => ({ x: 0, y: 0 }));

  const output: Point[] = [];
  for (let n = 0; n < count; n++) {
    const distance = total * n / (count - 1);
    let i = 1;
    while (i < distances.length - 1 && distances[i] < distance) i++;
    const span = distances[i] - distances[i - 1] || 1;
    const t = (distance - distances[i - 1]) / span;
    output.push({
      x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
      y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
    });
  }
  return output;
}

function normalize(points: Point[]): Point[] {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const side = Math.max(maxX - minX, maxY - minY) || 1e-3;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return points.map((point) => ({
    x: (point.x - centerX) / side + .5,
    y: (point.y - centerY) / side + .5,
  }));
}

export function recognizeDigit(points: Point[]): string | null {
  if (points.length < 8) return null;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const diagonal = Math.hypot(width, height) || 1;
  const pathLength = points.slice(1).reduce(
    (sum, point, index) => sum + Math.hypot(point.x - points[index].x, point.y - points[index].y),
    0,
  );
  const first = points[0];
  const last = points[points.length - 1];
  const closure = Math.hypot(first.x - last.x, first.y - last.y) / diagonal;
  const halfway = resample(points, 33)[16];
  const returnsToStartMidway = Math.hypot(first.x - halfway.x, first.y - halfway.y) / diagonal < .18;

  // A closed loop is the most reliable signal for 0; a tall narrow stroke is 1.
  if (closure < .28 && !returnsToStartMidway && pathLength / diagonal > 1.45 && width / height > .38 && width / height < 1.75) return '0';
  if (height > width * 1.18 && width / height < .42 && pathLength / diagonal > .62) return '1';

  const sample = resample(normalize(points));
  let bestDigit: string | null = null;
  let bestDistance = Infinity;
  for (const [digit, path] of Object.entries(DIGIT_TEMPLATES)) {
    const target = resample(path);
    let distance = 0;
    for (let i = 0; i < sample.length; i++) {
      distance += Math.hypot(sample[i].x - target[i].x, sample[i].y - target[i].y);
    }
    distance /= sample.length;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestDigit = digit;
    }
  }
  return bestDistance < .24 ? bestDigit : null;
}

export function appendRecognizedDigit(amount: string, digit: string): string | null {
  if (!/^\d$/.test(digit) || amount.length >= 9 || !/^\d*$/.test(amount)) return null;
  return amount + digit;
}
