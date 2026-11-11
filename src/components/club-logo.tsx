"use client";

import Image from "next/image";
import { useState } from "react";
import type { Club } from "../data/clubs";

const frames = {
  grid: "size-26 p-2",
  detail: "size-32 p-2",
  marker: "size-9 rounded-full p-0.5",
  list: "size-10 p-1",
} as const;
const sizes = { grid: 104, detail: 128, marker: 36, list: 40 } as const;

/** All clubs use identical frames per context, with untouched source proportions. */
export function ClubLogo({ club, variant = "grid", decorative = false }: {
  club: Pick<Club, "id" | "name" | "initials"> & { logo?: string };
  variant?: keyof typeof frames;
  decorative?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string | undefined>();
  const showImage = Boolean(club.logo && failedSource !== club.logo);

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-sm border border-white/10 bg-white/5 ${frames[variant]}`}
      data-club-logo-frame={club.id}
      data-logo-variant={variant}
      aria-hidden={decorative || undefined}
    >
      {showImage ? (
        <Image
          src={club.logo!}
          alt={decorative ? "" : `Logo klubu ${club.name}`}
          width={sizes[variant]}
          height={sizes[variant]}
          sizes={`${sizes[variant]}px`}
          className="block size-full object-contain object-center"
          onError={() => setFailedSource(club.logo)}
        />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-1 bg-surface text-center text-primary" role={decorative ? undefined : "img"} aria-label={decorative ? undefined : `${club.name} – logo nie je dostupné`}>
          <span className={variant === "marker" || variant === "list" ? "text-[10px] font-extrabold" : "text-xl font-extrabold"}>{club.initials}</span>
          {variant !== "marker" && variant !== "list" && <span className="text-[8px] leading-3">Logo nie je dostupné</span>}
        </span>
      )}
    </span>
  );
}
