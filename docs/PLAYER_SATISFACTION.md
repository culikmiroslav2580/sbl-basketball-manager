# Singleplayer: spokojnosť, herný čas a vyjednávanie prestupu

Rozšírenie platí pre lokálne kariéry s úvodným draftom (generation.version 3). Staršie kariéry a online režim zachovávajú pôvodný model. Existujúca kariéra s draftom začne zbierať novú históriu od prvého ďalšieho riadne odohraného zápasu; v minulosti sa údaje nedopočítavajú odhadom.

## Herný čas a spokojnosť

- Každá zmluva dostane pri prvom spôsobilom zápase cieľ podľa vtedajšej hernej roly: 28, 22, 12, 5 alebo 0 minút. Cieľ je stabilný až do novej zmluvy po odchode z klubu, neznižuje sa automaticky pri zmene poradia v kádri.
- Skutočné odohrané minúty sú zaznamenané pri vyhodnotení zápasu, vrátane nuly pri vynechaní zdravého hráča z nominácie. Zranenie ani administratívny zápas sa nepočíta. História uchová posledných osem spôsobilých zápasov a prežíva bežné dni aj koniec sezóny.
- Skóre spokojnosti je odvodené z priemernej minutáže voči cieľu. Je zámerne oddelené od premenlivej morálky, ktorá už reaguje na víťazstvá a prehry. Nízke skóre mierne zhoršuje efektívny výkon.
- Žiadosť o prestup vznikne po aspoň štyroch spôsobilých zápasoch pri skóre najviac 43/100 a troch posledných zápasoch pod 60 % cieľa. Žiadosť nezmizne iba plynutím dní; hráč ju stiahne po troch po sebe idúcich spôsobilých zápasoch na aspoň 90 % cieľa. Rozvojoví hráči s cieľom nula nežiadajú prestup z dôvodu minutáže.
- Aktívna žiadosť blokuje predĺženie kontraktu. Manažér môže upraviť rotáciu alebo zaradiť hráča na trh, keď splní prestupové podmienky. AI skúša zlepšiť minutáž a prednostne ponúka nespokojných hráčov, ak môže zachovať legálnu nomináciu.
- Nový klubový kontrakt začína s novou históriou očakávanej minutáže. Predchádzajúca história a žiadosť zostávajú v archíve predávajúceho klubu. Vývoj hráča, forma a zdravotná história sa prenášajú podľa predchádzajúcich pravidiel.

## Cena a protinávrh

Referenciou sú existujúce zmluvné práva. Používateľ môže navrhnúť cenu v krokoch po 100 €, získa okamžité prijatie alebo protinávrh a potom musí dohodu potvrdiť. AI predávajúci chráni úzky káder (min. 95 % referencie), bežne prijíma od 85 %, aktívna žiadosť o prestup znižuje hranicu na 75 %. AI kupujúci posudzuje potrebu na pozícii, kvalitu hráča a manažérsky archetyp. Cena neprekročí 125 % referencie a reálnu disponibilnú hotovosť po rezervovaní všetkých miezd; ostatné pravidlá vlastníctva, výberu, mzdového stropu a ochrannej lehoty platia naďalej.

Príkaz kontroluje referenčnú aj dohodnutú cenu a revíziu. Skutočná dohodnutá suma sa odpočíta kupujúcemu a pripíše predávajúcemu po odpočítaní poplatku; oba doklady sa overujú pri načítaní. Neúspešná ponuka nie je finančnou transakciou ani zmenou vlastníka. AI–AI prestupy uprednostnia aktívne žiadosti a vyjednanú prípustnú cenu.

### Hranice

Ide o okamžitý deterministický model rokovania, nie o trvalé viacdňové rokovacie konanie či históriu odmietnutých ponúk. Žiadosť neznamená automatické právo odísť mimo prestupového okna alebo porušiť minimálny počet hráčov. Mimo minutáže sa naďalej používa existujúca morálka; mzdové sťažnosti či osobné ambície zatiaľ nevytvárajú žiadosti.

### Reprodukcia

- `node --test tests/playing-time.test.mjs tests/club-transfers.test.mjs`: žiadosť, odozva na minutáž, výnimky, uloženie, protinávrh a párová transakcia.
- `npm test`: širšia regresia; `npm run build` a `npm run lint`.
- `node scripts/audit-exclusive-market.mjs 5`: pokračovanie unikátneho vlastníctva cez päť sezón.
