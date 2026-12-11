# Ligová sezóna 2026/27

Po dvadsiatom zápase sa príprava vyhodnotí existujúcim pravidlom odmeny. V prehľade kariéry, tabuľke a zápasovom centre sa zobrazí výsledok prípravy a ovládanie vstupu do ligy. Pri staršom uloženom turnaji bez odmeny ju možno jednorazovo pripísať vo financiách.

Vstup uloží samostatný ligový stav vo verzii 1, ponechá dovtedajší deň, súpisky, hráčske inštancie, ceny zmlúv, financie, energiu, vylepšenia, trh a AI kluby. Prvý termín nastane o tri herné dni. Stav postupuje cez prípravu, prvú fázu a záverečnú fázu k výsledku základnej časti. Prvých šesť klubov má stav pripravenosti na play-off, 7.–10. klub na play-in a tím na 11. mieste končí sezónu. Na základnú časť nadväzuje [play-in a play-off](PLAYOFF_SYSTEM.md).

## Kalendár, AI a financie

Rozpis a body určuje [konfigurácia súťaže](COMPETITION_RULES.md). Virtuálny čas spracúva regeneráciu raz denne. V deň kola sa hromadne odohrá päť zápasov po potvrdení hráča. Ak má jeho klub voľno, použije tlačidlo „Spracovať voľné kolo“. Kým sa kolo nespracuje, kalendár nedovolí posun ďalej.

Ligové zápasy používajú engine `sbl-match-0.3` a existujúce klubové inštancie. AI denne obnovuje energiu a podľa potreby dopĺňa mužstvo existujúcimi pravidlami podpisovania. Pred zápasom pripraví nomináciu a rotáciu podľa kondície. Pri voľbe taktiky zohľadňuje strelecký profil, rozohrávku, obranu a OVR súpera. Zúčtovanie ukladá použitú zostavu, spotrebu energie a čistý príjem pre každý hrajúci klub.

Prípravná a ligová účtovná história sú samostatné. Ligová položka vychádza z uloženého výsledku, strany ihriska a existujúcich pravidiel odmeny a nákladov. Opakované načítanie nič nepripisuje. Voľný klub nedostane zápasový príjem ani náklady. Podpisy hráčov ostávajú nezávislé medzi klubmi. Existujúci hráčsky trh si ponechá prípravnú cenovú históriu a aktuálne ponuky. Liga zatiaľ nepridáva pravidelnú zmenu trhových ponúk, vyplácanie miezd ani odmeny za ligové umiestnenie.

## Histórie, identifikátory a hranice údajov

Súťaž má ID `league:sbl:<sezóna>:v1`. Zápas pridá identifikátor fázy, kola a oboch klubov. Príprava zachováva pôvodné ID. Hráčske štatistiky používajú existujúce ID inštancie zložené z kariéry, klubu a katalógového hráča. Dva kluby môžu kúpiť rovnakého katalógového hráča a viesť o ňom samostatné štatistiky.

Prehľady na `/hra/tabulka` umožňujú zvoliť program, výsledky, hráčske či tímové štatistiky a použiť filtre súťaže a klubu. V ligových rebríčkoch treba aspoň tri zápasy a účasť v polovici zápasov klubu. Úspešnosť streľby vyžaduje aj aspoň 20 pokusov a údaje z troch zápasov. Double-double znamená aspoň desať v dvoch z piatich kategórií (body, doskoky, asistencie, zisky, bloky).

Staré AI výsledky prípravy môžu byť iba modelované skóre. Pri starších kompletných AI zápisoch z prípravy sa úspešnosť streľby počíta z dostupnej časti kariéry. Chýbajúce pokusy sa nedopočítavajú. Zápasy, termíny a štatistiky hry sú simulované športové výsledky.

## Uloženie a záloha

Fáza 4.0 rozširuje existujúci save voliteľným `league` blokom. Pred prvým zápisom ligového stavu sa presný pôvodný obsah uloží do `sbl-manager:backup:league-v1:<careerId>`. Existujúce migračné zálohy, kontrola revízie a Web Locks ostávajú v platnosti. Výsledky kola, hotovosť, zostavy a energia sa zapisujú spolu. Ak vznikne chyba kvóty alebo sa nepodarí uložiť zálohu, aktívne uloženie zostane čitateľné.

Rozpis sa generuje zo začiatku sezóny a uloženého nasadenia tretej série. Zápisy držia skóre a kompaktné hráčske riadky. Pri zápasoch používateľa ukladajú aj udalosti prehrávania s odkazmi na tieto riadky. Staré zápasy sa zachovajú. Pre ďalšie sezóny je vhodný verziovaný archív v IndexedDB s transakčným zápisom zápasov, indexom sezóny a kontrolou migrácie. Pred zmenou treba otestovať obnovu z kompletnej zálohy a kvóty rôznych prehliadačov.

## Simulované budúce ročníky

Každý ďalší ročník používa rovnaký formát s vlastným rozpisom a identitou. Historické rozpisy a prehrávania sa načítavajú z archívu. [Prechod sezóny](SEASON_ROLLOVER.md)
