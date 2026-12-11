# Overenie viacsezónnej kariéry

## Simulácie a finančná integrita

`node scripts/audit-season-rollover.mjs` spustí 11 dvojsezónnych kariér (jednu za každý klub) a päťsezónnu kariéru Levíc. Používa reprodukovateľné seedy `sbl-rollover:0` až `sbl-rollover:10`, produkčné herné operácie a aktívny individuálny tréning. Pri používateľskom klube skript obnovuje nomináciu, obstaráva dostupných hráčov do desiatich kontraktov a predlžuje vybraný kontrakt. Desať AI klubov v každej kariére sa riadi produkčnými manažérskymi pravidlami.

- **27 ukončených sezón**, **15 prechodov** a **8 434 zápasov** s jedinečným identifikátorom v každej príslušnej kariére. Každý ročník mal 165 zápasov základnej časti. Päťsezónny scenár dohral ročník 2030/31.
- **297 klubových bilancií** splnilo rovnicu otvárací zostatok + príjmy − výdavky = uzávierková hotovosť. Pri každom prechode sa pre všetkých 11 klubov overila rovnosť medzi predchádzajúcou uzávierkou a novým otváracím zostatkom. Rozpočtová dotácia sa pri prechode nepripísala.
- **15 417 117 €** výplat hráčov a personálu bolo zúčtovaných v prestávkach vzorky. Od uzávierky do začiatku prípravy uplynulo 134–146 virtuálnych dní. Ani jedna z 297 uzávierok nemala nedoplatok. Izolovaný test s 20 € hotovosti vyplatil bez dodatočných peňazí 20 € z decembrovej pomernej mzdy, zaevidoval 1 180 € nedoplatku a pokračoval do januára. Opakovanie už spracovaného dňa stav nezmenilo.
- Vzorka zaznamenala najmenej deväť dostupných nominovaných hráčov na klub pri uzávierke a žiadny administratívny zápas. Samostatný existujúci test núdzovej nominácie pokrýva kontumáciu. Simulácie overovali legálnosť zostavených nominácií, zachované identity, základné profily a mzdy pokračujúcich hráčov, neklesajúce tréningové XP na hranici a obnovu obsahu každého zostaveného archívu.
- Podpísaných bolo 399 hráčskych predĺžení evidovaných pri uzávierkach. Zaznamenaných bolo 1 613 koncov hráčskych a 622 koncov personálnych kontraktov. Pri personáli samostatný test overil uvoľnenie pozície v deň expirácie a zachovanie pôvodnej mzdovej zmluvy.

| Uzávierky | Počet | Medián hotovosti | Priemerná hotovosť | Rozsah hotovosti | Medián disponibilných financií |
| --- | ---: | ---: | ---: | ---: | ---: |
| Prvý ročník | 132 | 764 856 € | 758 071 € | 520 605–1 055 809 € | 508 162 € |
| Druhý ročník | 132 | 721 033 € | 773 648 € | 292 409–1 403 751 € | 471 742 € |
| Ročníky 3–5 | 33 | 885 723 € | 918 195 € | 487 336–1 607 857 € | 609 427 € |
| Spolu | 297 | 750 152 € | 782 785 € | 292 409–1 607 857 € | 504 498 € |

Disponibilné financie zohľadňujú rezervu a záväzky. Najnižšia zistená hodnota bola 29 204 €. Ročníky 3–5 pochádzajú z jedného dlhého scenára. Hodnoty slúžia na overenie kontinuity. Dlhodobé vyváženie patrí do fázy 6.1.4.

## Overenie úložiska a rozhrania

- `npm run test` prešlo so 145 úspešnými testami. `npm run lint` a `npx tsc --noEmit` prešli.
- Priamy `npm run build` zastavilo sťahovanie rodín Manrope a Barlow Condensed z Google Fonts v cloudovom prostredí. Produkčný build s rovnakými WOFF súbormi podanými cez lokálne testovacie odpovede Next.js vytvoril 177 stránok. Fonty v aplikácii a konfigurácia buildu zostali rovnaké.
- `npm run test:storage-browser` nad produkčným buildom overilo v Chromium novú obrazovku pri šírkach 1440, 320, 375 a 430 px. Každý scenár vykonal migráciu starého uloženia, potvrdil prechod, obnovil stránku v letnej prestávke, prešiel k termínu prípravy a otvoril historický zápas.
- IndexedDB overilo dve súbežné spojenia, zastaranú revíziu, opakovanie potvrdenia, prerušenie a simulovanú chybu kvóty. Pri oboch zlyhaniach ostal pôvodný stav a nepribudol viditeľný archív ani obnovovací bod. Test opakovane použil ručne pripravený archív a overil zhodu starého prehrávania.
- Export s dvoma archivovanými sezónami a aktívnou sezónou 2028/29 mal **5 747 710 B**. Čistá databáza po importe vrátila zhodný aktuálny stav aj oba archívy. Kópia prepísala závislé identity vrátane historických hráčskych inštancií. Obnova z bezpečnostného bodu vrátila pôvodnú aktívnu sezónu a pôvodný rozsah archívov pri novej revízii.
- Migračné regresie pokryli kariéry pred prvým zápasom, v príprave, v lige, v play-off a po finále, ako aj podporované staré formáty. Existujúci ročník a jeho výsledky ponechávajú pôvodnú identitu a historické transakcie sa nepreúčtujú.

## Otvorené riziká

- Firefox, WebKit a fyzické mobilné zariadenia sa v tomto behu neoverovali. Mobilné šírky boli emulované v Chromium.
- Exporty rastú s celými archívmi. Aktívna kariéra navyše nesie časť mzdovej a kontraktovej histórie kvôli záväzkom a referenciám na hráčov. Výkon, kapacita a čas úplného exportu pri veľmi dlhej kariére vyžadujú samostatné meranie na reálnych zariadeniach.
- Päťsezónny scenár overuje priechodnosť a kontinuitu. Dlhodobý nedostatok hotovosti pri opakovane stratovej stratégii nemá v tejto vzorke reprezentatívne pokrytie.
