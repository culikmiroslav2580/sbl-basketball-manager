# Výsledky bezpečnej migrácie kariéry

Fáza **5.3.2** zapája IndexedDB do produkčného toku. Migračný protokol ponechá pôvodné uloženie aj lokálne zálohy. Zápis do IndexedDB sa sprístupní po potvrdení, že ostatné karty sú zatvorené, a po transakčnom overení kópie. [Protokol a obnova](STORAGE_MIGRATION_PLAN.md)

## Porovnanie údajov

Prehliadačový test vytvoril jednu reprezentatívnu sezónu a použil jej snímky pred prvým zápasom, počas prípravy, počas základnej časti, počas play-off a po skončení sezóny. Doplnené boli tri legacy scenáre, obálka v3 bez kalendára, obálka v2 a pôvodný výber klubu. Každý zdroj sa porovnal s celým stavom po migrácii, opätovnom načítaní a opakovanej migrácii. V prípadoch legacy je očakávaným stavom výsledok existujúcej produkčnej konverzie.

Dokončený stav s tréningom, zraneniami, personálom a play-off obsahoval **314 zápasov**, **132 hráčskych inštancií**, **23 záznamov o zraneniach** a **490 finančných odkazov**. Snímka mala **1 830 475 B UTF-8** a export **2 068 945 B UTF-8**. Overenie porovnalo aj odvodenú sezónnu históriu s oceneniami. Pri migrácii nepribudli herné udalosti ani nová úplná localStorage záloha.

## Zlyhania a súbeh

| Skúška | Výsledok |
| --- | --- |
| Prerušenie po každom z deviatich krokov | Opakovanie zachovalo presné ID a revíziu. V každej databáze ostala jedna kópia kariéry. |
| Súbeh migrácií a dvoch zmien tej istej revízie | Migračný tok skončil s jednou kariérou. Zápis akceptoval iba jednu z dvoch zmien. Zastaraná revízia ani stará identita po prepnutí kampane nemohli zapisovať. |
| Prepis pôvodného zdroja počas migrácie alebo po nej | Hra zobrazila konflikt. Pripravená či aktívna kópia zostala zachovaná a používateľ mohol stiahnuť obe dostupné vetvy. |
| Poškodený zdroj alebo export, nedostupná databáza | Neplatné údaje nič neprepísali. Poškodený zdroj sa dal exportovať ako pôvodný text. Chýbajúcu databázu s príznakom prechodu systém nerozpoznal ako novú kampaň. |
| Kvóta a prerušený zápis | Vynútená chyba v natívnej transakcii a prerušenie aktivácie zanechali pôvodný stav a umožnili opakovanie. Zlyhanie zápisu príznaku ponechalo stav pripravený. |
| Blokovaná aktualizácia | Otvorené staršie pripojenie zablokovalo upgrade a UI zobrazilo konkrétnu chybu. Test adaptéra overil opakovanie po jeho zatvorení. |
| Skutočné obnovenie stránky počas migrácie | Mobilný scenár obnovil stránku po vytvorení pripravenej kópie. Po opätovnom potvrdení prešiel na IndexedDB bez zmeny snímky. |

## Kontroly

- `npm run test` prešlo **123/123**, vrátane kontroly limitu šiestich zahraničných hráčov v nominácii.
- `npm run test:storage-browser` prešlo v **Chromium 156**. S nastaveným `SBL_PREVIEW_URL` overilo produkčné UI pri **1440 a 375 px**, migráciu, posun herného dňa, uloženie po obnovení stránky, aktualizáciu druhej karty, export pri konflikte a vytvorenie novej kariéry.
- `npm run lint` a `npx tsc --noEmit` prešli.
- Bežný `npm run build` zastavila proxy s HTTP 403 pri sťahovaní Manrope a Barlow Condensed z Google Fonts. Náhradný produkčný build prešiel s dočasnými lokálnymi súbormi Fontsource pre tie isté rodiny cez `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`. Vygeneroval všetkých **172 stránok**. Prehliadačový test produkčného UI bežal nad týmto zostavením.

## Otvorené riziká

Firefox ani Playwright WebKit neboli v prostredí nainštalované a proxy odmietla ich zdroje s HTTP 403. Reálne Safari na iPhone zostáva neoverené. Kvóta sa overovala vynútenou chybou a prerušením reálnej transakcie. Skutočné zaplnenie zariadenia ani vypratanie údajov prehliadačom sa netestovalo.

Starý načítaný klient môže ešte zapísať do localStorage. Preto prechod vyžaduje zatvorenie ostatných kariet a produkčný tok kontroluje odtlačok pôvodných kľúčov aj po prepnutí. Pri rozdielnych uloženiach zostáva ručná voľba kópie mimo produkčného toku tejto fázy. [Protokol obnovy](STORAGE_MIGRATION_PLAN.md)
