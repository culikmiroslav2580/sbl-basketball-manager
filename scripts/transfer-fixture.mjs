import assert from "node:assert/strict";
import { load, preparedCareer, preseason } from "./audit-league-season.mjs";

const { initializeCommercial } = load("../src/lib/commercial.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { initializeTransfers, contractActionQuote, transactContract } = load("../src/lib/players/transfers.ts");

export function offerFixture() {
  let career = preseason(initializeTransfers(initializeCommercial(initializeAccounting(preparedCareer("levice", "sbl-transfers-fixture")))));
  const day = () => career.calendar.day;
  const quote = row => contractActionQuote(career, row, day());
  let extension;
  for (let i = 0; i < 145 && !extension; i++) {
    extension = career.contracts.find(row => quote(row).canExtendAt(quote(row).request));
    if (!extension) career = advanceGameTime(career, "day");
  }
  assert.ok(extension);
  career = transactContract(career, extension.instance.id, "extend", quote(extension).request);
  const originals = career.contracts.filter(row => row !== extension && row.playerId !== extension.playerId && quote(row).canList).slice(0, 3);
  assert.equal(originals.length, 3);
  for (const row of originals) career = transactContract(career, row.instance.id, "list");
  for (let i = 0; i < 35; i++) {
    career = advanceGameTime(career, "day");
    const candidate = career.contracts.find(row => quote(row).canAccept);
    if (candidate) return { career, candidate, offer: quote(candidate).offer,
      extended: career.contracts.find(row => row.playerId === extension.playerId) };
  }
  throw new Error("Deterministic fixture must generate an acceptable offer");
}
