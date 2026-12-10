# Rozvoj klubu – model club-1.0

> Táto stránka opisuje staršiu implementáciu. Aktuálne termíny, regeneráciu a kompatibilitu uloženia opisuje [herný kalendár](GAME_CALENDAR.md).

Šesť kategórií má stupne 0–5. Definície a ceny sú centralizované v src/data/club-upgrades.ts. Cena ďalšieho stupňa L je základ × 1,7^(L−1), zaokrúhlená na 500 €. Energia je základ + 2×(L−1). Každý stupeň sa kupuje samostatne.

| Oblasť | Základ € / energia | Účinok za stupeň |
| --- | --- | --- |
| Aréna | 35 000 / 18 | +1 p. b. domácej 2B/3B šance, stropy 70/52 %, bez TH |
| Tréneri | 22 000 / 12 | +1 prihrávky a IQ v zápase, maximum 99 |
| Akadémia | 25 000 / 15 | +1 vedenie lopty a tímová hra v zápase, maximum 99 |
| Regenerácia | 28 000 / 16 | interval obnovy hráčov aj tímu o 20 s kratší, základ 300 s |
| Posilňovňa | 24 000 / 14 | −3 percentuálne body spotreby energie hráčov, pred zaokrúhlením nahor |
| Strava a doprava | 12 000 / 10 | −1 bod spotreby tímovej energie za zápas, minimum 0 |

Bonusy sú výlučne herné, nemenia doložené údaje, katalógové OVR ani ceny podpísaných hráčov. Akadémia zatiaľ negeneruje mládež. Aréna nemení nedoloženú kapacitu ani príjmy. Výber klubu sám osebe bonus nedáva. Zápasový engine je 0.2, staré výsledky sa neprepočítavajú.

Nákup vyžaduje voľnú hotovosť po rezervovaní všetkých zmluvných miezd a prevádzky, dostatok spoločnej energie a platný čas. Existujúci Web Lock, revízia a identita kariéry chránia zápis medzi kartami. Pred uložením sa znovu overí stupeň a zdroje; zlyhanie úložiska nesmie zmeniť stav. Formulár ukazuje ceny, energiu, aktuálny aj ďalší účinok a celú päťstupňovú ponuku.

Voliteľné development a condition rozširujú existujúce v3 uloženie bez migrácie. Development uchováva doklady nákupov; condition je najnovšia energetická snímka. Starý simulation záznam zostáva zhodný s posledným výsledkom. Nákup najskôr zachytí regenerovanú energiu všetkých kontraktov podľa doterajšej rýchlosti a potom aplikuje nové tempo obnovy. Tridsaťminútový zápasový cooldown zostáva zachovaný. Rozpočtový invariant zahŕňa podpisy aj investície. Čítanie starého uloženia nič nezapisuje.

Overenie: npm run lint, npm run test (64 testov), npm run build a scripts/check-club-upgrades-ui.mjs. Prehliadač overuje šesť kariet, zrušenie, nákup, presný odpočet, reload, finančný doklad a tmavé plochy bez pretekania pri 320/375/768/1440 px.
