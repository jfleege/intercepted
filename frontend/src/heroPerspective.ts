type Point = [number, number];

export function project(x: number, y: number, height = 0): Point {
  const depth = (y - 25) / 350;
  const scale = 0.99 + 0.51 * depth;
  return [
    575 + (x - 320) * scale + 43 * depth,
    149 + 234 * depth - 0.077 * (x - 320) - height * (0.9 + 0.2 * depth),
  ];
}

export const point = ([x, y]: Point) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
export const polygon = (points: Point[]) => points.map(point).join(' ');
export const pitch = (left: number, top: number, right: number, bottom: number) =>
  polygon([project(left, top), project(right, top), project(right, bottom), project(left, bottom)]);

// Formations use absolute M, L and Q commands in field coordinates.
export const projectRoute = (path: string) =>
  path.replace(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g, (_, x, y) => point(project(Number(x), Number(y))));
