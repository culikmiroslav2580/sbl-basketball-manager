import { clubs, findClub } from "./clubs";

/** Artistic scene parameters, NOT measured architectural data or seating counts. */
export type ArenaProfile = {
  clubId: string;
  primary: string;
  secondary: string;
  seats: string;
  seatAccent?: string;
  seatThird?: string;
  seatPattern?: "rows" | "stripes" | "mixed";
  courtPaint?: string;
  lanePaint?: boolean;
  cladding?: "wood" | "panels" | "steel";
  endCladding?: "wood" | "panels";
  raisedStand?: number;
  duct?: boolean;
  visualSource: string;
  wall: string;
  wood: string;
  trim: string;
  sideRows: readonly [number, number];
  endRows: readonly [number, number];
  wallHeight: number;
  floorMargin: number;
  roof: "arch" | "truss" | "flat";
  windows: "clerestory" | "panels" | "tall" | "none";
  board: "end" | "side" | "hanging";
  note: string;
  source: string;
};

/** Real names and selected scale/context cues, with original stylised architecture. */
export const arenaProfiles: readonly ArenaProfile[] = [
  { clubId:"levice",seats:"#29734b",seatAccent:"#e1c744",seatPattern:"stripes",courtPaint:"#168f6b",cladding:"panels",endCladding:"wood",duct:true,visualSource:"https://www.patriotilevice.sk/haleon-levice-je-novym-partnerom-patriotov/", primary:"#127044", secondary:"#f1c52c",  wall:"#d5d9c7", wood:"#d9ad71", trim:"#145f39", sideRows:[8,8],endRows:[4,3],wallHeight:9.4,floorMargin:2.5,roof:"truss",windows:"panels",board:"end",note:"Klub uvádza novú palubovku a kapacitu haly 2 300 divákov.",source:"https://www.patriotilevice.sk/o-nas/" },
  { clubId:"prievidza",seats:"#a63d38",seatAccent:"#b44540",seatPattern:"rows",courtPaint:"#1c2229",cladding:"panels",endCladding:"wood",visualSource:"https://www.codnes.sk/miesto/city-nike-arena-sportova-hala-prievidza",primary:"#171b23",secondary:"#e4e6ec",wall:"#c0c6ce",wood:"#e0b87f",trim:"#272f40",sideRows:[11,11],endRows:[1,1],wallHeight:12,floorMargin:3.4,roof:"flat",windows:"tall",board:"side",note:"Prevádzkovateľ uvádza hlavnú plochu 46 × 23 m a 2 000 sedadiel.",source:"https://tsmpd.sk/sportoviska/sportova-hala/" },
  { clubId:"komarno",seats:"#7e3541",seatAccent:"#b74a3d",courtPaint:"#2167a4",cladding:"panels",visualSource:"https://jojsport.joj.sk/basketbal/slovenska-basketbalova-liga/udalost/69814-bc-komarno-inter-bratislava/highlight",primary:"#742139",secondary:"#f5f0e5",wall:"#d7d2c8",wood:"#dcb178",trim:"#652c40",sideRows:[0,9],endRows:[2,2],wallHeight:8.8,floorMargin:2.4,roof:"flat",windows:"panels",board:"side",note:"Mestský dokument opisuje viacúčelovú halu s kapacitou 730 až 1 475 osôb.",source:"https://komarno.sk/wp-content/uploads/2024/01/ZaD_3_2023_UPN-KN_SMERNA-CAST-UPRAVY.pdf#page=199" },
  { clubId:"spisski-rytieri",seats:"#d5aa2c",seatAccent:"#d9b034",courtPaint:"#161f26",cladding:"steel",visualSource:"https://sportnet.sme.sk/spravy/basketbal-2-finale-nike-sbl-spisska-nova-ves-levice-vysledok-dnes/",primary:"#21539a",secondary:"#efc54d",wall:"#d5dce1",wood:"#d8b27f",trim:"#242d39",sideRows:[9,7],endRows:[4,0],wallHeight:10.1,floorMargin:3,roof:"arch",windows:"panels",board:"side",note:"Prevádzkovateľ uvádza športovú plochu 42 × 24 m.",source:"https://www.stez.sk/prevadzky/sportova-hala/" },
  { clubId:"svit",seats:"#225fa3",seatAccent:"#edc32a",seatPattern:"stripes",courtPaint:"#235ea4",cladding:"panels",visualSource:"https://www.svit.sk/mesto/aktuality/aktuality-mesta/zivot-v-meste/vymena-palubovky-v-iskra-arene-zrealizovana-1808sk.html",primary:"#eabb2c",secondary:"#253146",wall:"#d6d3be",wood:"#cda470",trim:"#205a98",sideRows:[7,1],endRows:[1,0],wallHeight:7.8,floorMargin:2.1,roof:"flat",windows:"clerestory",board:"end",note:"Mesto uvádza kompaktnú historickú halu so 670 miestami na sedenie.",source:"https://www.svit.sk/obcan/sport/bk-iskra-svit/" },
  { clubId:"handlova",seats:"#4b5663",seatAccent:"#526c67",seatPattern:"rows",courtPaint:"#25875c",lanePaint:false,cladding:"panels",endCladding:"wood",duct:true,visualSource:"https://www.mbkhandlova.sk/galeria/mid/560186/ma0/88333/.html",primary:"#167247",secondary:"#f2f5e9",wall:"#c6c7c5",wood:"#d6a86e",trim:"#164d34",sideRows:[5,5],endRows:[1,1],wallHeight:7.6,floorMargin:2.1,roof:"flat",windows:"panels",board:"end",note:"Klub uvádza šesť sektorov a 680 miest na sedenie (736 spolu).",source:"https://www.mbkhandlova.sk/sportova-hala.html" },
  { clubId:"slovan",seats:"#46505b",seatAccent:"#e37c35",seatThird:"#c7c7bd",seatPattern:"mixed",courtPaint:"#333841",cladding:"steel",visualSource:"https://sportnet.sme.sk/spravy/basketbal-znovuotvorenie-rekonstrukcia-hala-pasienky-2024/",primary:"#1681b9",secondary:"#eaf4ff",wall:"#aab6c5",wood:"#e2b87f",trim:"#39434d",sideRows:[13,13],endRows:[8,8],wallHeight:13.8,floorMargin:3.1,roof:"arch",windows:"none",board:"hanging",note:"Gopass opisuje Národné basketbalové centrum ako veľkú viacúčelovú arénu.",source:"https://gopass.travel/page/gopass-arena-bratislava" },
  { clubId:"lucenec",seats:"#33669b",seatAccent:"#a4b1b8",seatPattern:"stripes",courtPaint:"#ba2739",cladding:"steel",visualSource:"https://www.bkmlucenec.sk/o-nas",primary:"#b92534",secondary:"#f3f5f8",wall:"#c9c4b8",wood:"#e2b77f",trim:"#78363e",sideRows:[5,4],endRows:[3,0],wallHeight:8.5,floorMargin:2.2,roof:"truss",windows:"clerestory",board:"end",note:"Mesto uvádza Športovú halu ARENA na Námestí artézskych prameňov.",source:"https://www.lucenec.sk/sport-a-sportoviska/md0/3/md1/2026/mid/60953/ma0/all/.html" },
  { clubId:"nitra",seats:"#e2e4df",seatAccent:"#d58a45",seatThird:"#2966a2",seatPattern:"rows",courtPaint:"#2878b9",cladding:"steel",duct:true,visualSource:"https://nitraden.iden.sk/v-mestskej-sportovej-hale-obnovia-osvetlenie-hracej-plochy-mesto-zaplati-97-tisic-eur/",primary:"#2367b5",secondary:"#d5efff",wall:"#91b2b9",wood:"#e0ba8a",trim:"#28558a",sideRows:[8,8],endRows:[5,5],wallHeight:10.4,floorMargin:2.7,roof:"truss",windows:"tall",board:"end",note:"Mestské turistické centrum uvádza pevné hľadisko s 1 500 miestami a výsuvnú tribúnu.",source:"https://www.nitra.eu/9405/mestska-sportova-hala" },
  { clubId:"kosice",seats:"#424f58",seatAccent:"#56636e",courtPaint:"#2868b0",cladding:"wood",raisedStand:1.35,visualSource:"https://www.kosice.sk/clanok/po-16-mesacnej-rekonstrukcii-otvorili-sportovu-halu-stara-jazdiaren",primary:"#d8a727",secondary:"#26384d",wall:"#d2c1aa",wood:"#d4ac7d",trim:"#5c4a35",sideRows:[5,5],endRows:[5,0],wallHeight:9.4,floorMargin:2.4,roof:"truss",windows:"tall",board:"end",note:"Po rekonštrukcii Starej jazdiarne mesto uvádza nové hľadisko s 846 sedadlami.",source:"https://jaropolacek.sk/projekty/sportova-hala-stara-jazdiaren-dostojne-miesto-pre-sport-a-kulturu-v-centre" },
  { clubId:"inter",seats:"#d8b62c",seatAccent:"#d9dad6",seatPattern:"rows",courtPaint:"#242831",cladding:"wood",visualSource:"https://www.rskruzinov.sk/sht",primary:"#f1ca22",secondary:"#181b23",wall:"#d1d1cb",wood:"#dcb37c",trim:"#323741",sideRows:[3,3],endRows:[0,0],wallHeight:7.3,floorMargin:2,roof:"truss",windows:"none",board:"end",note:"Hala na Trnávke má obnovenú palubovku a osvetlenie.",source:"https://www.bratislavskyvecernik.sk/2026/11/09/bencont-zmodernizoval-halu-na-trnavke-inter-basket/" },
];

export function arenaProfile(clubId:string | undefined): ArenaProfile {
  return arenaProfiles.find(profile=>profile.clubId===clubId) ?? arenaProfiles[0];
}
export function arenaClubName(profile:ArenaProfile) {
  return findClub(profile.clubId)?.name ?? profile.clubId;
}
export function arenaVenueName(profile:ArenaProfile) {
  return findClub(profile.clubId)?.venue.name ?? "Športová hala";
}
export const arenaClubs = clubs;
