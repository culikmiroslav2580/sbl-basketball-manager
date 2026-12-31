import { add,cross,normalize,scale,sub,TAU,type Vec3 } from "./math";
export type Color = Vec3;
export const color=(hex:string):Color=>[parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255];
export const tint=(c:Color,s:number):Color=>[Math.min(1,c[0]*s),Math.min(1,c[1]*s),Math.min(1,c[2]*s)];

/** Interleaved position, unit normal and vertex colour; no textures or external assets. */
export class Mesh {
  private values:number[]=[];
  get vertexCount(){return this.values.length/9;}
  data(){return new Float32Array(this.values);}
  release(){this.values=[];}
  private vertex(p:Vec3,n:Vec3,c:Color){this.values.push(...p,...n,...c);}
  triangle(a:Vec3,b:Vec3,c:Vec3,col:Color,normal?:Vec3){
    const n=normal??normalize(cross(sub(b,a),sub(c,a)));
    this.vertex(a,n,col);this.vertex(b,n,col);this.vertex(c,n,col);
  }
  quad(a:Vec3,b:Vec3,c:Vec3,d:Vec3,col:Color,normal?:Vec3){
    this.triangle(a,b,c,col,normal);this.triangle(a,c,d,col,normal);
  }
  plane(x:number,y:number,z:number,w:number,d:number,c:Color){
    this.quad([x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],c,[0,1,0]);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:Color){
    if(w<=0||h<=0||d<=0)return;
    const ax=x-w/2,bx=x+w/2,ay=y-h/2,by=y+h/2,az=z-d/2,bz=z+d/2;
    this.quad([ax,by,az],[ax,by,bz],[bx,by,bz],[bx,by,az],c,[0,1,0]);
    this.quad([ax,ay,bz],[ax,ay,az],[bx,ay,az],[bx,ay,bz],c,[0,-1,0]);
    this.quad([ax,ay,az],[ax,by,az],[bx,by,az],[bx,ay,az],c,[0,0,-1]);
    this.quad([bx,ay,bz],[bx,by,bz],[ax,by,bz],[ax,ay,bz],c,[0,0,1]);
    this.quad([ax,ay,bz],[ax,by,bz],[ax,by,az],[ax,ay,az],c,[-1,0,0]);
    this.quad([bx,ay,az],[bx,by,az],[bx,by,bz],[bx,ay,bz],c,[1,0,0]);
  }
  /** Low-poly beam/tube between arbitrary endpoints. */
  tube(a:Vec3,b:Vec3,r:number,c:Color,segments=6,r2=r){
    const axis=normalize(sub(b,a));
    const u=normalize(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),v=cross(axis,u);
    for(let i=0;i<segments;i++){
      const n=(angle:number)=>add(scale(u,Math.cos(angle)),scale(v,Math.sin(angle)));
      const n1=n(i*TAU/segments),n2=n((i+1)*TAU/segments);
      const p=add(a,scale(n1,r)),q=add(a,scale(n2,r)),s=add(b,scale(n2,r2)),t=add(b,scale(n1,r2));
      this.quad(p,q,s,t,c,normalize(add(n1,n2)));
      this.triangle(a,q,p,c,scale(axis,-1));this.triangle(b,t,s,c,axis);
    }
  }
  sphere(center:Vec3,r:number,c:Color,segments=10,rings=6){
    const point=(i:number,j:number):Vec3=>{const theta=TAU*i/segments,phi=Math.PI*j/rings;return add(center,[r*Math.sin(phi)*Math.cos(theta),r*Math.cos(phi),r*Math.sin(phi)*Math.sin(theta)]);};
    for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
      const a=point(i,j),b=point(i+1,j),d=point(i,j+1),e=point(i+1,j+1);
      const n=normalize(sub(add(scale(add(a,b),.25),scale(add(d,e),.25)),center));
      this.quad(a,b,e,d,c,n);
    }
  }
  octahedron(center:Vec3,r:number,c:Color){
    const upper=add(center,[0,r,0]),lower=add(center,[0,-r,0]);
    const ring:Vec3[]=[add(center,[r,0,0]),add(center,[0,0,r]),add(center,[-r,0,0]),add(center,[0,0,-r])];
    for(let i=0;i<4;i++){const a=ring[i],b=ring[(i+1)%4];this.triangle(upper,b,a,c);this.triangle(lower,a,b,c);}
  }
  /** Flat floor markings by world-space polyline. */
  line(a:readonly[number,number],b:readonly[number,number],width:number,c:Color,y=.105){
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<1e-6)return;
    const x=-dz/length*width/2,z=dx/length*width/2;
    this.quad([a[0]+x,y,a[1]+z],[b[0]+x,y,b[1]+z],[b[0]-x,y,b[1]-z],[a[0]-x,y,a[1]-z],c,[0,1,0]);
  }
  arc(x:number,z:number,r:number,start:number,end:number,width:number,c:Color,y=.105,steps=64){
    for(let i=0;i<steps;i++){
      const a=start+(end-start)*i/steps,b=start+(end-start)*(i+1)/steps;
      this.line([x+r*Math.cos(a),z+r*Math.sin(a)],[x+r*Math.cos(b),z+r*Math.sin(b)],width,c,y);
    }
  }
  disc(x:number,y:number,z:number,r:number,c:Color,steps=32){
    for(let i=0;i<steps;i++){const a=i*TAU/steps,b=(i+1)*TAU/steps;
      this.triangle([x,y,z],[x+r*Math.cos(b),y,z+r*Math.sin(b)],[x+r*Math.cos(a),y,z+r*Math.sin(a)],c,[0,1,0]);}
  }
}
