import type { UpgradeId } from "./club-upgrades";

/** Fictional facility descriptions, never claims about actual club staff or buildings. */
export const CLUB_CONTENT: Record<UpgradeId, {
  slug: string; subtitle: string; introduction: string;
  levels: readonly string[];
  activities: readonly { name: string; description: string }[];
  tips: readonly string[];
}> = {
  arena: {
    slug: "arena", subtitle: "Tvoja domáca výhoda",
    introduction: "Vybuduj prostredie, v ktorom sa tím cíti doma. Investícia do arény zvyšuje hernú šancu zakončenia za dva a tri body na domácej palubovke.",
    levels: ["Základná palubovka", "Strelecké zóny", "Zápasové osvetlenie", "Zázemie domáceho tímu", "Centrum domácej prípravy"],
    activities: [
      {name:"Domáca streľba",description:"Bonus sa použije pri domácich streleckých pokusoch za dva a tri body. Vonku sa neuplatňuje."},
      {name:"Predzápasová rutina",description:"Šancu zakončenia naďalej ovplyvňuje energia, obrana súpera a uložená taktika."},
      {name:"Identita haly",description:"Názov skutočnej haly zostáva zachovaný. Stupne predstavujú herné zázemie, nie overený stav budovy."},
    ],
    tips: ["Investuj pred domácim zápasom, ale nechaj tímu dosť energie na samotné stretnutie.","Bonus nemení trestné hody. Strelecké stropy zostávajú 70 % za dva a 52 % za tri body.","Kapacita, VIP a vstupné ešte nie sú súčasťou príjmov; rozšírenie zatiaľ neposkytuje hotovosť."],
  },
  coaches: {
    slug: "treneri", subtitle: "Rozhodnutia, ktoré vyhrávajú držania",
    introduction: "Trénerské centrum zlepšuje prihrávky a rozhodovanie tímu. Pozri si, komu pomáha aktuálne zázemie a čo prinesie ďalší stupeň.",
    levels: ["Základy spolupráce", "Prihrávkové kombinácie", "Čítanie obrany", "Videoanalýza", "Komplexná herná príprava"],
    activities: [
      {name:"Tvorba hry",description:"Prihrávky vstupujú do tímovej útočnej súhry a pravdepodobnosti úspešného zakončenia."},
      {name:"Rozhodovanie",description:"Basketbalové IQ pomáha útočnej súhre. Bonus sa uplatňuje na hráčov, ktorí skutočne nastúpia."},
      {name:"Zápasový plán",description:"Päťku, rotácie a intenzitu naďalej riadiš v Taktike. Trénerský stupeň uložený plán neprepíše."},
    ],
    tips: ["Najprv rozdeľ 200 minút a priprav platnú nomináciu; tréneri nenahrádzajú chýbajúcu zostavu.","Efektívne schopnosti počas zápasu znižuje únava. Samotný bonus neobnovuje energiu.","Ide o herné trénerské zázemie. Konkrétni skutoční tréneri tu nie sú vymyslení ani automaticky zamestnaní."],
  },
  academy: {
    slug: "akademia", subtitle: "Rozvíjaj hráčov svojho tímu",
    introduction: "Rozvojové centrum prepája prácu s loptou a tímovú spoluprácu. Porovnaj svojich hráčov a zisti ich odporúčané rozvojové zameranie.",
    levels: ["Individuálne základy", "Kontrola lopty", "Spoločné herné návyky", "Rozvojové skupiny", "Komplexný rozvojový program"],
    activities: [
      {name:"Práca s loptou",description:"Vedenie lopty pomáha chrániť držanie pred stratami. Každý stupeň pridá jeden bod v zápase."},
      {name:"Tímové návyky",description:"Tímová hra vstupuje do útočnej súhry. Každý stupeň pridá jeden bod v zápase."},
      {name:"Rozvojové profily",description:"Profily používajú vlastných podpísaných hráčov a existujúce herné atribúty. Neoznačujú dospelých hráčov za mládež."},
    ],
    tips: ["Potenciál je herný odhad, nie overená prognóza skutočného športovca.","Nižšia hodnota atribútu ukazuje odporúčané zameranie, nie zdravotný problém či doklad o tréningu.","Táto akadémia zatiaľ nevytvára nových mladých hráčov a nemení natrvalo katalógové OVR. Aktívny bonus platí pre celý nasadený tím."],
  },
  recovery: {
    slug: "regeneracia", subtitle: "Odpočinok patrí k výhre",
    introduction: "Vyšší stupeň skracuje obnovu jedného bodu energie. Výhoda platí pre tím aj jednotlivých hráčov, aj keď máš hru zatvorenú.",
    levels: ["Regeneračný kútik", "Regeneračná miestnosť", "Fyzioregenerácia", "Regeneračné centrum", "Komplexné regeneračné zázemie"],
    activities: [
      {name:"Tímová obnova",description:"Spoločná energia sa obnovuje po celých intervaloch. Maximum zostáva 99 bodov."},
      {name:"Individuálny odpočinok",description:"Každý vlastný hráč regeneruje podľa uloženého stavu. Nová zmluva neposkytuje spätnú regeneráciu."},
      {name:"Dlhodobá príprava",description:"Nový interval platí od nákupu. Už uplynutý čas sa neprepočítava rýchlejšou sadzbou."},
    ],
    tips: ["Pri stupni 5 získaš jeden bod každých 200 sekúnd namiesto základných 300 sekúnd.","Povinných 30 minút odpočinku medzi zápasmi zostáva aj pri maximálnom stupni.","Regenerácia nepredstavuje liečenie skutočných športovcov ani automatické odstránenie herného zranenia."],
  },
  gym: {
    slug: "posilnovna", subtitle: "Viac síl na záverečnú štvrtinu",
    introduction: "Kondičné zázemie znižuje úbytok energie jednotlivých hráčov po zápase. Intenzita, tempo a odohrané minúty zostávajú dôležité.",
    levels: ["Základná posilňovňa", "Kondičná zóna", "Silová príprava", "Výkonnostné centrum", "Komplexné kondičné zázemie"],
    activities: [
      {name:"Hospodárenie so silami",description:"Úspora sa aplikuje na vypočítanú zápasovú spotrebu pred zaokrúhlením nahor."},
      {name:"Dlhšia rotácia",description:"Striedanie rozdelí záťaž. Hráč s nulovou minutážou nestratí energiu zápasom."},
      {name:"Kondičný profil",description:"Vytrvalosť zostáva vlastnosťou hráča. Posilňovňa ju neprepisuje; znižuje náklady záťaže."},
    ],
    tips: ["Maximálny stupeň šetrí 15 % vypočítanej energie hráčov.","Predĺženie zvyšuje minúty aj spotrebu. Úspora platí aj pre predĺženie.","Spoločnú tímovú energiu rieši samostatne Strava a doprava."],
  },
  nutrition: {
    slug: "strava-a-doprava", subtitle: "Tím pripravený aj mimo palubovky",
    introduction: "Organizačné zázemie šetrí spoločnú energiu tímu po každom zápase. Dopĺňa posilňovňu aj regeneráciu.",
    levels: ["Základná organizácia", "Tímové stravovanie", "Cestovný komfort", "Koordinácia prípravy", "Komplexná tímová starostlivosť"],
    activities: [
      {name:"Tímový režim",description:"Každý stupeň zníži zápasovú spotrebu spoločnej energie o jeden bod."},
      {name:"Zápasový presun",description:"Bonus sa uplatňuje doma aj vonku. Nepridáva vymyslené cestovné kilometre ani faktúry."},
      {name:"Nadväznosť regenerácie",description:"Nižší úbytok pomôže tímu skôr splniť energetické minimum ďalšieho zápasu."},
    ],
    tips: ["Na zápas potrebuješ najmenej 65 spoločnej energie a 35 u každého nasadeného hráča.","Pri stupni 5 sa spotreba tímu zníži o päť bodov za zápas. Nemôže klesnúť pod nulu.","Vylepšenie neobnoví energiu okamžite a nevypne časový odpočinok."],
  },
};
export function facilityBySlug(slug: string): UpgradeId | undefined {
  return (Object.keys(CLUB_CONTENT) as UpgradeId[]).find(id => CLUB_CONTENT[id].slug === slug);
}
