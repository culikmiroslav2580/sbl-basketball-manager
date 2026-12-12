import test from "node:test";
import assert from "node:assert/strict";
import { load } from "../scripts/audit-league-season.mjs";
const { createBaseCampaign, parseCampaign } = load(
  "../src/lib/career-state.ts",
);
const { purchaseUpgrade } = load("../src/lib/club-development.ts");
const { academyRoster, academyReadiness } = load("../src/lib/youth-academy.ts");
const { graduatePlayer, graduationQuote, academyReturn } = load(
  "../src/lib/academy-graduation.ts",
);
const { processGameDay } = load("../src/lib/daily-events.ts");
const { careerCatalog, resolveContractPlayer } = load(
  "../src/lib/players/generation.ts",
);
const { signPlayer, repairMatchday } = load(
  "../src/lib/players/campaign-actions.ts",
);
const { initializeAccounting, payClub, monthDay } = load(
  "../src/lib/payroll.ts",
);
const {
  initializeTransfers,
  contractActionQuote,
  runTransferDay,
  transactContract,
  currentOffer,
} = load("../src/lib/players/transfers.ts");
const { validateMatchday, gameForeignStatus } = load(
  "../src/lib/players/roster.ts",
);
const { copyCareer } = load("../src/lib/storage/career-copy.ts");
const { GRADUATION } = load("../src/data/youth-academy.ts");

function fixture() {
  for (let i = 0; i < 200; i++) {
    const draft = createBaseCampaign("levice", `graduate-${i}`);
    const built = purchaseUpgrade(
      initializeTransfers(initializeAccounting(draft)),
      "academy",
      0,
    );
    const career = processGameDay(built, built.calendar.day + 1);
    const row = academyRoster(career).find((p) =>
      academyReadiness(p.profile, p.instance, career.calendar.day),
    );
    if (row) return { career, row };
  }
  throw new Error("Missing ready fixture");
}

test("graduation is a single scoped contract preserving identity, training and health", () => {
  const { career, row } = fixture();
  const day = career.calendar.day;
  const id = row.profile.id;
  const injured = { ...career, academy: structuredClone(career.academy) };
  const talent = injured.academy.intakes[0].players.find(
    (p) => p.instance.id === row.instance.id,
  );
  talent.injuryStatus = "injured";
  talent.fitness = 72;
  talent.instance.development.training.trainingXp = 4900;
  const offer = graduationQuote(injured, id, day);
  const signed = graduatePlayer(injured, id, day);
  const contract = signed.contracts[0];
  assert.deepEqual(contract.instance, talent.instance);
  assert.equal(contract.injuryStatus, "injured");
  assert.equal(contract.fitness, 72);
  assert.equal(contract.contractMonths, 18);
  assert.equal(signed.budgetEur, career.budgetEur - offer.terms.signingFeeEUR);
  assert.equal(academyRoster(signed).length, 3);
  assert.equal(
    academyRoster(signed, true).find((p) => p.profile.id === id).graduated,
    true,
  );
  assert.ok(!careerCatalog(signed).some((p) => p.id === id));
  assert.deepEqual(resolveContractPlayer(contract), row.profile);
  assert.throws(() => graduatePlayer(signed, id, day));
  assert.throws(() =>
    graduatePlayer({ ...career, budgetEur: 120000 }, id, day),
  );
  assert.throws(() =>
    graduatePlayer({ ...career, clubId: "komarno" }, id, day),
  );
  assert.ok(parseCampaign(JSON.stringify(signed)));
  const copy = copyCareer(signed, "Kópia", "copy-graduation");
  assert.notEqual(copy.contracts[0].instance.id, contract.instance.id);
  assert.equal(
    copy.contracts[0].instance.id,
    academyRoster(copy, true).find((p) => p.graduated).instance.id,
  );
  const end = monthDay(day, 1, false);
  let paid = signed;
  for (let on = day + 1; on <= end; on++) paid = payClub(paid, on);
  assert.ok(paid.payroll.payments.at(-1)[1] > 0);
  assert.equal(payClub(paid, end), paid);
});

test("graduates can be nominated and sold after the holding period with archive and realized costs", () => {
  const { career, row } = fixture();
  // Search deterministic offer windows after the youth holding period.
  const day = career.calendar.day;
  let signed = graduatePlayer(career, row.profile.id, day);
  for (const p of careerCatalog(signed)
    .filter((p) => gameForeignStatus(p) === "domestic")
    .sort((a, b) => a.marketValueEUR - b.marketValueEUR)
    .slice(0, 6))
    signed = signPlayer(signed, p);
  signed = repairMatchday(signed, careerCatalog(signed));
  assert.ok(signed.confirmedMatchday.includes(row.profile.id));
  assert.ok(
    validateMatchday(
      signed.confirmedMatchday,
      signed.contracts,
      careerCatalog(signed),
    ).valid,
  );
  const contract = signed.contracts[0];
  assert.equal(
    contractActionQuote(signed, contract, day + GRADUATION.holdingDays - 1)
      .canList,
    false,
  );
  const listingDay = day + GRADUATION.holdingDays;
  let listed = transactContract(
    { ...signed, calendar: { ...signed.calendar, day: listingDay } },
    contract.instance.id,
    "list",
  );
  let offer;
  for (let now = listingDay + 1; now < day + 190; now++) {
    listed = runTransferDay(listed, now);
    listed = { ...listed, calendar: { ...listed.calendar, day: now } };
    offer = currentOffer(listed.contracts[0], now);
    if (offer) break;
  }
  assert.ok(offer);
  const sold = transactContract(
    listed,
    contract.instance.id,
    "accept",
    offer.id,
  );
  assert.equal(sold.budgetEur, listed.budgetEur + offer.price - offer.fee);
  assert.equal(sold.departed.at(-1).contract.instance.id, contract.instance.id);
  assert.ok(!sold.confirmedMatchday.includes(row.profile.id));
  assert.throws(() =>
    transactContract(sold, contract.instance.id, "accept", offer.id),
  );
  const result = academyReturn(sold, sold.calendar.day);
  assert.equal(result.proceeds, offer.price - offer.fee);
  assert.ok(result.professional > contract.signingFeeEUR);
  assert.ok(result.net < 0);
});
