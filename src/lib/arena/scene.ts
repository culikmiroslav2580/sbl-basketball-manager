import { arenaProfile,type ArenaProfile } from "../../data/arena-profiles";
import { findClub } from "../../data/clubs";
import { Mesh,color,tint,type Color } from "./geometry";
import { random,seedHash,TAU,type Vec3 } from "./math";

export const COURT = { length:28,width:15, rimHeight:3.05,rimX:12.425, laneWidth:4.9, freeThrowX:8.2,threeRadius:6.75 } as const;
export type ArenaSide="north"|"south"|"west"|"east";
export type ArenaScene={ base:Mesh;roof:Mesh;stands:Record<ArenaSide,Mesh>;walls:Record<ArenaSide,Mesh>;radius:number;bounds:{north:number;south:number;west:number;east:number};profile:ArenaProfile;board:Vec3 };
const sides:ArenaSide[]=["north","south","west","east"];
const concrete=color("#5b6370"),floorDark=color("#293442"),steel=color("#718091"),line=color("#f9f8ec");
const dark=color("#172231"),orange=color("#e4652b");

function rect(m:Mesh,x:number,z:number,w:number,d:number,width:number,c:Color,y=.105){
  const a=[x-w/2,z-d/2] as const,b=[x+w/2,z-d/2] as const,e=[x+w/2,z+d/2] as const,f=[x-w/2,z+d/2] as const;
  m.line(a,b,width,c,y);m.line(b,e,width,c,y);m.line(e,f,width,c,y);m.line(f,a,width,c,y);
}
function court(m:Mesh,p:ArenaProfile){
  const wood=color(p.wood),trim=color(p.trim),primary=color(p.courtPaint??p.primary),accent=color(p.secondary);
  const x=14+p.floorMargin,z=7.5+p.floorMargin;
  m.box(0,-.28,0,x*2,.48,z*2,trim);
  m.plane(0,0,0,x*2,z*2,trim);
  // Paint strips outside the play surface instead of overlapping the whole floor.
  for(const s of [-1,1]){
    m.plane(s*14.45,.013,0,.90,16.8,primary);
    m.plane(0,.013,s*7.95,28,.90,primary);
  }
  // An uninterrupted wood underlay prevents dark pinholes at subpixel plank joins.
  m.plane(0,.014,0,28,15,wood);
  // Fine, staggered board joints (no random texture downloads).
  const rand=random(seedHash(p.clubId+"parquet"));
  const rows=50,boardWidth=15/rows;
  for(let i=0;i<rows;i++){
    const zz=-7.5+boardWidth*(i+.5);
    for(let left=-14;left<13.999;){
      const size=Math.min(14-left,1.3+rand()*2.9);
      if(size>.001)m.plane(left+size/2,.035,zz,size,boardWidth,tint(wood,.94+rand()*.10));
      left+=size;
    }
  }
  for(const s of [-1,1]){
    if(p.lanePaint!==false)m.plane(s*(14+COURT.freeThrowX)/2,.064,0,14-COURT.freeThrowX,COURT.laneWidth,tint(primary,.98));
    m.arc(s*COURT.freeThrowX,0,1.8,s===1?Math.PI/2:-Math.PI/2,s===1?3*Math.PI/2:Math.PI/2,.06,line,.106,48);
    // FIBA no-charge semicircle and short end extensions.
    const basket=s*COURT.rimX,angle=Math.acos((7.5-.9)/COURT.threeRadius);
    const start=s===1?Math.PI/2+angle:-Math.PI/2+angle,end=s===1?3*Math.PI/2-angle:Math.PI/2-angle;
    m.arc(basket,0,COURT.threeRadius,start,end,.058,line,.107,72);
    const cornerX=s*(COURT.rimX-Math.sqrt(COURT.threeRadius**2-6.6**2));
    m.line([s*14,-6.6],[cornerX,-6.6],.058,line,.107);
    m.line([s*14,6.6],[cornerX,6.6],.058,line,.107);
    m.arc(basket,0,1.30,s===1?Math.PI/2:-Math.PI/2,s===1?3*Math.PI/2:Math.PI/2,.05,line,.107,32);
    m.line([basket,-1.3],[s*13.0,-1.3],.05,line,.107);m.line([basket,1.3],[s*13.0,1.3],.05,line,.107);
    rect(m,s*(14+COURT.freeThrowX)/2,0,14-COURT.freeThrowX,COURT.laneWidth,.055,line);
    for(const lane of [10.25,11.1,12.05])for(const side of [-1,1]){
      m.line([s*lane,side*2.45],[s*lane,side*2.58],.065,line);
    }
    // Original club-colour baseline strips.
    m.plane(s*(14+p.floorMargin/2),.045,0,p.floorMargin-.45,14.2,tint(primary,.94));
    m.line([s*(14+p.floorMargin-.25),-7.15],[s*(14+p.floorMargin-.25),7.15],.075,accent,.105);
  }
  rect(m,0,0,28,15,.07,line);
  m.disc(0,.065,0,1.78,primary,64);
  m.arc(0,0,1.8,0,TAU,.075,line,.108);
  m.arc(0,0,1.49,0,TAU,.045,accent,.109);
  m.line([0,-7.5],[0,7.5],.055,line,.111);
  for(const s of [-1,1])m.line([-13.5,s*(7.5+p.floorMargin-.25)],[13.5,s*(7.5+p.floorMargin-.25)],.065,accent,.105);
}
function basket(m:Mesh,s:number,p:ArenaProfile){
  const r=COURT.rimX*s,back=13.0*s,post=(14+p.floorMargin-.45)*s;
  m.box(post,.3,0,.8,.6,1.4,dark);
  m.box(post,1.45,0,.55,2.4,.74,color(p.trim));
  m.tube([post,2.54,0],[back,3.54,0],.15,steel,8);
  m.tube([post,1.96,0],[back,3.08,0],.10,steel,6);
  // Solid pale glass-like surface and frame; contrasting target outline.
  const glass=color("#c7dadf"),frame=color("#e8f0f3");
  m.box(back,3.55,0,.075,1.05,1.8,glass);
  for(const a of [-1,1]){
    m.box(back-s*.05,3.55+a*.52,0,.075,.05,1.83,frame);
    m.box(back-s*.05,3.55,a*.90,.075,1.1,.05,frame);
    m.box(back-s*.065,3.35+a*.225,0,.025,.045,.60,line);
    m.box(back-s*.065,3.35,a*.30,.025,.45,.045,line);
  }
  m.box((back+r)/2,3.05,0,Math.abs(back-r),.08,.12,orange);
  for(let i=0;i<24;i++){
    const a=TAU*i/24,b=TAU*(i+1)/24;
    m.tube([r+.225*Math.cos(a),3.05,.225*Math.sin(a)],[r+.225*Math.cos(b),3.05,.225*Math.sin(b)],.026,orange,5);
  }
  for(let i=0;i<12;i++){
    const a=TAU*i/12,b=a+TAU/24;
    const top:Vec3=[r+.215*Math.cos(a),3.03,.215*Math.sin(a)],bottom:Vec3=[r+.126*Math.cos(b),2.65,.126*Math.sin(b)];
    m.tube(top,bottom,.009,line,4);
    m.tube([r+.215*Math.cos(a+TAU/12),3.03,.215*Math.sin(a+TAU/12)],bottom,.009,line,4);
  }
  m.box(post,4.14,0,.24,.34,.68,dark);
  m.box(post-s*.126,4.14,0,.028,.24,.55,color("#ad5a37"));
}
function bench(m:Mesh,p:ArenaProfile){
  const z=7.5+p.floorMargin-.58,primary=color(p.primary);
  for(const s of [-1,1]){
    for(let i=0;i<9;i++){
      const x=s*(4+i*.72);
      m.box(x,.45,z,.56,.11,.5,dark);
      m.box(x,.76,z+.25,.56,.55,.09,primary);
      for(const off of [-.21,.21])m.box(x+off,.23,z,.07,.45,.39,steel);
    }
    m.box(s*10.4,.2,z-.57,.56,.4,.32,color("#a8b5bd"));
  }
  m.box(0,.55,z,4.0,1.1,.85,dark);
  m.box(0,1.12,z,4.2,.10,.95,steel);
  m.box(0,.62,z-.44,3.8,.66,.05,primary);
  m.box(0,.62,z-.47,2.85,.075,.04,color(p.secondary));
  for(const x of [-1.25,0,1.25]){
    m.box(x,1.31,z,.56,.30,.15,dark);
    m.box(x,1.31,z-.09,.48,.23,.02,color("#56798c"));
  }
}
function standCoordinates(side:ArenaSide,u:number,y:number,v:number):Vec3 {
  if(side==="north")return [u,y,-v];if(side==="south")return [u,y,v];
  if(side==="west")return [-v,y,u];return [v,y,u];
}
function standBox(m:Mesh,side:ArenaSide,u:number,y:number,v:number,w:number,h:number,d:number,c:Color){
  const pos=standCoordinates(side,u,y,v);m.box(...pos,side==="north"||side==="south"?w:d,h,side==="north"||side==="south"?d:w,c);
}
function standBeam(m:Mesh,side:ArenaSide,a:Vec3,b:Vec3,r:number,c:Color){m.tube(standCoordinates(side,...a),standCoordinates(side,...b),r,c,5);}
function stand(m:Mesh,p:ArenaProfile,side:ArenaSide,rows:number,inner:number,halfLength:number){
  const seat=color(p.seats),trim=color(p.trim),accent=color(p.seatAccent??p.seats),third=color(p.seatThird??p.seats),rand=random(seedHash(p.clubId+side));
  const step=.73,rise=.43,lift=p.raisedStand??0,groups=side==="north"||side==="south"?4:2;
  for(let r=0;r<rows;r++){
    const y=lift+.42+(r+1)*rise,v=inner+(r+.5)*step;
    standBox(m,side,0,y/2-.16,v,halfLength*2,y+.32,step+.012,concrete);
    standBox(m,side,0,y+.016,v,halfLength*2,.032,step-.04,tint(concrete,.91+(r%2)*.1));
    for(let group=0;group<groups;group++){
      const block=halfLength*2/groups,left=-halfLength+group*block+.58;
      const count=Math.floor((block-1.05)/.55);
      for(let i=0;i<count;i++){
        const u=left+i*.55;
        const shade=p.seatPattern==="mixed"?(rand()<.27?accent:rand()<.39?third:seat):
          p.seatPattern==="stripes"?(i%9<3?accent:seat):
          p.seatPattern==="rows"?(r%5===4?third:r%4===0?accent:seat):seat;
        const c=tint(shade,.85+rand()*.25);
        standBox(m,side,u,y+.14,v,.43,.105,.42,c);
        standBox(m,side,u,y+.35,v+.23,.44,.44,.10,c);
        // Persisted decorative spectator sample (not attendance data), kept small for mobile.
        if(rand()<.66){
          const shirts=["#263341","#c2c7c7","#394758","#687065",p.primary,p.secondary,"#38343b"];
          const shirt=tint(color(shirts[Math.floor(rand()*shirts.length)]),.76+rand()*.25);
          standBox(m,side,u,y+.49,v-.05,.30,.48,.24,shirt);
          const head=standCoordinates(side,u,y+.83,v-.055);
          m.octahedron(head,.136,rand()>.5?color("#d0ab90"):color("#96715d"));
        }
      }
      const aisle=-halfLength+group*block;
      standBox(m,side,aisle+.17,y+.037,v,.16,.035,step*.8,color("#929ca5"));
      if(r%2===0)standBeam(m,side,[aisle+.35,y,v],[aisle+.35,y+.9,v],.035,steel);
      if(r+1<rows)standBeam(m,side,[aisle+.35,y+.9,v],[aisle+.35,y+.9+rise,v+step],.035,steel);
    }
    if(r===0){
      standBox(m,side,0,y-.20,inner-.02,halfLength*2,.42,.18,trim);
      // Court-side barrier panels, original generic designs rather than real advertising.
      for(let u=-halfLength+.75;u<halfLength-.3;u+=2.6){
        standBox(m,side,u,y-.17,inner-.13,2.38,.40,.06,tint(trim,1.14));
        standBox(m,side,u,y-.16,inner-.17,1.42,.065,.025,color(p.secondary));
      }
      standBeam(m,side,[-halfLength,y+.52,inner-.08],[halfLength,y+.52,inner-.08],.04,steel);
      for(let u=-halfLength;u<=halfLength;u+=2.2)standBeam(m,side,[u,y,inner-.08],[u,y+.53,inner-.08],.034,steel);
    }
  }
}
function wall(m:Mesh,p:ArenaProfile,side:ArenaSide,v:number,halfLength:number,baseY:number,offset=0){
  const h=p.wallHeight,wallColor=color(p.wall),trim=color(p.trim),accent=color(p.secondary);
  const end=side==="east"||side==="west";
  const cladding=end&&p.endCladding?p.endCladding:p.cladding;
  const box=(u:number,y:number,d:number,w:number,height:number,depth:number,c:Color)=>standBox(m,side,u+offset,y,d,w,height,depth,c);
  const beam=(a:Vec3,b:Vec3,r:number,c:Color)=>standBeam(m,side,[a[0]+offset,a[1],a[2]],[b[0]+offset,b[1],b[2]],r,c);
  box(0,h/2,v,2*halfLength,h,.37,wallColor);
  const cladHeight=cladding==="wood"?(end?h-.65:Math.max(3,baseY+.7)):Math.max(2,baseY);
  box(0,cladHeight/2,v-.20,halfLength*2,cladHeight,.12,cladding==="wood"?color("#997857"):trim);
  if(cladding==="wood"){
    for(let u=-halfLength+.13;u<halfLength;u+=.34)box(u,cladHeight/2,v-.272,.315,cladHeight-.04,.035,tint(color("#ba956e"),.88+((Math.floor(u*17)&7)/35)));
  }else if(cladding==="panels"){
    const rows=Math.floor(h/1.3);
    for(let i=1;i<=rows;i++)box(0,i*1.3,v-.21,halfLength*2,.024,.022,tint(wallColor,.77));
  }else{
    for(let u=-halfLength;u<halfLength;u+=.53)box(u,h/2,v-.20,.022,h,.022,tint(wallColor,.88));
  }
  box(0,h-.2,v-.24,2*halfLength,.40,.25,trim);
  for(let u=-halfLength+.75;u<halfLength-1.6;u+=3.1){
    box(u,h/2,v-.32,.19,h,.34,steel);
    if(p.windows!=="none"&&!(end&&p.endCladding==="wood")){
      const wh=p.windows==="clerestory"?1.05:p.windows==="tall"?Math.min(3.2,h-3.5):1.75,wy=h-wh/2-.68;
      box(u+1.43,wy,v-.23,2.55,wh,.10,color("#789fb4"));
      box(u+1.43,wy,v-.295,2.36,wh-.16,.045,color("#c3d7df"));
      for(const mullion of [-.6,0,.6])box(u+1.43+mullion,wy,v-.33,.055,wh,.065,steel);
      if(p.windows==="tall")box(u+1.43,wy,v-.33,2.55,.055,.065,steel);
    }
  }
  if(p.duct&&!end){
    beam([-halfLength+.25,h-.65,v-.62],[halfLength-.25,h-.65,v-.62],.24,color("#96a0a5"));
    for(let u=-halfLength+1;u<halfLength;u+=2.6){
      box(u,h-.70,v-.86,.30,.11,.08,color("#4a555e"));
      beam([u,h-.66,v-.62],[u,h-.10,v-.62],.035,steel);
    }
  }
  // Arena doorways and upper perimeter beam/truss silhouettes.
  for(const u of [-halfLength*.68,halfLength*.68]){
    const y=Math.min(baseY+.9,h-3);
    box(u,y,v-.36,1.5,2.05,.15,dark);
    box(u,y+1.13,v-.46,.52,.18,.04,color("#91bfa7"));
  }
  const beamY=h-.36;
  beam([-halfLength,beamY,v-.56],[halfLength,beamY,v-.56],.13,steel);
  if(p.roof!=="flat"){
    for(let u=-halfLength;u<halfLength-2.7;u+=2.7){
      beam([u,beamY,v-.56],[u+1.35,beamY-1,v-.56],.075,steel);
      beam([u+1.35,beamY-1,v-.56],[u+2.7,beamY,v-.56],.075,steel);
    }
    if(p.roof==="arch"&&end){
      for(let i=0;i<18;i++){
        const a=-halfLength+2*halfLength*i/18,b=-halfLength+2*halfLength*(i+1)/18;
        const height=(x:number)=>h+2.0*(1-(x/halfLength)**2);
        beam([a,height(a),v],[b,height(b),v],.16,steel);
        if(i%3===0)beam([a,h-.1,v],[a,height(a),v],.055,steel);
      }
    }
  }
  for(let u=-halfLength*.8;u<halfLength*.9;u+=4.5){
    box(u,h-.64,v-.8,1.2,.10,.38,color("#f2efdc"));
    box(u,h-.52,v-.8,1.32,.14,.48,dark);
  }
  // Contrasting wall band mirrors the character of each arena without reproducing ads.
  box(0,Math.min(h-2,baseY+2.8),v-.42,halfLength*.7,.12,.08,accent);
  if(p.clubId==="handlova"&&!end){
    for(const u of [-halfLength*.76,halfLength*.76])beam([u,baseY,v-.5],[u+1.7,h-.4,v-.5],.17,steel);
  }
  if(p.clubId==="komarno"&&!end){
    for(const u of [-halfLength*.62,halfLength*.62])box(u,h-2.3,v-.44,halfLength*.7,1.2,.09,color("#a85649"));
  }
}
/** Roof only appears in an interior camera. Exterior modes remain cutaways. */
function roofMesh(p:ArenaProfile,edges:ArenaScene["bounds"]){
  const m=new Mesh(),roof=color(p.roof==="flat"?"#d6d5cb":"#52606b"),girder=color("#75838d"),lit=color("#f7f5de");
  const cx=(edges.east-edges.west)/2,cz=(edges.south-edges.north)/2,w=edges.east+edges.west,d=edges.north+edges.south,h=p.wallHeight;
  const roofY=(z:number)=>h+(p.roof==="arch"?2.0*Math.max(0,1-((z-cz)/(d/2))**2):0);
  // Ceiling surface and spanning beams; underside read from inside, not through the court.
  for(let i=0;i<16;i++){
    const a=-edges.north+d*i/16,b=-edges.north+d*(i+1)/16;
    m.quad([-edges.west,roofY(a),a],[edges.east,roofY(a),a],[edges.east,roofY(b),b],[-edges.west,roofY(b),b],tint(roof,.94+(i%2)*.07),[0,-1,0]);
  }
  for(let x=-edges.west+1;x<edges.east;x+=4.5){
    const y=h-.35;
    m.tube([x,y,-edges.north],[x,y,edges.south],.105,girder,6);
    if(p.roof!=="flat"){
      for(let j=0;j<8;j++){
        const a=-edges.north+d*j/8,b=-edges.north+d*(j+1)/8;
        m.tube([x,roofY(a)-.11,a],[x,roofY(b)-.11,b],.11,girder,5);
        m.tube([x,y,a],[x,roofY(b)-.15,b],.055,girder,5);
        m.tube([x,roofY(a)-.12,a],[x,y,b],.055,girder,5);
      }
    }
  }
  for(const z of [-5.8,-1.9,1.9,5.8]){
    const y=h-.50;
    m.tube([-edges.west+.5,y+.13,z],[edges.east-.5,y+.13,z],.05,girder,5);
    for(let x=-edges.west+2;x<edges.east-1;x+=3.8){
      m.box(x,y,z,2.2,.12,.36,dark);
      m.box(x,y-.07,z,2.1,.035,.28,lit);
    }
  }
  if(p.duct)for(const z of [-edges.north+1.1,edges.south-1.1]){
    m.tube([-edges.west+.5,h-.72,z],[edges.east-.5,h-.72,z],.30,color("#929a9d"),10);
  }
  // Narrow upper beams follow the long axis.
  m.box(cx,h-.24,cz,w,.18,.18,girder);
  return m;
}
function makeGroups(){return {north:new Mesh(),south:new Mesh(),west:new Mesh(),east:new Mesh()};}
export function buildArena(clubId:string):ArenaScene {
  const p=arenaProfile(clubId),base=new Mesh(),stands=makeGroups(),walls=makeGroups();
  const x=14+p.floorMargin,z=7.5+p.floorMargin;
  const edges={
    north:z+p.sideRows[0]*.73+1.2,south:z+p.sideRows[1]*.73+1.2,
    west:x+p.endRows[0]*.73+1.2,east:x+p.endRows[1]*.73+1.2,
  };
  const outerX=Math.max(edges.west,edges.east),outerZ=Math.max(edges.north,edges.south);
  const centerX=(edges.east-edges.west)/2,centerZ=(edges.south-edges.north)/2;
  base.box(centerX,-.55,centerZ,edges.west+edges.east+.9,.55,edges.north+edges.south+.9,floorDark);
  base.box(centerX,-.85,centerZ,edges.west+edges.east+1.2,.15,edges.north+edges.south+1.2,dark);
  court(base,p);basket(base,-1,p);basket(base,1,p);bench(base,p);
  for(const [i,side] of sides.entries()){
    const long=i<2,rows=long?p.sideRows[i]:p.endRows[i-2],inner=(long?z:x)+.17;
    const halfLength=long?x-.15:z-.15;
    stand(stands[side],p,side,rows,inner,halfLength);
    const edge=edges[side],wallHalfLength=long?(edges.east+edges.west)/2:(edges.north+edges.south)/2;
    const offset=long?centerX:centerZ;
    wall(walls[side],p,side,edge,wallHalfLength,rows*.43+.42+(p.raisedStand??0),offset);
    // Concourse strip and corner pillars tie the elevations together.
    standBox(base,side,offset,-.09,edge-.5,wallHalfLength*2,.1,.76,tint(concrete,.75));
  }
  const board:Vec3=p.board==="hanging"?[0,p.wallHeight-2.6,0]:
    p.board==="side"?[0,Math.min(p.wallHeight-1.7,p.sideRows[0]*.43+3.1),-edges.north+.5]:
    [-edges.west+.5,Math.min(p.wallHeight-1.4,p.endRows[0]*.43+3.2+(p.raisedStand??0)),0];
  return {base,roof:roofMesh(p,edges),stands,walls,radius:Math.hypot(outerX,outerZ),bounds:edges,profile:p,board};
}

export function homeArenaClub(ownClubId:string,opponentClubId:string,home:boolean):string {
  const id=home?ownClubId:opponentClubId;
  return findClub(id)?.id??ownClubId;
}
