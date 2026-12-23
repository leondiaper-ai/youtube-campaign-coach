---
name: verify
description: Check a Coach change really works before it goes live and again after. Use after any change to pages, planning logic, figures or deep dives, and before merging to main.
---

# Verify a change

Do every step that applies. Do not report a change as done on the strength of tests alone.

## 1. Run the checks

    npm test
    npm run build

`npm test` must end with "Safe to ship." The build also checks types.

## 2. Look at the page

Open the changed page in a real browser at 1440 x 900 and at 390 wide. At both sizes check:

- Nothing is cut off, overlapping or scrolling sideways.
- Images load, links work and the console has no errors.
- The first screen makes the point without scrolling.

Take a screenshot at each size and look at it. For a deep dive, look at every slide.

## 3. Check what the change could have broken

| Changed | Also open |
|---|---|
| Coach or Planner logic | One upcoming, one live and one completed campaign |
| Dates | A plan typed without years, and one that crosses into next year |
| Watcher | `/growth` and one artist page |
| Label workspaces | `/labels`, and confirm a label page still asks for its password |
| A deep dive | The Analysis button, and present mode if it has one |

Only look. Do not save, edit or delete campaigns: the live site and local copies can share the same data.

## 4. Check the claims

- Trace each new figure back to its source.
- If data is missing or old, confirm the page says so instead of showing zero or "missed".
- Compare the wording with `docs/PRODUCT.md`.

## 5. After it goes live

Open the live page and confirm the change is there.
If it is broken, revert the merge first and investigate second.

## Report

Three lines: what you checked, what you saw, and what you could not check.
