# Plán implementácie multiplayera

Fáza **8.1** uzatvára audit a návrh. Tabuľky, politiky, API a prevádzkové čísla sa majú overiť v nasledujúcich fázach. Produkčný singleplayer je východiskom funkčnej parity.

| Navrhovaná fáza | Dodávka | Podmienky postupu |
|---|---|---|
| **8.2 · Doménové rozhrania** | Oddeliť klientsku orchestráciu a čisté výpočty pre kalendár, zápasy, tréning, kontrakty a financie. Pripraviť rozhranie príkazov a typy projekcií. | Staré lokálne uloženia sa načítajú bez migrácie. Testy deterministických vstupov a výstupov, účtovného poradia a archívov. |
| **8.3 · Izolované dátové prostredie** | Lokálne migrácie a voliteľný staging Supabase. Kľúče, členstvo, RLS, role pracovníkov, projekcie a testovacie dáta. | Matica rolí a líg. Zákaz priameho zápisu z klienta a citlivých čítaní. Oddeliť prostredia. |
| **8.4 · Autoritatívna liga bez verejného prístupu** | Príkazy, účtovná kniha, idempotentné doklady, plánovač, fronta, prechod sezóny a export povolených projekcií. | Zlyhanie uprostred príkazu nemá čiastočné účinky. Konkurenčná liga odmietne lokálny stav. Paralelné žiadosti, revokácie, opakované spustenie pracovníka a jednorazová uzávierka. |
| **8.5 · Uzavretý asynchrónny pilot** | Pozvánky, autentifikačný tok, nominácie, okná prestupov, dočasná AI a prevádzkový dohľad. | Prvý uzavretý ročník s vyskúšanou obnovou. Overiť kontumácie, izoláciu skautingu, termíny, únik cez ceny a prenos archívu na nízkopamäťovom zariadení. |
| **8.6 · Súkromné synchronizované ligy a škálovanie** | Spoločný blok zápasov, pripravenosť, návrat po odpojení a riadenie simultánnych uzávierok. Priame obchody iba ako oddelené zadanie. | Stupňovaný záťažový test pre všetky tri profily, kontrolovaná obnova a rozpočet úložiska. |

Pred pilotom rozhodnúť, ako sa bude hlásiť vyradenie z klubu, kto môže meniť budúce termíny a ako sa účtuje kontumácia bez vytvárania výhody. Pravidlá oznámiť pred sezónou. Zásah do už zverejneného výsledku riešiť auditovanou opravou s revíziou a účtovným vyrovnaním.

Nasadzovať po oddelených prepínačoch režimu a ligy. Pri výpadku pozastaviť online prijímanie príkazov alebo kalendár. Po obnove zopakovať čakajúce úlohy podľa dokladov a skontrolovať zostatky. Online rollback nikdy nemení lokálne kariéry používateľov. Pred rozšírením pilotu dohodnúť dobu uchovania údajov, zálohovanie objektov, reakciu na incident a pravidlá prenosu súkromných záloh.
