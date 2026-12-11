# Overenie správcu kariér

Pred zmenami boli lokálny aj vzdialený `main` na `39a9305b56dcf18c834becc0edcd644f2c9b823f`. Migračná sada fázy 5.3.2 prešla pred implementáciou aj po nej. Testy nad rovnakou databázou pokrývajú osem migračných scenárov a deväť bodov prerušenia.

| Kontrola | Výsledok |
| --- | --- |
| Nezávislé uloženia | Päť rôznych identít. Prepnutie odmietlo akciu z predchádzajúcej kariéry. |
| Kópia celej sezóny | Po spätnom mapovaní identít sa všetky herné dáta zhodovali. Kópia zahŕňala 314 zápasov, 132 inštancií a 23 záznamov o zraneniach. |
| Export a import | Overený import v samostatných kontextoch. Poškodený súbor bol odmietnutý. Konflikt živej aj vymazanej identity odmietol bežný import. Používateľ mohol vytvoriť kópiu. |
| Zálohy a vymazanie | Obnova zachovala údaje a vytvorila bezpečnostnú zálohu. Chyba kvóty zastavila obnovu. Vymazanie aktívnej kariéry uvoľnilo výber v tej istej transakcii. Zálohy iných kariér zostali zachované. |
| Súbeh | Dve pripojenia z jednej revízie nemohli potvrdiť dva zápisy. Testy overili aj odmietnutie zastaranej revízie, reálne prerušenie transakcie a simulovanú chybu kvóty. |
| Produkčné UI | Chromium 156 pri 320, 375 a 430 px overilo import, premenovanie, export, zálohu, obnovu, potvrdenie vymazania a pokračovanie. Migračné UI prešlo pri 1440 a 375 px vrátane obnovenia stránky a konfliktu medzi kartami. |

Prešlo **123/123 testov**, `npm run lint`, `npx tsc --noEmit` a `npm run test:storage-browser` vrátane produkčného UI. Test použil jednu reprezentatívnu sezónu. Zachovaný je limit šiestich zahraničných hráčov.

Bežný `npm run build` zastavila proxy s HTTP 403 pri sťahovaní písem Manrope a Barlow Condensed. Produkčný build s dočasnými lokálnymi súbormi Fontsource cez `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` vygeneroval **173 stránok** a použil sa pri testovaní UI.

Firefox a Playwright WebKit neboli dostupné a proxy blokovala ich sťahovanie. Safari na skutočnom iPhone ostáva neoverené. Kvóta sa simulovala. Veľkosť v rozhraní je odhad jednej snímky v UTF-8. Indexy, zálohy a databázová réžia sa započítavajú iba do odhadu využitia celého webu od prehliadača. [Správa kariér](CAREER_MANAGER.md)
