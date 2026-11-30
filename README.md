# Nedre Vollgate 11 Planner

Furniture planner for the 4th and 5th floors. Static page in `public/`, saved versions go through `api/layouts.js` to a private Vercel Blob store.

- `public/index.html`: the planner (no build step)
- `api/layouts.js`: list, save and delete versions; only the browser that saved a version can change it
