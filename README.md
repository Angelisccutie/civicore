# CIVICORE Bengaluru

CIVICORE is a private prototype for recording civic problems in Greater Bengaluru and following them from report to repair. Reports are stored in Cloudflare D1 and photos in R2. The site associates both with the signed-in Sites user. The resident and ward views demonstrate the workflow inside CIVICORE. Reports are not sent to municipal authorities.

## Local preview

Use Node 22 or later and run:

```sh
npm ci
npm run build
npm run db:local
npm run preview
```

Wrangler uses local D1 and R2 stores. The hosted site provisions separate bindings from `.openai/hosting.json`. The local simulated sign-in is configured only in `wrangler.jsonc` and is not deployed.

## Reporting flow

Start a complaint on the home screen, then select its location and review the drafted details. Open **My reports** from the menu to return to saved cases. The map only appears in the location step.

## Drafting and sources

- Text suggestions use a small on-device Naive Bayes classifier trained on civic issue examples. The suggested category, title, and team are reviewable. The map pin determines the ward on the client and Worker.
- Optional photo analysis uses the quantized [CLIP model](https://huggingface.co/Xenova/clip-vit-base-patch32) with Transformers.js. It downloads the model only on explicit request, then processes the selected photo in the browser. The report and an optional resized photo are uploaded when the user submits.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies the live basemap. [OpenCity / bharatlas](https://bharatlas.com/view/wards_bengaluru_gba) supplies the CC0 geometry for all 369 wards from the November 2025 delimitation. The packaged copy drops unused columns and rounds coordinates to six decimal places. See [Greater Bengaluru Authority maps](https://www.bbmp.gov.in/maps/) for government reference.
- [Karnataka Public Procurement Portal](https://kppp.karnataka.gov.in/), the GBA master plan tender, and the published BBMP 2025–26 budget are linked as sources. Budget estimates are kept separate from actual payments, and case-level payments are shown only when a verified data source is available.
- The hero uses the supplied [Drive video](https://drive.google.com/file/d/1RmJnIVTi4jEW9exQTEOTGetCneWp6_hv/view). The in-site copy is encoded for muted background playback, with a frame from the video as its loading image.
