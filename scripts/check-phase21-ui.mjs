import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE ?? "/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({headless:true});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://localhost:3100/kampan");
 await page.locator('[data-club-marker="inter"]').click();
 await page.getByRole("button",{name:"PREVZIAŤ KLUB",exact:true}).click();
 await page.waitForURL("**/hra");
 await page.goto("http://localhost:3100/hra/supiska");
 await page.getByRole("heading",{name:"Súpiska a hráčsky trh",exact:true}).waitFor();
 const read = () => page.locator("[data-market-player]").evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.marketPlayer,text:n.innerText})));
 const original=await read();
 const all=[...original];
 const next=page.getByRole("navigation",{name:"Stránkovanie trhu"}).getByRole("button",{name:"Ďalšia",exact:true});
 while(await next.isEnabled()) { await next.click(); all.push(...await read()); }
 assert.equal(all.length,146); assert.equal(new Set(all.map(p=>p.id)).size,146);
 assert.equal(all.filter(p=>p.text.includes("Kapitán v hre")).length,11);
 assert.equal(all.filter(p=>p.text.includes("PREDBEŽNÉ HERNÉ ODHADY")).length,143);
 await page.reload();
 await page.getByRole("heading",{name:"Súpiska a hráčsky trh",exact:true}).waitFor();
 assert.deepEqual(await read(),original);
 await page.getByLabel("Klub",{exact:true}).selectOption("inter");
 assert.equal((await read()).length,14);
 await page.getByLabel("Meno hráča",{exact:true}).fill("Erik");
 assert.equal((await read()).length,1);
 await page.locator("[data-market-player]").getByRole("link",{name:"Profil a zdroje →",exact:true}).click();
 await page.waitForURL("**/hra/hraci/*");
 await page.getByRole("heading",{level:1,name:"Erik Ličko",exact:true}).waitFor();
 assert.equal(await page.getByRole("meter").count(),14);
 assert.equal(await page.getByText("Dátum narodenia",{exact:true}).count(),0);
 await page.getByText(/Kapitán v hre: mzda × 1,30/).waitFor();
 const key="sbl-manager:campaign:v2";
 const before=await page.evaluate(key=>localStorage.getItem(key),key);
 for(const width of [375,768,1440]) {
   await page.setViewportSize({width,height:1000});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await mkdir("/tmp/sbl-phase21-qa",{recursive:true});
   await page.screenshot({path:`/tmp/sbl-phase21-qa/profile-${width}.png`,fullPage:true});
 }
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),before);
 assert.deepEqual(errors,[]);
 console.log("PASS 146 market identities, 11 captains, stable reload prices/ratings, club/search filters, provisional profiles, 14 attributes and 375/768/1440px layouts.");
} finally { await browser.close(); }
