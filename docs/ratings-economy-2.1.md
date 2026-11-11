# Fáza 2.1: hodnotenia a ekonomika

Aktívny katalóg obsahuje všetkých 146 hráčov a pôvodných 11 kapitánov. CSV/JSON archív sa nemení. Šesť existujúcich profilov zachováva svoje ID kvôli zmluvám; všetkých 146 zachováva `sourceRosterId` z pôvodného CSV. Pôvodné národnosti už existujúcich profilov sa neprepisujú (vrátane null). Nové profily používajú národnosť presne podľa CSV, aj viacnásobné označenie. Údaje o súpiske sú používateľom potvrdené, nie dodatočne verejne overené naším kódom. Zdrojové štatistiky ostávajú výlučne v nezmenenej overenej vzorke, nové profily majú null.

## Model sbl-ratings-2.1

14 atribútov: twoPointShooting, threePointShooting, freeThrows, ballHandling, passing, rebounding, perimeterDefense, interiorDefense, blocking, speed, stamina, teamwork, basketballIQ, potential. Každý má celočíselnú hodnotu 1–99, typ estimate/statistical, vysvetlenie a zoznam štatistických dôkazov. Ani štatisticky odvodená hodnota nie je meraná schopnosť.

Chýbajúca schopnosť = 40 + FNV-1a(`id:attribute:2.1`) modulo 26. Ide výslovne o PREDBEŽNÝ HERNÝ ODHAD, nie skautský záver. Žiadne odvodzovanie z mena, národnosti, kapitánstva alebo reputácie klubu. Náhodný generátor a aktuálny čas sa nepoužívajú.

Doložená produkcia: súčet / minúty × 36. Pozorovanie = clamp(25 + produkcia / cieľ × 55), spoľahlivosť = minúty / (minúty + 300). Atribút = 50 × (1 − spoľahlivosť) + pozorovanie × spoľahlivosť. Ciele: asistencie 8, bloky 3, zisky 2,5, doskoky 12 na 36 minút. Zisky a bloky sú iba proxy pre obranu, označené estimate.

Streľba: efektivita = (zásahy + prior × 50) / (pokusy + 50). Atribút = clamp(20 + efektivita × 65 + min(1, pokusy_na_36 / cieľ) × 10). Priory 2B 0,52; 3B 0,34; TH 0,72. Objemové ciele 12/8/6. Pri nulových pokusoch alebo chýbajúcich minútach zostáva estimate.

OVR je zaokrúhlený vážený priemer; konkrétne váhy sú v `ratings.ts`. PG zdôrazňuje prihrávky a vedenie lopty, SG streľbu, SF vyrovnané schopnosti, PF a C dvojky, doskoky a vnútornú obranu. Pri doložených viacerých pozíciách sa použije najvyššie OVR. Pri neznámej pozícii sa použije rovnomerný priemer 13 schopností bez potenciálu; nepriraďuje sa fiktívna pozícia.

Potenciál je herný odhad OVR + 4 pri neznámom veku; pri doloženom veku zostáva verzovaný vzorec v ratings.ts (mladší než 24: +(24−vek)×2+4, 24–28: +4, inak +1), clamp 1–99. Dátumy narodenia sa nedopĺňajú ani nezobrazujú. Existujúce doložené údaje ostávajú v zdrojovom archíve; referenčný dátum výpočtu je pevný 2026-11-01.

## Model sbl-economy-2.1

Hodnota pred zaokrúhlením = 8000 × 1,065^(OVR−45) × vekový faktor × pozičný faktor × potenciálový faktor × identitný faktor.

Vekový faktor: 1,10 pod 24, 0,85 nad 32, inak 1. Pozičný PG 1,06, C 1,04, ostatné/neznámy 1. Potenciálový = 1 + max(0, potenciál−OVR) × 0,012. **Bez doloženého veku sú vekový aj potenciálový faktor 1** a ponuka je označená ako predbežná. Identitný faktor = 0,96 + FNV-1a(`price:id`) modulo 801 / 10000: malá fiktívna odlišnosť vyjednávania, nie fakt o hráčovi. Zaokrúhlenie hodnoty na euro, minimum 1500. Základná mzda = hodnota × 0,035 zaokrúhlená na stovky eur, minimum 300; počiatočnú mzdovú úroveň môže mať viac hráčov. Katalóg spracuje stabilné ID v lexikografickom poradí; pri zhodnej konečnej hodnote zvýši základ o 1 €, pri zhodnej mzde zvýši základ o 10 €, až kým je výsledná ponuka unikátna. Tieto samostatné pricingAdjustment sú uložené v odvodenom profile a quotePlayer ich uplatní pred kapitánskym násobičom. V rámci verzie katalógu sú deterministické; rozšírenie katalógu môže zmeniť nové ponuky, nikdy podpísané kontrakty.

Kapitán v hre: konečná mzda = základná mzda × 1,30 presne; hodnota = round(základná hodnota × 1,15). Zaokrúhlenie základu mzdy zaručuje celočíselný presný 30 % príplatok. Koeficienty sú v ECONOMY_CONFIG. Funkcia vždy počíta zo základu, nikdy nenásobí už výslednú cenu. Kapitánstvo nemá bonus na atribúty ani OVR. Priradenie pre hru nie je tvrdením o skutočnom kapitánovi.

Rozpočet novej kariéry 750000 €, prevádzková rezerva 120000 €, ročný mzdový limit 32 % počiatočného rozpočtu, zmluvy 12 mesiacov. Podpis odčíta poplatok raz a rezervuje celé zmluvné mzdy. Test zostaví 12-člennú súpisku so zachovaním rezervy. Limit šiestich legionárov je nezávislý: neoverený status rezervuje miesto, národnosť ho nenahrádza.

## Kompatibilita a doplnenie dát

Verzia localStorage ani kľúč sa nemenia. Staršie v2 kariéry a v3 kontrakty ostávajú čitateľné. Kontrakty obsahujú cenový snapshot, preto sa existujúca mzda 400 € kapitána neprepíše na novú požiadavku 520 €. Nový podpis využíva aktuálnu ponuku. Modely sú verzované; doplnenie nových zdrojových faktov v seed.json pod rovnakým ID nahradí príslušné odhady bez prepisu kontraktov. Súpiska, vlastníctvo a financie sa pri načítaní neresetujú.

Trh má klubový filter, OVR/hodnotu/mzdu a zoradenie, 20 hráčov na stránku. Profil má 14 atribútov, pôvod, sezónu, zdrojové štatistiky a jasne označené odhady. Verejné štatistiky a pozície pre väčšinu ligy zatiaľ chýbajú. Simulácia, prestupové predaje, online hra a účty sa nepridávajú.
