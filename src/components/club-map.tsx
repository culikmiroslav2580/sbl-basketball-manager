"use client";

import { useEffect, useRef, useState } from "react";
import { layoutMarkers } from "../lib/map-markers";
import { ClubLogo } from "./club-logo";
import { clubs } from "../data/clubs";
import { MAP_HEIGHT, MAP_WIDTH, slovakiaPath } from "../lib/slovakia-map";

export function ClubMap({ selectedId, onSelect }: {
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const [mapWidth, setMapWidth] = useState(MAP_WIDTH);
  useEffect(() => {
    if (!canvas.current) return;
    const observer = new ResizeObserver(([entry]) => setMapWidth(entry.contentRect.width));
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);
  const markers = layoutMarkers(mapWidth);

  return (
    <div className="relative" aria-label="Mapa klubov Slovenska">
      <div ref={canvas} className="relative mx-auto w-full" style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}>
        <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="absolute inset-0 size-full" role="img" aria-label="Hranica Slovenska; polohy klubov sú vyznačené tlačidlami">
          <defs><pattern id="map-dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="var(--color-primary)" opacity=".12" /></pattern></defs>
          <path d={slovakiaPath} fill="var(--color-panel)" stroke="var(--color-primary)" strokeOpacity=".35" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
          <path d={slovakiaPath} fill="url(#map-dots)" />
          <g fill="var(--color-muted)" fontSize="10" letterSpacing="3" opacity=".65"><text x="280" y="70">ČESKO</text><text x="650" y="45">POĽSKO</text><text x="405" y="470">MAĎARSKO</text></g>
        </svg>
        {clubs.map((club, index) => {
          const { mapX: x, mapY: y, offsetX, offsetY } = markers[index];
          const selected = selectedId === club.id;
          return (
            <div key={club.id} className="absolute" style={{ left: `${x / MAP_WIDTH * 100}%`, top: `${y / MAP_HEIGHT * 100}%` }}>
              {(Math.abs(offsetX) > 0.1 || Math.abs(offsetY) > 0.1) && <svg width="1" height="1" className="pointer-events-none absolute overflow-visible" aria-hidden="true"><line x1="0" y1="0" x2={offsetX} y2={offsetY} stroke={selected ? "var(--color-accent)" : "var(--color-primary)"} strokeWidth="1" strokeOpacity=".5" /><circle r="2.5" fill="var(--color-primary)" /></svg>}
              <button type="button" className="map-marker" style={{ left: offsetX, top: offsetY }} aria-label={`${club.name}, ${club.city}`} aria-pressed={selected} onClick={() => onSelect(club.id)} data-club-marker={club.id}>
                <ClubLogo club={club} variant="marker" decorative />
                <span className={`map-marker-label ${club.id === "slovan" ? "top-full bottom-auto! mt-2 mb-0!" : ""} ${mapWidth < 600 ? "sm:hidden" : ""} ${selected ? "text-accent-light!" : ""}`}>{club.id === "slovan" ? "BC Slovan" : club.id === "inter" ? "Inter Basket" : club.city}</span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-5 py-5 text-[10px] text-muted sm:px-7"><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-brand" />Klub<span className="ml-3 size-2 rounded-full bg-accent" />Tvoj výber</span><span>Geografická mapa · Natural Earth</span></div>
    </div>
  );
}
