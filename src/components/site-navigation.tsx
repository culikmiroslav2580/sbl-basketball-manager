"use client";

import { useRef } from "react";

const items = [
  { href: "#o-hre", label: "O HRE" },
  { href: "#kluby", label: "KLUBY" },
  { href: "#rezimy", label: "HERNÉ REŽIMY" },
];

export function SiteNavigation({ mobile = false }: { mobile?: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const links = items.map(({ href, label }) => (
    <a key={href} href={href} onClick={() => { if (menu.current) menu.current.open = false; }} className="py-3 text-[10px] font-extrabold tracking-wider text-primary transition-colors hover:text-accent-light">{label}</a>
  ));

  if (!mobile) return <nav aria-label="Hlavná navigácia" className="hidden items-center gap-8 md:flex">{links}</nav>;
  return (
    <details ref={menu} className="group w-full border-t border-line md:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 text-[10px] font-extrabold tracking-wider text-primary [&::-webkit-details-marker]:hidden">
        NAVIGÁCIA
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" className="group-open:hidden" /><path d="m5 5 10 10m0-10L5 15" className="hidden group-open:block" /></svg>
      </summary>
      <nav aria-label="Mobilná navigácia" className="flex flex-col pb-3">{links}</nav>
    </details>
  );
}
