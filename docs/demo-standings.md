# Simulovaná ligová tabuľka

`/hra/tabulka` zobrazuje všetkých 11 klubov v novom hernom dizajne a zvýrazní klub aktuálnej kariéry. Dostupná je z navigácie aj z kariérneho prehľadu. Mobil zobrazuje kľúčové stĺpce (poradie, klub, výhry, prehry); väčšie obrazovky pridávajú odohrané zápasy, percento výhier, skóre, rozdiel a formu.

`src/data/demo-standings.ts` obsahuje deterministickú **fiktívnu ukážku**: každý pár klubov odohrá jeden modelový zápas, spolu 55 zápasov a 10 na klub. Skóre je odvodené zo stabilného hashu sezóny a ID oboch klubov, bez remíz a bez závislosti od vybraného klubu. Poradie sa určí podľa výhier, rozdielu skóre a napokon názvu klubu. Toto radenie je ukážkové herné pravidlo, nie deklarácia oficiálnych pravidiel súťaže.

Nejde o skutočné výsledky SBL ani o prebiehajúcu ligu kariéry. Existujúca prípravná séria je oddelená a poradie nemení. Tabuľka nemení localStorage, financie, energiu, nomináciu ani výsledky. Reload nevygeneruje iné poradie.

Test overuje súlad výhier a prehier, odohraných zápasov, skóre a rozdielov celej tabuľky. Prehliadačová kontrola overí všetkých 11 klubov, zvýraznenie, navigáciu, mobilné rozloženie a nezmenenú kariéru.
