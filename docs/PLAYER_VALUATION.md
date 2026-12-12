# Oceňovanie hráčskej inštancie · 6.0.3

**Trhová hodnota** vychádza z existujúcej katalógovej ceny. Model vyhodnocuje rozdiel aktuálneho a pôvodného OVR, získané atribúty, simulovaný potenciál s doloženým podkladom, doložený vek, zápasové známky, minutáž, formu a dostupnosť hráča. Pri nedostupnom veku a nedostatočných podkladoch pre potenciál sa uplatní neutrálna hodnota. Známky a minutáž sa vyhladzujú štyrmi neutrálnymi pozorovaniami a aktuálna forma má nízku váhu. Trhová hodnota sa drží medzi 65 % a 185 % katalógovej ceny.

**Hodnota zmluvných práv** zohľadňuje počet dní do konca podpísaného termínu. Pri 250 dňoch má plnú trhovú hodnotu a pri konci klesá k nule. **Konkrétna ponuka** predstavuje približne 62–91 % hodnoty práv a je zhora obmedzená 135 % pôvodného podpisového poplatku. Ponuka pri vystavení zachytí hodnoty použité na výpočet. Zdravotne nedostupný hráč má nižšie ocenenie a v tomto stave sa mu nová ponuka negeneruje.

Ak kariéra má aktívny prestupový modul, historický bod sa ukladá každých 14 virtuálnych dní do limitu 32 bodov na inštanciu. Profil a ponuky používajú posledný zaznamenaný odhad. Pred prvým bodom sa zobrazuje počiatočný odhad. Zostávajúce trvanie kontraktu mení hodnotu práv aj medzi dvoma oceneniami. Progres v jednej kariére alebo klube nemení katalógové ceny a ratingy. Mzdová požiadavka pri rokovaní používa rovnaké signály kvality ako trhová hodnota a drží sa medzi 85 % a 150 % pôvodnej katalógovej mzdovej požiadavky podľa kvality inštancie.

Fáza 6.0.4 používa nové koeficienty na budúce historické body a ponuky. Tieto pravidlá dávajú väčšiu váhu skutočnému rozvoju a počítajú aj strategickú hodnotu domácej spôsobilosti. Čísla v pôvodnom opise vyššie popisujú model fázy 6.0.3. [Koeficienty a kompatibilita](ECONOMY_CONFIGURATION.md)

Od fázy 6.1.3 zohľadňujú budúce pravidelné ocenenia virtuálnu kariérnu fázu a oznámený dôchodok. [Životný cyklus](PLAYER_CAREER_LIFECYCLE.md).
