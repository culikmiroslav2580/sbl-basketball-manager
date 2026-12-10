# Pravidlá ligovej súťaže 2026/27

Vyhlásenie SBA pre SBL 2026/27 uvádza jedenásť účastníkov, trojkolový systém a rozpis tretej série podľa poradia po úvodných dvoch sériách. Uvádza tiež postup prvých šiestich klubov do štvrťfinále, play-in pre 7.–10. miesto a koniec súťaže pre 11. klub. [Vyhlásenie SBA](https://slovakbasket.sk/userfiles/file/Vyhla%CC%81senie%20su%CC%81t%CC%8Caz%CC%8Ce%20SBL%2026_27.pdf)

Text vyhlásenia uvádza aj 33 zápasov na družstvo. Pri troch sériách s jedenástimi družstvami má každá séria 11 kôl, v každom kole sa hrá päť zápasov a jeden klub má voľno. Hra používa 33 kôl, 30 zápasov na klub a 165 zápasov celkom. Tridsať zápasov na klub uvádza aj publikovaný prehľad programu. [Prehľad programu súťaže](https://7sport.sk/program/sbl-basketbalova-extraliga-muzov/)

| Časť základnej časti | Kolá | Zápasy súťaže | Zápasy klubu |
| --- | ---: | ---: | ---: |
| Prvá fáza | 1–22 | 110 | 10 doma, 10 vonku |
| Záverečná fáza | 23–33 | 55 | 5 doma, 5 vonku |
| Spolu | 33 | 165 | 15 doma, 15 vonku |

## Rozpis v hre

`LEAGUE_RULES` vo verzii 1 určuje počet prvých sérií, interval kôl, bodovanie a hranice kvalifikácie. Kruhový rozpis dáva každému klubu jedno voľno v každej sérii. Odveta obráti palubovku prvého stretnutia. Na konci 22. kola sa uloží poradie všetkých klubov a použije sa ako vstup do generátora tretej série.

V tretej sérii hostí každý nasadený klub päť klubov, ktoré nasledujú za ním v cyklickom poradí od 1. po 11. miesto. Zvyšných päť hrá vonku. Presný oficiálny kľúč domáceho a vonkajšieho nasadenia sa v použitom vyhlásení nepodarilo potvrdiť. Táto orientácia je herná adaptácia. Termíny sú virtuálne, prvé kolo začína tri dni po vstupe do ligy a ďalšie kolá majú odstup troch herných dní.

## Tabuľka

Výhra prináša dva súťažné body a prehra jeden. Pri rovnosti rozhoduje minitabuľka dotknutých klubov v poradí výhry, bodový rozdiel a nastrieľané body. Potom rozhodnú celkový bodový rozdiel a celkové nastrieľané body. Keď kritérium oddelí časť skupiny, zvyšná nerozhodnutá podskupina sa vyhodnotí znova od prvého kritéria s vlastnou minitabuľkou. [Pravidlá FIBA 2026, príloha D](https://www.nz.basketball/wp-content/uploads/2026/07/documents-corporate-fiba-official-rules-2026-v1-1.pdf#page=82)

Úplnú remízu rieši reprodukovateľný žreb odvodený od ID kariéry a klubu. Hra simuluje zápasy do rozhodnutia. Pravidlá kontumácie, odčítavania bodov a disciplinárne zásahy zatiaľ nemajú herný ekvivalent.

Priebežné poradie používa odohrané zápasy a súťažné body. Kluby môžu mať počas série rozdielny počet zápasov pre voľné kolo. Po 33. kole majú všetky kluby po 30 zápasov. Kvalifikácia vychádza z konečnej tabuľky.
