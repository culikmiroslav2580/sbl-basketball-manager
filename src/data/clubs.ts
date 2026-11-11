export type Club = {
  /** Stable save identifier. Existing identifiers must never be renamed. */
  id: string;
  name: string;
  city: string;
  initials: string;
  /** User-supplied crest, rendered without cropping or recoloring. */
  logo: string;
  venue: { name: string; source: string };
  /** WGS84 city centre, not the arena entrance. */
  coordinates: { longitude: number; latitude: number };
  ambition: string;
  /** Illustrative dashboard position, not real league standings. */
  position: number;
};

// Season and venue labels supplied in the product brief. Sources aid later updates.
// No club-specific budgets belong here. Crests are supplied by the project owner.
export const clubs: Club[] = [
  { id: "levice", logo: "/clubs/patrioti-levice.png", name: "Patrioti Levice", city: "Levice", initials: "LV", venue: { name: "Haleon Aréna", source: "https://www.patriotilevice.sk/wp-content/uploads/2025/07/marketingova_brozura_patrioti_2025.pdf" }, coordinates: { longitude: 18.6071, latitude: 48.2156 }, ambition: "Nová kapitola sa začína tvojím rozhodnutím.", position: 2 },
  { id: "prievidza", logo: "/clubs/bc-prievidza.png", name: "BC Prievidza", city: "Prievidza", initials: "PD", venue: { name: "Športová hala Prievidza", source: "https://tsmpd.sk/sportoviska/sportova-hala/" }, coordinates: { longitude: 18.6275, latitude: 48.7745 }, ambition: "Basketbalové mesto. Tvoja manažérska výzva.", position: 4 },
  { id: "komarno", logo: "/clubs/bc-komarno.png", name: "BC Komárno", city: "Komárno", initials: "KN", venue: { name: "Mestská športová hala", source: "https://www.bckomarno.sk/" }, coordinates: { longitude: 18.1226, latitude: 47.7636 }, ambition: "Daj svojmu klubu víťazný smer.", position: 7 },
  { id: "spisski-rytieri", logo: "/clubs/spisski-rytieri.png", name: "Spišskí Rytieri", city: "Spišská Nová Ves", initials: "SN", venue: { name: "Mestská športová hala", source: "https://www.spisskirytieri.sk/" }, coordinates: { longitude: 20.5615, latitude: 48.9440 }, ambition: "Postav tím, ktorý drží spolu.", position: 5 },
  { id: "svit", logo: "/clubs/iskra-svit.png", name: "Iskra Svit", city: "Svit", initials: "SV", venue: { name: "Iskra Aréna", source: "https://www.iskrasvit.sk/?p=7502" }, coordinates: { longitude: 20.2069, latitude: 49.0595 }, ambition: "Veľké ambície sa rodia pod Tatrami.", position: 8 },
  { id: "handlova", logo: "/clubs/mbk-banik-handlova.png", name: "MBK Baník Handlová", city: "Handlová", initials: "HA", venue: { name: "Športová hala Handlová", source: "https://www.mbkhandlova.sk/pripravne-zapasy-1.html" }, coordinates: { longitude: 18.7601, latitude: 48.7276 }, ambition: "Premeň odhodlanie na dlhodobý úspech.", position: 6 },
  { id: "slovan", logo: "/clubs/bc-slovan-bratislava.png", name: "BC Slovan Bratislava", city: "Bratislava", initials: "SB", venue: { name: "Gopass Aréna", source: "https://www.gopassarena.sk/e-22493/bc-slovan-permanentka-2026-2027" }, coordinates: { longitude: 17.1077, latitude: 48.1486 }, ambition: "Napíš vlastný príbeh v hlavnom meste.", position: 3 },
  { id: "lucenec", logo: "/clubs/bkm-lucenec.png", name: "BKM Lučenec", city: "Lučenec", initials: "LC", venue: { name: "Športová hala ARENA", source: "https://www.bkmlucenec.sk/" }, coordinates: { longitude: 19.6672, latitude: 48.3314 }, ambition: "Spoj správnych ľudí so správnou víziou.", position: 9 },
  { id: "nitra", logo: "/clubs/nitra-blue-wings.png", name: "Nitra Blue Wings", city: "Nitra", initials: "NR", venue: { name: "Mestská športová hala", source: "https://www.nitrabw.com/" }, coordinates: { longitude: 18.0764, latitude: 48.3064 }, ambition: "Daj svojim ambíciám priestor rásť.", position: 1 },
  { id: "kosice", logo: "/clubs/kosice-wolves.png", name: "Košice Wolves", city: "Košice", initials: "KE", venue: { name: "Stará jazdiareň", source: "https://www.mbkhandlova.sk/banikov-caka-dalsia-narocna-skuska--v-kosiciach-vyzvu-domacich-vlkov-oznam/mid/516484/.html" }, coordinates: { longitude: 21.2611, latitude: 48.7164 }, ambition: "Vybuduj silný klub na východe Slovenska.", position: 10 },
  { id: "inter", logo: "/clubs/inter-basket-bratislava.png", name: "Inter Basket Bratislava", city: "Bratislava", initials: "IB", venue: { name: "Športová hala na Vietnamskej ulici", source: "https://interbasket.ticketco.events/sk/sk/e/clenstvo_v_rodine_inter_basket" }, coordinates: { longitude: 17.1077, latitude: 48.1486 }, ambition: "Tradícia je základ. Budúcnosť je na tebe.", position: 11 },
];

export function findClub(id: string | null | undefined) {
  return clubs.find((club) => club.id === id);
}

export function formatBudget(value: number) {
  return new Intl.NumberFormat("sk-SK", {
    style: "currency", currency: "EUR", maximumFractionDigits: 0,
  }).format(value);
}

export function venueLabel(club: Club) {
  return `${club.venue.name}, ${club.city}`;
}
