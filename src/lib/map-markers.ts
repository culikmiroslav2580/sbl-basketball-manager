import { clubs } from "../data/clubs";
import { MAP_HEIGHT, MAP_WIDTH, projectCity } from "./slovakia-map";

// Preferred callouts keep nearby clubs separate while retaining their city anchors.
const preferred: Record<string, { x: number; y: number }> = {
  slovan: { x: -14, y: 24 }, inter: { x: 17, y: -26 },
  prievidza: { x: -20, y: -20 }, handlova: { x: 22, y: 16 },
  svit: { x: -8, y: -14 }, "spisski-rytieri": { x: 11, y: 13 },
};

/** Resolve fixed-size touch targets in screen pixels without changing geography. */
export function layoutMarkers(width: number) {
  const height = width * MAP_HEIGHT / MAP_WIDTH;
  const placed: { x: number; y: number }[] = [];
  return clubs.map((club) => {
    const [mapX, mapY] = projectCity(club.coordinates.longitude, club.coordinates.latitude);
    const anchor = { x: mapX / MAP_WIDTH * width, y: mapY / MAP_HEIGHT * height };
    const offset = preferred[club.id] ?? { x: 0, y: 0 };
    let target = { x: anchor.x + offset.x, y: anchor.y + offset.y };
    if (width < 600) {
      // Nearest clear candidate, deterministic and bounded within the responsive map.
      let found = false;
      for (let radius = 0; radius <= 240 && !found; radius += 8) {
        const steps = radius === 0 ? 1 : 24;
        for (let step = 0; step < steps; step++) {
          const angle = step * Math.PI * 2 / steps;
          const candidate = {
            x: Math.max(26, Math.min(width - 26, anchor.x + offset.x + Math.cos(angle) * radius)),
            y: Math.max(26, Math.min(height - 26, anchor.y + offset.y + Math.sin(angle) * radius)),
          };
          if (placed.every((other) => Math.hypot(other.x - candidate.x, other.y - candidate.y) >= 50)) {
            target = candidate;
            found = true;
            break;
          }
        }
      }
    }
    placed.push(target);
    return { clubId: club.id, mapX, mapY, offsetX: target.x - anchor.x, offsetY: target.y - anchor.y };
  });
}
