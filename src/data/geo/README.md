# Slovakia boundary

`slovakia.json` contains only the Slovakia geometry extracted from Natural Earth
v5.1.2, **Admin 0 – Countries, 1:50m**:

https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_50m_admin_0_countries.geojson

Upstream: https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/
License: **public domain**, including commercial use:
https://www.naturalearthdata.com/about/terms-of-use/

Transformation: select ADMIN=Slovakia, strip properties, round WGS84 coordinates
to four decimal places. No artistic redrawing or guessed boundary points.
The projection module uses spherical Mercator and fits the geometry to a 900×500
viewBox. City coordinates use the identical projection. Markers displaced to
avoid collisions retain a line to the projected city centre. Bratislava clubs
share the same city coordinate; they do not claim to locate individual arenas.

City-centre WGS84 coordinates are rounded reference locations; they are not
surveyed venue positions. Arena names and the 2026/27 club selection are from the
product brief, with source links in `clubs.ts` for review and updates.

No map service, remote geometry request, sponsor asset, photograph or API key
is needed at runtime. Club crests are supplied locally in `public/clubs/`.
