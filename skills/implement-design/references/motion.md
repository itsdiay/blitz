# Animations: record the design, check the app

Screenshots can't show a wrong order or a jump, and a written timing gets built in the wrong place. So a script plays the design and the app the same way and compares what moves. It uses no AI and no video.

| Side | Command | Result |
| --- | --- | --- |
| Design, in the sync | `node <this skill>/scripts/motion-check.mjs record <folder>` | Order and timing saved in `<folder>/motion.json` |
| App, in the build | `pnpm motion:check <folder>` | Passes, or one plain sentence per difference |

Run both from inside the app repo. Do not film, step through, or review animations by hand on a pull request. Read the output only when it fails.

## What it compares

Order, delay from the first thing that shows, how long each thing moves in, jumps, flashes, and movement that never stops. Both sides run on a stepped clock, so a slow machine gives the same numbers. A `<canvas>` is measured from its picture, so drawn effects need no extra code.

It does not judge whether a movement feels good, and it sees only what `watch` lists.

## `motion.json` (written by design)

```json
{
  "design": "source/prototype.html",
  "sequences": [
    {
      "id": "M1",
      "title": "The answer arrives, desktop",
      "viewport": "desktop",
      "route": "/",
      "setup": [{ "do": "fill", "testid": "prompt-input", "text": "Plan a trip" }],
      "steps": [{ "do": "click", "testid": "prompt-submit" }],
      "ms": 6000,
      "watch": [
        { "name": "first task", "testid": "task-0" },
        { "name": "answer", "testid": "answer-card", "hiddenBy": "[data-testid=loading]" },
        { "name": "new look", "state": "html[data-mode=dark]" },
        { "name": "ranking rows", "selector": ".row", "each": true, "key": "data-id" }
      ]
    }
  ]
}
```

- `setup` runs in real time. Recording starts just before `steps` and lasts `ms`. Steps are `fill`, `click`, `waitfor` and `wait`.
- `viewport` is `desktop`, `tablet` or `phone`. Add `"reducedMotion": true` or `"theme": "dark"` for those versions.
- A target is a `testid` or a CSS `selector`. Add `"design": "<selector>"` when the design names it differently.
- `state` watches for a selector to match, such as a theme change on the page.
- `hiddenBy` is a cover, such as a loading card. The target counts as shown once the cover is gone.
- `each` is for a list whose items change places. `key` is the attribute that tells the items apart.
- `recorded` is added by the script. Never write or edit it by hand.

## `apps/web/motion/<folder>.json` (written by the build)

```json
{
  "mocks": [
    { "url": "**/api/rank", "method": "POST", "file": "fixtures/answer.json" },
    { "url": "**/api/rank", "method": "POST", "match": "trip", "file": "fixtures/trip.json" }
  ],
  "selectors": { "answer": ".answer-card" }
}
```

- API calls without a mock get a 404. Later mocks win. `match` is text in the request body.
- `selectors` is only for watched names the app can't give the design's test id.
- Use synthetic data, cut down to what the screen shows.

## Set up an app repo once

1. Copy `scripts/motion-check.mjs` and `scripts/lib/motion.mjs` to the same places in the repo.
2. Add `playwright-core` as a dev dependency at the root, and a script that starts the app: `"motion:check": "node scripts/motion-check.mjs check --start \"<command that serves the app on port 5199>\""`. The command must also build any workspace packages the app imports, because the pull request runner starts from a clean checkout. Use `--app-dir` if the web app is not in `apps/web`.
3. Copy [`motion-guard.yml`](../../../recipes/grok-claude-design-handoff/templates/motion-guard.yml) to `.github/workflows/`.

The workflow does its work only when a pull request marks an update that has a `motion.json` as ✅ or ◐, or changes that update's check. Then a missing check file fails too, so animations can't be left "not checked".

## When it fails

Fix the app, not the recording and not the tolerance. If the design itself changed, design records it again in a new sync. If the script can't see something that does move, fix the selector.
