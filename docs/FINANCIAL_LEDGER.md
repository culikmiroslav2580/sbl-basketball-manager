# Finančná kniha klubov

Kniha verzie 1 je jednotný chronologický pohľad pre používateľa aj desať AI klubov. Každý riadok má stabilné ID z kariéry, sezóny, klubu, kategórie a zdrojovej referencie. Eviduje virtuálny deň, klub, sezónu, príjem alebo výdavok, celé eurá a popis.

- Podpisy hráčov a personálu a klubové vylepšenia vychádzajú zo zmlúv a uložených dokladov.
- Prípravné zápasy používateľa vychádzajú z existujúcich zúčtovaní. AI a súťažné zápasy vychádzajú z overených výsledkov s pôvodnými sadzbami. Každý zápas sa rozdelí na hrubý príjem a náklady. Umiestnenie v príprave priradí súťažnú odmenu iba tam, kde pôvodný systém zaznamenal nárok.
- Mzdové platby sú nové kompaktné denné dávky v snímke kariéry. Pre každý deň má klub najviac jednu položku pre hráčov a jednu pre personál. IndexedDB zapisuje mzdové odkazy v rovnakej transakcii ako stav a príslušné indexy.
- Komerčná fáza pridáva sponzorské garancie a bonusy, vstupné, tržby a náklady merchandisingu a marketingové výdavky. [Komerčné účtovanie](COMMERCIAL_ECONOMY.md)

Podpis ani zápas nevytvára druhý finančný doklad. Zostatok sa pri týchto akciách mení cez existujúce zúčtovanie. Účtovná kniha z nich zobrazuje jednu sadu položiek. Celá účtovná rovnica je počiatočný rozpočet plus evidované príjmy mínus podpisy, prevádzkové a komerčné náklady, vylepšenia a vyplatené mzdy. Produkčný validátor overuje túto rovnicu samostatne pre každý klub a kontroluje prípustnosť mzdových platieb. Pri prechode do výplatného režimu je uložený skutočný zostatok otvorenia obdobia. Staršie pohyby vidno v histórii, bez opätovného účtovania. Tam, kde chýba doložený virtuálny deň starého podpisu alebo vylepšenia, prehľad ho zaradí k začiatku kariéry. Pôvodný doklad sa nemení.

Nová kariéra začína so 750 000 €. Hráčske ceny používajú násobiteľ 0,25 a existujúce kapitánske bonusy. Pri tomto rozpočte sú mesačné stropy 20 000 € pre hráčov a 6 250 € pre personál. Prevádzková rezerva je 120 000 €. Staršie kariéry zachovávajú pôvodný základ pre stropy a dohodnuté ceny. Disponibilné financie zodpovedajú hotovosti po odpočítaní zostávajúcich hráčskych a personálnych záväzkov a prevádzkovej rezervy.

Na finančnej stránke sú položky filtrovateľné podľa mesiaca a kategórie. Mesačný prehľad ukazuje príjmy, výdavky, čistý výsledok a konečnú hotovosť. Pod 25 000 € disponibilných financií sa zobrazí upozornenie pre nízke disponibilné financie. Nepokryté rezervy alebo nasledujúca výplata prevyšujúca hotovosť signalizujú riziko nedostatku. Splatné nevyplatené mzdy majú prednosť v upozorneniach. [Pravidlá výplat](PAYROLL_SYSTEM.md) · [Sezónny audit](PAYROLL_BALANCE_REPORT.md)
