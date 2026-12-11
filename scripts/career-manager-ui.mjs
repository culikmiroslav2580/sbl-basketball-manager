import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function checkCareerManagerUI(browser, base, original) {
  for (const width of [320, 375, 430]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      await page.goto(base + "/kariery");
      const input = page.locator('input[type="file"]');
      const upload = (buffer = Buffer.from(original)) => input.setInputFiles({ name: "season.sblsave", mimeType: "application/json", buffer });
      await input.waitFor({ state: "attached" });
      await upload();
      const dialog = page.getByRole("dialog");
      await dialog.getByText("Ukončená sezóna").waitFor();
      await dialog.getByRole("button", { name: "Importovať kariéru" }).click();
      const card = page.getByRole("article").first();
      await card.getByText("Ukončená sezóna").waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await card.getByRole("button", { name: "Premenovať" }).click();
      await dialog.getByLabel("Názov kariéry").fill("Moja sezóna");
      await dialog.getByRole("button", { name: "Premenovať kariéru" }).click();
      await page.getByRole("heading", { name: "Moja sezóna" }).waitFor();
      const [download] = await Promise.all([page.waitForEvent("download"), card.getByRole("button", { name: "Exportovať", exact: true }).click()]);
      assert.match(download.suggestedFilename(), /\.sblsave$/);
      assert.equal(JSON.parse(JSON.parse(await readFile(await download.path(), "utf8")).payload).name, "Moja sezóna");

      await upload();
      await dialog.getByRole("button", { name: "Importovať ako kópiu" }).click();
      await page.getByRole("article").nth(1).waitFor();
      await upload(Buffer.from("{bad"));
      await page.getByRole("alert").filter({ hasText: /poškodené/ }).waitFor();
      const same = page.getByRole("article", { name: "Moja sezóna", exact: true });
      await same.getByRole("button", { name: "Zálohy", exact: true }).click();
      await same.getByRole("button", { name: "Vytvoriť zálohu" }).click();
      await same.getByRole("button", { name: "Obnoviť", exact: true }).click();
      await dialog.getByRole("button", { name: "Obnoviť zálohu" }).click();
      await dialog.waitFor({ state: "hidden" });
      await same.getByRole("button", { name: "Vymazať", exact: true }).click();
      await dialog.getByRole("button", { name: "Exportovať pred vymazaním" }).waitFor();
      await dialog.getByRole("button", { name: "Zrušiť" }).click();
      await same.waitFor();
      await same.getByRole("button", { name: "Vymazať", exact: true }).click();
      await dialog.getByRole("button", { name: "Potvrdiť vymazanie" }).click();
      await same.waitFor({ state: "detached" });
      await page.getByRole("button", { name: "Pokračovať", exact: true }).click();
      await page.waitForURL(/\/hra$/);
      console.log(`PASS manager ${width}px: isolated import, validation, rename, export, backup, delete and switch`);
    } finally { await context.close(); }
  }
}
