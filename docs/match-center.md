# Palubovka a zápasové centrum

## Zostava

`LineupCourt` je spoločná vizuálna palubovka pre Taktiku a Zápasy. Miesta PG/SG/SF/PF/C predstavujú herné úlohy, nie odhadované faktické pozície hráčov. Karty zobrazujú existujúce OVR, aktuálnu energiu a plánované minúty. Dres je dekoratívny s iniciálami, bez vymyslených fotografií alebo oficiálnych dresov.

V Taktike kliknutie na miesto zvolí cieľ; kliknutie na náhradníka ho nasadí cez pôvodnú funkciu `starter`. Zmena prepočíta minúty existujúcou `automaticRotation`. Existujúce výbery hráčov podľa úloh, rotácie a voliteľná ručná minutáž zostávajú dostupné z klávesnice aj dotykom. Nominácia sa nemení a zápas používa výhradne uložený plán. V Zápasoch je palubovka len prehľad uloženia, s odkazom do taktiky.

## Záznam držaní

Engine 0.2 teraz pridáva voliteľné `events` ku každému novému výsledku. Zaznamenáva už vypočítané držania bez ďalšieho volania generátora náhody: tím, druh akcie, body, vlastného aktéra a kumulatívne skóre. Konečné skóre, rozdelenie bodov, energia ani vzorce sa kvôli prehrávaniu nemenia. Anonymný modelový súper nedostáva vymyslené skutočné mená.

Hodiny rozdeľujú držania rovnomerne v rámci desaťminútovej štvrtiny alebo päťminútového predĺženia. UI výslovne označuje čas ako modelový. Nejde o presnú simuláciu pohybu, okamihov striedania, timeoutov alebo individuálneho časovania držaní. Zaznamenané udalosti zodpovedajú vypočítaným akciám vrátane strát, neúspešných útokov, dvojok, trojok, trestných hodov, úspešnej dorážky a technickej poistky po ôsmich predĺženiach.

`validMatchEvents` kontroluje chronológiu, hranice období, priebežné skóre, typy a bodové hodnoty akcií, aktérov, súčty štvrtín a osobné body. Chýbajúce `events` sú platné pre staršie výsledky; nerekonštruujú sa ani spätne nevymýšľajú. Verzia a kľúč kariéry zostávajú nezmenené.

## Dve možnosti odohratia

- **Odohrať zápas**: pôvodná rýchla simulácia a okamžitý výsledok.
- **Sledovať zápas**: rovnaká atómová simulácia a uloženie, potom automaticky spustený záznam od 0:0.

Obe cesty používajú pôvodný Web Lock, kontrolu revízie, nominácie, taktiky a energie. Až úspešný zápis spustí zobrazenie výsledku. Prehrávač už do kariéry nezapisuje. Pauza, rýchlosť 1×/2×/4×, posun, zobrazenie výsledku alebo opakovaný záznam nemenia energiu, históriu, peniaze ani cooldown. Reload zobrazí uložený konečný stav. Pri prehrávaní sú finálne osobné štatistiky skryté do skončenia alebo preskočenia na výsledok.

## Overenie

70 doménových testov vrátane sto deterministických záznamov, predĺžení, súladu bodov, kompatibility starých výsledkov a odmietnutia poškodených udalostí. Lint a produkčný build. `check-match-center-ui.mjs` overuje päťku/lavičku, uloženie, sledovanie/pauzu/rýchlosť/posun, nemennosť kariéry počas prehrávania, cooldown, starý zápis a rozmery 320/375/768/1440 px. Pôvodné skripty jednoduchých taktík a simulácie zostávajú regresnými kontrolami.
