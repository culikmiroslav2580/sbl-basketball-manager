# Záverečný audit rovnováhy singleplayera · 7.5

## Metóda

Audit vychádza z [dlhodobej ekonomiky 6.1.4](LONG_TERM_ECONOMY_BALANCE.md), [generačnej obmeny 7.1](GENERATION_BALANCE_REPORT.md), [skautingu 7.2](SCOUTING_BALANCE_REPORT.md), [akadémie 7.3](ACADEMY_BALANCE_REPORT.md) a [postupu odchovancov 7.4](ACADEMY_INTEGRATION_REPORT.md). Zahŕňa tri desaťsezónne páry s rovnakým klubom, seedom a náborovou stratégiou v oboch vetvách. Používateľská akadémia má cieľový strop 1 v úspornej stratégii, 3 v rozvojovej a 5 pri agresívnom míňaní. Stupeň závisí od povolených nákupov. AI akadémie fungujú rovnako v oboch vetvách. Páry umožňujú odčítať rozdiel pri zapnutí celej akadémie používateľa. Rozdiely medzi stupňami zároveň zahŕňajú odlišné kluby, seedy a stratégie.

Dvadsaťsezónna kariéra testuje úsporný variant s akadémiou stupňa 1. Voľba sa opiera o nižšie fixné náklady v izolovanom teste a predchádzajúce výsledky. Audit vyrovnáva účtovné knihy každého klubu, kontroluje pokračovanie hotovosti pri prechode sezóny, legálnosť dostupných nominácií a serializáciu v produkčnom formáte. Počet 80 sezón zahŕňa 60 párovaných a 20 záťažových.

V každej auditnej vetve manažér pred zápasovým termínom skúsi doplniť súpisku pri menej než ôsmich dostupných hráčoch cez rovnaké limity a ceny ako používateľ. Platí aj pred play-off. Včasný postup odchovanca má prednosť pred nákupom, ak sú voľné miesta. Výsledky preto zachytávajú správanie disciplinovanejšieho agenta než staršie audity 6.1.4 a 7.4. Produkčný algoritmus AI sa nemení.

```sh
node scripts/audit-singleplayer-isolated.mjs
node scripts/audit-long-term-crisis.mjs
SBL_FINAL_AUDIT=1 SBL_LONG_WORKERS=4 node scripts/audit-long-term.mjs /tmp/sbl-singleplayer
node scripts/summarize-long-term.mjs /tmp/compact-singleplayer.json /tmp/sbl-singleplayer/results.json
```

## Ekonomika kontumácií

Kontumácia neposkytne výnos zo vstupného. Základné zápasové zúčtovanie v izolácii je **+500 € za domácu prehru, +2 000 € za prehru vonku, +6 000 € za domácu výhru a +7 500 € za výhru vonku**. Séria desiatich domácich a desiatich vonkajších prehier prináša +25 000 € pred sponzoringom, umiestnením a mzdami. Krízový scenár po 20 prípravných kontumáciách vyrovnal mzdový dlh a dosiahol 35 009 € bez sponzorov alebo 47 289 € so sponzormi. Obe sumy sú pod hranicou rezervy 120 000 €, takže klub stále nemohol podpísať náhradu. Systém tak umožňuje postupné splatenie dlhu. Športové zotavenie môže zaostávať a kladná odmena pri prázdnej súpiske ostáva možnosťou zneužitia. Samotné zrušenie odmeny by zároveň oslabilo cestu z krízy.

V opakovanom izolovanom teste 900 obchodov bez rozvoja bol najlepší rozdiel medzi čistou ponukou a obstaraním −158 €. Dvadsať opakovaní najvýhodnejšieho cyklu znamenalo −3 160 € pred mzdami.

V rozvojovom páre sa oba razy kontumoval ten istý prípravný zápas v sezóne 2027/28. Chýbala legálna nominácia produkčnej AI Nitry s archetypom Youth Developer. Klub mal v danom ročníku minimum štyroch dostupných hráčov a pri uzávierkach nebol v mzdovom dlhu. Zúčtovanie v každej vetve prinieslo Nitre 2 000 € a Lučencu 6 000 €. Ide o jeden reprodukovaný scenár v dvoch vetvách. Oproti starším auditom má používateľský agent samostatnú kontrolu obnovy súpisky. Prípad Nitry tejto pomôcke nepatrí.

## Výsledky párov

Uzavretých bolo **80 sezón, 24 887 zápasov a 880 klubových finančných uzávierok**. Pri uzávierkach neboli mzdové nedoplatky ani záporná disponibilná hotovosť. Celkovo bolo 1 903 predajov hráčskych inštancií, 88 ukončení kariér a žiaden odložený dôchodok. Kluby podpísali 554 odchovancov. V seniorskom basketbale odohrali 479 338 minút.

| Stratégia | Stupeň po 10 rokoch | Koncová hotovosť bez / s akadémiou | Voľné financie bez / s akadémiou | Priemerné umiestnenie bez / s | Tituly bez / s |
|---|---:|---:|---:|---:|---:|
| Úsporná | 1 | 1 186 047 € / 1 143 915 € | 1 050 967 € / 1 008 835 € | 11,00 / 11,00 | 0 / 0 |
| Rozvojová | 3 | 186 061 € / 231 733 € | 6 337 € / 66 181 € | 10,40 / 9,60 | 0 / 0 |
| Agresívne míňanie | 4 | 312 440 € / 160 300 € | 43 074 € / 940 € | 6,50 / 9,90 | 2 / 0 |

Komárno nedosiahlo cieľový piaty stupeň. V oboch vetvách agresívneho míňania prešlo cez produkčné finančné kontroly rovnakých 120 000 € na marketing. Vetva bez akadémie vyhrala dva tituly pri vyšších výdavkoch na externých hráčov. Vetva s akadémiou žiadny. Míňanie samo osebe teda neposkytlo stabilnú prevahu. Najviac titulov naprieč vzorkou získal Svit (14 z 80), nasledovaný Košicami a Komárnom (po 11). Majstrovská uzávierka mala medián hotovosti približne 1,53 mil. €, posledná priečka 0,69 mil. €. Vidno súvis výkonu s hotovosťou. Opakované seedy a rozdielne archetypy obmedzujú závery o príčinách.

Youth Developer získal 5 titulov zo 120 klubových sezón. Priemerné umiestnenie bolo 7,93. Podpísal 209 odchovancov a tí odohrali 224 243 minút, najviac zo všetkých AI archetypov. Obranný a útočný manažér získali 23 a 24 titulov. Akadémia tak preukázala využitie v rotácii, športové zaostávanie rozvojového archetypu ostáva otvorené.

**Výsledok kalibrácie.** Zachovávajú sa všetky produkčné koeficienty. Úsporný chod akadémie sa ukázal ako udržateľný, rozvojová vetva tretieho stupňa dosiahla vyššiu koncovú hotovosť a lepšie priemerné umiestnenie. Priame výnosy z predajov boli v troch pároch pod priamymi nákladmi. Výsledky neposkytujú dostatočný podklad na plošné zlacnenie akadémie alebo zmenu skautingu, generovania a miezd.

[Sezónne dáta a štatistiky](../scripts/data/singleplayer-balance.json) · [Izolované scenáre](../scripts/data/singleplayer-isolated.json) · [Krízový scenár](../scripts/data/singleplayer-crisis.json)
