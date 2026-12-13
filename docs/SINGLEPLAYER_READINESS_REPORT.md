# Pripravenosť singleplayera · 7.5

## Rozsah a kompatibilita

Fáza pridáva auditné scenáre a merania. Produkčné pravidlá, šesť spoločných generovaných hráčov za sezónu, rozpočet 750 000 €, mzdové stropy, klubová identita odchovancov a limit šiestich legionárov zostávajú v existujúcej konfigurácii. Existujúce kariéry nevyžadujú migráciu. Audit zisťuje ekonomické a prevádzkové riziká pre ďalšiu fázu. Nepokrýva súbežné viaceré účty ani sieťový zápasový tok.

## Pred multiplayerom

- Navrhnúť autoritatívne spracovanie kalendára, podpisov, miezd, prestupov a výsledkov. Opakované alebo súbežné požiadavky musia mať jeden účinok a vlastnú revíziu.
- Generovanie a skrytý potenciál presunúť na autoritatívnu stranu. Klient má dostávať iba svoj skautský odhad. Klubová a spoločná identita musia byť súčasťou testov izolácie.
- Rozhodnúť o vyúčtovaní kontumácií spolu s funkčným plánom obnovy súpisky. Zachovanie likvidity pri kríze a ochrana pred zámerným prázdnym mužstvom sa musia testovať spoločne.
- Zaviesť upozornenia na súpisky pod bezpečnou hranicou a pokračovať v meraní náborových možností klubov s nízkou hotovosťou. Samostatne sledovať dôvod kontumácie a možnosti náhrad.
- Stanoviť rozpočty pre aktívny stav, archivované prehrávania a prenos kariéry. Prenos vyžaduje overenie integrity a ochranu pred zápisom staršej revízie.
- Pred konkurenčným režimom kalibrovať ceny akadémie na väčšom počte párov a kontrolovať úsporu seniorov porovnateľného OVR, využitie minút a koncentráciu príjmov.

[Ekonomická rovnováha](FINAL_SINGLEPLAYER_BALANCE.md) · [Rozvoj mladých](YOUTH_DEVELOPMENT_BALANCE.md)

## Úložisko a overenie

| Ročník záťažovej kariéry | Aktívny stav v bajtoch | Prenosný súbor v bajtoch |
|---:|---:|---:|
| 1 | 1 897 080 | 2 133 124 |
| 5 | 3 384 520 | 16 408 256 |
| 10 | 4 812 582 | 41 891 976 |
| 20 | 7 627 266 | 116 621 336 |

V 20. ročníku tvorila zmluvná história približne 4,29 MB aktívneho stavu. Veľkosť prenosného súboru zahŕňa aktívny stav a 19 starších archívov. Pri dlhých kariérach rastie náročnosť nahratia, pamäte a importu, najmä na mobile. Táto fáza nemení formát uloženia.

Prešlo 161 automatických testov, lint a kontrola TypeScriptu. Regresná sada Chromium pokrýva uloženie, export, import, kópiu, obnovu, revízne konflikty, migráciu a archívy. Bežný produkčný build zastavilo nedostupné sťahovanie Manrope a Barlow Condensed z Google Fonts. Pomocný build použil lokálne súbory WOFF2 rovnakých písem a úspešne vytvoril 179 stránok. Produkčné nastavenie písem ostalo zachované.

Produkčný dekodér overil kontrolné súčty prenosného súboru s aktívnym ročníkom 2045/46 aj jeho 19 archívmi. Samostatná regresia IndexedDB odskúšala import a obnovu na bežnej viacsezónnej sade. Limity pamäte pri importe súboru s veľkosťou 116,6 MB na reálnom mobile ostávajú otvorené.
