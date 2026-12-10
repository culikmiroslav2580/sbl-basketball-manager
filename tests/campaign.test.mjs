import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

// Compile pure TS modules in memory; no extra test dependency or emitted files.
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
};
const { clubs, venueLabel } = load("../src/data/clubs.ts");
const { INITIAL_BUDGET_EUR } = load("../src/data/game-config.ts");
const { createBaseCampaign: createCampaign, legacyCampaign, parseCampaign, CAMPAIGN_STORAGE_KEY, LEGACY_STORAGE_KEY } = load("../src/lib/career-state.ts");
const { projectCity, slovakiaPath, MAP_WIDTH, MAP_HEIGHT } = load("../src/lib/slovakia-map.ts");

test("eleven unique clubs, two individually identified Bratislava clubs, city-qualified venues", () => {
  assert.equal(clubs.length, 11);
  assert.equal(new Set(clubs.map((club) => club.id)).size, 11);
  assert.deepEqual(clubs.filter((club) => club.city === "Bratislava").map((club) => club.id).sort(), ["inter", "slovan"]);
  for (const club of clubs) {
    assert.ok(club.venue.name && club.venue.source);
    assert.ok(venueLabel(club).endsWith(club.city));
    assert.equal("budget" in club, false);
  }
});

test("every new campaign has exactly the configurable budget, including legacy club IDs", () => {
  assert.equal(INITIAL_BUDGET_EUR, 750000);
  for (const club of clubs) {
    const career = createCampaign(club.id);
    assert.equal(career.budgetEur, 750000);
    assert.equal(career.mode, "campaign");
    assert.equal(career.season, "2026/27");
    assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
  }
  assert.throws(() => createCampaign("unknown"));
});

test("legacy career adapter preserves every original demo balance", () => {
  const balances = { levice: 850000, prievidza: 650000, inter: 700000, "spisski-rytieri": 600000, handlova: 480000, komarno: 520000 };
  for (const [id, balance] of Object.entries(balances)) {
    assert.equal(legacyCampaign(id).budgetEur, balance);
    assert.equal(createCampaign(id).budgetEur, 750000);
  }
  assert.equal(legacyCampaign("unknown"), null);
});

test("campaign parser rejects corrupt, unsupported and future online records", () => {
  const valid = createCampaign("levice");
  for (const data of [null, "", "{", "null", JSON.stringify({ ...valid, mode: "online" }), JSON.stringify({ ...valid, version: 99 }), JSON.stringify({ ...valid, clubId: "unknown" }), JSON.stringify({ ...valid, budgetEur: -1 }), JSON.stringify({ ...valid, budgetEur: "750000" })]) {
    assert.equal(parseCampaign(data), null);
  }
  assert.notEqual(CAMPAIGN_STORAGE_KEY, LEGACY_STORAGE_KEY);
  assert.match(CAMPAIGN_STORAGE_KEY, /campaign/);
});

test("projection uses a finite local boundary and all city points fit the canvas", () => {
  assert.ok(slovakiaPath.startsWith("M"));
  assert.ok(!slovakiaPath.includes("NaN"));
  for (const club of clubs) {
    const [x, y] = projectCity(club.coordinates.longitude, club.coordinates.latitude);
    assert.ok(x > 0 && x < MAP_WIDTH && y > 0 && y < MAP_HEIGHT, club.id);
  }
  const bratislava = clubs.find((club) => club.id === "inter");
  const kosice = clubs.find((club) => club.id === "kosice");
  assert.ok(projectCity(bratislava.coordinates.longitude, bratislava.coordinates.latitude)[0] < projectCity(kosice.coordinates.longitude, kosice.coordinates.latitude)[0]);
});

const { layoutMarkers } = load("../src/lib/map-markers.ts");
test("compact marker targets stay separate and bounded at mobile and narrow desktop widths", () => {
  for (const width of [278, 348, 430, 512, 599]) {
    const markers = layoutMarkers(width);
    const points = markers.map((marker) => ({ x: marker.mapX / MAP_WIDTH * width + marker.offsetX, y: marker.mapY / MAP_HEIGHT * (width * MAP_HEIGHT / MAP_WIDTH) + marker.offsetY }));
    for (let i = 0; i < points.length; i++) {
      assert.ok(points[i].x >= 16 && points[i].x <= width - 16);
      for (let j = i + 1; j < points.length; j++) {
        assert.ok(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) >= 49.99, `${width}px: ${clubs[i].id} and ${clubs[j].id}`);
      }
    }
  }
});

test("all eleven supplied PNG crests exist, are square and have stable unique mappings", () => {
  assert.equal(new Set(clubs.map((club) => club.logo)).size, 11);
  for (const club of clubs) {
    assert.match(club.logo, /^\/clubs\/[a-z-]+\.png$/);
    const png = readFileSync(new URL(`../public${club.logo}`, import.meta.url));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), club.id);
  }
  assert.equal(clubs.find((club) => club.id === "inter").logo, "/clubs/inter-basket-bratislava.png");
  assert.equal(clubs.find((club) => club.id === "inter").name, "Inter Basket Bratislava");
});
