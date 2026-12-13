# Autoritatívny ligový agregát · 8.4.2

Agregát má jeden spoločný stav a samostatný riadok pre každý z 11 klubov. Server pri klubovom príkaze načíta iba cieľový klub a spoločný kontext. Z nich zostaví dočasný vstup pre existujúce doménové príkazy. Doménový výpočet v tomto režime nevytvára svet AI. Offline vykonávanie ďalej používa pôvodnú cestu. [Command Service](SERVER_COMMAND_SERVICE.md)

| Veličina | Autoritatívny zdroj |
| --- | --- |
| Liga, fáza, virtuálny deň a kalendárna revízia | `leagues` |
| Aktívny ročník a pravidlá | `seasons` a `rulesets`. Tabuľky kôl, zápasov a výsledkov sú pripravené na súťažné operácie |
| Termíny prípravy a katalóg | Jeden `league_command_contexts` na ligu. Serverový katalóg pripína verzia, parametre generovania sú súkromné |
| Klubová revízia a identita | `league_clubs` |
| Súpiska, inštancie, XP, zmluvy, nominácia, taktika, kondícia, personál, skauting a akadémia | `club_command_states` podľa dvojice liga a klub |
| Hotovosť a finančné doklady | Prírastková `ledger_entries` a transakčne udržiavaný zostatok `club_balances`. Vypočítané rezervy sa pri príkaze zosúladia so zmluvami |
| Spracovanie príkazov | `command_receipts` a privátny `outbox` |

Klubové JSON pole odmieta kópie ligového stavu, hotovosti a revízií. Počiatočný rozpočet sa načíta z otváracieho dokladu. Doménový zoznam podpisových transakcií sa zostaví z existujúcich zmlúv ako súčasť dočasného vstupu. Normalizované tabuľky hráčov a kontraktov sa týmto tokom nevypĺňajú.

`signPlayer` prijíma katalógový identifikátor. `submitLineup` a `setTrainingPlan` prijímajú interné identifikátory vlastných inštancií aj v taktických rolách. Overenie prebehne proti súpiske pod klubovým zámkom. Potom server preloží identifikátory pre existujúcu doménu. Doménové identifikátory viažu kópiu na kariéru, klub a katalóg, prípadne zmluvnú generáciu. Existujúca validácia akadémie a zmlúv sa používa aj pri načítaní klubu.

Nový príkaz očakáva `expectedRevision` klubu aj `expectedCalendarRevision` ligy. Zdieľaný zámok ligy umožňuje nezávislé klubové príkazy a pri zmene kalendára čaká na dokončenie klubových transakcií. Oprávnenie sa overuje pred čítaním potvrdenky. Nový príkaz vyžaduje prípravnú fázu a aktívnu sezónu. Autorizovaný retry po vrátení pôvodného výsledku nemá ďalšie účinky. Staršia obálka bez kalendárnej revízie môže iba prehrať vlastnú existujúcu potvrdenku z 8.4.1.

Táto fáza pripravuje spoločnú prípravu, stav a dátové hranice. Publikovanie rozpisu a výsledkov, herný kalendár po začatí zápasov a doručovanie outboxu si vyžadujú spoločné súťažné operácie. Verejné mapovanie interných identifikátorov bude súčasťou budúceho transportu.
