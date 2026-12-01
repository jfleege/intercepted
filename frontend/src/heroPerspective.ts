type Point = [number, number];

const yaw = 10 * Math.PI / 180;
const elevation = 25 * Math.PI / 180;
const cameraDistance = 1000;
const cosYaw = Math.cos(yaw);
const sinYaw = Math.sin(yaw);
const cosElevation = Math.cos(elevation);
const sinElevation = Math.sin(elevation);

// Orbit the field from the near sideline. All turf, seating and animation share the camera.
export function project(x: number, y: number, height = 0): Point {
  const along = x - 320;
  const across = y - 200;
  const right = along * cosYaw + across * sinYaw;
  const away = along * sinYaw - across * cosYaw;
  const scale = 1330 / (cameraDistance + away * cosElevation - height * sinElevation);
  return [
    575 + right * scale,
    236 - (away * sinElevation + height * cosElevation) * scale,
  ];
}

export const point = ([x, y]: Point) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
export const polygon = (points: Point[]) => points.map(point).join(' ');
export const pitch = (left: number, top: number, right: number, bottom: number) =>
  polygon([project(left, top), project(right, top), project(right, bottom), project(left, bottom)]);

export function surfaceTransform(x: number, y: number) {
  const [left, top] = project(x, y);
  const [alongX, alongY] = project(x + 1, y);
  const [acrossX, acrossY] = project(x, y + 1);
  return `matrix(${alongX - left} ${alongY - top} ${acrossX - left} ${acrossY - top} ${left} ${top})`;
}

// Formations use absolute M, L and Q commands in field coordinates.
export const projectRoute = (path: string) =>
  path.replace(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g, (_, x, y) => point(project(Number(x), Number(y))));
