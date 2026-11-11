import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE ?? "/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ headless: true });
const base = "http://localhost:3100";
const key = "sbl-manager:campaign:v2";
const errors = [];
await mkdir("/tmp/sbl-working-roster-qa", {recursive:true});
try {
  const page = await browser.newPage({viewport:{width:1440,height:1000}});
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`${base}/kampan`);
  await page.locator('[data-club-marker="nitra"]').click();
  await page.getByRole("button",{name:"PREVZIAŤ KLUB",exact:true}).click();
  await page.waitForURL("**/hra");
  await page.goto(`${base}/hra/supiska`);
  await page.getByRole("link",{name:"Pracovný zoznam hráčov (146) →"}).click();
  await page.getByRole("heading",{name:"Pracovná hráčska databáza",exact:true}).waitFor();
  const saved = await page.evaluate(key => localStorage.getItem(key),key);
  assert.match(await page.getByRole("status").innerText(),/146/);
  assert.equal(await page.locator("article").count(),20);
  await page.getByRole("button",{name:"Ďalšia →",exact:true}).click();
  assert.match(await page.getByRole("status").innerText(),/Strana 2/);
  await page.getByLabel("Klub podľa podkladu").selectOption("svit");
  assert.equal(await page.locator("article").count(),13);
  await page.getByLabel("Klub podľa podkladu").selectOption("");
  await page.getByLabel("Prepojenie profilu").selectOption("linked");
  assert.equal(await page.locator("article").count(),6);
  await page.getByLabel("Hľadať meno").fill("kovacik");
  assert.equal(await page.locator("article").count(),1);
  assert.match(await page.locator("article a").getAttribute("href"),/peter-kovacik/);
  await page.getByLabel("Hľadať meno").fill("");
  await page.getByLabel("Prepojenie profilu").selectOption("unlinked");
  assert.match(await page.getByRole("status").innerText(),/140/);
  assert.equal(await page.locator("article a").count(),20);
  for (const width of [375,768,1440]) {
    await page.setViewportSize({width,height:1000});
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert.ok(fits,`overflow at ${width}`);
    await page.screenshot({path:`/tmp/sbl-working-roster-qa/review-${width}.png`,fullPage:true});
  }
  assert.equal(await page.evaluate(key => localStorage.getItem(key),key),saved);
  await page.getByRole("link",{name:"← Súpiska a hráčsky trh",exact:true}).click();
  assert.equal(await page.locator("[data-market-player]").count(),20);
  assert.deepEqual(errors,[]);
  console.log("Working roster QA passed: filters, links, pagination, responsive widths and unchanged localStorage/market.");
} finally { await browser.close(); }
