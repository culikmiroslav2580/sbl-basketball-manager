# Kalibrácia formy, morálky a zranení · fáza 5.1

```sh
node scripts/audit-wellbeing.mjs
```

Audit dokončil **112 kariér** od prípravy po titul, spolu **34 943 zápasov**. Pre každý z **28 párových seedov** vychádzajú štyri vetvy z rovnakej počiatočnej súpisky, zmlúv, taktického plánu a deterministických seedov. Všetky kluby trénujú a používajú formu, morálku a zranenia. Dva plné behy poskytli zhodný JSON. Každá dokončená kariéra sa serializovala a znovu načítala cez produkčný validátor. Rozdielne výsledky môžu zmeniť neskoršie dvojice.

## Zranenia a absencie

Vo všetkých kluboch vzniklo **2 976 zranení**, v priemere **2,42 na klub a sezónu**. Priemerná plánovaná absencia bola **5,30 dňa**. Hráči vynechali **3 028 zápasových termínov**, teda **2,46 na klub a sezónu**. Zaznamenaných bolo 2 306 ľahkých (77,5 %), 518 stredných (17,4 %) a 152 vážnych zranení (5,1 %). Pri tréningu vzniklo 494 prípadov a pri zápase 2 482.

| Tréning používateľského klubu | Zranenia | Na klub/sezónu | Priemerná absencia (dni) | Vynechané termíny | Tréning / zápas | Opravy nominácie |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stredný | 51 | 1,82 | 5,82 | 60 | 5 / 46 | 35 |
| Vysoký | 127 | 4,54 | 5,32 | 134 | 41 / 86 | 81 |
| Stredný + centrum 2 | 46 | 1,64 | 5,52 | 49 | 5 / 41 | 28 |
| Vysoký + centrum 2 | 101 | 3,61 | 5,06 | 100 | 34 / 67 | 58 |

Dva stupne regeneračného centra sa kupujú po príprave. Od nákupu do konca sezóny pri vysokej intenzite nastalo **47 prípadov oproti 73** bez centra, priemerná absencia bola **4,62 oproti 5,23 dňa** a hráči vynechali **36 oproti 70 termínom**. Pri strednej intenzite nastalo **24 oproti 29** prípadom. Súčasťou sezónneho efektu je aj lepšia obnova energie a odlišný priebeh zápasov.

V bežnej vzorke nebolo treba kontumovať žiadny termín. Používateľská nominácia vyžadovala 202 opráv. Samostatné regresné scenáre vynútili absenciu celej súpisky v príprave, lige a play-off a overili, že uloženie prejde validáciou a kariéra pokračuje. Prehliadačový scenár overuje aj ručné potvrdenie kontumácie.

## Forma, morálka a skóre

Rozdelenie po základnej časti pri strednom tréningu používateľského klubu, 3 696 hráčskych inštancií:

| Ukazovateľ | Priemer | P10 | Medián | P90 | Min.–max. |
| --- | ---: | ---: | ---: | ---: | ---: |
| Forma | 51,58 | 38 | 51 | 67 | 17–91 |
| Morálka | 50,45 | 48 | 50 | 53 | 36–59 |

Pásma 0–19, 20–39, 40–59, 60–79 a 80–100 obsahovali pri forme postupne **1, 503, 2 327, 836 a 29** hráčov a pri morálke **0, 9, 3 687, 0 a 0**. Morálka ostáva prevažne blízko stredu. Priame porovnanie **224 dvojíc zápasov** na rovnakom seede, súpiske, rotácii, kondícii a zázemí menilo iba dočasný účinok formy a morálky. Priemer bol **84,64 bodu na klub bez úprav a 85,02 s úpravami**, rozdiel **+0,38**. V kompletných sezónach bol priemer podľa variantu **84,78–84,93 bodu na klub**.

## AI manažéri

Referenčný variant so stredným tréningom používateľského klubu. Tabuľka zachytáva zložený vplyv nominácie, taktiky, nákupov, tréningu a dostupnosti.

| Archetyp | Kluby | Výhry z 30 | Priemerné miesto v lige | Tituly |
| --- | ---: | ---: | ---: | ---: |
| Star Builder | 39 | 16,92 | 4,28 | 9 |
| Defensive Coach | 41 | 17,83 | 3,66 | 7 |
| Offensive Coach | 42 | 15,62 | 5,48 | 3 |
| Moneyball | 38 | 16,61 | 4,82 | 3 |
| Youth Developer | 41 | 12,02 | 8,46 | 0 |
| Budget Manager | 39 | 13,33 | 7,28 | 2 |
| Balanced Manager | 40 | 15,63 | 5,68 | 4 |

## Uloženie a hranice vzorky

| Meranie | Priemer | Maximum |
| --- | ---: | ---: |
| Aktívna kariéra v bajtoch UTF-8 | 1 795 736 | 1 844 704 |
| Aktívna kariéra v jednotkách UTF-16 | 1 795 185 | 1 844 159 |
| Stav formy, morálky a zdravia v bajtoch | 16 818 | 17 007 |
| Kariéra a tri zálohy novej kariéry v bajtoch UTF-8 | 5 058 351 | 5 192 218 |
| Ten istý súčet v jednotkách UTF-16 | 5 056 595 | 5 190 590 |

Odhad zahŕňa počiatočnú zálohu hráčskeho systému a obe snímky pred vstupom do ligy a play-off, bez názvov kľúčov. Ďalšie zálohy alebo ostatné údaje rovnakého originu môžu prekročiť kvótu konkrétneho prehliadača. Ochrana zápisu ponechá poslednú čitateľnú kariéru. Frekvencie a skóre sú herné merania na 28 seedoch. Vážne zranenia a situácia bez legálnej päťky sú citlivé na výber seedov a veľkosť súpisky.

## Produkčné a prehliadačové overenie

Prešlo 116 testov, ESLint a kontrola TypeScriptu. Chromium pri šírkach 1440, 375 a 320 px overilo zdravotný prehľad, profil, súpisku, opravu nominácie a odohratie zápasu bez zraneného hráča. Overenie kontumácie pokračovalo na ďalší virtuálny deň. Vynútená chyba kvóty pri oprave nominácie ponechala pôvodný záznam. Kompletná kariéra s tromi zálohami sa v Chromium zapísala a načítala pri 5 035 497 jednotkách UTF-16 vrátane kľúčov.

Štandardný `npm run build` zastavil cloudový proxy server, ktorý pre `fonts.googleapis.com` a `fonts.gstatic.com` vrátil HTTP 403. Produkčné zostavenie prešlo s dočasným lokálnym zdrojom písem Manrope a Barlow Condensed z balíkov Fontsource cez testovací vstup Next.js. Prehliadačové overenie bežalo na tomto produkčnom zostavení. Konfigurácia písem, závislosti a lockfile v repozitári zostali pôvodné.
