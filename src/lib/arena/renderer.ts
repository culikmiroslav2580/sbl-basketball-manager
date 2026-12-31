import { actorMesh } from "./actors";
import { CourtDecals } from "./decals";
import { Mesh,color,tint } from "./geometry";
import { buildArena,type ArenaScene,type ArenaSide } from "./scene";
import { jerseyColors,replayFrame,type ReplayInput,type ArenaFrame } from "./replay";
import { clamp,lookAt,multiply,perspective,project,type Vec3,type Mat4 } from "./math";

export type CameraMode="broadcast"|"arena"|"tactical"|"interior";
export type Camera={yaw:number;pitch:number;zoom:number;mode:CameraMode};
export const presets:Record<CameraMode,Camera>={
  broadcast:{yaw:.29,pitch:.69,zoom:1,mode:"broadcast"},
  arena:{yaw:.68,pitch:.80,zoom:1,mode:"arena"},
  tactical:{yaw:0,pitch:1.515,zoom:1,mode:"tactical"},
  interior:{yaw:.30,pitch:.25,zoom:1,mode:"interior"}
};
export function cameraView(camera:Camera,scene:ArenaScene,aspect:number){
  const arena=camera.mode==="arena",b=scene.bounds;
  if(camera.mode==="interior"){
    const yaw=camera.yaw,pitch=clamp(camera.pitch,.09,1.15),az=Math.cos(yaw),ax=Math.sin(yaw);
    const target:Vec3=[0,1.35,0];
    const maxX=(ax>0?b.east:b.west)-1.0,maxZ=(az>0?b.south:b.north)-1.0;
    const maxDistance=Math.min(maxX/Math.max(.001,Math.abs(ax)),maxZ/Math.max(.001,Math.abs(az)));
    const horizontal=clamp(12.1/clamp(camera.zoom,.65,2.1),5.5,maxDistance);
    const eye:Vec3=[ax*horizontal,Math.min(scene.profile.wallHeight-1.25,1.35+Math.tan(pitch)*horizontal),az*horizontal];
    const fov=(aspect<1?80:70)*Math.PI/180;
    return {eye,matrix:multiply(perspective(fov,aspect,.3,110),lookAt(eye,target))};
  }
  const target:Vec3=arena?[(b.east-b.west)/2,1.5,(b.south-b.north)/2]:[0,.6,0];
  const yaw=camera.yaw,pitch=clamp(camera.pitch,.36,1.53),fov=46*Math.PI/180;
  const direction:Vec3=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const eyeAt=(dist:number):Vec3=>[target[0]+direction[0]*dist,target[1]+direction[1]*dist,target[2]+direction[2]*dist];
  // Far/near ratio is deliberately tightened as the camera moves away, avoiding depth
  // fighting between adjacent floor markings on low-precision mobile GPUs.
  const matrixAt=(dist:number)=>multiply(perspective(fov,aspect,Math.max(.8,dist*.145),dist+scene.radius*3+30),lookAt(eyeAt(dist),target));
  let distance=(arena?Math.max(34,scene.radius*1.45):camera.mode==="tactical"?25:30)*Math.max(1,1.42/aspect);
  const corners:Vec3[]=[];
  if(arena){
    for(const x of [-b.west-.65,b.east+.65])for(const z of [-b.north-.65,b.south+.65])corners.push([x,-.95,z]);
    const roof=scene.profile.wallHeight+(scene.profile.roof==="arch"?2.0:.15);
    const farX=direction[0]>0?-b.west:b.east,farZ=direction[2]>0?-b.north:b.south;
    for(const x of [-b.west,b.east])corners.push([x,roof,farZ]);
    for(const z of [-b.north,b.south])corners.push([farX,roof,z]);
  }else{
    for(const x of [-14,14])for(const z of [-7.5,7.5])corners.push([x,0,z]);
  }
  // Fit the unzoomed target; explicit user zoom is allowed to crop deliberately.
  for(let i=0;i<8;i++){
    const matrix=matrixAt(distance);
    const extent=Math.max(...corners.flatMap(c=>{const [x,y]=project(matrix,c);return [Math.abs(x),Math.abs(y)];}));
    if(extent<=.91)break;
    distance*=Math.max(1.04,Math.min(1.35,extent/.90));
  }
  const dist=distance/clamp(camera.zoom,.65,2.1);
  return {eye:eyeAt(dist),matrix:matrixAt(dist)};
}
export function visibleWalls(eye:Vec3,camera:Camera):ArenaSide[]{
  if(camera.mode==="interior")return ["north","south","west","east"];
  if(camera.mode==="tactical"&&camera.pitch>1.3)return [];
  return [
    eye[2]>0?"north":"south",
    eye[0]>0?"west":"east"
  ];
}

const vert=`
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uMatrix;
varying vec3 vColor;
void main(){
  vec3 n=normalize(aNormal);
  float lighting=.59+.37*max(0.0,dot(n,normalize(vec3(-.25,.84,.48))))+.11*max(0.0,dot(n,normalize(vec3(.76,.38,-.50))));
  vColor=aColor*lighting;
  gl_Position=uMatrix*vec4(aPosition,1.0);
}`;
const frag=`
precision mediump float;
varying vec3 vColor;
void main(){gl_FragColor=vec4(vColor,1.0);}
`;
type Drawable={buffer:WebGLBuffer;count:number};

function shader(gl:WebGLRenderingContext,kind:number,source:string){
  const s=gl.createShader(kind);if(!s)throw new Error("shader allocation");
  gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(error??"shader");}
  return s;
}
function program(gl:WebGLRenderingContext){
  const v=shader(gl,gl.VERTEX_SHADER,vert),f=shader(gl,gl.FRAGMENT_SHADER,frag),p=gl.createProgram();
  if(!p)throw new Error("program allocation");
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const error=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw new Error(error??"program link");}
  return p;
}
const digits=[0b1111110,0b0110000,0b1101101,0b1111001,0b0110011,0b1011011,0b1011111,0b1110000,0b1111111,0b1111011];
/** Screen-facing coordinates: u increases to the observer's right on either face. */
export function scoreboardFacePoint(center:Vec3,axis:"x"|"z",sign:number,depth:number,u:number,v:number):Vec3{
  const [x,y,z]=center,anchor=(axis==="x"?x:z)+sign*(depth/2+.015);
  return axis==="x"?[anchor,y+v,z-u*sign]:[x+u*sign,y+v,anchor];
}
// A scoreboard in world space with real cursor scores, not a second simulation.
function scoreboard(scene:ArenaScene,homeScore:number,awayScore:number){
  const m=new Mesh(),p=scene.profile,[x,y,z]=scene.board,body=color("#101821"),frame=color("#425466");
  const side=p.board==="end",hanging=p.board==="hanging";
  const w=hanging?3.7:4.7,h=1.36,depth=hanging?2.45:.25;
  m.box(x,y,z,side?depth:w,h,side?w:depth,body);
  const face=(axis:"x"|"z",sign:number)=>{
    const point=(u:number,v:number)=>scoreboardFacePoint(scene.board,axis,sign,depth,u,v);
    const rect=(u:number,v:number,width:number,height:number,c:Vec3)=>{
      const pos=point(u,v);
      m.box(...pos,axis==="x"?.045:width,height,axis==="x"?width:.045,c);
    };
    rect(0,-.55,w-.2,.105,frame);
    rect(0,.52,w-.2,.075,frame);
    const led=color("#f9bd56");
    for(const [index,score] of [homeScore,awayScore].entries()){
      const center=(index===0?-1:1)*w*.245;
      rect(center,.43,w*.37,.075,index===0?color(p.primary):color("#bfc8d0"));
      const value=String(Math.max(0,Math.min(999,score))).padStart(2,"0");
      for(const [i,n] of [...value].entries()){
        const u=center+(i-(value.length-1)/2)*.39,mask=digits[Number(n)]??0;
        const segments:[[number,number,number,number],[number,number,number,number],[number,number,number,number],[number,number,number,number],[number,number,number,number],[number,number,number,number],[number,number,number,number]]=[
          [0,.28,.26,.055],[.14,.135,.055,.23],[.14,-.145,.055,.23],[0,-.29,.26,.055],[-.14,-.145,.055,.23],[-.14,.135,.055,.23],[0,-.005,.26,.055]
        ];
        for(const [j,[du,v,sw,sh]] of segments.entries())rect(u+du,v,sw,sh,(mask&(1<<(6-j)))?led:tint(body,1.5));
      }
    }
    rect(0,.12,.07,.07,led);rect(0,-.12,.07,.07,led);
  };
  if(hanging){face("z",1);face("z",-1);m.tube([x,y+h/2,z],[x,p.wallHeight+.4,z],.085,frame,6);}
  else face(side?"x":"z",1);
  return m;
}
export class ArenaRenderer {
  readonly scene:ArenaScene;
  private gl:WebGLRenderingContext;
  private p:WebGLProgram;
  private matrix:WebGLUniformLocation;
  private position:number;private normal:number;private rgb:number;
  private base:Drawable;private roof:Drawable;private stands:Record<ArenaSide,Drawable>;private walls:Record<ArenaSide,Drawable>;private actors:Drawable;private board:Drawable;
  private scoreKey="";
  private lastFrame="";
  private ownedBuffers:WebGLBuffer[]=[];
  private decals: CourtDecals|null=null;
  constructor(private canvas:HTMLCanvasElement,clubId:string,invalidate:()=>void=()=>{}){
    const gl=canvas.getContext("webgl",{alpha:false,antialias:true,powerPreference:"low-power",preserveDrawingBuffer:false});
    if(!gl)throw new Error("WebGL unavailable");
    this.gl=gl;
    this.scene=buildArena(clubId);
    this.p=program(gl);
    this.position=gl.getAttribLocation(this.p,"aPosition");this.normal=gl.getAttribLocation(this.p,"aNormal");this.rgb=gl.getAttribLocation(this.p,"aColor");
    const matrix=gl.getUniformLocation(this.p,"uMatrix");if(!matrix)throw new Error("matrix unavailable");this.matrix=matrix;
    this.base=this.upload(this.scene.base);this.roof=this.upload(this.scene.roof);
    const groups=(meshes:Record<ArenaSide,Mesh>)=>({north:this.upload(meshes.north),south:this.upload(meshes.south),west:this.upload(meshes.west),east:this.upload(meshes.east)});
    this.stands=groups(this.scene.stands);this.walls=groups(this.scene.walls);
    this.actors=this.upload(new Mesh(),true);this.board=this.upload(new Mesh(),true);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.043,.067,.10,1);
    // Geometry is closed or intentionally double-sided (net and floor).
    gl.disable(gl.CULL_FACE);
    try{this.decals=new CourtDecals(gl,this.scene.profile,invalidate);}catch{/* Mesh geometry still renders without optional lettering. */}
  }
  private upload(mesh:Mesh,dynamic=false):Drawable{
    const gl=this.gl,buffer=gl.createBuffer();if(!buffer)throw new Error("buffer allocation");
    this.ownedBuffers.push(buffer);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.data(),dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    const count=mesh.vertexCount;mesh.release();return {buffer,count};
  }
  private replace(d:Drawable,mesh:Mesh){
    const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,d.buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.data(),gl.DYNAMIC_DRAW);d.count=mesh.vertexCount;
  }
  private drawMesh(d:Drawable){
    if(!d.count)return;
    const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,d.buffer);
    for(const [loc,offset] of [[this.position,0],[this.normal,12],[this.rgb,24]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,offset);}
    gl.drawArrays(gl.TRIANGLES,0,d.count);
  }
  draw(camera:Camera,input:ReplayInput,progress:number,homeScore:number,awayScore:number){
    const gl=this.gl;if(gl.isContextLost())return;
    const {width,height}=this.canvas;if(!width||!height)return;
    gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.p);
    const view=cameraView(camera,this.scene,width/height);gl.uniformMatrix4fv(this.matrix,false,view.matrix);
    this.drawMesh(this.base);
    if(this.decals){this.decals.draw(view.matrix);gl.useProgram(this.p);gl.uniformMatrix4fv(this.matrix,false,view.matrix);}
    const far=visibleWalls(view.eye,camera);
    if(camera.mode==="interior")this.drawMesh(this.roof);
    // The full stands are retained in arena mode; broadcast/tactical cut near stands
    // and the roof/walls to keep the play surface unobstructed.
    for(const side of ["north","south","west","east"] as const){
      if(camera.mode==="arena"||far.includes(side))this.drawMesh(this.stands[side]);
      if(far.includes(side)&&camera.mode!=="tactical")this.drawMesh(this.walls[side]);
    }
    const showBoard=camera.mode!=="tactical"&&(this.scene.profile.board==="hanging" ?
      (camera.mode==="arena"||camera.mode==="interior") : far.includes(this.scene.profile.board==="end"?"west":"north"));
    const scoreKey=homeScore+":"+awayScore;
    if(showBoard){
      if(this.scoreKey!==scoreKey){this.replace(this.board,scoreboard(this.scene,homeScore,awayScore));this.scoreKey=scoreKey;}
      this.drawMesh(this.board);
    }
    const frameKey=input.fixtureId+":"+input.cursor+":"+input.home+":"+input.showPlayers+":"+input.event?.kind+":"+progress.toFixed(3);
    if(frameKey!==this.lastFrame){this.replace(this.actors,actorMesh(replayFrame(input,progress),jerseyColors(this.scene.profile.primary,input.home)));this.lastFrame=frameKey;}
    this.drawMesh(this.actors);
  }
  dispose(){
    this.decals?.dispose();this.decals=null;
    for(const b of this.ownedBuffers)this.gl.deleteBuffer(b);
    this.gl.deleteProgram(this.p);this.ownedBuffers=[];
  }
}

/** Separate 2D canvas fallback: reads the same deterministic play frame. */
export function drawFallback(canvas:HTMLCanvasElement,input:ReplayInput,frame:ArenaFrame,primary:string,wood:string,jersey=primary,lanePaint=true){
  const ctx=canvas.getContext("2d");if(!ctx)return;
  const {width:w,height:h}=canvas;
  ctx.clearRect(0,0,w,h);ctx.fillStyle="#101b28";ctx.fillRect(0,0,w,h);
  const s=Math.min((w-28)/32,(h-28)/19),x=(v:number)=>w/2+v*s,z=(v:number)=>h/2+v*s;
  ctx.fillStyle=wood;ctx.fillRect(x(-14),z(-7.5),28*s,15*s);ctx.strokeStyle="#fff6e8";ctx.lineWidth=Math.max(1,s*.065);ctx.strokeRect(x(-14),z(-7.5),28*s,15*s);
  const line=(a:number,b:number,c:number,d:number)=>{ctx.beginPath();ctx.moveTo(x(a),z(b));ctx.lineTo(x(c),z(d));ctx.stroke();};
  const arc=(a:number,b:number,r:number,start=0,end=Math.PI*2)=>{ctx.beginPath();ctx.arc(x(a),z(b),r*s,start,end);ctx.stroke();};
  line(0,-7.5,0,7.5);arc(0,0,1.8);
  for(const end of [-1,1]){
    ctx.fillStyle=primary;if(lanePaint)ctx.fillRect(x(end===1?8.2:-14),z(-2.45),5.8*s,4.9*s);ctx.strokeRect(x(end===1?8.2:-14),z(-2.45),5.8*s,4.9*s);
    const rim=end*12.425,a=Math.acos(6.6/6.75),corner=end*(12.425-Math.sqrt(6.75**2-6.6**2));
    arc(rim,0,6.75,end===1?Math.PI/2+a:-Math.PI/2+a,end===1?Math.PI*1.5-a:Math.PI/2-a);
    for(const k of [-1,1])line(end*14,k*6.6,corner,k*6.6);
    arc(end*8.2,0,1.8,end===1?Math.PI/2:-Math.PI/2,end===1?3*Math.PI/2:Math.PI/2);
    ctx.strokeStyle="#ff8d4a";arc(rim,0,.225);ctx.strokeStyle="#fffff4";
  }
  const colors=jerseyColors(jersey,input.home);
  for(const p of frame.players){ctx.fillStyle="rgb("+colors[p.side].map(v=>Math.round(v*255)).join(",")+")";ctx.beginPath();ctx.arc(x(p.position[0]),z(p.position[2]),Math.max(3,.34*s),0,Math.PI*2);ctx.fill();ctx.strokeStyle=p.actor?"#ffe276":"#192333";ctx.stroke();}
  if(frame.ball){ctx.fillStyle="#fb8b2c";ctx.beginPath();ctx.arc(x(frame.ball[0]),z(frame.ball[2]),Math.max(2,.18*s),0,Math.PI*2);ctx.fill();}
}
export function projectedCourtCorners(matrix:Mat4){
  return [[-14,0,-7.5],[14,0,-7.5],[-14,0,7.5],[14,0,7.5]].map(p=>project(matrix,p as [number,number,number]));
}
