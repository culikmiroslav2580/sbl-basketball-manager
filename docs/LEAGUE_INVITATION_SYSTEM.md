# Pozvánky a klubové mandáty · 8.5.2

Komisár vytvára pozvánku do súkromnej ligy. Platnosť možno nastaviť na 1, 24, 72 alebo 168 hodín. Server generuje kryptograficky náhodný 256-bitový token. Databáza ukladá odtlačok SHA-256, ligu, expiráciu a stav použitia alebo odvolania. Pôvodný odkaz sa zobrazí komisárovi raz pri vytvorení. Lobby zobrazuje stav najnovších 50 pozvánok a liga môže mať najviac 33 súčasne platných nevyužitých pozvánok. Migrácia zachová existujúce odkazy a odstráni klubové viazanie nepoužitých pozvánok.

Prijatie vyžaduje aktuálnu účtovú reláciu. Transakcia zamkne databázový riadok ligy, znovu overí pozvánku a jej expiráciu podľa databázového času a zapíše členstvo a použitie odkazu. Pri rovnakom odkaze môže uspieť iba jeden príjemca. Klub si potom každý manažér vyberie samostatne v lobby za rovnakých podmienok ako komisár.

Pri súbežnom výbere vyhráva prvá úspešná databázová transakcia. Zmena klubu ukončí pôvodný mandát, založí nový a zapíše oba auditné záznamy v jednej transakcii. Ak je cieľový klub obsadený, pôvodný mandát zostane platný. Nový mandát začína bez potvrdenej pripravenosti.

Komisár môže odvolať nepoužitú platnú pozvánku a ukončiť ľudský mandát. Manažér môže dobrovoľne opustiť svoj klub a zostáva členom ligy. Audit uchová pôvodný interval a dotknuté osoby. Po zániku mandátu server odmietne ďalšie čítanie súkromných údajov pôvodného klubu.

## Hranice prístupu

Formuláre používajú obmedzené telo požiadavky, presnú kontrolu pôvodu a účtové limity. Ligy, kluby, členovia a pozvánky majú nepriehľadné verejné identifikátory. Cudzí návštevník potrebuje platnú pozvánku a overený účet na náhľad pozvanej ligy. Profil a klubové údaje zostávajú v samostatných serverových modeloch s kontrolou mandátu. Komisár bez mandátu môže spravovať lobby, jeho finančné, skautské a nominačné čítania sú zamietnuté.

Odkaz prenášaj súkromne. Na stagingu vylúč cestu s tokenom z analytiky a prístupových logov. Stránky používajú `private, no-store` a pri odkazoch von posielajú iba pôvod stránky. Odpojenie po úspešnom vytvorení odkazu môže jeho jedinú kópiu stratiť. Komisár vtedy môže príslušnú pozvánku odvolať a vystaviť novú.
