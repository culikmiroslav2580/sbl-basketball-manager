# Ligové lobby · 8.5.2

Prihlásený používateľ zakladá súkromnú ligu cez `LeagueInitializer`. Ten v jednej transakcii vytvorí kariéru, členstvo komisára a 11 klubov. Každý klub dostane vlastnú prázdnu súpisku a otvárací účtovný zápis 750 000 €. Identifikátor požiadavky umožňuje zopakovať formulár po strate odpovede bez založenia ďalšej ligy.

- `/online/ligy` zobrazuje aktívne členstvá a vlastný klub v každej lige.
- `/online/ligy/nova` slúži na založenie súkromnej ligy.
- `/online/ligy/[id]` zobrazuje 11 klubov s logami, členov, pripravenosť a plánovaný harmonogram. Správa pozvánok a prideľovanie mandátov patria komisárovi.
- `/online/pozvanka/[token]` po overení relácie zobrazí ligu a výber klubu. Prihlásenie z pozvánky pokračuje k tomu istému odkazu.

Konfigurácia vyžaduje overený online účet a dva prihlasovacie účty k rovnakej databáze. `SBL_LOBBY_DATABASE_URL` používa rolu `sbl_lobby` a `SBL_PROVISION_DATABASE_URL` používa `sbl_provisioner`. Prvá rola spravuje členstvo, mandáty, pozvánky a nastavenia. Druhá vykonáva existujúcu inicializáciu. Účtové pripojenie z fázy 8.5.1 naďalej overuje reláciu. [Konfigurácia účtov](USER_ACCOUNT_SYSTEM.md)

## Pripravenosť a harmonogram

Manažér potvrdzuje pripravenosť svojho klubu na štart ligy. Pripravenosť patrí k mandátu a nový mandát začína bez potvrdenia. Harmonogram ukladá navrhovaný začiatok v UTC a dĺžku herného dňa 6, 12 alebo 24 hodín. Zmena harmonogramu ruší predchádzajúce potvrdenia. Po spustení kalendára sa nastavenia harmonogramu aj pripravenosti uzamknú.

Spustenie ligy potrebuje neskoršiu autorizovanú transakciu nad rovnakým ligovým zámkom. Tá musí v okamihu štartu znovu overiť mandáty a pripravenosť, zafixovať obsadenosť a prideliť klubom bez ľudského manažéra služobné AI oprávnenie. AI identita má byť samostatná od účtu človeka a nesmie prevziať obsadený klub. Zmena z AI na človeka potrebuje auditovaný prechod v povolenom čase. Toto lobby plánuje štart. Automatický štart a kompletné online riadenie AI čakajú na ďalšiu fázu. [Podmienky pilotu](ONLINE_PILOT_READINESS.md)
