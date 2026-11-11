# Club crests supplied by the project owner

The eleven PNGs are copied byte-for-byte from the files attached to the request.
No artwork was generated, recolored, cropped, stretched or individually resized.

The actual supplied source canvases are 2000×2000 with alpha for ten clubs, and
447×447 without alpha for Inter. Contrary to the brief's assumption, they are
not normalized 512×512 files. The opaque white background of the supplied Inter
crest is preserved and sits on the same white presentation background.

`src/data/clubs.ts` maps stable club IDs to these local filenames.
`ClubLogo` supplies identical frames for every club within each context:
104×104 league grid, 128×128 detail, 36×36 inside a 44×44 map button, 40×40 list.
All images use centred `object-fit: contain` and the same padding per context.
Missing/unreadable assets render a textual fallback. No individual logo has
custom scale, color treatment or cropping.

These are user-supplied club assets, not a declaration of sponsorship or formal
partnership. No TIPOS sponsor logo has been added.
