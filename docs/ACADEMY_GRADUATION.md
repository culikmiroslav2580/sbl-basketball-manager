# Postup odchovancov do A-mužstva · fáza 7.4

V akadémii sa pri veku aspoň 18 rokov a OVR aspoň 57 zobrazí ponuka profesionálnej zmluvy. Po potvrdení sa hráč presunie do A-mužstva, uvoľní miesto v akadémii a na súpiske dostane označenie klubového odchovanca. Nomináciu a taktiku používateľ naďalej potvrdzuje samostatne. Pri nominácii platí najviac šesť legionárov a rovnaké zdravotné podmienky ako pre ostatných hráčov.

Podpis zachová ID inštancie, atribúty, potenciál, tréningový plán, XP a zdravotný stav. Akadémia uloží stav pri postupe vrátane vývoja OVR. Profil hráča zobrazuje tento vývoj vedľa profesionálnej histórie. Pri dovŕšení 20 rokov bez podpisu hráč ukončí pobyt. Klub ho naďalej nájde v archíve odchovancov a jeho identita sa neobjaví na spoločnom trhu. Prestup z A-mužstva alebo odchod po zmluve zachová celú profesionálnu históriu.

## Finančné podmienky

Prvý kontrakt trvá **18 mesiacov**, podpisový bonus je **400 €**. Mesačná mzda začína na **220 €**, rastie o **14 € za bod OVR nad 50** a o **40 € za každé celé desaťbodové pásmo potenciálu nad pásmom aktuálneho OVR**. Výpočet pri podpise kontroluje mzdový strop, plné zmluvné záväzky, prevádzkovú rezervu aj nedoplatky. Bonus sa zúčtuje v existujúcej kategórii podpisov.

Na prestupový zoznam možno hráča zaradiť po **112 herných dňoch profesionálnej zmluvy**. Ponuka podlieha existujúcemu termínu, dopytu, zdravotnému stavu, hodnote zmluvných práv, poplatku aj minimálnej nominácii po predaji. Strop ponuky používa trhovú hodnotu vstupného profilu ako výpočtový základ. Výpočet návratnosti odpočítava výstavbu, prevádzku, reporty o odchovancoch a profesionálne náklady vrátane vzniknutých miezd, podpisov, predĺžení a prípadného odstupného. Príjmy z predaja sú po odpočte poplatkov. Bilancia meria priame finančné toky a záväzky akadémie. Športový prínos a prípadné úspory za externý nábor sa vyhodnocujú samostatne.

## AI a uloženia

AI posudzuje odchovancov pred nákupom na spoločnom trhu, keď sa jej uvoľní miesto v dvanásťčlennej súpiske. Youth Developer uplatňuje základný limit pripravenosti a pri rotácii mierne preferuje klubových odchovancov. Pri potrebe doplniť hĺbku súpisky používa základný limit aj ostatná AI. AI podpisuje za rovnakých finančných podmienok ako používateľ.

Presun, účtovný zápis a uvoľnenie miesta tvoria jednu revízne chránenú zmenu v IndexedDB. Uloženia fázy 7.3 bez záznamov o postupe zostávajú platné. Pri kopírovaní zostane zachovaná katalógová identita línie a premapované ID profesionálnej inštancie sa zhoduje s ID záznamu akadémie. Profesionálne profily sa načítavajú iba z kontraktov danej kariéry.
