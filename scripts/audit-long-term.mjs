import assert from "node:assert/strict";
import { mkdir, writeFile, appendFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { load } from "./audit-league-season.mjs";
import { playCurrent } from "./audit-season-rollover.mjs";

const { createBaseCampaign, initializeWorld, parseCampaign } = load("../src/lib/career-state.ts");
const { playerAge } = load("../src/lib/players/lifecycle-age.ts");
const { reviewCareerLifecycle, lifecyclePool, instanceAge } = load("../src/lib/players/lifecycle.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { playerValuation } = load("../src/lib/players/valuation.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { currentOffer, contractActionQuote, initializeTransfers, transactContract } = load("../src/lib/players/transfers.ts");
const { rollSeason, followsSeason } = load("../src/lib/competition/season-rollover.ts");
const { instanceOverall } = load("../src/lib/players/instances.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { availableMatchday, validateMatchday, gameForeignStatus } = load("../src/lib/players/roster.ts");
const { careerCatalog, resolveCatalogPlayer, resolveContractPlayer }=load("../src/lib/players/generation.ts");
const { playerStatistics }=load("../src/lib/competition/statistics.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");
const { hireCoach, assessCoach } = load("../src/lib/coaching-staff.ts");
const { assessUpgrade, purchaseUpgrade } = load("../src/lib/club-development.ts");
const { initializeCommercial, sponsorshipOffers, signSponsor, setTicketPrice, canPromote, buyPromotion } = load("../src/lib/commercial.ts");
const { initializeAccounting, playerTerms, wageSchedule } = load("../src/lib/payroll.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { commercialCompetition } = load("../src/lib/commercial-fixtures.ts");
const { matchNet }=load("../src/lib/game-world.ts");
const { leagueClubIds } = load("../src/lib/competition/league-rules.ts");
const { postseasonView } = load("../src/lib/competition/postseason.ts");
const { seasonHistory, finalPlacements } = load("../src/lib/competition/season-history.ts");
const { makeSeasonArchive } = load("../src/lib/storage/season-archive.ts");
const { decodeTransfer, encodeTransfer, makeSnapshot } = load("../src/lib/storage/career-transfer.ts");

const { hireScout, orderReport, activeScouts, visiblePlayer, taskCosts }=load("../src/lib/scouting.ts");
const { scouts, findScout }=load("../src/data/scouts.ts");
const { allStaffContracts, coachContractEnd }=load("../src/lib/coaching-staff-state.ts");

function scoutCamp(game,tier) {
  if(!tier) return game;
  const s=scouts[tier===1?5:23];
  const day=game.calendar.day;
  const f=financialSummary(game);
  if(!activeScouts(game).length && f.uncommittedCashEUR>20000 && !f.unpaidWagesEUR && f.staffMonthlyPayrollEUR+s.monthlyWageEUR<=f.staffMonthlyCapacityEUR)
    game=hireScout(game,s.id,day);
  const contract=activeScouts(game)[0];
  if(!contract) return game;
  const cohort=careerCatalog(game).filter(p=>p.generated?.entryYear===Number(game.season.slice(0,4)));
  for(const p of cohort.slice(0,3)){
    if(game.calendar.day+22>=Math.min(coachContractEnd(contract),game.seasonOpening.startDay) || financialSummary(game).uncommittedCashEUR<850) break;
    game=orderReport(game,p.id,s.id,tier===1?0:2,game.calendar.day);
    const due=game.scouting.tasks.at(-1).due;
    while(game.calendar.day<due) game=advanceGameTime(game,"day");
  }
  return game;
}
const { academyLevel, academyRoster, academyCosts, academyReadiness }=load("../src/lib/youth-academy.ts");

const { academyReturn, graduatePlayer, graduationQuote }=load("../src/lib/academy-graduation.ts");
function manageAcademy(career, limit, graduate=false) {
  if(graduate) for(const row of academyRoster(career)) {
    if(career.contracts.length>=(typeof graduate==="number"?graduate:12)) break;
    if(graduationQuote(career,row.profile.id,career.calendar.day)?.allowed) career=graduatePlayer(career,row.profile.id,career.calendar.day);
  }
  if (limit === undefined || academyLevel(career)>=limit) return career;
  const quote=assessUpgrade(career,"academy");
  return quote.allowed && quote.cashAfter>130000 ? purchaseUpgrade(career,"academy",quote.level) : career;
}
const policies = ["reserve","star","development","moneyball","investment","reckless"];
const teams = career => [career, ...career.world.clubs];
const countBytes = data => Buffer.byteLength(JSON.stringify(data));

const checkpoints = [1,5,10,20];
const priorities = {
  reserve: { slots:10, price:7, wage:1300, intensity:"low", style:"guaranteed" },
  star: { slots:12, price:10, wage:20000, intensity:"medium", style:"performance" },
  development: { slots:11, price:8, wage:20000, intensity:"high", style:"guaranteed" },
  moneyball: { slots:11, price:8, wage:1600, intensity:"medium", style:"performance" },
  investment: { slots:10, price:12, wage:1600, intensity:"medium", style:"ambitious" },
  reckless: { slots:12, price:15, wage:20000, intensity:"high", style:"ambitious" },
};
const commercial = ["sponsorGuarantee","sponsorBonus","tickets","merchandise"];

function createAuditCareer(clubId, seed) {
  const career = initializeTransfers(initializeCommercial(initializeAccounting(
    initializeWorld({ ...createBaseCampaign(clubId,seed,"2026-09-24T00:00:00.000Z"), economyRules:2 }))));
  return reviewCareerLifecycle(career,career.calendar.day);
}

function manage(career, policy, stage) {
  const setting = priorities[policy];
  const day = career.calendar.day;
  for (const slot of ["main","local","local"]) {
    const offer = sponsorshipOffers(career, day).find(row=>row.slot === slot && row.style === setting.style);
    if (offer) career = signSponsor(career,offer.id);
  }
  if (career.commercial.price !== setting.price) career = setTicketPrice(career,setting.price);
  if (stage === "recruit" || stage === "rescue") {
    const priority = player => {
      const offer = signingAssessment(career,player);
      if (policy === "star" || policy === "reckless") return player.overallRating;
      if (policy === "development") return (player.scoutRange ? .5*player.overallRating+.25*(player.scoutRange[1]+player.scoutRange[2]) : player.overallRating) - playerAge(player,day).age * 2.8;
      if (policy === "moneyball") return player.overallRating / Math.max(1000,offer.totalCostEUR);
      return -offer.totalCostEUR;
    };
    const pool = careerCatalog(career).map(player=>({player,score:priority(visiblePlayer(career,player))})).sort((a,b)=>b.score-a.score || a.player.id.localeCompare(b.player.id));
    let foreign = career.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length;
    for (const {player} of pool) {
      if (stage==="rescue"
        ? availableMatchday(career.contracts,careerCatalog(career)).length>=8 || career.contracts.length>=14
        : career.contracts.length >= setting.slots) break;
      const isForeign = gameForeignStatus(player) !== "domestic";
      if (foreign >= 6 && isForeign) continue;
      const offer = signingAssessment(career,player);
      const reserve = stage !== "rescue" && policy === "reserve" && career.contracts.length >= 5 ? 50000 : 0;
      if (offer.allowed && (offer.monthlyWageEUR <= setting.wage || stage === "rescue" || career.contracts.length < 5) && offer.freeAfterEUR >= reserve) {
        career = signPlayer(career,player);
        foreign += Number(isForeign);
      }
    }
    if(stage==="rescue") return career;
    const ids = career.contracts.filter(row=>row.instance).map(row=>row.playerId);
    if (ids.length) career = assignTraining(career,ids,{ plan:policy==="development" ? "physical" : "balanced", intensity:setting.intensity });
    const optional = policy === "investment" || policy === "reckless";
    const coaches = coachCatalog.filter(row=>optional ? row.quality === 94 : policy === "development" && row.quality===69 && (row.role==="fitness" || row.role==="youth"));
    for (const coach of coaches) if (assessCoach(career,coach).allowed) career = hireCoach(career,coach.id,day);
    if (optional) for (const id of ["arena","gym","coaches","recovery"]) {
      const quote = assessUpgrade(career,id);
      if (quote.allowed) career = purchaseUpgrade(career,id,quote.level);
    }
  }
  if (stage === "round") {
    if ((policy === "reckless" || policy === "investment") && canPromote(career,day)) career = buyPromotion(career);
    if (policy === "moneyball" || policy === "development" || policy === "reckless") {
      const listed = career.contracts.find(row=>row.market?.listed !== undefined);
      if (listed) {
        const offer = currentOffer(listed,day);
        const quote = contractActionQuote(career,listed,day);
        if (offer && quote.canAccept && (policy==="reckless" || offer.price-offer.fee>=listed.signingFeeEUR)) career = transactContract(career,listed.instance.id,"accept",offer.id);
        else if (offer) career = transactContract(career,listed.instance.id,"reject",offer.id);
      } else {
        const candidate = career.contracts.filter(row=>row.instance && contractActionQuote(career,row,day).canList)
          .sort((a,b)=>playerValuation(career,b,day).development-playerValuation(career,a,day).development)[0];
        if (candidate) career = transactContract(career,candidate.instance.id,"list");
      }
    }
  }
  return career;
}

function mean(rows) { return rows.length ? rows.reduce((a,b)=>a+b,0)/rows.length : null; }
function median(rows) {
  const sorted = rows.slice().sort((a,b)=>a-b);
  return sorted.length ? (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2 : null;
}

function seasonRow(career, year, injured, minimum, finalAudit) {
  const sport = commercialCompetition(career);
  const post = postseasonView(career);
  const placements = new Map(finalPlacements(seasonHistory(career),[...sport.ranks].map(([clubId,rank])=>({clubId,rank}))).map(row=>[row.clubId,row.rank]));
  const books = financialLedgers(career);
  const day = career.calendar.day;
  const rookieLines=playerStatistics(career,"all").filter(row=>resolveCatalogPlayer(row.playerId)?.generated);
  const clubs = teams(career).map(team=>{
    const book = books.get(team.clubId);
    const amounts = Object.create(null);
    let income=0, expense=0;
    for (const row of book.entries) {
      const sign = row.direction === "income" ? 1 : -1;
      amounts[row.category]=(amounts[row.category]??0)+sign*row.amountEUR;
      if (sign===1) income+=row.amountEUR; else expense+=row.amountEUR;
    }
    const opening = team.seasonAccounting?.openingCashEUR ?? team.initialBudgetEur;
    assert.equal(opening+income-expense,team.budgetEur,`${career.season} ${team.clubId} cash`);
    assert.equal(new Set(book.entries.map(row=>row.id)).size,book.entries.length);
    const finance = financialSummary(team);
    const seasonDepartures=(team.departed??[]).filter(row=>row.day>(team.seasonAccounting?.throughDay??-Infinity));
    const sales=seasonDepartures.filter(row=>row.reason==="sale").map(({contract,fee,day:saleDay})=>{
      const offer=contract.market.offer;
      const wages=playerTerms(team,contract,team.payroll.startDay).flatMap(term=>wageSchedule({...term,cutoff:saleDay},team.payroll.startDay)).reduce((sum,due)=>sum+due.amount,0);
      const basis=contract.signingFeeEUR+wages+(contract.extensions??[]).reduce((sum,extension)=>sum+extension.fee,0);
      return [offer.price,fee,basis,offer.market,Number(gameForeignStatus(resolveContractPlayer(contract))==="domestic")];
    });
    const roster=team.contracts.map(row=>{
      const quote=playerValuation(team,row,day);
      const instance=row.instance;
      return {value:quote.market,wage:quote.request,age:instanceAge(row,day),ovr:instanceOverall(instance),
        gained:Object.values(instance.development?.attributes??{}).reduce((sum,n)=>sum+Math.max(0,n),0),
        loss:(instance.lifecycle?.reviews.at(-1)?.[2]??[]).reduce((sum,n)=>sum+n,0),
        domestic:gameForeignStatus(resolveContractPlayer(row))==="domestic",
        xp:instance.development?.training?.trainingXp??0};
    });
    const audit = finalAudit ? {
      externalFees: book.entries.filter(row=>row.category==="playerSigning" && !row.source.startsWith("youth1:")).reduce((n,row)=>n+row.amountEUR,0),
      externalSignings: book.entries.filter(row=>row.category==="playerSigning" && !row.source.startsWith("youth1:")).length,
      domestic: roster.filter(row=>row.domestic).length, foreign: roster.filter(row=>!row.domestic).length,
      meanPotential:mean(team.contracts.flatMap(row=>row.instance?.potential?[row.instance.potential[2]]:[])),
    } : {};
    const phases=[0,0,0,0];
    for (const row of roster) phases[row.age<24?0:row.age<31?1:row.age<35?2:3]++;
    const market=roster.map(row=>row.value), wages=roster.map(row=>row.wage);
    const developed=roster.filter(row=>row.xp>0);
    return { ...audit, club:team.clubId, manager:team.manager?.archetype??"user", rank:placements.get(team.clubId), regularRank:sport.ranks.get(team.clubId),
      opening, cash:team.budgetEur, free:finance.uncommittedCashEUR,income,expense,
      playerWages:-(amounts.playerWages??0),staffWages:-(amounts.staffWages??0), arrears:finance.unpaidWagesEUR,
      playerDue:finance.committedWagesEUR,staffDue:finance.staffCommittedWagesEUR,
      transfer:(amounts.playerSale??0)+(amounts.transferFee??0)+(amounts.severance??0)+(amounts.extensionFee??0),
      commercial:commercial.reduce((sum,key)=>sum+(amounts[key]??0),0), marketing:-(amounts.marketing??0),upgrades:-(amounts.upgrade??0),
      value:market.reduce((sum,n)=>sum+n,0), marketMean:mean(market),marketMedian:median(market),top:Math.max(0,...market),
      wageMean:mean(wages),wageMedian:median(wages),domesticValue:mean(roster.filter(row=>row.domestic).map(row=>row.value)),
      foreignValue:mean(roster.filter(row=>!row.domestic).map(row=>row.value)), developingValue:mean(developed.map(row=>row.value)),
      developedCount:developed.length, meanOVR:mean(roster.map(row=>row.ovr)),gains:mean(roster.map(row=>row.gained)),
      losses:mean(roster.map(row=>row.loss)), averageAge:mean(roster.map(row=>row.age)), phases, pool:lifecyclePool(team),
      retired:seasonDepartures.filter(row=>row.reason==="retired").length,
      deferred:seasonDepartures.filter(row=>row.contract.instance?.lifecycle?.deferred===row.day).length,
      generatedContracts:team.contracts.filter(row=>resolveCatalogPlayer(row.playerId)?.generated).length,
      generatedPlayed:rookieLines.filter(row=>row.clubId===team.clubId).length,
      generatedMinutes:rookieLines.filter(row=>row.clubId===team.clubId).reduce((sum,row)=>sum+row.minutes,0),
      injuries:injured.get(team.clubId)?.size??0, minimum:minimum.get(team.clubId), sales };
  });
  const games=[...(career.simulation?.results??[]).map(row=>[row.ownScore,row.opponentScore,row.administrative]),
    ...career.world.games.map(row=>[row.homeScore,row.awayScore,row.administrative]),
    ...career.league.games.map(row=>[row.homeScore,row.awayScore,row.administrative]),
    ...post.played.map(({game})=>[game.homeScore,game.awayScore,game.administrative])];
  assert.equal(games.length,sport.fixtures.length);
  assert.equal(new Set(sport.fixtures.map(row=>row.id)).size,games.length);
  const administrativeDetail = finalAudit ? games.flatMap(([a,b,status], index)=>{
    if(!status) return [];
    // The game groups below follow stored score orientation, not chronological sort.
    const prep = career.simulation.results;
    const background = career.world.games;
    const league=career.league.games;
    const fixtureId=(index<prep.length?prep[index].fixtureId:
      index<prep.length+background.length?background[index-prep.length].id:
      index<prep.length+background.length+league.length?league[index-prep.length-background.length].id:
      post.played[index-prep.length-background.length-league.length].fixture.id);
    const fixture=sport.fixtures.find(row=>row.id===fixtureId);
    assert.ok(fixture?.administrative);
    const first=index<prep.length?career.clubId:fixture.homeId;
    const second=first===fixture.homeId?fixture.awayId:fixture.homeId;
    const missing=status==="both"?[first,second]:[status==="first"?first:second];
    const net=Object.fromEntries([fixture.homeId,fixture.awayId].map(ref=>[ref,matchNet(ref===fixture.winner,ref===fixture.homeId)]));
    assert.equal(a>b?first:second,fixture.winner);
    return [{fixtureId,missing,net}];
  }) : undefined;
  return {year,season:career.season,administrativeDetail,champion:post.champion,games:games.length,administrative:games.filter(row=>row[2]).length,
    averageScore:mean(games.filter(row=>!row[2]).flatMap(row=>row.slice(0,2))), clubs};
}

async function run(job, out) {
  const {id,club,count,policy}=job;
  const file=resolve(out,id+".jsonl");
  const resume = id==="stress" ? Number(process.env.SBL_LONG_RESUME??0) : 0;
  let career=createAuditCareer(club,job.seed), completed=0, last, observed;
  const packs=[];
  if (resume) {
    const snapshot=await decodeTransfer(await readFile(resolve(out,`career-${resume}.sblsave`),"utf8"));
    assert.equal(snapshot.career.careerId,job.seed);
    const rows=(await readFile(file,"utf8")).trim().split("\n").slice(0,resume);
    assert.equal(rows.length,resume);
    assert.equal(JSON.parse(rows.at(-1)).season,snapshot.career.season);
    await writeFile(file,rows.join("\n")+"\n");
    packs.push(...snapshot.archives,await makeSeasonArchive(snapshot.career));
    completed=resume;
    last=snapshot.career.season;
    career=advanceGameTime(rollSeason(snapshot.career),"event");
  } else await writeFile(file,"");
  try {
    for(let year=completed+1;year<=count;year++) {
      const injured=new Map(), minimum=new Map(), preceding=career.calendar.day-1;
      function observe(game) {
        observed=game;
        for(const team of teams(game)) {
          const seen=injured.get(team.clubId)??new Set();
          for(const row of team.contracts) for(const injury of row.instance?.wellbeing?.[7]??[]) if(injury[0]>preceding)
            seen.add(JSON.stringify([row.instance.id,injury[0],injury[3]]));
          injured.set(team.clubId,seen);
          const available=careerCatalog(team);
          const ids=availableMatchday(team.contracts,available);
          if(ids.length>=5) assert.ok(validateMatchday(ids,team.contracts,available).valid);
          minimum.set(team.clubId,Math.min(minimum.get(team.clubId)??Infinity,ids.length));
        }
        return game;
      }
      let rescueAttempts=0, rescueSignings=0;
      const manageBeforeFixture=(game,phase,round)=>{
        if(round%4===0) game=manageAcademy(manage(game,policy,"round"),job.academy,job.final && job.graduation ? priorities[policy].slots : job.graduation);
        if(!job.final || availableMatchday(game.contracts,careerCatalog(game)).length>=8) return game;
        rescueAttempts++;
        const size=game.contracts.length;
        game=manage(game,policy,"rescue");
        rescueSignings+=game.contracts.length-size;
        return game;
      };
      if(job.final && job.graduation) career=manageAcademy(career,job.academy,priorities[policy].slots);
      career=manage(career,policy,"recruit");
      career=manageAcademy(career,job.academy,job.final && job.graduation ? priorities[policy].slots : job.graduation);
      career=playCurrent(career,{observe,manage:manageBeforeFixture, ...(job.final?{managePostseason:manageBeforeFixture}:{})});
      const result=seasonRow(career,year,injured,minimum,job.final);
      if(job.final) {
        result.activeBytes=countBytes(career);
        result.rescue={attempts:rescueAttempts,signings:rescueSignings};
      }
      if(job.academy!==undefined) {
        result.academies=teams(career).map(team=>{
          const all=academyRoster(team,true);
          const active=all.filter(row=>row.left===undefined);
          return {club:team.clubId,manager:team.manager?.archetype??"user",level:academyLevel(team),
            operations:academyCosts(team),capital:team.development?.purchases.filter(p=>p.upgradeId==="academy").reduce((n,p)=>n+p.costEUR,0)??0,
            active:active.length,admitted:all.length,left:all.length-active.length,domestic:all.filter(row=>row.profile.nationality==="SVK").length,
            ready:active.filter(row=>academyReadiness(row.profile,row.instance,career.calendar.day)).length,
            meanOVRGain:mean(active.map(row=>instanceOverall(row.instance)-row.instance.baseOVR))};
        });
      }
      if(job.graduation || job.final) {
        const statistics=playerStatistics(career,"all");
        result.graduation=teams(career).map(team=>({club:team.clubId,manager:team.manager?.archetype??"user",
          ...academyReturn(team,career.calendar.day), senior:team.contracts.filter(row=>row.academyOrigin).length,
          minutes:statistics.filter(row=>row.clubId===team.clubId && row.playerId.startsWith("youth1:")).reduce((n,row)=>n+row.minutes,0)
        }));
      }
      if(job.tier!==undefined) {
        const scouts=allStaffContracts(career.staff).filter(row=>findScout(row[0]));
        result.cost=taskCosts(career)+scouts.reduce((n,[,fee,rate,months,start])=>n+fee+wageSchedule({rate,months,start},career.payroll.startDay).filter(r=>r.day<=career.calendar.day).reduce((a,r)=>a+r.amount,0),0);
        result.reports=career.scouting?.tasks.length??0;
        result.aiReports=career.world.clubs.reduce((n,c)=>n+(c.scouting?.tasks.length??0),0);
      }
      await appendFile(file,JSON.stringify(result)+"\n");
      completed=year; last=career.season;
      if(id==="stress") {
        const snapshot=makeSnapshot(career);
        if(checkpoints.includes(year)) {
          await writeFile(resolve(out,`career-${year}.sblsave`),await encodeTransfer(snapshot,packs));
          const active=teams(career);
          await writeFile(resolve(out,`size-${year}.json`),JSON.stringify({year,active:Buffer.byteLength(snapshot.payload),
            payroll:countBytes(active.map(team=>team.payroll)),contractHistory:countBytes(active.map(team=>[team.departed,team.transactions,team.staff?.expired,team.contracts.map(row=>row.extensions)]))}));
        }
        if(year<count) packs.push(await makeSeasonArchive(career));
      }
      if(year===count) break;
      const next = rollSeason(career);
      assert.ok(followsSeason(next,career));
      assert.ok(parseCampaign(JSON.stringify(next)),`invalid rollover ${career.season}`);
      career = advanceGameTime(scoutCamp(next,job.tier),"event");
      observe(career);
      assert.ok(parseCampaign(JSON.stringify(career)),`invalid offseason ${career.season}`);
    }
    return {...job,completed,last};
  } catch(error) {
    if (observed && process.env.SBL_LONG_DEBUG) await writeFile(resolve(out,id+"-last-observed.json"),JSON.stringify(observed));
    return {...job,completed,last,failure:String(error.stack??error)};
  }
}

if(isMainThread) {
  const out=resolve(process.argv[2]??"/tmp/sbl-long-term");
  const jobs=leagueClubIds.map((club,i)=>({id:`five-${club}`,club,count:5,policy:policies[i%6],seed:`sbl-long-term:club:${club}`}));
  for(const [club,policy] of [[leagueClubIds[0],"reserve"],[leagueClubIds[4],"development"],[leagueClubIds[8],"reckless"]])
    jobs.push({id:`ten-${policy}`,club,count:10,policy,seed:`sbl-long-term:ten:${policy}`});
  jobs.unshift({id:"stress",club:leagueClubIds[0],count:20,policy:"moneyball",seed:"sbl-long-term:stress"});
  if(process.env.SBL_SCOUT_AUDIT) jobs.splice(0,jobs.length,...["development","moneyball","star"].flatMap((policy,index)=>[0,1,2].map(tier=>({
    id:policy+"-"+tier,club:leagueClubIds[index],policy,tier,count:5,seed:"sbl-scout-"+policy
  }))));
  if(process.env.SBL_ACADEMY_AUDIT || process.env.SBL_GRADUATION_AUDIT) jobs.splice(0,jobs.length,...["reserve","development","moneyball"].map((policy,index)=>({
    id:policy,club:leagueClubIds[index],policy,graduation:!!process.env.SBL_GRADUATION_AUDIT,academy:[1,5,3][index],count:5,seed:"sbl-academy-"+policy
  })));
  if(process.env.SBL_FINAL_AUDIT) {
    const pairs = ["reserve","development","reckless"].flatMap((policy,index)=>[0,[1,3,5][index]].map(academy=>({
      id:`${policy}-a${academy}`,club:leagueClubIds[index],policy,academy,graduation:academy>0,count:10,seed:`sbl75:${policy}`,final:true
    })));
    jobs.splice(0,jobs.length,{id:"stress",club:leagueClubIds[0],count:20,policy:"reserve",academy:1,graduation:true,seed:"sbl75:stress",final:true},...pairs);
  }
  await mkdir(out,{recursive:true});
  const queue=jobs.filter(job=>!process.env.SBL_LONG_ONLY || process.env.SBL_LONG_ONLY.split(",").includes(job.id));
  const results=[];
  async function consume() {
    while(queue.length) {
      const job=queue.shift();
      const worker=new Worker(new URL(import.meta.url),{workerData:{job,out}});
      const report=await new Promise(resolve=> {
        worker.once("message",resolve);
        worker.once("error",error=>resolve({...job,completed:0,failure:String(error.stack??error)}));
        worker.once("exit",code=>resolve({...job,completed:0,failure:`Worker exited ${code} before reporting`}));
      });
      console.log(JSON.stringify(report));
      results.push(report);
    }
  }
  await Promise.all(Array.from({length:Math.min(Number(process.env.SBL_LONG_WORKERS??4),queue.length)},consume));
  const report={planned:results.reduce((n,row)=>n+row.count,0), runs: await Promise.all(results.sort((a,b)=>a.id.localeCompare(b.id)).map(async row=>{
    const persisted=await readFile(resolve(out,row.id+".jsonl"),"utf8").catch(error=>{ if(error.code==="ENOENT") return ""; throw error; });
    const seasons=persisted.trim().split("\n").filter(Boolean).map(JSON.parse);
    return {...row,completed:seasons.length,last:seasons.at(-1)?.season,seasons};
  }))};
  await writeFile(resolve(out,"results.json"),JSON.stringify(report)+"\n");
  if (results.some(row=>row.completed!==row.count)) process.exitCode=1;
} else parentPort.postMessage(await run(workerData.job,workerData.out));
