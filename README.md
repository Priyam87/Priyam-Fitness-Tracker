# Body Atlas

Priyam's personal fitness tracker, a static web app published as a claude.ai artifact.

- `index.html`: page shell (the artifact host adds the doctype/head skeleton)
- `assets/app.css`: design tokens (dark "night survey" + light "field paper") and layout
- `assets/app.js`: sheet parsing, charts, views (Today, Body, Trends, Labs, Log), storage
- `data/sheet.json`: weekly snapshot of the Google Sheet (Priyam tab), refreshed every Monday
- `data/labs.json`: lab panels, biomarkers, DEXA/BIA/CT scans

In-app check-ins and goals are saved through the artifact `db` capability
(`checkins/<yyyy-mm-dd>`, `settings/goals`). Without it they fall back to browser storage.
The sheet stays the source of truth: check-ins only fill weeks after its last logged week.
