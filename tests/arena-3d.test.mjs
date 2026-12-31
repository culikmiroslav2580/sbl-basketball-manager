import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const { clubs }=load("../src/data/clubs.ts");
const { arenaProfiles,arenaProfile }=load("../src/data/arena-profiles.ts");
const { buildArena,homeArenaClub,COURT }=load("../src/lib/arena/scene.ts");
const { cameraView,presets,projectedCourtCorners,visibleWalls,scoreboardFacePoint }=load("../src/lib/arena/renderer.ts");
const { replayFrame,attackingEnd,jerseyColors }=load("../src/lib/arena/replay.ts");
const { actorMesh }=load("../src/lib/arena/actors.ts");
const { seedHash,project,perspective,lookAt,multiply }=load("../src/lib/arena/math.ts");
const geometry=(scene)=>[scene.base,scene.roof,...Object.values(scene.stands),...Object.values(scene.walls)];
test("all eleven league clubs have unique arena profiles and verified source links",()=>{
  assert.equal(arenaProfiles.length,11);assert.deepEqual(new Set(arenaProfiles.map(p=>p.clubId)),new Set(clubs.map(c=>c.id)));
  for(const p of arenaProfiles){assert.match(p.source,/^https:\/\//);assert.match(p.visualSource,/^https:\/\//);assert.ok(p.note.length>15);assert.ok(p.sideRows.every(n=>n>=0)&&p.sideRows.some(n=>n>0));assert.ok(p.wallHeight>6);}
  assert.equal(new Set(arenaProfiles.map(p=>JSON.stringify([p.sideRows,p.endRows,p.roof,p.windows,p.board]))).size,11);
});
test("match venue is always the home club, including away and playoff replays",()=>{
  for(const own of clubs)for(const opponent of clubs){assert.equal(homeArenaClub(own.id,opponent.id,true),own.id);assert.equal(homeArenaClub(own.id,opponent.id,false),opponent.id);}
});
test("arena meshes are deterministic, finite, have complete vertices and remain within a geometry budget",()=>{
  const counts=[];
  for(const p of arenaProfiles){
    const scene=buildArena(p.clubId);
    let total=0;
    for(const mesh of geometry(scene)){
      const buffer=mesh.data();
      assert.equal(buffer.length,mesh.vertexCount*9);assert.equal(mesh.vertexCount%3,0);
      assert.ok(buffer.every(Number.isFinite),p.clubId+" contains invalid geometry");
      for(let i=3;i<buffer.length;i+=9){const n=Math.hypot(buffer[i],buffer[i+1],buffer[i+2]);assert.ok(n>.9&&n<1.1,p.clubId+" invalid normal "+n);}
      total+=mesh.vertexCount;
    }
    assert.ok(total>15000&&total<380000,`${p.clubId} mesh budget: ${total}`);
    counts.push(total);
    const second=buildArena(p.clubId);assert.deepEqual(scene.base.data(),second.base.data());assert.equal(scene.radius,second.radius);
  }
  assert.equal(new Set(counts).size,11);assert.ok(counts[6]>counts[5],"larger venue should have more geometry");
});
test("default cameras fit the regulation court at desktop and mobile aspect ratios",()=>{
  const scene=buildArena("slovan");
  for(const aspect of [2.4,1.8,1.5,1.2,1.0,.8])for(const [mode,camera] of Object.entries(presets).filter(([mode])=>mode!=="interior")){
    const view=cameraView(camera,scene,aspect);
    assert.ok(view.matrix.every(Number.isFinite));
    for(const corner of projectedCourtCorners(view.matrix)){assert.ok(corner.every(Number.isFinite));assert.ok(Math.abs(corner[0])<1.01&&Math.abs(corner[1])<1.01,`${mode}, aspect ${aspect}: ${corner}`);}
    assert.ok(visibleWalls(view.eye,camera).length<=2);
  }
});
test("whole-hall camera fits perimeter and visible roof after orbit, including asymmetric halls",()=>{
  for(const profile of arenaProfiles){
    const scene=buildArena(profile.clubId),b=scene.bounds;
    for(const aspect of [2.4,1.6,1.0,.8])for(const yaw of [-2.7,-.9,.68,2.4]){
      const camera={...presets.arena,yaw},view=cameraView(camera,scene,aspect);
      const points=[];
      for(const x of [-b.west-.65,b.east+.65])for(const z of [-b.north-.65,b.south+.65])points.push([x,-.95,z]);
      const roof=profile.wallHeight+(profile.roof==="arch"?2:.15);
      for(const side of visibleWalls(view.eye,camera)){
        if(side==="north"||side==="south")for(const x of [-b.west,b.east])points.push([x,roof,side==="north"?-b.north:b.south]);
        else for(const z of [-b.north,b.south])points.push([side==="west"?-b.west:b.east,roof,z]);
      }
      for(const p of points){const [x,y]=project(view.matrix,p);assert.ok(Math.abs(x)<.97&&Math.abs(y)<.97,`${profile.clubId} at ${aspect}: ${x},${y}`);}
    }
  }
});
test("interior camera stays inside every venue and enables all four walls and a separate ceiling",()=>{
  for(const profile of arenaProfiles){
    const scene=buildArena(profile.clubId),b=scene.bounds;
    assert.ok(scene.roof.vertexCount>300);
    for(const yaw of [-3,-1.6,-.3,1.1,2.8])for(const zoom of [.65,1,2.1]){
      const camera={...presets.interior,yaw,zoom},view=cameraView(camera,scene,1.2);
      const [x,y,z]=view.eye;
      assert.ok(x>-b.west&&x<b.east&&z>-b.north&&z<b.south&&y>1&&y<profile.wallHeight);
      assert.equal(visibleWalls(view.eye,camera).length,4);assert.ok(view.matrix.every(Number.isFinite));
    }
  }
});
test("world-space scoreboard digits read left-to-right from each viewing face",()=>{
  for(const axis of ["x","z"])for(const sign of [-1,1]){
    const center=[0,3,0],eye=axis==="x"?[10*sign,3,0]:[0,3,10*sign];
    const m=multiply(perspective(Math.PI/3,1.5,.3,100),lookAt(eye,center));
    const left=project(m,scoreboardFacePoint(center,axis,sign,.3,-1,0));
    const right=project(m,scoreboardFacePoint(center,axis,sign,.3,1,0));
    assert.ok(left[0]<right[0],`${axis} face ${sign} is mirrored`);
  }
});
const outcomes={turnover:[0],freeThrows:[0,1,2],two:[2],three:[3],putback:[2],miss:[0],decider:[1],freeThrows3:[0,1,2,3],andOneTwo:[2,3],andOneThree:[3,4],bonusThrows:[0,1,2]};
test("every supported event and home/away side has finite bounded deterministic animations; no input is mutated",()=>{
  for(const [kind,points] of Object.entries(outcomes))for(const value of points)for(const home of [true,false])for(const side of ["own","opponent"])for(const period of [0,2,4]){
    const event=Object.freeze({kind,points:value,period,elapsedSeconds:15,side,ownScore:18,opponentScore:21});
    const input=Object.freeze({fixtureId:"arena-test",cursor:42,event,home,showPlayers:true});
    const original=JSON.stringify(input);const target=attackingEnd(side,home,period);
    for(const progress of [0,.15,.3,.5,.72,.87,1]){
      const f=replayFrame(input,progress);
      assert.deepEqual(f,replayFrame(input,progress));
      assert.equal(f.players.length,10);assert.equal(f.players.filter(p=>p.side==="own").length,5);
      assert.equal(f.players.filter(p=>p.actor).length,1);assert.equal(f.players.find(p=>p.actor).side,side);
      assert.equal(f.target,target);assert.equal(f.made,value>0);
      for(const p of f.players){assert.ok(p.position.every(Number.isFinite));assert.ok(Math.abs(p.position[0])<=14&&Math.abs(p.position[2])<=7.5);}
      assert.ok(f.ball.every(Number.isFinite));assert.ok(Math.abs(f.ball[0])<=14&&Math.abs(f.ball[2])<=7.5&&f.ball[1]>=0&&f.ball[1]<8);
      assert.equal(JSON.stringify(input),original);
    }
    const f=replayFrame(input,kind==="freeThrows"||kind==="freeThrows3"||kind==="bonusThrows"||kind==="decider"?.75:.72);
    if(value>0){assert.ok(Math.abs(f.ball[0]-target*COURT.rimX)<.01);assert.ok(Math.abs(f.ball[1]-COURT.rimHeight)<.01);}
  }
});
test("consecutive possession transitions begin at the preceding schematic pose without changing the saved events",()=>{
  const previousEvent=Object.freeze({kind:"three",points:3,period:1,elapsedSeconds:590,side:"own",ownScore:20,opponentScore:18});
  const event=Object.freeze({kind:"turnover",points:0,period:2,elapsedSeconds:10,side:"opponent",ownScore:20,opponentScore:18});
  const input={fixtureId:"transition",cursor:42,home:true,showPlayers:true,event,previousEvent};
  const last=replayFrame({...input,cursor:41,event:previousEvent,previousEvent:undefined},1),next=replayFrame(input,0);
  assert.deepEqual(next.players.map(p=>p.position),last.players.map(p=>p.position));assert.deepEqual(next.ball,last.ball);
  assert.deepEqual(replayFrame(input,1),replayFrame({...input,previousEvent:undefined},1));
});
test("no invented possessions for old reports or arena previews; five visible avatars per team only when requested",()=>{
  const input={fixtureId:"old",cursor:0,home:true,showPlayers:false};
  assert.deepEqual(replayFrame(input,1).players,[]);assert.equal(replayFrame(input,1).ball,null);
  const initial=replayFrame({...input,showPlayers:true},0);assert.equal(initial.players.length,10);
  const mesh=actorMesh(initial,jerseyColors(arenaProfile("handlova").primary,true));
  assert.ok(mesh.vertexCount>10000&&mesh.vertexCount<40000);assert.ok(mesh.data().every(Number.isFinite));
});
test("team kit assignments preserve home colours and switch ends after halftime",()=>{
  for(const profile of arenaProfiles){
    const home=jerseyColors(profile.primary,true),away=jerseyColors(profile.primary,false);
    assert.deepEqual(home.own,away.opponent);assert.deepEqual(home.opponent,away.own);assert.notDeepEqual(home.own,home.opponent);
  }
  assert.equal(attackingEnd("own",true,0),1);assert.equal(attackingEnd("own",true,2),-1);
  assert.equal(attackingEnd("own",false,0),-1);assert.equal(attackingEnd("opponent",false,4),-1);
  assert.equal(seedHash("arena"),seedHash("arena"));assert.notEqual(seedHash("arena"),seedHash("other"));
});
