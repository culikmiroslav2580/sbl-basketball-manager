# Fáza 9.0.1 · Prehľad a navigácia kariéry

- Prehľad na `/hra` používa kompaktnejší klubový banner s pôvodnou fotografiou arény, písma Barlow Condensed a Manrope a existujúce klubové logá. Najbližší zápas zobrazuje domáce a hosťujúce mužstvo, súťaž, kolo, termín, halu a odkazy na taktiku a zápasy. Pri voľnom kole základnej časti zobrazí najbližší známy klubový zápas. Po skončení sezóny odkazuje na jej súhrn.
- Herná hlavička ukazuje disponibilné financie po rezervách. Stav mužstva uvádza hotovosť, mesačné mzdy hráčov a strop, platnosť nominácie a ligové postavenie až po vlastnom odohranom ligovom zápase. Aktivita využíva uložené výsledky, zranenia a mzdové nedoplatky.
- Pri prázdnej súpiske vedie hlavná akcia na hráčsky trh. Prvé kroky sa odvodzujú z existujúcej súpisky, nominácie, taktiky a výsledkov. Po prvom zápase sa checklist skryje. Výber hviezdy a talentu používa doterajší model a odhad potenciálu.
- Navigácia zoskupuje 18 existujúcich herných trás a má odkazy na správcu kariér a hlavné menu. Od šírky 1 024 px má bočný panel šírku 224 px. Menšie displeje používajú dialóg s ovládaním klávesnicou, zatvorením cez Escape a návratom fokusu na spúšťacie tlačidlo. Výsledky, kalendár a mená klubov sa zalamujú podľa dostupnej šírky.

Úpravy sa týkajú stránky `hra/page.tsx`, štýlov v `globals.css` a komponentov `GameSidebar`, `CareerScreen`, `CareerHud`, `CalendarControls`, `UpcomingWeek`, `CareerPlayerHighlights` a `Icon`. Posun kalendára, obmedzenia zápasového dňa a vstup do ligy používajú pôvodné herné príkazy. Formát uloženia, migrácia IndexedDB aj herné pravidlá ostali kompatibilné.

## Overenie

- `npm test` prešiel pred aj po úprave so 167 úspešnými testami. `npm run lint` a `npx tsc --noEmit` prešli.
- Priamy `npm run build` pred aj po úprave zlyhal pri sťahovaní písem z Google Fonts. Produkčný build s lokálnymi kópiami rovnakých písem, načítanými cez `NEXT_FONT_GOOGLE_MOCKED_RESPONSES`, prešiel. Konfigurácia písem v aplikácii sa nemenila.
- `scripts/check-career-dashboard.mjs` prešiel v Chromium pri šírkach 1 920, 1 440, 1 366, 768, 390 a 375 px bez vodorovného pretekania. Overil novú kariéru z výberu klubu, podpísaných hráčov, plánovaný aj odohraný zápas, vstup do ligy, play-off, ukončenú sezónu, manuálny posun, rozhranie trhu a taktiky a prácu s navigáciou cez klávesnicu. Porovnávacie snímky vznikli pri šírkach 1 440 a 390 px.
- Samostatný produkčný test úložiska overil migráciu, zhodu kompletného uloženého stavu, prerušený zápis, návrat po obnovení stránky, synchronizáciu kariet a zobrazenie chýb úložiska pri šírkach 1 440 a 375 px. Testy používali izolované kontexty prehliadača.

## Limity a odporúčanie

Kluby používajú pôvodné erby a spoločnú farebnú paletu. Klubové farby nie sú doložené v zdrojových dátach. Mobilné overenie prebehlo v emulovaných rozlíšeniach Chromium. Pre ďalšiu fázu je vhodné overiť čitateľnosť tabuliek a taktiky na reálnom iPhone a v Safari a zjednotiť stavové prvky na ďalších herných obrazovkách.
