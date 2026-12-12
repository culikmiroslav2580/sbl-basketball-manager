import { load } from "./audit-league-season.mjs";
const { generateCohort, newGeneration } = load(
  "../src/lib/players/generation.ts",
);
const { evaluate, levels, duration } = load("../src/lib/scouting.ts");
const { scouts } = load("../src/data/scouts.ts");
const rows = Array.from({ length: 2000 }, (_, i) =>
  generateCohort(newGeneration("scouting-" + i, 2027), 2027),
).flat();
for (const scout of [undefined, scouts[5], scouts[23]])
  for (const level of scout ? [0, 1, 2] : [0])
    for (const previous of scout && level === 2 ? [0, 1] : [0]) {
      let ovr = 0,
        pot = 0,
        covered = 0,
        fp = 0,
        fn = 0,
        tp = 0,
        width = 0;
      for (const p of rows) {
        const e = evaluate(p, "levice", 21100, scout, level, previous);
        const center = (e.low + e.high) / 2;
        ovr += Math.abs(e.overall - p.overallRating);
        pot += Math.abs(center - p.generated.ceiling);
        covered += Number(
          p.generated.ceiling >= e.low && p.generated.ceiling <= e.high,
        );
        width += e.high - e.low;
        const elite = p.generated.potentialBand === 2,
          flag = center - e.overall >= 12;
        if (flag && !elite) fp++;
        if (!flag && elite) fn++;
        if (flag && elite) tp++;
      }
      const avg = (x) => +(x / rows.length).toFixed(3);
      console.log({
        quality: scout?.ability ?? 0,
        level,
        previous,
        ovr: avg(ovr),
        pot: avg(pot),
        width: avg(width),
        covered: avg(covered),
        fp,
        fn,
        tp,
        cost: scout ? levels[level].cost : 0,
        days: scout ? duration({}, scout, level) : 0,
      });
    }
