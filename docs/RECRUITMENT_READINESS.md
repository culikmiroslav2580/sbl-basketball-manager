# Singleplayer · náborový plán a pripravenosť tímu

Náborový plán je lokálny nástroj na `/hra/supiska` v rovnomennej záložke.
Manažér vyberie cieľ 5, 8 alebo 12 dostupných hráčov. Existujúca nominácia sa
prepočíta z vlastných zdravých zmlúv a hernej spôsobilosti. Osem hráčov je
odporúčaný pracovný cieľ, nie nová súťažná podmienka.

Plán používa aktuálny kariérny trh a produkčné posúdenie podpisu, vrátane rezervy
120 000 €, mzdového stropu, nedoplatkov, ochranných lehôt, odchodov, generačných
hráčov a šiestich legionárskych miest. Neoverená spôsobilosť rezervuje miesto.
Výber je deterministický: z množiny kombinácií s najvyšším dosiahnuteľným
počtom hráčov uprednostní najnižší celkový zmluvný záväzok, potom mesačné mzdy.
Pareto hranica dvojice cena/mzdy zachováva kombinácie, ktoré sa nedajú bezpečne
vylúčiť. Podpisy nie sú automatické; po každom potvrdenom podpise sa plán obnoví.
Návrh neoptimalizuje športový výkon, vek ani prirodzené pozície; ich obsadenie
zobrazuje ako pomôcku. Herná spôsobilosť je odlišná od štátnej príslušnosti.

Prehľad dostupných hráčov, cena podpisov a rezervované mzdy sú oddelené.
Ak má klub aspoň päť spôsobilých hráčov, už existujúci revízne chránený príkaz
repairLineup môže na požiadanie vytvoriť nomináciu, základnú päťku a 200-minútovú
rotáciu. Existujúci taktický štýl ostáva zachovaný. Na zápasovej obrazovke je
táto oprava dostupná aj pri chýbajúcej alebo neplatnej taktike bez zranení.
V súpiske možno navyše filtrovať podľa hernej spôsobilosti, finančnej
dostupnosti a herného zdravia. Dashboard upozorňuje na nedostatok hráčov.

## Overenie

`node --test tests/recruitment-plan.test.mjs`: šesť testov zahŕňa reálne
doménové podpisy všetkých odporúčaných zmlúv, čiastočné a nulové rozpočty,
limit legionárov a zranenia, porovnanie s úplnou enumeráciou malej množiny,
nepripravenú novú kariéru a automatickú nomináciu s validáciou 200 minút.
Kontrola typov po `next typegen` a ESLint zmenených súborov prešli.

## Hranice

Bez migrácie uložených kariér, zmeny cien, ekonomiky kontumácií, príkazov,
serverovej alebo online architektúry. Pri nedostupných financiách sa nemenia
práva na podpis ani súťažné pravidlá; klub dostane informáciu o reálnej
dosiahnuteľnosti zostavy, nie výnimku či dotáciu. Pozície sú informatívne.

## Mzdový výhľad

Financie zobrazujú splatné existujúce mzdy hráčov aj personálu počas 30/60/90 dní, vrátane už vzniknutých nedoplatkov, hypotetickú hotovosť po mzdách a prípadný deficit. Ide o mzdový scenár bez budúcich príjmov, nových zmlúv a ostatných výdavkov, nie predikciu celého rozpočtu. Tri ďalšie testy porovnávajú výsledok so skutočným spracovaním výplat, overujú nedoplatky a prázdnu legacy kariéru. Typy aj lint prešli.
