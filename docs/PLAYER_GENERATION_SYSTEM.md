# Generovanie hráčov · verzia 1

Pri prvom prechode sezóny po nasadení pribudne do kariéry prvá kohorta šiestich fiktívnych hráčov. Nasledujúce ročníky používajú rovnakú verziu generátora. Uzavreté ročníky, existujúce zmluvy a pôvodný katalóg 146 hráčov zostávajú použiteľné.

## Identita a úložisko

Základom je nemenný seed odvodený z ID kariéry pri prvej tvorbe kohorty. ID obsahuje verziu, 96-bitový menný priestor, ročník a index v kohorte. Uloženie nesie verziu, menný priestor a prvý ročník. Katalógový profil sa dopočíta z týchto údajov. Zmluvy, trénované atribúty, zápasy, ocenenia a dôchodky zostávajú uložené v existujúcich záznamoch. Rollover publikuje katalógový rozsah v rovnakej transakcii ako nový ročník a jeho archív. Opakovanie publikácie, otvorenie trhu a opätovné načítanie aplikácie žreb neobnovia.

Oddelené kariéry majú vlastné katalógy. Identifikátor cudzej kariéry alebo budúceho ročníka nezodpovedajúci rozsahu kariéry nemožno podpísať. Rovnakého hráča môže nezávisle podpísať všetkých jedenásť klubov. Každý podpis vytvorí inštanciu s ID kariéry, klubu, hráča a prípadnej generácie zmluvy. Kópia kariéry drží menný priestor a identitu katalógových kohort. Repozitár premapuje hráčske inštancie a historické referencie na nové ID kariéry. Následný tréning, zmluvy a priebeh kópie sú samostatné. Záloha aj prenosný súbor nesú potrebné údaje na rekonštrukciu kohort.

## Koeficienty a pravidlá

- Šesť hráčov za ročník. Pravdepodobnosť domáceho herného zaradenia je 67 %. Zahraničná modelová národnosť sa vyberá zo siedmich krajín.
- Pri septembrovom začiatku prípravy býva vek 17–23 rokov. Vek 18–20 má 11 zo 14 miest v rozdelení. Modelový dátum narodenia umožňuje presné herné starnutie. Počas letnej dostupnosti môže mať adept narodeniny ešte pred sebou.
- OVR pásma 50–65, 66–72 a 73–76 majú pravdepodobnosti 83 %, 15 % a 2 %. Generátor nastaví atribúty podľa pozície, archetypu a obmedzeného rozptylu. OVR následne vypočíta existujúci pozičný model.
- Potenciál má tri pásma s pravdepodobnosťami 65 %, 25 % a 10 % a priestorom približne +3–9, +8–14 alebo +12–18 OVR. Katalógový profil uchováva pásmo a interný modelový strop oddelene od aktuálneho OVR. Rozvoj sa riadi tréningom, XP, vekom, minútami, zdravím a personálom. Rozhranie používa odhady klubu podľa dostupných informácií v [modeli skautingu](SCOUTING_INFORMATION_MODEL.md).
- Ceny a mzdy používa existujúci cenník OVR a podpisové pravidlá ekonomiky 2 vrátane domáceho príplatku. Legendy, fotografia a fakty skutočného športovca sa fiktívnemu hráčovi nepriraďujú.
- Ochrana pred dôchodkom a limit šiestich legionárov zostávajú v platnosti. AI sleduje dostupných hráčov, potenciál, kontrakty a financie. Predaj schvaľuje s rezervou ôsmich nominovateľných hráčov s dostatočne dlhými zmluvami a s dostupnou náhradou. Pri blížiacom sa nedostatku zvažuje predĺženia aj pod obvyklým výkonnostným prahom.

Trh pridáva pôvod hráča, rozpätie veku a výber talentov aktuálneho ročníka. Herný profil označuje fiktívnu identitu, vstup, archetyp aj modelový dátum narodenia. V historickej a aktívnej kariére sa hráči zobrazujú cez existujúce zástupné prvky.

[Archetypy](GENERATED_PLAYER_ARCHETYPES.md) · [Kalibrácia](GENERATION_BALANCE_REPORT.md)
