import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../scripts/audit-league-season.mjs";
const { createBaseCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { careerSeason } = load("../src/lib/competition/season-identity.ts");
const { createCalendar, GAME_START_DAY, MAX_GAME_DAY } = load("../src/lib/game-calendar.ts");
const { makeSeasonArchive } = load("../src/lib/storage/season-archive.ts");
const { encodeTransfer, decodeTransfer, makeSnapshot, checksum } = load("../src/lib/storage/career-transfer.ts");

test("a season descriptor gives legacy and future saves stable identities without changing a fixture", () => {
  const legacy = createBaseCampaign("levice","archive-identity","2026-09-24T00:00:00.000Z");
  assert.deepEqual(careerSeason(legacy), {
    ordinal:1, startYear:2026, endYear:2027, startDay:GAME_START_DAY, seasonId:"2026/27",
    endDay:null, status:"active", competition:{league:1,postseason:1}, economy:1,
  });
  const startDay = GAME_START_DAY + 365;
  const future = { ...legacy, season:"2027/28", calendar:createCalendar(0,90,startDay),
    seasonOpening:{ordinal:2,startYear:2027,endYear:2028,startDay} };
  assert.deepEqual(parseCampaign(JSON.stringify(future)),future);
  assert.equal(careerSeason(future).ordinal,2);
  assert.equal(future.calendar.matchDays.length,legacy.calendar.matchDays.length);
  assert.throws(() => createCalendar(0,90,NaN));
  assert.throws(() => createCalendar(0,90,MAX_GAME_DAY));
  assert.equal(parseCampaign(JSON.stringify({ ...future, seasonOpening:{ ...future.seasonOpening, startDay:startDay+30 } })),null);
});

test("incomplete seasons cannot be archived and format 1 remains byte compatible", async () => {
  const career=createBaseCampaign("levice","archive-incomplete","2026-09-24T00:00:00.000Z");
  await assert.rejects(makeSeasonArchive(career),{code:"invalid-data"});
  const snapshot=makeSnapshot(career);
  const old=JSON.stringify({format:"sbl-manager-career",version:1,algorithm:"SHA-256",
    checksum:await checksum(snapshot.payload),payload:snapshot.payload});
  assert.equal(await encodeTransfer(snapshot),old);
  assert.deepEqual(await decodeTransfer(old),{...snapshot,archives:[]});
});
