# Kalibrácia individuálneho tréningu · fáza 5.0

```sh
node scripts/audit-training.mjs
```

Audit prešiel **132 kompletných sezón** od prvého prípravného zápasu po titul, spolu **41 115 zápasov**. V 110 sezónach bol aktívny tréning aj v používateľskom klube. V 22 kontrolných sezónach používateľský klub získaval len zápasové XP. AI kluby trénovali vo všetkých behoch. Každý z 22 seedov používa rovnaký počiatočný klub, súpisku, zmluvy, taktiku a náhodný základ zápasu vo všetkých šiestich variantoch. Rozpis play-off a súperi sa môžu po rozdielnych výsledkoch zmeniť. Každý výsledný stav prešiel serializáciou a načítaním cez validátor kariéry.

## Rast a kondícia

| Plán používateľského klubu | Priemer / max. Δ OVR | Priemer Δ OVR pri ≥10 min./zápas | Priemer Δ OVR pri vstupnom OVR ≥80 | Tréningové / zápasové XP na hráča | Kondícia pri nástupe | Výhry z 30 ligových zápasov |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Všestranný, nízky | +2,16 / +3 | +2,31 | +2,03 | 3 120 / 1 094 | 99,0 | 13,91 |
| Všestranný, stredný | +2,92 / +4 | +2,85 | +2,66 | 4 649 / 1 143 | 99,0 | 14,32 |
| Všestranný, vysoký | +4,49 / +5 | +4,06 | +3,69 | 8 699 / 1 043 | 88,5 | 13,23 |
| Všestranný, stredný + zázemie | +2,95 / +4 | +2,90 | +2,69 | 4 925 / 1 107 | 99,0 | 14,45 |
| Obrana, stredný | +2,81 / +3 | +2,82 | +2,66 | 4 633 / 1 142 | 99,0 | 14,50 |
| Bez plánu, zápasové XP | +0,40 / +1 | +0,80 | +0,92 | 0 / 1 062 | 99,0 | 11,45 |

Priemer naprieč používateľskými aj AI inštanciami bol **+2,79 OVR**, maximum rastu **+5** a najvyššie výsledné OVR **95**. Hráč bez plánu aj bez odohranej minúty nedostáva XP. V tejto sezónnej vzorke dostal každý používateľský hráč aspoň malé zápasové využitie. Neúčasť a vynechaný individuálny tréning sú pokryté samostatnými kontrolami.

### Priemerný prírastok atribútu

| Atribút | Stredný všestranný | Vysoký všestranný | Stredná obrana | Iba zápasy |
| --- | ---: | ---: | ---: | ---: |
| Dvojky | 2,93 | 4,45 | 1,64 | 0,40 |
| Trojky | 3,32 | 4,89 | 1,94 | 0,56 |
| Trestné hody | 3,40 | 5,04 | 2,10 | 0,68 |
| Vedenie lopty | 3,00 | 4,67 | 1,52 | 0,40 |
| Prihrávky | 3,26 | 4,89 | 1,55 | 0,45 |
| Doskoky | 2,47 | 3,98 | 1,15 | 0,29 |
| Obvodová obrana | 2,92 | 4,60 | 6,43 | 0,35 |
| Vnútorná obrana | 2,61 | 4,11 | 5,73 | 0,30 |
| Blokovanie | 2,64 | 4,07 | 5,60 | 0,28 |
| Rýchlosť | 2,95 | 4,63 | 1,24 | 0,04 |
| Vytrvalosť | 2,90 | 4,53 | 1,15 | 0,02 |
| Tímová hra | 2,88 | 4,56 | 1,18 | 0,01 |
| Basketbalové IQ | 2,85 | 4,44 | 1,00 | 0,00 |

Variant zázemia kupuje po príprave dva stupne trénerského centra a dva stupne posilňovne. Oproti párovému strednému plánu priniesol **+276 tréningových XP na hráča**, **+0,03 OVR** a **+0,14 ligovej výhry**. Zahŕňa aj existujúce zápasové účinky centier. Izolovaná skúška jedného vysokého tréningu pri rovnakej vstupnej kondícii ukázala **90 → 97,2 XP** a **19 → 17 bodov spotreby**.

Vysoká intenzita pridala proti strednej **+1,57 OVR**, priemerne však stála **1,09 ligovej výhry** a **3,08 bodu rozdielu** na používateľský zápas. V 22 samostatných dvojiciach sa pri rovnakých atribútoch, rotáciách, súperovi a seede zmenila iba kondícia používateľských hráčov z 99 na 84. Priemerný bodový rozdiel klesol z **+2,50 na −4,14** a počet výhier zo **14 na 7**.

## AI manažéri

Referenčný variant so stredným tréningom používateľského klubu. Výsledky spájajú existujúce nákupné stratégie, taktiky, rotácie aj nový tréning.

| Archetyp | Kluby | Priemerný Δ OVR | Výhry z 30 | Priemerné miesto v lige | Tituly |
| --- | ---: | ---: | ---: | ---: | ---: |
| Star Builder | 32 | +2,79 | 18,63 | 3,31 | 11 |
| Defensive Coach | 31 | +2,79 | 17,65 | 3,61 | 7 |
| Offensive Coach | 32 | +2,72 | 14,63 | 6,53 | 1 |
| Moneyball | 31 | +2,88 | 15,65 | 5,48 | 0 |
| Youth Developer | 31 | +3,19 | 11,29 | 9,00 | 0 |
| Budget Manager | 31 | +2,35 | 13,45 | 7,23 | 0 |
| Balanced Manager | 32 | +2,92 | 14,13 | 6,66 | 0 |

Youth Developer mal 50 inštancií doložených mladých hráčov, ale iba dve jedinečné katalógové identity. Ich priemer bol **+5,00 OVR** a **9 310 tréningových XP**. 321 inštancií bez doloženého veku dosiahlo **+2,90 OVR** a **4 741 tréningových XP**. Skupina s doloženým vyšším vekom mala jednu inštanciu s +3 OVR. Výsledok Youth Developera ukazuje intenzívnejší individuálny rozvoj v tejto vzorke. Jeho ligový priemer zostal najnižší.

## Veľkosť uloženia a hranice

| Meranie na konci sezóny | Priemer | Maximum |
| --- | ---: | ---: |
| Aktívna kariéra, bajty UTF-8 | 1 784 666 | 1 834 310 |
| Aktívna kariéra, odhad bajtov UTF-16 | 3 568 240 | 3 667 536 |
| Rozvojové polia, bajty UTF-8 | 109 903 | 111 234 |
| Aktívna kariéra a tri zásadné zálohy novej kariéry, bajty UTF-8 | 5 008 559 | 5 166 262 |
| Ten istý súčet, odhad bajtov UTF-16 | 10 013 644 | 10 329 084 |

Súčet záloh používa počiatočnú zálohu hráčskeho systému a serializované snímky pred ligou a play-off, bez názvov kľúčov. Skutočná kvóta závisí od prehliadača a obsahu rovnakého originu. Pri starších kariérach môžu existovať ďalšie migračné zálohy. Pri zlyhaní zápisu ostáva posledná čitateľná kariéra. História rozvoja uchováva posledných 16 míľnikov, zatiaľ čo kumulatívne rozdiely zostávajú v inštancii.

Kalibrácia zahŕňa 22 párovaných seedov. Výsledky vekových skupín obmedzuje doložený vek malého počtu rôznych hráčov. Vyššia intenzita zvyšuje dlhodobý progres a môže oslabiť aktuálny výkon. Tréning sa končí po 220 dňoch od začiatku virtuálnej sezóny. Výsledky sa vzťahujú na jednu sezónu a nezavádzajú viacsezónne predikcie.

## Overenie

Prešlo 110 testov, ESLint a samostatná kontrola TypeScriptu. [Prehliadačový scenár](../scripts/check-training-ui.mjs) prešiel pri šírkach 1440, 375 a 320 px. Overil hromadnú aj individuálnu zmenu, posun dňa, pretrvanie po obnovení stránky, profil a ochranu aktívneho uloženia pri simulovanej chybe kvóty. Jedna kompletná kariéra s tromi zálohami sa v Chromium zapísala a načítala pri 4 928 996 jednotkách UTF-16 vrátane kľúčov.

Štandardný build v overovacom prostredí zastavil zákaz prístupu ku Google Fonts. Produkčné zostavenie a prehliadačové overenie prešli s dočasným lokálnym zdrojom rovnakých rodín písem Manrope a Barlow Condensed. Konfigurácia písem v repozitári zostala pôvodná.
