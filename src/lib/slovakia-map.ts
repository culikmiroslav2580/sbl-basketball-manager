import geometry from "../data/geo/slovakia.json";

export const MAP_WIDTH = 900;
export const MAP_HEIGHT = 500;
type Point = [number, number];

/** Spherical Mercator, applied identically to the boundary and WGS84 cities. */
function mercator(longitude: number, latitude: number): Point {
  const radians = Math.PI / 180;
  return [longitude * radians, Math.log(Math.tan(Math.PI / 4 + latitude * radians / 2))];
}

const polygons: number[][][][] = geometry.type === "Polygon"
  ? [geometry.coordinates as number[][][]]
  : geometry.coordinates as unknown as number[][][][];
const projected = polygons.flatMap((polygon) => polygon.flatMap((ring) => ring.map(([lon, lat]) => mercator(lon, lat))));
const minX = Math.min(...projected.map(([x]) => x));
const maxX = Math.max(...projected.map(([x]) => x));
const minY = Math.min(...projected.map(([, y]) => y));
const maxY = Math.max(...projected.map(([, y]) => y));
const scale = Math.min((MAP_WIDTH - 140) / (maxX - minX), (MAP_HEIGHT - 140) / (maxY - minY));
const offsetX = (MAP_WIDTH - (maxX - minX) * scale) / 2;
const offsetY = (MAP_HEIGHT - (maxY - minY) * scale) / 2;

export function projectCity(longitude: number, latitude: number): Point {
  const [x, y] = mercator(longitude, latitude);
  return [offsetX + (x - minX) * scale, offsetY + (maxY - y) * scale];
}

export const slovakiaPath = polygons.map((polygon) => polygon.map((ring) =>
  ring.map(([lon, lat], index) => {
    const [x, y] = projectCity(lon, lat);
    return `${index ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ") + " Z",
).join(" ")).join(" ");
