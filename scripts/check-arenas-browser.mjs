/** Optional visual/integration smoke test against an already-running development or
 * production server. No Playwright dependency is added to the game bundle.
 * SBL_PLAYWRIGHT_MODULE can be an absolute path to a local Playwright installation.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
const playwright=await import(process.env.SBL_PLAYWRIGHT_MODULE??"playwright");
const chromium=playwright.chromium??playwright.default?.chromium;
const base=process.env.SBL_ARENA_URL??"http://127.0.0.1:3000";
const out=process.env.SBL_ARENA_SCREENSHOTS;
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,headless:true,
  args:["--no-sandbox","--disable-dev-shm-usage","--no-proxy-server","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"],
});
const ids=["levice","prievidza","komarno","spisski-rytieri","svit","handlova","slovan","lucenec","nitra","kosice","inter"];
const page=await browser.newPage({viewport:{width:1440,height:1000}});
page.setDefaultTimeout(45000);
const errors=[];page.on("pageerror",error=>errors.push(error.message));
const view=page.locator("[data-renderer]").first();
const ready=async()=>{
  await view.scrollIntoViewIfNeeded();
  await page.locator('[data-renderer="3d"]').first().waitFor();
  await page.waitForTimeout(120);
  assert.ok(await view.evaluate(el=>{
    const rect=el.getBoundingClientRect(),canvas=el.querySelector("canvas:not([hidden])");
    const style=getComputedStyle(el);
    return rect.width>200&&rect.height>=260&&rect.height<=541&&style.position==="relative"&&canvas?.width>100&&canvas?.height>100;
  }),"canvas must have bounded, applied responsive styles");
};
const screenshot=async name=>{if(out)await view.screenshot({path:resolve(out,name+".png")});};
const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
const go=async path=>{await page.goto(base+path,{waitUntil:"domcontentloaded"});};
try{
  await go("/kampan");
  await page.locator("input[name=club][value=handlova]").check();
  await page.getByRole("button",{name:"PREVZIAŤ KLUB"}).click();
  await page.waitForURL("**/hra");
  await page.locator('[data-action="advance"]').waitFor();
  if(process.env.SBL_ARENA_SKIP_GALLERY!=="1"){
  await go("/hra/haly");await page.locator("[data-arena=handlova]").waitFor();await ready();
  await screenshot("handlova-isometric");
  await page.getByRole("button",{name:"Z tribúny"}).click();await screenshot("handlova-broadcast");
  await page.getByRole("button",{name:"Interiér",exact:true}).click();await screenshot("handlova-interior");
  await page.getByRole("button",{name:"Zhora",exact:true}).click();
  await screenshot("handlova-tactical");
  const original=await view.screenshot();
  await page.getByRole("button",{name:"Priblížiť halu"}).click();await page.waitForTimeout(100);
  const zoomed=await view.screenshot();assert.notDeepEqual(zoomed,original,"zoom must change projection");
  await view.focus();await page.keyboard.press("ArrowLeft");await page.waitForTimeout(100);
  assert.notDeepEqual(await view.screenshot(),zoomed,"keyboard must rotate camera");await page.keyboard.press("r");
  // Switch all eleven actual arena IDs through the compact selector (no images or mocks).
  await page.setViewportSize({width:390,height:844});
  const picker=page.getByLabel("Vyber halu podľa klubu");
  for(const id of ids){
    await picker.selectOption(id);await page.locator(`[data-arena="${id}"]`).waitFor();
    await ready();await noOverflow();console.log("WebGL mobile:",id);
    if(id==="prievidza"||id==="slovan")await screenshot(id+"-mobile");
  }
  await page.setViewportSize({width:320,height:740});await ready();await noOverflow();await screenshot("inter-320");
  await page.setViewportSize({width:1440,height:1000});
  await go("/hra");
  }
  console.log("Created and loaded local career");
  await page.locator('[data-action="advance"] button').click();console.log("Advanced game day");
  await page.locator('[data-action="match"] a').click();
  await page.waitForURL("**/hra/zapasy");console.log("Match center loaded");
  await page.getByRole("button",{name:"POZRIEŤ 3D HALU"}).click();await ready();
  const venue=await page.locator("[data-arena]").first().getAttribute("data-arena");console.log("Upcoming venue:",venue);
  await page.getByRole("button",{name:"ZAVRIEŤ 3D MODEL"}).click();
  await page.getByRole("button",{name:"SLEDOVAŤ ZÁPAS"}).click();
  await page.getByRole("button",{name:"POZASTAVIŤ"}).click();console.log("Saved replay paused");
  await ready();
  assert.equal(await page.locator("[data-arena]").getAttribute("data-arena"),venue,"replay home venue must match upcoming venue");
  await page.getByRole("button",{name:/Koniec:/}).first().click();
  const cursor=page.getByLabel("Priebeh zápasu",{exact:true});
  const previous=Number(await cursor.inputValue());
  const score=page.locator("[data-match-score]");
  await page.getByRole("button",{name:"Nasledujúca udalosť"}).click();
  assert.equal(Number(await cursor.inputValue()),previous+1);
  assert.ok(await score.isVisible());assert.ok(await page.locator(".arena3d-event").innerText());
  const [own,opponent]=(await score.innerText()).split(":").map(n=>Number(n.trim()));
  assert.equal(Number(await page.locator("[data-arena-own-score]").innerText()),own);
  assert.equal(Number(await page.locator("[data-arena-opponent-score]").innerText()),opponent);
  await screenshot("match-replay");
  await page.setViewportSize({width:390,height:844});await ready();await noOverflow();await screenshot("match-replay-mobile");
  await page.getByRole("button",{name:"SKRYŤ 3D HALU"}).click();assert.equal(await page.locator("[data-arena]").count(),0);
  await page.getByRole("button",{name:"ZOBRAZIŤ 3D HALU"}).click();await ready();
  await page.getByRole("button",{name:"ZOBRAZIŤ VÝSLEDOK"}).click();
  await page.getByRole("heading",{name:"Tímové štatistiky"}).waitFor();
  await page.reload();await page.getByRole("heading",{name:"Tímové štatistiky"}).waitFor();await noOverflow();
  await ready();
  const lossSupported=await view.evaluate(el=>{
    const gl=el.querySelector("canvas:not([hidden])")?.getContext("webgl"),extension=gl?.getExtension("WEBGL_lose_context");
    if(!extension)return false;
    window.__sblArenaLoss=extension;extension.loseContext();return true;
  });
  if(lossSupported){
    await page.locator('[data-renderer="2d"]').first().waitFor();
    await page.evaluate(()=>window.__sblArenaLoss.restoreContext());
    await ready();console.log("PASS context loss and restoration");
  }
  // Force missing WebGL on a reload; the persisted match and 2D replay must work.
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return /webgl/i.test(kind)?null:original.call(this,kind,...args);
    };
  });
  await page.reload();await page.locator("[data-arena]").first().scrollIntoViewIfNeeded();
  await page.locator('[data-renderer="2d"]').first().waitFor();await screenshot("match-fallback");
  assert.ok(await page.getByText("Zariadenie neposkytuje WebGL.",{exact:false}).isVisible());
  assert.deepEqual(errors,[]);
  console.log("PASS: "+(process.env.SBL_ARENA_SKIP_GALLERY==="1"?"match-only check; ":"11 venues, four cameras, zoom/keyboard, 320/390 px; ")+"actual saved game, replay navigation, remount/reload and 2D fallback.");
}catch(error){
  console.error("At",page.url());console.error((await page.locator("body").innerText().catch(()=>"")).slice(0,3500));throw error;
}finally{await browser.close();}
