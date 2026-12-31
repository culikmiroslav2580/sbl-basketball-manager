"use client";

import { useEffect,useId,useRef,useState,type KeyboardEvent,type PointerEvent } from "react";
import { arenaProfile,arenaVenueName } from "../data/arena-profiles";
import { clamp } from "../lib/arena/math";
import { ArenaRenderer,drawFallback,presets,type Camera,type CameraMode } from "../lib/arena/renderer";
import { jerseyColors,replayFrame,type ReplayInput } from "../lib/arena/replay";
import type { MatchEvent } from "../lib/simulation/types";
import "./arena-viewport.css";

type Props={
  clubId:string;
  fixtureId?:string;
  cursor?:number;
  event?:MatchEvent;
  previousEvent?:MatchEvent;
  home?:boolean;
  showPlayers?:boolean;
  playing?:boolean;
  speed?:number;
  ownScore?:number;
  opponentScore?:number;
  ownName?:string;
  opponentName?:string;
  description?:string;
  initialMode?:CameraMode;
};
type State={input:ReplayInput;since:number;playing:boolean;speed:number;homeScore:number;awayScore:number};
type Status="loading"|"3d"|"2d";
const modeLabels:Record<CameraMode,string>={broadcast:"Z tribúny",arena:"Celá hala",tactical:"Zhora",interior:"Interiér"};
function cssColor(rgb:readonly number[]){return "rgb("+rgb.map(n=>Math.round(n*255)).join(",")+")";}

export function ArenaViewport({clubId,fixtureId="preview",cursor=0,event,previousEvent,home=true,showPlayers=false,playing=false,speed=1,ownScore=0,opponentScore=0,ownName,opponentName,description,initialMode="arena"}:Props){
  const profile=arenaProfile(clubId),venue=arenaVenueName(profile);
  const titleId=useId(),helpId=useId();
  const wrapper=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),fallback=useRef<HTMLCanvasElement>(null);
  const camera=useRef<Camera>({...presets[initialMode]});
  const invalidateRef=useRef<()=>void>(()=>{});
  const replay=useRef<State>({input:{fixtureId,cursor,event,previousEvent,home,showPlayers},since:0,playing,speed,homeScore:home?ownScore:opponentScore,awayScore:home?opponentScore:ownScore});
  const [mode,setMode]=useState<CameraMode>(initialMode),[status,setStatus]=useState<Status>("loading");
  const pointers=useRef(new Map<number,{x:number;y:number}>());
  const colors=jerseyColors(profile.primary,home);
  useEffect(()=>{
    const old=replay.current,input={fixtureId,cursor,event,previousEvent,home,showPlayers};
    const changed=old.input.cursor!==cursor||old.input.fixtureId!==fixtureId||old.input.event!==event;
    replay.current={input,since:changed?performance.now():old.since,playing,speed,homeScore:home?ownScore:opponentScore,awayScore:home?opponentScore:ownScore};
    invalidateRef.current();
  },[fixtureId,cursor,event,previousEvent,home,showPlayers,playing,speed,ownScore,opponentScore]);

  useEffect(()=>{
    const view=wrapper.current,glCanvas=canvas.current,twoCanvas=fallback.current;
    if(!view||!glCanvas||!twoCanvas)return;
    const venueProfile=arenaProfile(clubId);
    let renderer:ArenaRenderer|null=null,frame=0,visible=false,disposed=false,initialized=false,lost=false,lastDraw=0;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    const noAnimation=()=>reduced.matches;
    const resize=()=>{
      const rect=view.getBoundingClientRect();
      if(rect.width<1||rect.height<1)return;
      const pixelRatio=Math.min(window.devicePixelRatio||1,1.65,1280/rect.width,900/rect.height);
      const width=Math.max(1,Math.round(rect.width*pixelRatio)),height=Math.max(1,Math.round(rect.height*pixelRatio));
      for(const surface of [glCanvas,twoCanvas]){if(surface.width!==width)surface.width=width;if(surface.height!==height)surface.height=height;}
    };
    const init=()=>{
      initialized=true;
      try{renderer=new ArenaRenderer(glCanvas,clubId,()=>invalidateRef.current());setStatus("3d");}
      catch{renderer=null;setStatus("2d");}
    };
    const draw=(now:number)=>{
      frame=0;if(disposed||!visible||document.hidden)return;
      if(!initialized)init();
      const state=replay.current;
      const duration=700/Math.max(1,state.speed);
      const progress=!state.input.event||!state.playing||noAnimation()?1:clamp((now-state.since)/duration,0,1);
      // Bound animated GPU uploads; immediate interaction/resize still paints on demand.
      if(progress<1&&now-lastDraw<27){frame=window.requestAnimationFrame(draw);return;}
      lastDraw=now;
      try{
        if(renderer&&!lost)renderer.draw(camera.current,state.input,progress,state.homeScore,state.awayScore);
        else drawFallback(twoCanvas,state.input,replayFrame(state.input,progress),venueProfile.courtPaint??venueProfile.primary,venueProfile.wood,venueProfile.primary,venueProfile.lanePaint);
      }catch{
        renderer?.dispose();renderer=null;setStatus("2d");
        drawFallback(twoCanvas,state.input,replayFrame(state.input,progress),venueProfile.courtPaint??venueProfile.primary,venueProfile.wood,venueProfile.primary,venueProfile.lanePaint);
      }
      if(progress<1&&state.playing)frame=window.requestAnimationFrame(draw);
    };
    const invalidate=()=>{if(!disposed&&visible&&!document.hidden&&!frame)frame=window.requestAnimationFrame(draw);};
    invalidateRef.current=invalidate;
    const resizeObserver=new ResizeObserver(()=>{resize();invalidate();});resizeObserver.observe(view);
    const intersection=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(visible){resize();invalidate();}else if(frame){cancelAnimationFrame(frame);frame=0;}
    },{rootMargin:"80px"});intersection.observe(view);
    const onVisibility=()=>{if(document.hidden&&frame){cancelAnimationFrame(frame);frame=0;}else invalidate();};
    const contextLost=(e:Event)=>{e.preventDefault();lost=true;renderer?.dispose();renderer=null;setStatus("2d");invalidate();};
    const contextRestored=()=>{lost=false;initialized=false;invalidate();};
    const zoomWheel=(e:WheelEvent)=>{if(!renderer||lost)return;e.preventDefault();camera.current.zoom=clamp(camera.current.zoom*Math.exp(-e.deltaY*.0012),.65,2.1);invalidate();};
    view.addEventListener("wheel",zoomWheel,{passive:false});
    glCanvas.addEventListener("webglcontextlost",contextLost);glCanvas.addEventListener("webglcontextrestored",contextRestored);
    document.addEventListener("visibilitychange",onVisibility);reduced.addEventListener("change",invalidate);
    resize();
    return()=>{
      disposed=true;if(frame)cancelAnimationFrame(frame);renderer?.dispose();resizeObserver.disconnect();intersection.disconnect();
      view.removeEventListener("wheel",zoomWheel);glCanvas.removeEventListener("webglcontextlost",contextLost);glCanvas.removeEventListener("webglcontextrestored",contextRestored);
      document.removeEventListener("visibilitychange",onVisibility);reduced.removeEventListener("change",invalidate);
      invalidateRef.current=()=>{};
    };
  },[clubId]);

  function selectMode(next:CameraMode){camera.current={...presets[next]};setMode(next);invalidateRef.current();}
  function zoom(factor:number){camera.current.zoom=clamp(camera.current.zoom*factor,.65,2.1);invalidateRef.current();}
  function rotate(dx:number,dy:number){
    camera.current.yaw-=dx*.008;camera.current.pitch=clamp(camera.current.pitch+dy*.006,camera.current.mode==="interior"?.09:.36,camera.current.mode==="interior"?1.15:1.53);
    invalidateRef.current();
  }
  function pointerDown(e:PointerEvent<HTMLDivElement>){
    if(status!=="3d"||(e.pointerType==="mouse"&&e.button!==0))return;
    e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  }
  function pointerMove(e:PointerEvent<HTMLDivElement>){
    const map=pointers.current,old=map.get(e.pointerId);if(!old)return;
    if(map.size===2){
      const other=[...map.entries()].find(([id])=>id!==e.pointerId)?.[1];
      if(other){
        const before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(e.clientX-other.x,e.clientY-other.y);
        if(before>8)zoom(after/before);
      }
    }else if(map.size===1)rotate(e.clientX-old.x,e.clientY-old.y);
    map.set(e.pointerId,{x:e.clientX,y:e.clientY});
  }
  function pointerUp(e:PointerEvent<HTMLDivElement>){pointers.current.delete(e.pointerId);}
  function keyDown(e:KeyboardEvent<HTMLDivElement>){
    if(status!=="3d")return;
    switch(e.key){
      case "ArrowLeft":rotate(-14,0);break;case "ArrowRight":rotate(14,0);break;
      case "ArrowUp":rotate(0,-14);break;case "ArrowDown":rotate(0,14);break;
      case "+":case "=":zoom(1.14);break;case "-":case "_":zoom(1/1.14);break;
      case "Home":case "r":case "R":selectMode(mode);break;default:return;
    }
    e.preventDefault();
  }
  return <section className="arena3d-viewport" aria-labelledby={titleId} data-arena={clubId}>
    <header className="arena3d-header">
      <div className="arena3d-title">
        <p>3D model zápasovej haly</p>
        <h3 id={titleId}>{venue}</h3>
      </div>
      {status==="3d"&&<span className="arena3d-status">INTERAKTÍVNE 3D</span>}
      {status==="2d"&&<span className="arena3d-status">2D NÁHRADA</span>}
    </header>
    <div className="arena3d-view" data-renderer={status} ref={wrapper} tabIndex={status==="3d"?0:undefined} role="group" aria-label={`Model: ${venue}`} aria-describedby={helpId}
      onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp} onKeyDown={keyDown}>
      <canvas ref={canvas} className="arena3d-canvas" hidden={status==="2d"} aria-label={`Trojrozmerná štylizovaná palubovka haly ${venue}`} />
      <canvas ref={fallback} className="arena3d-canvas" hidden={status!=="2d"} aria-label={`Dvojrozmerná palubovka haly ${venue}`} />
      {status==="loading"&&<div className="arena3d-loading">Načítava sa hala…</div>}
      {status!=="loading"&&<div className="arena3d-viewLabel">{mode==="tactical"&&status==="3d"?"Pohľad zhora":mode==="interior"&&status==="3d"?"Pohľad z interiéru":status==="3d"?"Model s odkrytou strechou":"Schéma ihriska"}</div>}
      {showPlayers&&ownName&&opponentName&&<div className="arena3d-score"><span><i style={{background:cssColor(colors.own)}}/>{ownName} <strong data-arena-own-score>{ownScore}</strong></span><span><i style={{background:cssColor(colors.opponent)}}/>{opponentName} <strong data-arena-opponent-score>{opponentScore}</strong></span></div>}
    </div>
    {status==="3d"&&<div className="arena3d-controls">
      <div className="arena3d-modes" aria-label="Pohľad kamery">
        {(["broadcast","arena","interior","tactical"] as const).map(item=><button type="button" className="arena3d-control" key={item} aria-pressed={mode===item} onClick={()=>selectMode(item)}>{modeLabels[item]}</button>)}
      </div>
      <div className="arena3d-zoom" aria-label="Priblíženie kamery">
        <button type="button" className="arena3d-control" aria-label="Oddialiť halu" onClick={()=>zoom(1/1.15)}>−</button>
        <button type="button" className="arena3d-control" aria-label="Priblížiť halu" onClick={()=>zoom(1.15)}>+</button>
        <button type="button" className="arena3d-control" onClick={()=>selectMode(mode)}>Obnoviť</button>
      </div>
    </div>}
    {description&&<p className="arena3d-event" aria-live={playing?"off":"polite"}>{description}</p>}
    <div id={helpId} className="arena3d-help">
      {status==="2d"?"Zariadenie neposkytuje WebGL. Zobrazuje sa funkčná 2D schéma. ":""}
      {status==="3d"?"Ťahom otočíš kameru, kolieskom alebo dvoma prstami priblížiš; môžeš použiť aj šípky, +, − a R. ":""}
      {showPlayers?"Pohyby a pozície postáv sú schematické; body a komentár sú z uloženého zápasu. ":""}
      Štylizovaná herná hala; postavy v hľadisku sú dekorácia, nie evidovaná návštevnosť.
    </div>
  </section>;
}
