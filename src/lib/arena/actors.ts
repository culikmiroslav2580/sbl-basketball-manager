import { Mesh,color,tint,type Color } from "./geometry";
import type { ArenaFrame,ArenaPlayer } from "./replay";
import { ballRadius } from "./replay";
import type { Vec3 } from "./math";
const dark=color("#17212f"),shoe=color("#e9e9df"),skin=color("#c29a7d"),hair=color("#49382f"),gold=color("#ffdb61"),ballColor=color("#ef812d");
function player(m:Mesh,p:ArenaPlayer,jersey:Color){
  const [x,,z]=p.position,dir=p.facing;
  const stride=p.pose==="run"?Math.sin(p.stride)*.21:0;
  const jump=p.pose==="shoot"?.09:0;
  // Ground-contact shadow and selection circle.
  m.disc(x,.120,z,.33,color("#706354"),20);
  if(p.actor)m.arc(x,z,.43,0,Math.PI*2,.065,gold,.123,30);
  const point=(dx:number,y:number,dz:number):Vec3=>[x+dir*dx,y+jump,z+dz];
  for(const side of [-1,1]){
    const hip=point(0,.93,side*.12),knee=point(side*stride*.55,.56,side*.13),foot=point(side*stride,.13,side*.14);
    m.tube(hip,knee,.108,tint(jersey,.78),6,.093);
    m.tube(knee,foot,.065,skin,6,.053);
    m.box(foot[0]+dir*.06,foot[1]-.057,foot[2],.27,.13,.145,shoe);
    const shoulder=point(0,1.48,side*.24);
    const elbow=p.pose==="shoot"?point(.23,1.65,side*.19):point(.13+side*stride,.99+Math.abs(stride),side*.27);
    const hand=p.pose==="shoot"?point(.34,1.92,side*.12):point(.24,.91+Math.abs(stride),side*.21);
    m.tube(shoulder,elbow,.071,skin,6,.057);m.tube(elbow,hand,.055,skin,6,.04);
  }
  m.box(x,1.24+jump,z,.34,.55,.42,jersey);
  m.box(x,1.48+jump,z,.35,.08,.42,tint(jersey,1.2));
  m.box(x,.95+jump,z,.33,.15,.41,tint(jersey,.8));
  m.tube(point(0,1.47,0),point(0,1.61,0),.075,skin,6);
  m.sphere(point(dir*.012,1.73,0),.138,skin,8,5);
  m.sphere(point(-.035,1.795,0),.115,hair,8,3);
  // Original plain kits (no player-number/identity reconstruction).
  m.box(x+dir*.177,1.27+jump,z,.018,.11,.26,tint(jersey,1.35));
}
export function actorMesh(frame:ArenaFrame,colors:{own:Color;opponent:Color}):Mesh{
  const m=new Mesh();
  for(const p of frame.players)player(m,p,colors[p.side]);
  if(frame.ball){
    const [x,y,z]=frame.ball;
    m.disc(x,.121,z,Math.max(.09,.19-y*.017),color("#726454"),18);
    m.sphere(frame.ball,ballRadius,ballColor,12,8);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8,r=ballRadius+.003;
      m.tube([x+r*Math.cos(a),y,z+r*Math.sin(a)],[x+r*Math.cos(b),y,z+r*Math.sin(b)],.007,dark,4);
      m.tube([x,y+r*Math.cos(a),z+r*Math.sin(a)],[x,y+r*Math.cos(b),z+r*Math.sin(b)],.007,dark,4);
    }
  }
  return m;
}
