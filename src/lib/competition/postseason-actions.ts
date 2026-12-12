import { careerCatalog } from "../players/generation";
import type { CampaignCareer } from "../career-state";
import { advanceGameTime } from "../daily-events";
import { playPostseasonDay } from "./league-play";
import { eliminated, postseasonDayId, postseasonView } from "./postseason";

export function finishPostseason(career: CampaignCareer) {
  let state = career;
  for (;;) {
    const view = postseasonView(state);
    if (!view) throw new Error("Najprv otvor vyraďovaciu časť.");
    if (view.champion) {
      if (state === career) throw new Error("Sezóna už skončila.");
      return { ...state, revision: career.revision + 1 };
    }
    const fixtures = view.pending;
    if (!eliminated(view,state.clubId))
      throw new Error("Zostávajúce zápasy môžeš dosimulovať až po vyradení.");
    if (state.calendar.day < fixtures[0].day) state = advanceGameTime(state,"event");
    state = playPostseasonDay(state,postseasonDayId(fixtures[0]),careerCatalog(state));
  }
}
