# Pozvánky a klubové mandáty · 8.5.2

Komisár vytvára pozvánku na konkrétny voľný klub alebo na ľubovoľný voľný klub. Platnosť možno nastaviť na 1, 24, 72 alebo 168 hodín. Server generuje kryptograficky náhodný 256-bitový token. Databáza ukladá jeho odtlačok SHA-256, ligu, voliteľný klub, expiráciu a stav použitia alebo odvolania. Pôvodný odkaz sa zobrazí komisárovi raz pri vytvorení. Lobby zobrazuje stav najnovších 50 pozvánok a liga môže mať najviac 33 súčasne platných nevyužitých pozvánok.

Prijatie vyžaduje aktuálnu účtovú reláciu. Transakcia zamkne databázový riadok ligy, znovu overí pozvánku, jej expiráciu podľa databázového času a príslušnosť zvoleného klubu. Potom zapíše použitie, členstvo a nový mandát. Cudzí klub, obsadený klub alebo už existujúci klubový mandát operáciu odmietnu a pozvánka ostáva nevyužitá. Súbeh chránia existujúce PostgreSQL vylučovacie obmedzenia pre klub aj manažéra v rámci ligy. Pri rovnakom odkaze môže uspieť iba jeden príjemca.

Komisár môže odvolať nepoužitú platnú pozvánku a ukončiť ľudský mandát. Manažér môže dobrovoľne opustiť svoj klub. Zachováva si aktívne členstvo v lige a môže dostať ďalší mandát. Komisár môže prideliť voľný klub aktívnemu manažérovi alebo komisárovi bez mandátu. Zápisy o skončení a vzniku mandátu zachovávajú pôvodný interval. Audit obsahuje aktéra, dotknutého manažéra a klub. Existujúca kontrola klubových oprávnení tak pri nasledujúcej požiadavke odmietne bývalého držiteľa.

## Hranice prístupu

Formuláre používajú obmedzené telo požiadavky, presnú kontrolu pôvodu a účtové limity. Ligy, kluby, členovia a pozvánky majú nepriehľadné verejné identifikátory. Cudzí návštevník potrebuje platnú pozvánku a overený účet aj na náhľad voľných klubov. Profil a klubové údaje zostávajú v samostatných serverových modeloch s kontrolou mandátu. Komisár bez mandátu môže spravovať lobby, jeho finančné, skautské a nominačné čítania sú zamietnuté.

Odkaz prenášaj súkromne. Na stagingu vylúč cestu s tokenom z analytiky a prístupových logov. Stránky používajú `private, no-store` a pri odkazoch von posielajú iba pôvod stránky. Odpojenie po úspešnom vytvorení odkazu môže jeho jedinú kópiu stratiť. Komisár vtedy môže príslušnú pozvánku odvolať a vystaviť novú.
