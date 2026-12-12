import assert from "node:assert/strict";
import { load } from "./audit-league-season.mjs";
import { readCareer } from "./storage-production-ui.mjs";

const { createBaseCampaign } = load("../src/lib/career-state.ts");
const { purchaseUpgrade } = load("../src/lib/club-development.ts");
const { processGameDay } = load("../src/lib/daily-events.ts");
const { academyRoster, academyReadiness } = load("../src/lib/youth-academy.ts");

function readyFixture() {
  for (let seed=0;seed<200;seed++) {
    const base = createBaseCampaign("levice",`graduate-ui-${seed}`);
    const career = processGameDay(purchaseUpgrade(base,"academy",0),base.calendar.day+1);
    const player = academyRoster(career).find(row=>academyReadiness(row.profile,row.instance,career.calendar.day));
    if (player) return { career, player };
  }
  throw new Error("Missing browser fixture with a ready prospect");
}

export async function checkGraduationUI(browser, base) {
  const { career, player } = readyFixture();
  for (const width of [320,375,430,1440]) {
    const context = await browser.newContext({viewport:{width,height:900}});
    try {
      const page = await context.newPage();
      await page.goto(base);
      await page.evaluate(c=>localStorage.setItem("sbl-manager:campaign:v2",JSON.stringify(c)),career);
      await page.goto(base+"/hra/akademia");
      await page.getByRole("checkbox",{name:/Zatvoril som všetky ostatné karty/}).check();
      await page.getByRole("button",{name:"Migrovať kariéru"}).click();
      const card = page.locator("article").filter({has:page.getByRole("heading",{name:player.profile.fullName,exact:true})});
      await card.getByRole("button",{name:"Profesionálny kontrakt"}).click();
      await card.getByRole("button",{name:"Potvrdiť podpis"}).click();
      await page.getByText("1 / 5 · 3 / 4 talentov").waitFor();
      const stored = (await readCareer(page)).payload;
      assert.equal(stored.contracts[0].instance.id,player.instance.id);
      assert.equal(stored.contracts[0].contractMonths,18);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.getByRole("link",{name:player.profile.fullName,exact:true}).click();
      await page.getByRole("heading",{name:"Vývoj v akadémii"}).waitFor({timeout:8000}).catch(async error=>{console.error(page.url(),(await page.locator("body").innerText()).slice(0,2000));throw error;});
      await page.goto(base+"/hra/supiska");
      await page.getByRole("button",{name:/Moja súpiska/}).click();
      await page.getByText("Klubový odchovanec",{exact:true}).waitFor();
      console.log(`PASS graduation and professional profile UI ${width}px`);
    } finally { await context.close(); }
  }
}
