# Obsah klubových centier

Šesť nových stránok pod `/hra/klub` rozvíja existujúce nákupy a bonusy bez zmeny uloženia alebo herného modelu:

- `arena`: domáca palubovka, použitie bonusu pri ďalšom prípravnom zápase, cesta rozvoja.
- `treneri`: náplň herného trénerského zázemia, profily vlastných hráčov pre prihrávky a IQ.
- `akademia`: rozvojové profily vlastných hráčov pre dribling a tímovú hru; vyhľadávanie, radenie podľa mena, potenciálu alebo hlavného atribútu.
- `regeneracia`: súčasná energia tímu aj hráčov, čas obnovy jedného bodu a konzervatívny horný odhad do plnej energie.
- `posilnovna`: modelová spotreba každého hráča za 40 minút pri uloženej alebo predvolenej taktike, porovnanie bez zázemia / aktuálny / ďalší stupeň.
- `strava-a-doprava`: spotreba spoločnej energie na 40-minútový zápas pri rovnakých troch možnostiach.

Obsah, päť pomenovaných míľnikov, rady a náplne centra sú v `src/data/club-content.ts`. Ide výlučne o herné označenia; nevymýšľajú sa skutoční tréneri, veky, stav skutočnej haly ani štatistiky. Ceny a účinky zostávajú v pôvodnom `club-upgrades.ts` a detail používa pôvodnú transakciu nákupu s kontrolou peňazí, energie a revízie.

`developmentProfiles` používa iba vlastné kontrakty. Vráti základný herný atribút, hodnotu s aktuálnym bonusom a nasledujúcim stupňom, so stropom 99. Na stupni 5 sa nevymýšľa šiesty stupeň. Hodnoty sú pred únavou, bez trvalého navýšenia OVR. Potenciál aj podklad hodnotenia sú označené. Odporúčané zameranie vychádza z nižšieho z dvoch základných atribútov a samo neposkytuje tréningový bonus. Chýbajúci katalógový profil neodstraňuje zmluvu.

Akadémia je zatiaľ rozvojové centrum existujúcej súpisky. Nevytvára mládež, nesimuluje samostatné tréningové jednotky a nenajíma personál. Tieto mechaniky budú potrebovať samostatnú ekonomiku, energiu a kompatibilné rozšírenie kariéry. Existujúce fungujúce nákupy sa nemenia.

Overenie: 67 doménových testov, lint/build; `scripts/check-club-content-ui.mjs` kontroluje všetky centrá pri 320/375/768/1440 px, päť míľnikov, profily, hľadanie/radenie, nezmenené uloženie počas čítania, nákup trénerov a reload, prázdnu akadémiu a not-found zobrazenie pre neexistujúci detail (streamovaná odpoveď môže mať stav 200). `SBL_QA_BASE` umožňuje rovnakú kontrolu na lokálnom dev serveri.
