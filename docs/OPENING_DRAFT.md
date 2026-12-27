# Singleplayer · spoločný hadovitý draft (generation.version 3)

## Pravidlá
- Výhradne nová lokálna kariéra. Existujúce uloženia (vrátane verzie 2 s rozšíreným úvodným trhom a enginom 0.5) pokračujú bez konverzie. Nové pravidlá sa aktivujú vytvorením novej kariéry.
- Pôvodný 146-členný katalóg, 11 klubov, 10 kôl, 110 unikátnych podpisov, 36 voľných hráčov. Bez syntetickej úvodnej kohorty; od druhého ročníka sa sprístupní 18 deterministických modelových talentov každý rok.
- Poradie prvého kola závisí od seedu sveta, každé druhé kolo poradie obracia. Jeden výber na klub na kolo; hráč po výbere okamžite zmizne zo spoločného zásobníka. AI vyberá podľa archetypu, finančných možností a hernej vhodnosti. Používateľ dostáva automaticky vyvážený káder v rovnakom poradí (ručný draft nie je súčasťou tejto fázy).
- Každý klub má pred draftom 750 000 €; podpisové poplatky a rezervy sa účtujú podľa existujúcej ekonomiky. Mesačný strop 20 000 €, najviac 6 zahraničných/neoverených v celom kádri, najviac 12 aktívnych kontraktov. Ak by sa draft nedokončil, deterministicky sa skúsi cenovo konzervatívnejší variant. Prvých sedem herných dní AI dopĺňa len do 10; potom môže do 12. Manažér môže od začiatku doplniť dve voľné miesta podľa rozpočtu.
- Pri chýbajúcej doloženej pozícii sa pri výbere používa len modelová vhodnosť z atribútov. Katalóg neprepisujeme; skutočnú pozíciu poznáme iba pri 16 zo 146 položiek. Prirodzená päťka všetkých klubov teda nemôže byť zaručená bez ďalšieho importu dát.

## Vlastníctvo a kontrakt
- Register je odvodený z autoritatívnych súpisiek jedenástich klubov podľa zdrojového ID hráča, nie podľa ID klubovej inštancie. Neudržiava sa druhá kópia vlastníctva, ktorá by sa mohla rozchádzať.
- Podpis používateľa, voľný trh, náborový plán a spoločný nábor AI kontrolujú rovnaké vlastníctvo. AI v priebehu jedného náborového dňa zamyká každé práve obsadené ID. Ukončenie alebo vypršanie kontraktu bežného či generovaného hráča vracia identitu na trh; hráč na dôchodku sa nevracia. AI pred predajom kontroluje voľného kandidáta, nie už obsadených súperových hráčov.
- Každý nový lokálny príkaz aj načítanie uloženia kontrolujú unikátne aktívne zmluvy, historické neprekrývajúce sa intervaly, žiadny ďalší podpis po odchode do dôchodku, kádrový strop, zákonnosť legionárov a oddelenie aktívnej akadémie od profesionálnych súpisiek. Uložený záznam draftu kontroluje poradie, všetkých 110 jedinečných výberov aj zodpovedajúce prvé podpisy. Záznam prežije rollover a kópiu kariéry.
- Akadémia má klubovo ohraničené unikátne ID a povýšenie len v materskom klube. Odchovanec po uvoľnení zatiaľ nevstupuje na všeobecný voľný trh; jeho história a profesionálne vysporiadanie zostávajú v akadémii. Priamy prestup medzi klubmi, konkurenčné ponuky a prenos herného progresu pri zmene klubu nie sú implementované v tomto sprinte.
- Žiadne úpravy multiplayera, zberateľských kariet ani samotného zápasového enginu.

## Reprodukcia
- `node --test tests/opening-draft.test.mjs tests/exclusive-market.test.mjs tests/tactical-engine.test.mjs`: nový draft, staré kariéry, podpisy, záznam draftu, kópia uloženia, uvoľnenie a nábor iným klubom, globálne dôchodky, finančné a kádrové pravidlá.
- `node scripts/audit-opening-draft.mjs 330`: rôzne seedy, všetky kluby, presný počet hráčov, zákonnosť rozpočtu a pozícií, načítanie.
- `node scripts/audit-exclusive-market.mjs 5`: päť celých sezón vrátane prípravy, ligy, play-off, prestupových dní, akadémie, generačných kohort a uloženia/načítania. Kontrola všetkých jedenástich klubov každý herný deň aj po každom zápasovom kroku.
