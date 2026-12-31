# 3D arenas — match presentation

## Player-facing features

- **Haly** in the career's competitions navigation opens `/hra/haly`, a gallery with all eleven clubs, original 3D geometry, venue notes, and source links. On phones the club picker is a select above the model.
- **Pozrieť 3D halu** in the match centre opens the upcoming fixture's home venue. A visitor never plays in its own hall by mistake.
- **Sledovať zápas** opens the same saved result and possession cursor, now with the corresponding home arena, home/away colours, a schematic five against five, ball travel, and the actual event commentary/score. The default 1× speed makes the animation easier to follow (one simulated possession per 700 ms); all earlier speed/seek/jump controls still work. The model can be hidden without interrupting playback.
- Camera presets: broadcast, full cutaway arena, enclosed interior, tactical top-down. Mouse drag, wheel, touch drag/pinch, keyboard arrows, zoom, reset.
- Older results without events only display an empty venue. Administrative results get no animation. A missing or lost WebGL context has a separate 2D court fallback. Restored contexts reinitialize automatically.

## Architecture and source policy

The renderer is native WebGL, uses no third-party 3D runtime and no downloaded models. `arena-profiles.ts` defines the artistic venue-specific layouts and links to both factual venue sources and visual references. Reference images (some older) are not shipped or used as textures; project-supplied crests and original venue lettering are the only court decals. No copied sponsorship graphics. Dimensions of each building, number of modelled seat rows, seat colours and occupancy are approximate artistic choices, not architectural surveys, actual game attendance or ticketing data. The regulation playing surface is 28 × 15 m, with both baskets and court markings.

The geometry groups split wall sides from seats; near walls are cut away and the broadcast camera hides near stands for court visibility. The interior camera instead stays inside the model and renders the ceiling, spanning rafters and lights. The scene uses an arena-specific parquet, paint, tribune geometry, cladding, lighting fixtures and structural details. Native depth-buffer rendering, responsive drawing resolution capped at 1280 × 900 physical pixels, grouped static buffer uploads, released CPU mesh data, capped frame uploads during playback, and intersection/visibility-aware rendering avoid permanent GPU work. Camera fit uses actual model bounds, not a single hardcoded distance.

**Important:** match events record possession results, scores and sometimes actor identities, not frame-by-frame movement, shot locations, exact lineups at each event, or order of individual free throws. The 3D animation is a deterministic illustration of those recorded outcomes: ten anonymous figures, a ball trajectory and highlighted action slot. It does not resimulate, modify a career, write a save, or infer missing events. A free-throw group illustrates one trajectory while the textual commentary retains the real recorded count. The in-game score is always driven by the existing cursor.

## Verification

Run the domain suite with `npm test` (includes `tests/arena-3d.test.mjs`: all club profiles, home/away, geometry finiteness/determinism/budgets, camera fit and complete possession outcome/transition matrix). `npm run lint` and `npm run build` verify integration.

An optional browser smoke test is available, with a running local game and an independently installed Playwright/Chromium:

```sh
SBL_ARENA_URL=http://127.0.0.1:3000 node scripts/check-arenas-browser.mjs
```

Set `SBL_PLAYWRIGHT_MODULE` to an absolute Playwright module path, `CHROMIUM_EXECUTABLE` for a custom Chromium, and `SBL_ARENA_SCREENSHOTS` for screenshots; `SBL_ARENA_SKIP_GALLERY=1` runs only the saved-match and fallback path. It creates a new local browser career and checks all 11 venues, actual WebGL, controls, 320/390 px layouts, saved replay, score agreement, hide/show, persisted result, context restoration where supported and a forced 2D fallback.
