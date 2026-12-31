import { findClub } from "../../data/clubs";
import type { ArenaProfile } from "../../data/arena-profiles";
import type { Mat4 } from "./math";

const vertex=`
attribute vec3 aPosition;
attribute vec2 aUV;
uniform mat4 uMatrix;
varying vec2 vUV;
void main(){vUV=aUV;gl_Position=uMatrix*vec4(aPosition,1.0);}
`;
const fragment=`
precision mediump float;
uniform sampler2D uInk;
varying vec2 vUV;
void main(){vec4 ink=texture2D(uInk,vUV);if(ink.a<.025)discard;gl_FragColor=vec4(ink.rgb*.96,ink.a);}
`;
function compile(gl:WebGLRenderingContext,kind:number,source:string){
  const shader=gl.createShader(kind);if(!shader)throw new Error("decal shader");
  gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw new Error("decal compilation");}
  return shader;
}
/** Only the project's provided crest and original venue lettering are used here.
 * Reference photos and third-party advertising graphics are never textures.
 */
export class CourtDecals {
  private p:WebGLProgram;
  private texture:WebGLTexture;
  private buffer:WebGLBuffer;
  private location:number;
  private uv:number;
  private matrix:WebGLUniformLocation;
  private sampler:WebGLUniformLocation;
  private canvas:HTMLCanvasElement;
  private logo:HTMLImageElement|null=null;
  private dead=false;
  constructor(private gl:WebGLRenderingContext,private profile:ArenaProfile,private invalidate:()=>void){
    const p=gl.createProgram(),texture=gl.createTexture(),buffer=gl.createBuffer();if(!p||!texture||!buffer)throw new Error("decal resources");
    const v=compile(gl,gl.VERTEX_SHADER,vertex),f=compile(gl,gl.FRAGMENT_SHADER,fragment);
    gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error("decal program");
    this.p=p;this.texture=texture;this.buffer=buffer;
    this.location=gl.getAttribLocation(p,"aPosition");this.uv=gl.getAttribLocation(p,"aUV");
    const matrix=gl.getUniformLocation(p,"uMatrix"),sampler=gl.getUniformLocation(p,"uInk");if(!matrix||!sampler)throw new Error("decal uniforms");
    this.matrix=matrix;this.sampler=sampler;
    this.canvas=document.createElement("canvas");this.canvas.width=1024;this.canvas.height=512;
    const x=14+profile.floorMargin,z=7.5+profile.floorMargin,y=.085;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-x,y,-z,0,1,-x,y,z,0,0,x,y,z,1,0,-x,y,-z,0,1,x,y,z,1,0,x,y,-z,1,1]),gl.STATIC_DRAW);
    this.update();
    const club=findClub(profile.clubId);
    if(club){
      const img=new Image();
      img.onload=()=>{if(this.dead||gl.isContextLost())return;this.logo=img;this.update();this.invalidate();};
      img.src=club.logo;
    }
  }
  private update(){
    const ctx=this.canvas.getContext("2d");if(!ctx)return;
    const {width:w,height:h}=this.canvas,p=this.profile,club=findClub(p.clubId);
    const scaleX=w/(28+2*p.floorMargin),scaleZ=h/(15+2*p.floorMargin);
    ctx.clearRect(0,0,w,h);
    // Lettering is authored in game, not replicated from real flooring.
    for(const sign of [-1,1]){
      ctx.save();ctx.translate(w/2+sign*(14+p.floorMargin/2)*scaleX,h/2);ctx.rotate(sign*Math.PI/2);
      ctx.scale(scaleZ/scaleX,scaleX/scaleZ);
      const paint=p.courtPaint??p.primary;
      const r=parseInt(paint.slice(1,3),16),g=parseInt(paint.slice(3,5),16),b=parseInt(paint.slice(5,7),16);
      ctx.fillStyle=r*.2126+g*.7152+b*.0722>165?"#1b2430":"#f2eee3";
      ctx.font="800 "+Math.round(scaleX*.69)+"px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillText((club?.city??p.clubId).toLocaleUpperCase("sk-SK"),0,0,scaleX*11.8);
      ctx.restore();
    }
    if(this.logo){
      const maxWorld=2.76,iw=this.logo.naturalWidth,ih=this.logo.naturalHeight,ratio=Math.min(maxWorld/iw,maxWorld/ih);
      const dw=iw*ratio*scaleX,dh=ih*ratio*scaleZ;
      ctx.drawImage(this.logo,(w-dw)/2,(h-dh)/2,dw,dh);
    }
    const gl=this.gl;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  }
  draw(matrix:Mat4){
    const gl=this.gl;gl.useProgram(this.p);
    gl.uniformMatrix4fv(this.matrix,false,matrix);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.uniform1i(this.sampler,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.enableVertexAttribArray(this.location);gl.enableVertexAttribArray(this.uv);
    gl.vertexAttribPointer(this.location,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(this.uv,2,gl.FLOAT,false,20,12);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES,0,6);gl.depthMask(true);gl.disable(gl.BLEND);
  }
  dispose(){this.dead=true;this.gl.deleteBuffer(this.buffer);this.gl.deleteTexture(this.texture);this.gl.deleteProgram(this.p);}
}
