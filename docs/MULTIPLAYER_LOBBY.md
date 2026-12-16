# Ligové lobby · 8.5.2

Prihlásený používateľ zakladá súkromnú ligu cez `LeagueInitializer`. Ten v jednej transakcii vytvorí kariéru, členstvo komisára a 11 klubov. Všetkých 11 klubov začína voľných s prázdnymi súpiskami a samostatnými otváracími účtovnými zápismi 750 000 €. Zakladateľ je komisár bez klubového mandátu. Identifikátor požiadavky umožňuje zopakovať formulár po strate odpovede bez založenia ďalšej ligy.

- `/online/ligy` zobrazuje aktívne členstvá a vlastný klub v každej lige.
- `/online/ligy/nova` slúži na založenie súkromnej ligy.
- `/online/ligy/[id]` zobrazuje 11 klubov s logami, členov, pripravenosť a plánovaný harmonogram. Komisár spravuje pozvánky a môže odobrať mandát. Pred štartom si komisár aj manažéri sami vyberajú a menia klub.
- `/online/pozvanka/[token]` po overení relácie zobrazí pozvanú ligu a potvrdenie členstva. Prihlásenie z pozvánky pokračuje k tomu istému odkazu.

Konfigurácia vyžaduje overený online účet a dva prihlasovacie účty k rovnakej databáze. `SBL_LOBBY_DATABASE_URL` používa rolu `sbl_lobby` a `SBL_PROVISION_DATABASE_URL` používa `sbl_provisioner`. Prvá rola spravuje členstvo, mandáty, pozvánky a nastavenia. Druhá vykonáva existujúcu inicializáciu. Účtové pripojenie z fázy 8.5.1 naďalej overuje reláciu. [Konfigurácia účtov](USER_ACCOUNT_SYSTEM.md)

## Pripravenosť a harmonogram

Manažér potvrdzuje pripravenosť svojho klubu na štart ligy. Pripravenosť patrí k mandátu a nový mandát začína bez potvrdenia. Harmonogram ukladá navrhovaný začiatok v UTC a dĺžku herného dňa 6, 12 alebo 24 hodín. Zmena harmonogramu ruší predchádzajúce potvrdenia. Po spustení kalendára sa nastavenia harmonogramu aj pripravenosti uzamknú.

Interný štart kalendára zapíše neobsadené kluby pod správu AI v tej istej transakcii. Používa rovnaký ligový zámok ako výber a zmena klubu. Lobby po štarte uzatvorí výber klubov. Zapnutie kompletného online rozhodovania AI a spustenie kalendára podľa termínu uloženého v lobby patria do ďalšej fázy. [Podmienky pilotu](ONLINE_PILOT_READINESS.md)
