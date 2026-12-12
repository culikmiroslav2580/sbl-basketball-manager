# Životný cyklus hráčskej inštancie

Nová produkčná kariéra používa pravidlá životného cyklu od prvého virtuálneho dňa. Existujúca kariéra ich aktivuje pri najbližšom potvrdenom prechode sezóny. Transakcia zapíše archív predchádzajúcej sezóny, bezpečnostný bod aj nový aktívny stav. Pri prvej aktivácii zaznamená súčasné OVR a nulový vekový pokles. Historické zápasy, zdravie, mzdy, XP a atribúty ostávajú zachované. Ďalšie ročné hodnotenie má uložený virtuálny deň a v rovnakej revízii sa nemôže uplatniť dvakrát.

## Dôchodok a dostupnosť

Výpočet môže od 33 rokov kombinovať vekovú fázu, kondíciu, posledné zaznamenané minúty, aktuálne OVR, viacsezónny trend a deterministickú individuálnu odchýlku. Pri skóre aspoň 31 môže hráč v posledných 460 dňoch zmluvy dostať upozornenie. Na rozhodnutie musí uplynúť aspoň 45 dní a skóre pri vypršaní musí dosiahnuť 33. Profil a obrazovka sezóny ukážu upozornenie. Počas oznámeného odchodu sa ponuka predĺženia zastaví. Už dohodnuté predĺženia a zmluvné podmienky sa dodržia.

Dôchodok vzniká len pri vypršaní zmluvy. Zaznamená sa dôvod a uzavrie sa inštancia. Klub nemá prestupový príjem ani odstupné a zvyšný mzdový dlh zostáva v knihe. Zápasy, prehrávania, štatistiky a ocenenia naďalej odkazujú na pôvodnú inštanciu. V tomto klube už podpis hráča nie je možný. Ostatné kluby majú nezávislé inštancie a môžu ho zamestnať podľa vlastného životného cyklu.

Do zavedenia generačnej obmeny sa odchod odloží, ak by klubový trh klesol pod 18 domácich alebo 12 hráčov používajúcich legionárske miesto. Odklad nepridáva kontrakt ani peniaze. Existujúca zmluva vyprší obvyklým spôsobom a profil odložený odchod vysvetlí. Po ochrannej lehote sa hráč môže znova uchádzať o podpis. Projekcia trhu používa existujúce herné zaradenie hráčov a môže prijať budúci náhradný katalóg. Nominácia naďalej používa limit šiestich zahraničných hráčov.

## Trh, AI a história

Pravidlá ekonomiky 2 zostávajú v platnosti. Budúce ocenenie inštancie zohľadňuje virtuálny vek, modelovanú perspektívu a oznámený odchod. Samostatná veková korekcia zahŕňa mládežnícku prémiu do 6 %, pokles 1,8 percentuálneho bodu za rok po 32. roku do 23 % a 9 percentuálnych bodov pri oznámenom odchode. Historické odhady, platné ponuky a dohodnuté mzdy sa nemenia. Rokovanie posudzuje aktuálnu fázu a nová ponuka na profil veterána zobrazuje riziko odchodu.

AI používa rovnakú dostupnosť a financie. Youth Developer hľadá dlhší horizont a potenciál. Star Builder zvýhodňuje pravdepodobný výkonnostný vrchol. Moneyball a Budget Manager pri nábore zohľadňujú zostávajúcu využiteľnosť. Kondičná a tréningová príprava veteránov má rovnaké limity.

Profil zobrazuje ročný graf OVR, kumulatívny regres, štatistiky podľa sezón, kariérne súčty a ocenenia. Štatistiky sa načítavajú na požiadanie z nemenných archívov podľa ID inštancie. V Histórii klubu je prehľad ukončených kariér. Prenosný formát a schéma IndexedDB ostávajú kompatibilné.
