import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {pathToFileURL} from "node:url";
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser=await chromium.launch({headless:true});const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://localhost:3100/kampan");await page.locator('[data-club-marker="levice"]').click();await page.getByRole("button",{name:"PREVZIAŤ KLUB",exact:true}).click();await page.waitForURL("**/hra");
 const key="sbl-manager:campaign:v2",before=await page.evaluate(key=>localStorage.getItem(key),key);
 await page.locator('main a[href="/hra/tabulka"]').click();await page.getByRole("heading",{name:"Ligová tabuľka",exact:true}).waitFor();
 assert.equal(await page.locator("tbody tr").count(),11);assert.equal(await page.locator('tr[aria-current="true"]').count(),1);
 assert.equal(await page.locator('[data-standings-club="levice"]').getAttribute("aria-current"),"true");
 assert.equal(await page.locator('a[href="/hra/tabulka"][aria-current="page"]').count(),2);
 const rows=await page.locator("tbody").textContent();await page.reload();await page.getByRole("heading",{name:"Ligová tabuľka",exact:true}).waitFor();assert.equal(await page.locator("tbody").textContent(),rows);
 await page.getByText(/Tvoje prípravné zápasy toto poradie nemenia/).waitFor();
 await mkdir("/tmp/sbl-standings-qa",{recursive:true});
 for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width}`);await page.screenshot({path:`/tmp/sbl-standings-qa/table-${width}.png`,fullPage:true});}
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),before);assert.deepEqual(errors,[]);
 console.log("PASS 11 clubs, selected-club highlight, active navigation, deterministic reload, 320/375/768/1440px and unchanged career.");
}finally{await browser.close();}
