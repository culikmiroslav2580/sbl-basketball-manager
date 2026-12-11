# Herný kalendár · fáza 3.5

Kariéra začína **24. septembra 2026**. Kalendár na `/hra/kalendar` ukazuje mesačné termíny, výsledky a regeneračné dni. Prehľad kariéry zobrazuje dnešný dátum a najbližších sedem dní vrátane dneška.

- **Pokračovať o deň** spracuje nasledujúci deň. **Do najbližšieho zápasu** spracuje všetky medziľahlé dni po termín zápasu vrátane neho.
- Povinný zápas sa dá odohrať iba v jeho herný deň. Hra pozastaví ďalší posun, kým sa zápas neodohrá. Na jeho odohranie treba platnú taktiku a nomináciu.
- Rozpis priraďuje pôvodným 20 zápasom stredy a soboty s prvým termínom 26. septembra a posledným 2. decembra 2026. Nastavenie `PRESEASON_MATCH_DAYS` v `src/lib/game-calendar.ts` platí pre novú kariéru. Rozpis sa ukladá pri vytvorení kariéry, preto zmena nastavenia nemôže spätne posunúť uložené termíny. Konfigurácia vyžaduje aspoň tri dni medzi termínmi.
- Po skončení série môže hráč ďalej posúvať jednotlivé dni. Na ďalší zápas sa preskočiť už nedá.

## Energia a denné udalosti

Na začiatku každého ďalšieho virtuálneho dňa získa tím až **22** a každý podpísaný hráč až **12** bodov energie, do maxima **99**. Pri vstupe do zápasového dňa sa regenerácia spracuje pred zápasom. Každý stupeň regeneračného centra pridá **+2 body denne** tímu aj hráčom od ďalšieho dňa. Minutáž, intenzita, tempo, posilňovňa a tímový servis ďalej ovplyvňujú spotrebu.

Ak tím pred povinným zápasom klesne pod 65 energie, účinná kondícia každého nasadeného hráča v engine sa zníži o jeden bod za každé začaté tri chýbajúce body tímovej energie. Vlastná nízka kondícia výkon ďalej oslabuje. Tento postup umožní odohrať povinný zápas aj po vyčerpaní energie investíciami a nepridáva náhradné body. Skutočná uložená kondícia hráčov sa zníži iba o zápasovú spotrebu podľa doterajšieho vzorca. Hra používa engine `sbl-match-0.3`.

`processGameDay` v `src/lib/daily-events.ts` aplikuje usporiadané čisté denné udalosti. Doterajší herný deň je zároveň posledný spracovaný deň. Rovnaký alebo starší deň je bez účinku a nepriľahlý deň sa odmietne. Viacdňový posun uloží celý výsledok s jedinou novou revíziou. Budúce udalosti môžu používať rovnaký vstup kariéry a dátumu. Pred regeneráciou sa spracujú [virtuálne výplaty](PAYROLL_SYSTEM.md) používateľa a AI. Po regenerácii sa spracuje [individuálny tréning](PLAYER_DEVELOPMENT.md) používateľa aj AI. Pri určovaní zápasových dní sa berie do úvahy konkrétny klub vrátane voľných kôl. Pred tréningom sa spracuje aj [zdravotný stav a rekonvalescencia](PLAYER_WELLBEING.md). Ak zranenia znemožnia legálnu päťku, termín sa dá uzavrieť kontumáciou.

## Uloženia a migrácia

Kalendár verzie 1 je samostatné pole v existujúcej obálke kariéry verzie 3. Dátum je celé číslo dní v UTC. Herný deň sa odvodzuje výlučne z uloženia a posúva iba akciou používateľa. Obnovenie stránky, zatvorenie prehliadača, časová zóna a zmena systémového času neposúvajú deň ani energiu.

Pri čítaní starej kariéry sa v pamäti priradí rozpis a dátum posledného odohraného kola. Bez odohraného zápasu sa použije 24. september. Tím prevezme poslednú uloženú energetickú snímku, hráči poslednú uloženú kondíciu. Uplynutý reálny čas sa do migrácie nepripočíta. Pôvodný zápasový záznam, rozpočet, účtovné doklady, nákupy, dohody a trhové kolá zostávajú v uloženom formáte.

Pod pôvodným zámkom Web Locks sa načíta najnovšia revízia, overí sa transformácia a pred prvým zápisom sa uloží záloha `sbl-manager:backup:game-calendar-v1:<careerId>`. Obsah je presný pôvodný reťazec. Pri nedostupnej zálohe sa aktívna kariéra neprepíše. Revízia bráni opakovaniu akcie zo zastaranej karty. Pri prehliadači bez Web Locks zostáva kontrola revízie, ktorá neposkytuje plnú atómovosť medzi kartami.

Historické `playedAt`, `availableAt` a súvisiace účtovné časy sa neprepisujú. Pri nových zápasoch slúžia tieto polia na chronológiu účtovných a trhových záznamov. Ak je historický čas neskorší než virtuálny deň, nové časové kľúče naň nadviažu. Kalendár, zápasový zápis a výsledky zobrazujú dátum určený poradím zápasu a uloženým rozpisom. Nové doklady klubových investícií evidujú aj samostatný herný deň.

## Kontrola

```sh
npm run test
npm run lint
npx tsc --noEmit
npm run build
npm run start -- --port 3100
```

Prehliadačová kontrola používa `scripts/check-simulation-ui.mjs` a dočasný Playwright podľa README. Kontroluje posun z dashboardu, kalendár, povinný zápas, návrat z iného mesiaca, zmenu systémového času, reload, dve otvorené karty, migráciu aj zlyhanie zápisu zálohy.

## Kalendár ďalších ročníkov

Príprava aj súťažný program sa viažu na identitu aktuálneho ročníka. Po potvrdení uzávierky kalendár spracuje letnú prestávku deň po dni. [Letná prestávka](OFFSEASON_SYSTEM.md)
