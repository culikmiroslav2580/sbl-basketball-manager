# Overenie integrity ligového agregátu · 8.4.2

Testy používajú skutočný PostgreSQL 17.12. Príkazy bežia cez účet s rolou `sbl_worker` a inicializácia cez oddelený účet s rolou `sbl_provisioner`. Syntetické účty a údaje zostávajú v dočasnom kontajneri.

| Scenár | Overené správanie |
| --- | --- |
| Nová liga a opakovaná inicializácia | 11 klubov, každý začína s prázdnou súpiskou, nulovým záväzkom a hotovosťou 75 000 000 centov. Dva súbežné pokusy vrátia rovnaké ID. Zmena názvu pri rovnakom kľúči vyvolá konflikt |
| Prerušená inicializácia | Vložená chyba po piatich kluboch vráti stav a uvoľní kľúč pre ďalší pokus |
| Podpis rovnakého hráča | Všetkých 11 klubov podpíše rovnakého katalógového hráča. Vznikne 11 unikátnych inštancií a 11 samostatných poplatkov |
| Tréning a vlastníctvo | Dve vlastné inštancie dostanú rôzne plány. Ostatné si zachovajú pôvodný stav a cudzie klubové referencie sú odmietnuté |
| Zámky a revízie | Iný klub v tej istej lige dokončí príkaz aj počas uzamknutia prvého klubu. Súbeh v tom istom klube má jediný úspešný zápis. Zastaraná kalendárna revízia je odmietnutá |
| Izolácia a autorizácia | Druhá autonómna liga má vlastné ID, súpisky a účtovné doklady. Chýbajúci či odobratý mandát nepovolí zápis ani prečítanie výsledku staršej požiadavky |
| Atómové klubové zmeny | Chyba pri zápise udalosti aj strata spojenia pred commitom zachovajú pôvodný stav. Opakovaná požiadavka po strate odpovede pri úspešnom commite načíta pôvodnú revíziu |
| Ochrana zdrojov pravdy | Klubový JSON odmietne vloženú hotovosť, revíziu, kalendár alebo celý svet. Nové účtovné zostatky sa zhodujú so súčtom dokladov |

Samostatné overenie migrácie vychádzalo z uloženia 8.4.1 s potvrdeným podpisom. Po migrácii súhlasili klubová zmluva, hotovosť, verzia katalógu a pôvodná potvrdenka.

Databázová sada, deväť integračných scenárov príkazov a samostatný PostgREST prešli. Všetkých 165 regresných testov hry prešlo. Lint a TypeScript prešli. Priamy build zastavila nedostupnosť Google Fonts. Opakovaný produkčný build s lokálnymi súbormi rovnakých fontov vygeneroval všetkých 179 stránok.

V tejto fáze nejde o verejný multiplayer. Pred jeho zavedením zostáva preveriť produkčné overovanie identity vrátane GoTrue, spoločné súťažné operácie a doručovanie outboxu. Testovaná HTTP hranica používa samostatný PostgREST. Plný Supabase stack sa v tejto fáze netestoval. [Agregát](LEAGUE_AGGREGATE.md)
