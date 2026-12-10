# Hráčsky systém – implementácia zadania z 10. 12. 2026

## Zachované dáta a zálohy

146 hráčov, ich pôvodné ID, používateľom potvrdené kluby/národnosti a 11 kapitánov zostávajú zachované. Pôvodný CSV, pracovný JSON a pôvodný sourced seed sa neprepisujú. Nové zdrojované štatistiky sú samostatná verzovaná snímka. Záloha zdrojov, dát, testov a konfigurácie pred zmenou je v `.backups/player-system-2026-12-10/before-player-system.tar.gz`; adresár je ignorovaný Gitom. Archív obsahuje aj predtým rozpracované súbory, nie node_modules alebo .git.

Pred prvým zápisom kariéry sa pod existujúcim Web Lock vytvorí presná záloha pôvodného localStorage reťazca do `sbl-manager:backup:player-system-v1:<careerId>`. Pri chybe zálohy sa aktívna kariéra neprepíše. Čítanie a zobrazovanie dát nezapisuje migráciu. Existujúci kľúč aj verzia 3 zostávajú; nové price-history pole je voliteľné. Staré v2/v3 kariéry, pevné ceny podpisov, mesačné mzdy, kapitánske označenia, výsledky a rozpočty sa spätne nemenia.

## Reálne zdroje, rozsah a jednotky

Primárny zdroj: [oficiálne hráčske štatistiky SBA 2026/27](https://slovakbasket.sk/sk/stats/players/11641/tipos-slovenska-basketbalova-liga?statsType=B) a [2025/26](https://slovakbasket.sk/sk/stats/players/11613/tipos-slovenska-basketbalova-liga?statsType=B). Každá snímka a každý game log majú vlastný URL zdroj; sezónna snímka má dátum načítania, posledný dátum vzorky a hash zdrojového HTML.

- 134 jednoznačne priradených aktuálnych profilov, 1 050 aktuálnych zápisov.
- 51 minuloročných profilov, 1 431 minuloročných zápisov.
- 12 zachovaných hráčov bez jednoznačne priradenej aktuálnej oficiálnej vzorky. Nejednoznačné prezývky, rozdielny zápis mena ani nový hráč z ligového zoznamu sa automaticky nepripájajú k existujúcemu ID.
- Nedoplnené dátumy narodenia, pozície a počet dostupných zápasov zostávajú `null`. Publikovaný vek alebo samotný rok narodenia sa neprepočítava na vymyslený presný dátum narodenia. Pôvodné doložené údaje zostávajú.
- `SeasonStats` a ploché metriky hráča sú **súčty**; `minutesPerGame` je explicitne odvodený priemer. Klubové karty výslovne zobrazujú body/doskoky/asistencie **na zápas**. Strelecké počty sú zásahy a pokusy.
- Minúty v SBA profiloch sú publikované zaokrúhlene, preto sú tak označené. Neúčasť alebo zranenie sa nedopĺňa ako zápas s nulovým výkonom. Neoverený údaj sa nenahrádza nulou.

`official-player-links.json` je explicitná mapa existujúceho roster ID na skontrolovaný registrovaný profil. `scripts/data/import-sba-stats.py` je manuálny import konkrétnej dátovej snímky (dátum je nastavený v skripte), nie crawler počas hry ani automatická živá synchronizácia. Pri budúcom importe treba aktualizovať dátum, preveriť identity a vyprázdniť príslušnú dočasnú cache. Herné simulované výkony sa nikdy nezapisujú medzi skutočné štatistiky.

## Rating

Percentil 0–100 používa priemerné poradie pri remízach, pri jedinom pozorovaní alebo chýbajúcej metrike neutrálnych 50. Pozície sa združujú PG/SG, SF/PF, C. Pri menej než piatich dostupných pozičných pozorovaniach sa použije liga; neznáma pozícia používa ligu.

Body, asistencie, doskoky a jednotlivé obranné metriky kombinujú 60 % percentilu na zápas a 40 % percentilu na 36 minút. Per-36 hodnoty sa najskôr stabilizujú smerom k priemeru porovnávanej skupiny s priorom 100 minút. TS = PTS / (2 × (FGA + 0,44 × FTA)), pri nulovom menovateli `null`. Obrana je priemer percentilov ziskov a blokov, nie úplné meranie obrany. Konzistentnosť používa obrátený percentil variačného koeficientu fantasy skóre `PTS + 1,2 REB + 1,5 AST + 3 STL + 3 BLK − TOV`; minimálne päť kladných minútových zápisov. Dostupnosť kombinuje percentil minút a známy podiel odohraných zápasov; neznáma polovica je neutrálna a znižuje pokrytie. Kontrola strát uprednostní TOV / (FGA + 0,44 FTA + TOV), inak obrátený percentil strát na 36 minút.

Váhy: body 25 %, TS 15 %, asistencie 12 %, doskoky 12 %, obrana 10 %, konzistentnosť 10 %, minutáž/dostupnosť 8 %, straty 8 %. Každá zložka sa stabilizuje `w = minutes / (minutes + 300)` voči minuloročnému percentilu alebo 50. OVR = clamp(round(40 + 0,59 × S), 40, 99). Úplne chýbajúce dáta preto dávajú neutrálne **predbežné OVR 70**, nie tvrdenie o skutočnej kvalite.

Confidence vychádza z váženého pokrytia metrík a vzorky do 300 minút. Menej než 5 zápasov, 100 minút alebo confidence pod 50 znamená provisional. V profile sú aktuálne, minuloročné a stabilizované percentily, ich váhy a vysvetlenia. OVR používa výkonnostný percentilový model. Fáza 3.4 prepočítala 14 atribútov pre zápasový engine zo zdrojovaných vstupov a označených herných odhadov. Formuly a validáciu opisuje [správa o kalibrácii](MATCH_ENGINE_CALIBRATION.md).

## Ceny, mzdy a kalendár

Pásma presne zodpovedajú zadaniu; interpolácia je lineárna vnútri každého intervalu 40–49 až 90–99. Kapitánsky násobok ceny je 1,10 a mzdy 1,30, aplikovaný raz pred konečným zaokrúhlením ceny na 100 € a týždennej mzdy na 10 €. Nie sú tu ďalšie reputačné, vekové ani náhodné identitné príplatky.

Spoločný konfigurovateľný ekonomický multiplikátor je **0,25** pre cenu aj týždennú mzdu. Pôvodný rozpočet 750 000 € sa nemení. Pri multiplikátore 1 má OVR 80 nekapitán 100 000 € / 2 000 € týždenne; kapitán 110 000 € / 2 600 € týždenne.

Existujúca hra vedie zmluvy a rezervy mesačne. Nová mesačná suma = round(týždenná × 52 / 12). V zmluve sa uchováva aj nová dohodnutá týždenná suma; starý kontrakt bez nej zostáva platný s pôvodnou mesačnou sumou. Mesačný limit 32 % počiatočného ročného rozpočtu a rezerva 120 000 € sa nemenia. Test zostaví legálnych 12 hráčov (6 domácich + 6 legionárov) pre každý z 11 klubov s kladnou rezervou.

Zápasové a umiestňovacie príjmy z rozpracovanej ekonomiky sú dokončené a zachované. Nie sú zavedené nové reálne týždne automatickej výplaty ani nevyžiadaná zmena existujúceho rezervovania miezd.

## Dynamické kolá a história

Nový zápas uzavrie kolo a v tom istom atómovom zápise výsledku/energie/peňazí spracuje `playerMarket`. Cieľ pochádza z najnovšej lokálnej **oficiálnej** snímky, nie z vymysleného reálneho výkonu v hernej simulácii. Cena sa priblíži o 25 % rozdielu, najviac o 10 % starej hodnoty, potom sa zaokrúhli na 100 €. Počiatočná cena je cieľová. Pri nezmenenej štatistickej snímke preto ceny samovoľne nedriftujú.

História ukladá ID kola, čas, ID hráča, OVR, nullable potenciál, confidence, cenu a novú týždennú požiadavku. Opätovné spracovanie rovnakého ID vráti pôvodný stav. Profily a trh používajú snapshot kariéry. Pevná mzda existujúceho kontraktu sa nemení. Reload ani prehratie záznamu nezatvára ďalšie kolo.

## Klubový úvodník

Klub aj kariérny prehľad majú dve responzívne karty s existujúcimi iniciálovými dresmi, bez nových portrétov alebo zmeny vizuálneho štýlu. Star Player je relatívny titul podľa OVR, confidence, minút a ID; prednosť má dostatočná vzorka. Pri nedostatku dát sa použije transparentne predbežný výber alebo prázdny stav.

Prospect musí byť odlišný od hviezdy, mať doložený vek do 23 rokov k 24. 9. 2026 a dostatočnú históriu. Model potenciálu zodpovedá zadaniu; trend porovnáva novšiu a staršiu polovicu aspoň šiestich odohraných zápisov. Pri chýbajúcom trende je prior 50 a nízka istota potenciálu. Bez vhodného veku/histórie je potential `null` a karta „Prospect zatiaľ neurčený“. Scouting text používa iba skutočne dostupné percentilové zložky. Klubové karty neudeľujú hráčov automaticky do fantasy súpisky.

## Kontroly

Overené: `npm run lint`, `npx tsc --noEmit`, `npm run test` (86/86), `npm run build`. Prešli `check-player-system-ui.mjs`, `check-simulation-ui.mjs`, `check-finance-club-ui.mjs`, `check-club-upgrades-ui.mjs` a `check-simple-tactics-ui.mjs`. Doménové testy pokrývajú rating, TS, remízy, chýbajúce dáta, malé vzorky, monotónnosť cien, presné kapitánske príklady, reálne zdrojové súčty, legálnu zostavu, idempotenciu kola, fixné zmluvy, ID a kapitánov, klubové prázdne stavy aj ekonomiku turnaja. Prehliadačové scenáre kontrolujú nové rozhranie, zálohu, uloženie, playback, ekonomické súčty a súbežné zúčtovanie.

Podrobný [zoznam chýbajúcich dát](player-data-gaps.md) a [zmenených súborov](player-system-changes.md). V aktuálnej snímke majú všetci hráči potenciál `null`: chýba doložený vhodný vek alebo potrebná aktuálna história. Model je otestovaný aj s mladým hráčom s explicitným dátumom narodenia v syntetickej testovacej vzorke; skutočný prospect sa nevymýšľa.
