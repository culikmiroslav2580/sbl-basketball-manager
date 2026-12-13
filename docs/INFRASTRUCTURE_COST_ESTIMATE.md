# Odhad kapacity a prevádzkových nákladov

## Východiská

V audite 7.5 mala lokálna kariéra po 20. sezóne 7,63 MB aktívneho stavu. Zmluvná história v ňom zaberala 4,29 MB. Export aktívnej sezóny a 19 archívov dosiahol 116,62 MB. Čísla patria k formátu lokálneho JSON. Prenos celej snímky pri čítaní online by zaťažoval mobil aj sieť. [Meranie 7.5](SINGLEPLAYER_READINESS_REPORT.md)

Model predpokladá 10 aktívnych manažérov na ligu s 11 klubmi, 315 zápasov za sezónu vrátane prípravy a play-off, 60 kalendárnych dní za sezónu a plný 30-dňový mesiac s rovnomerným spracovaním. Počet používateľov znamená denne aktívnych manažérov. Každý zadá štyri príkazy a vykoná 30 čítaní denne. Čítanie má priemer 15 kB a prehratie 64 kB, pričom prehratí je 10 na používateľa mesačne. MB a GB sú desiatkové jednotky.

Kapacitná hypotéza počíta s 5 MB aktívnej databázy na ligu vrátane indexov, 2 MB SQL histórie na uzavretú sezónu a 6 MB objektových dát na sezónu. Predpoklad uchovania je 20 uzavretých sezón. Čísla presnosti treba nahradiť meraním skutočných riadkov, indexov, WAL, prehrávaní a kompresie v 8.3–8.4.

| Ukazovateľ | 100 používateľov | 1 000 používateľov | 10 000 používateľov |
|---|---:|---:|---:|
| Ligy | 10 | 100 | 1 000 |
| Zápasy za mesiac | 1 575 | 15 750 | 157 500 |
| Čítania / príkazy za mesiac | 90 000 / 12 000 | 900 000 / 120 000 | 9 000 000 / 1 200 000 |
| Databáza pri plnom uchovaní | 0,45 GB | 4,5 GB | 45 GB |
| Replay a ďalšie objekty | 1,2 GB | 12 GB | 120 GB |
| Prírastok objektov za mesiac | 0,03 GB | 0,30 GB | 3,00 GB |
| Dátový výstup čítaní a prehratí | 1,41 GB | 14,14 GB | 141,40 GB |
| CPU zápasového výpočtu pri 75 ms na zápas | 118 CPU-s | 1 181 CPU-s | 11 813 CPU-s |

Výpočtový čas 75 ms je východiskový predpoklad čistej simulácie, bez načítania, zápisu a opakovania úloh. Odhad špičky pri piatich zápasoch na ligu a zhodnej uzávierke v päťminútovom okne je 0,17 / 1,67 / 16,67 zápasu za sekundu. Pri 80 databázových zmenách na zápas to predstavuje približne 13 / 133 / 1 333 zmien riadkov za sekundu popri bežných príkazoch. Pri 10 000 používateľoch vychádza približne 1,25 jadra pre samotné zápasy. Na pilot záťaže rezervovať aspoň trojnásobok na vykonávanie, opakovanie a rezervu. Termíny medzi ligami rozložiť a použiť pooler, obmedzený súbeh pracovníkov a frontu. Súbežné uzávierky v súkromných ligách merať samostatne.

## Rozpočtové pásma

Odhady v USD za mesiac sú plánovacie rezervy, bez DPH a bez nákladov práce. Pokus overiť aktuálny verejný cenník z pracovného prostredia skončil HTTP 403. Sumy preto nie sú overenými tarifami Supabase. Rozpočet pre 100 používateľov zahŕňa malý platený projekt, nezávislé výpočty a zálohu. Pre vyššie profily sa ráta s vyššou kapacitou DB a dlhšou obnovou. Pred objednaním skontrolovať ceny regiónu, Auth, disk nad plán, PITR, egress, zálohovanie objektov a hranice hostingu. [Cenník Supabase](https://supabase.com/pricing)

| Položka | 100 | 1 000 | 10 000 |
|---|---:|---:|---:|
| Spravovaná DB, Auth a pooling | 25–45 $ | 45–120 $ | 120–450 $ |
| Next.js, plánovanie a pracovníci | 10–30 $ | 30–90 $ | 100–400 $ |
| Disk, objekty a prenos nad základ balíka | 2–10 $ | 5–25 $ | 20–100 $ |
| Zálohy a test obnovy | 5–15 $ | 10–30 $ | 30–100 $ |
| Monitoring, logy a rezerva | 5–15 $ | 15–40 $ | 60–250 $ |
| **Spolu** | **47–115 $** | **105–305 $** | **330–1 300 $** |

## Mobil, zálohy a meranie

Mobil načíta stránkovaný súhrn sezóny a najviac jednu vyžiadanú časť replaya. Zmluvnú históriu, výplaty a staré zápasy držať mimo aktívnej projekcie. Použiť limity veľkosti, digest a prípadne prúdové sťahovanie s obnovou. Meranie na skutočnom mobile musí zahŕňať maximálnu pamäť a prerušený prenos.

DB zálohy a replay objekty potrebujú samostatnú politiku obnovy. Každá záloha má dohľadateľný manifest a oddelenú kópiu. Pilotný návrh cieli na maximálnu stratu 24 hodín a obnovu do 4 hodín po nácviku. Pred konkurenčnou prevádzkou cieliť na 15 minút straty a obnovu do 2 hodín a overiť dostupnosť PITR a zhodu objektov s manifestom pri obnove. Kapacita v tabuľke je užitočný obsah bez záloh, pracovných kópií a WAL. Pre plán rezervovať dodatočný disk na tento režijný objem.

Merať p95 čítania a čas od uzávierky po výsledok, zamknuté riadky, hĺbku fronty, podiel opakovaní, CPU, rast indexov, egress aj úspešnosť obnovy. Všetky prahy overiť v troch profiloch ešte pred rozširovaním pilotu.
