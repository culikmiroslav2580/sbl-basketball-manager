# Persistentný herný svet

Existujúca obálka kariéry v3 má voliteľný svet verzie 1. Používateľský klub zostáva v hlavnom zázname, takže pôvodné spotrebiteľské rozhrania pre súpisku, financie a klub ostávajú kompatibilné. Svet drží desať AI klubov a výsledky ich vzájomných zápasov. Každý klub má vlastné zmluvy, nomináciu, päťku, rotáciu, manažéra, hotovosť, kondíciu, nákupy a voliteľný stav infraštruktúry. Mzdové záväzky sa odvodzujú z jeho zmlúv.

## Denné udalosti a turnaj

`processGameDay` spracuje regeneráciu používateľa a AI a zavolá deterministické prípravy klubov. Herný deň je kontrolný bod spracovania. Po opätovnom volaní pre rovnaký deň sa vráti pôvodný stav. Pred zápasom sa ešte raz overí platnosť oboch nominácií, 200 minút a kondícia.

Pôvodný 20-zápasový kalendár, poradie súperov a identifikátory zostávajú použité. Vzájomné duely AI zachovávajú existujúce mapovanie na fázy prípravného turnaja. Niektoré pôvodné fázy zoskupujú aj kolo s voľnom, a preto klub môže v jednej fáze odohrať viac ako jeden zápas. Poradie je deterministické a únava z predchádzajúceho zápasu sa prenesie do ďalšieho. Uloženie nového používateľského zápasu vykoná aj príslušné AI duely a zúčtuje odmeny v jednom zápise. Odmena za umiestnenie používa tú istú tabuľku pre všetky kluby.

`sbl-match-0.3` prijíma druhú rotáciu. Obe strany používajú rovnaké vzorce a pravdepodobnosti vrátane únavy, taktického vplyvu, výberu hráča a klubových bonusov. Tempo pri dvoch zostavách vychádza z priemeru oboch taktických volieb. Domáci bonus zostáva závislý od úrovne arény. Vetva s anonymným súperom ostáva pre archívny audit a staré testovacie scenáre.

Používateľské zápasy uchovávajú oba boxscore a prehrávanie. AI–AI zapisujú skóre, minúty a sedem štatistických polí bez záberov prehrávania. Výsledky týchto duelov sa ukladajú raz. Klubové histórie sa z nich odvodzujú. V súťaži je najviac 110 zápasov.

## Migrácia a ochrana uloženia

Starý stav sa validuje pôvodnými pravidlami. Pri otvorení sa dočasne doplní svet aj inštancie existujúcich zmlúv. Každý AI klub začne s vlastnými 750 000 € a zostavou podpísanou v aktuálny virtuálny deň. `startsAfterRound` označuje posledné už uložené kolo. Skoršie zápasy a modelové priebežné výsledky sa ponechajú na čítanie. Nové AI stretnutia a ich účtovanie začnú až v ďalšom kole. Dokončený turnaj sa nepreráta.

V zápisovej transakcii sa pod Web Locks načíta aktuálna revízia, overí sa celý nový stav a uloží sa presná záloha `sbl-manager:backup:game-world-v1:<careerId>`. Pri chybe zálohy sa aktívna kariéra neupraví. Browser bez Web Locks má ochranu revíziou s rovnakým obmedzením súbežnosti ako predtým. Nový záznam validuje identitu klubov a kontraktov, taktiky, predpísané zápasy, oba boxscore a saldo AI.

Logika sveta je používateľsky nezávislá a nevyžaduje sieť ani databázu. Pred rozšírením na viac sezón treba premerať kvótu konkrétneho prehliadača a zvoliť spôsob archivácie výsledkov. Merania aktuálnej série sú v [audite](AI_WORLD_SIMULATION_REPORT.md).
