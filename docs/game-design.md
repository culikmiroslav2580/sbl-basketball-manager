# Vizuál basketbalovej kariéry

Celý produkt používa tmavé grafitové a námornícke plochy, červené akčné prvky a modré štrukturálne zvýraznenia. Cieľom je atmosféra športovej videohry a vlastnej kariéry. Nejde o oficiálny dizajn NBA ani kopírovanie konkrétnej hry.

## Zmenené obrazovky

- Úvod: pôvodná aréna, veľká športová typografia a vstup do kariéry.
- Výber klubu: tmavá mapa, viditeľný výber, klubové logá a rovnaké rozpočty.
- Kariéra: klubový obraz, ukazovateľ energie, ďalší súper a výsledky. Financie ostávajú dostupné pod hernými informáciami.
- Súpiska/trh: dresové dekorácie s iniciálami, výrazné OVR, atribúty a pôvod údajov, ceny a nezmenené podpisovanie.
- Profil: aréna v záhlaví, OVR, atribúty a oddelené doložené štatistiky.
- Taktika: päťka na kreslenej palubovke s pôvodným jednoduchým ovládaním aj voliteľnými ručnými minútami.
- Zápasy: výsledková tabuľa, štvrtiny, energia a zápis. Pôvodná simulácia a odpočinok zostávajú.
- Archív CSV a všetky dialógy používajú rovnaké tmavé povrchy a čitateľný kontrast.

`globals.css` centralizuje paletu, tlačidlá, povrchy a herné prvky. Barlow Condensed je lokálne poskytované cez Next/font pre športové nadpisy; Manrope zostáva pre čitateľné ovládanie. Navigácia má klubový znak, aktívnu položku a stav pripravovaných sekcií. `CareerHud` zobrazuje aktuálny klub a energiu bez zápisu kariéry. Nové `PlayerJersey` a `PlayerMarketCard` poskytujú vizuálnu identitu hráčov bez predstierania reálnych portrétov alebo oficiálnych dresov. Klubové obrázky sa nemenia, iba rámiky.

Doménové moduly, zdrojové databázy, ID, kapitáni, národnosti, legionárske zaradenie, ceny, uložené kariéry, energia, cooldown a pravidlá simulácie sa týmto redizajnom nemenia. Nepridáva sa autentifikácia, backend ani nové mechaniky.

## Pôvodná grafika arény

Finálny súbor: `public/images/career-arena.webp` (1672 × 941, približne 110 kB). Vytvorený vstavaným nástrojom **imagegen**, potom prevedený do WebP pre web. Nejde o fotografiu konkrétnej haly. Široká kompozícia a tmavá ľavá plocha sú určené pre HTML nadpisy; obraz neobsahuje text, značky ani oficiálne logá.

Finálny prompt:

> Use case: stylized-concept. Asset type: wide background artwork for an existing Slovak basketball career management video game website. Create an original cinematic photoreal 3D game arena background, wide 16:9 composition: low courtside camera, polished dark maple basketball court sweeping from lower foreground toward a basketball hoop on the right half, expansive indoor arena, distant anonymous crowd blurred as dark silhouettes, dramatic cool blue overhead floodlights and subtle red LED sidelines, thin atmospheric haze, high contrast premium sports video game presentation. Keep the left 45 percent dark and low-detail for white HTML headline overlay, focal hoop and bright illuminated court on the right. Deep ink navy and graphite shadows, restrained electric blue and crimson red accents. No identifiable people, no player portraits, no text, no logos, no sponsor boards, no NBA branding, no watermarks. This is scenery only, not a UI mockup. Output wide landscape.

## Overenie

`check-game-design-ui.mjs` prejde všetkých osem obrazoviek pri 320/375/768/1440 px, overí chýbajúci horizontálny presah, tmavú schému, športové písmo, obrázok arény, viditeľný fokus a nezmenený stav kariéry. Náhľady: `/tmp/sbl-game-design-qa`.

Existujúce prehliadačové regresie pokrývajú klubovú mapu a logá, výber a náhradu kariéry, podpisovanie, financie, legionársku nomináciu, jednoduchú taktiku a zápasovú simuláciu s energiou. Funkčné doménové testy zostávajú súčasťou `npm run test`.
