import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer } from "../scripts/audit-league-season.mjs";

const { COACHING, COACHING_POSITIONS, coachCatalog, coachQuote, findCoach } = load("../src/data/coaching-staff.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { createBaseCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { assessCoach, hireCoach } = load("../src/lib/coaching-staff.ts");
const { coachingEffects, combineCoaching } = load("../src/lib/coaching-effects.ts");
const { hireAIStaff } = load("../src/lib/ai-coaching.ts");
const { assessUpgrade } = load("../src/lib/club-development.ts");
const { GAME_START_DAY } = load("../src/lib/game-calendar.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { trainContracts } = load("../src/lib/players/training.ts");
const { recoveryRates } = load("../src/lib/simulation/energy.ts");
const { afterMatch } = load("../src/lib/players/wellbeing.ts");
const { playerWellbeing } = load("../src/lib/players/wellbeing-state.ts");
const { currentProfile, createInstance } = load("../src/lib/players/instances.ts");
const { careerHighlights } = load("../src/lib/players/club-highlights.ts");
const { estimatePotential, potentialCostFactor, isDocumentedYoung, resolvePotential } = load("../src/lib/players/potential.ts");
const day = GAME_START_DAY;
const coach = (role, quality = 39) => coachCatalog.find(candidate => candidate.role === role && candidate.quality === quality);
const fixture = () => preparedCareer("levice", "sbl-phase-5.2-regression");
const xp = contract => contract.instance.development.training.trainingXp;

test("fictional catalog offers every role at accessible and premium price points", () => {
  assert.ok(coachCatalog.length >= 60);
  assert.equal(new Set(coachCatalog.map(coach => coach.id)).size, coachCatalog.length);
  for (const role of COACHING_POSITIONS) {
    const low = coach(role);
    const high = coach(role, 94);
    assert.ok(high.signingFeeEUR > low.signingFeeEUR && high.monthlyWageEUR > low.monthlyWageEUR);
    assert.deepEqual(coachQuote(role, low.quality), { signingFeeEUR: low.signingFeeEUR, monthlyWageEUR: low.monthlyWageEUR, contractMonths: low.contractMonths });
    assert.ok(low.attributes.every(value => value >= 1 && value <= 99));
  }
});

test("coach fees charge once and staff wages are separately protected by all club spending gates", () => {
  const start = fixture();
  const offer = coach("shooting");
  const signed = hireCoach(start, offer.id, day);
  const old = financialSummary(start), next = financialSummary(signed);
  const committed = offer.monthlyWageEUR * offer.contractMonths;
  assert.equal(signed.budgetEur, start.budgetEur - offer.signingFeeEUR);
  assert.equal(next.staffMonthlyPayrollEUR, offer.monthlyWageEUR);
  assert.equal(next.staffCommittedWagesEUR, committed);
  assert.equal(next.committedWagesEUR, old.committedWagesEUR);
  assert.equal(next.uncommittedCashEUR, old.uncommittedCashEUR - committed - offer.signingFeeEUR);
  assert.equal(signed.revision, start.revision + 1);
  assert.throws(() => hireCoach(signed, coach("shooting", 94).id, day), /obsadená/);
  assert.deepEqual(signed.contracts, start.contracts);
  assert.deepEqual(parseCampaign(JSON.stringify(signed)), signed);
  assert.equal(parseCampaign(JSON.stringify({ ...signed, budgetEur: start.budgetEur })), null);
  const tampered = structuredClone(signed);
  tampered.staff.hires[0][2]--;
  assert.equal(parseCampaign(JSON.stringify(tampered)), null);
  const future = structuredClone(signed);
  future.staff.hires[0][4]++;
  assert.equal(parseCampaign(JSON.stringify(future)), null);

  const constrained = { ...signed, budgetEur: next.committedWagesEUR + next.staffCommittedWagesEUR + next.operatingReserveEUR + 100 };
  const withoutStaff = { ...constrained, staff: undefined };
  const cheap = { ...playerCatalog.find(player => !start.contracts.some(c => c.playerId === player.id)), marketValueEUR: 200, monthlyWageEUR: 1 };
  assert.ok(signingAssessment(withoutStaff, cheap).allowed);
  assert.ok(!signingAssessment(constrained, cheap).allowed);
  assert.ok(!assessUpgrade(constrained, "coaches").allowed);
  assert.ok(!assessCoach(constrained, coach("fitness")).allowed);
  assert.ok(!assessCoach({ ...start, initialBudgetEur: 100, budgetEur: 750000 }, offer).allowed);
});

test("a basic staff package fits a modest free budget and can be hired independently by other clubs", () => {
  const initial = createBaseCampaign("levice", "sbl52-basic");
  const weak = { ...initial, budgetEur: financialSummary(initial).operatingReserveEUR + 15000 };
  const signed = COACHING_POSITIONS.reduce((career, role) => hireCoach(career, coach(role).id, day), weak);
  assert.equal(signed.staff.hires.length, 6);
  assert.ok(financialSummary(signed).uncommittedCashEUR >= 0);
  const premiumFirst = hireCoach(weak, coach("head", 94).id, day);
  assert.ok(!assessCoach(premiumFirst, coach("shooting", 94)).allowed);
  const rival = hireCoach(createBaseCampaign("inter", "sbl52-rival"), coach("head").id, day);
  assert.equal(signed.staff.hires[0][0], rival.staff.hires[0][0]);
  assert.notEqual(signed.staff.hires, rival.staff.hires);
});

test("the six roles act through training, recovery and morale instead of changing the permanent profile", () => {
  const career = fixture();
  const staff = COACHING_POSITIONS.reduce((team, role) => hireCoach(team, coach(role, 94).id, day), career);
  const player = playerCatalog.find(isDocumentedYoung);
  assert.ok(player);
  const young = signPlayer(createBaseCampaign("levice", "sbl52-young"), player).contracts[0];
  const unknown = playerCatalog.find(p => p.birthDate === null);
  const adult = signPlayer(createBaseCampaign("levice", "sbl52-unknown"), unknown).contracts[0];
  const effects = coachingEffects(staff.staff);
  assert.ok(effects.shootingXP && effects.defenseXP && effects.fatigueDiscount && effects.youthXP && effects.injuryProtection && effects.lossBuffer);
  for (const [plan, role] of [["shooting", "shooting"], ["defense", "defense"]]) {
    const specialist = hireCoach(career, coach(role, 94).id, day);
    const exercise = team => trainContracts({ ...team, contracts: [adult] }, day + 1, false, () => ({ plan, intensity: "medium" }))[0];
    assert.ok(xp(exercise(specialist)) > xp(exercise(career)));
  }
  const motion = (team, contract) => trainContracts({ ...team, contracts: [contract] }, day + 1, false, () => ({ plan: "balanced", intensity: "high" }))[0];
  assert.ok(motion(staff, adult).fitness > motion(career, adult).fitness);
  assert.ok(xp(motion(staff, young)) > xp(motion(career, young)));
  assert.equal(xp(motion(staff, adult)), xp(motion(career, adult)));
  assert.ok(recoveryRates(staff).player > recoveryRates(career).player);
  assert.ok(recoveryRates(staff, true).team > recoveryRates(career, true).team);
  assert.equal(recoveryRates(staff).team, recoveryRates(career).team);
  assert.ok(combineCoaching(.45, effects.injuryProtection, COACHING.effects.totalProtection) <= COACHING.effects.totalProtection);
  const evolveLosses = team => {
    let values = { ...team, contracts: [adult], confirmedMatchday: [adult.playerId] };
    for (let i = 0; i < 5; i++) values = { ...values, contracts: afterMatch(values, [], day + i, `loss-${i}`, false, false) };
    return playerWellbeing(values.contracts[0])[2];
  };
  assert.ok(evolveLosses(staff) > evolveLosses(career));
  assert.deepEqual(staff.contracts, career.contracts);
});

test("AI priorities use the same signing and reserve checks and take effect on virtual days", () => {
  const original = fixture().world.clubs[0];
  const club = { ...original, budgetEur: original.budgetEur + 120000 };
  const ambition = (archetype) => ({ ...club, manager: { ...club.manager, archetype } });
  const firstDecision = day + COACHING.ai.firstDay;
  assert.equal(hireAIStaff(club, firstDecision - 1), club);
  const youth = hireAIStaff(ambition("youth"), firstDecision);
  const budget = hireAIStaff(ambition("budget"), firstDecision);
  const youthCoach = findCoach(youth.staff.hires[0][0]);
  const budgetCoach = findCoach(budget.staff.hires[0][0]);
  assert.equal(youthCoach.role, "youth");
  assert.ok(budgetCoach.quality < youthCoach.quality);
  assert.deepEqual(youth, hireCoach(ambition("youth"), youthCoach.id, firstDecision));
  assert.ok(financialSummary(youth).uncommittedCashEUR >= 0);
});

test("game potential requires documented inputs for precision and never modifies catalog or current OVR", () => {
  const sample = playerCatalog.find(p => isDocumentedYoung(p) && estimatePotential(p, p.overallRating)[3] === 1);
  assert.ok(sample);
  const snapshot = JSON.stringify(sample);
  const instance = createInstance("sbl52-potential", "levice", sample);
  const potential = resolvePotential(sample, instance);
  assert.equal(potential[3], 1);
  assert.deepEqual(resolvePotential({ ...sample, birthDate: null, overallRating: 99 }, instance), potential);
  assert.equal(currentProfile(sample, instance).overallRating, sample.overallRating);
  const unverified = { ...sample, sourceReferences: sample.sourceReferences.filter(ref => !ref.fields.includes("birthDate")) };
  assert.equal(estimatePotential(unverified, sample.overallRating)[3], 0);
  assert.equal(isDocumentedYoung(unverified), false);
  assert.ok(potentialCostFactor(potential, 97) > potentialCostFactor(potential, sample.overallRating));
  assert.equal(JSON.stringify(sample), snapshot);
  const career = fixture();
  const old = structuredClone(career);
  for (const team of [old, ...old.world.clubs]) for (const contract of team.contracts) delete contract.instance.potential;
  const reloaded = parseCampaign(JSON.stringify(old));
  assert.deepEqual(reloaded, old);
  assert.equal(financialSummary(reloaded).staffCommittedWagesEUR, 0);
});

test("career highlights show local development and never infer youth from undocumented age", () => {
  const career = fixture();
  const source = playerCatalog.find(p => !career.contracts.some(c => c.playerId === p.id)
    && p.marketValueEUR < 40000 && p.birthDate === null);
  const fictionalProspect = { ...source, fullName: "Testovací prospekt", id: "test-sourced-prospect", birthDate: "2005-01-01",
    statsSeason: { ...source.statsSeason, gamesPlayed: 10, minutes: 200 }, confidence: 80,
    sourceReferences: [{ fields: ["birthDate", "stats"] }] };
  const adult = playerCatalog.find(p => p.overallRating >= 75 && !isDocumentedYoung(p));
  const twoPlayers = signPlayer(createBaseCampaign("levice", "sbl52-highlight"), adult);
  const extended = signPlayer(twoPlayers, fictionalProspect);
  const highlight = careerHighlights(extended.contracts, [...playerCatalog, fictionalProspect]);
  assert.ok(highlight.star);
  assert.ok(highlight.star.growth === 0);
  assert.equal(highlight.prospect?.player.id, fictionalProspect.id);
  const redo = careerHighlights(extended.contracts, [...playerCatalog, { ...fictionalProspect, sourceReferences: [] }]);
  assert.notEqual(redo.prospect?.player.id, fictionalProspect.id);
});
