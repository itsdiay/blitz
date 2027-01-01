/**
 * Which code each map describes. Copy to scripts/pr-maps.config.mjs and fill it in.
 *
 * Every glob here must also be in the workflow's `paths:`. The check fails when one
 * is missing, because the workflow would then stay quiet on those files.
 * Globs support `*`, `**` and `?`. Prefer `some/folder/**`: GitHub reads `[` and `]`
 * in `paths:` as a character class, so do not use a route like `[id]` in a glob.
 */
export default {
  workflow: '.github/workflows/pr-maps-guard.yml',

  feature: {
    dir: '.agents/skills/feature-map/references/features',
    // Code a person can see: routes, components, emails. Not hooks, API handlers or styles-only packages.
    globs: ['app/screens/**'],
    // Next.js App Router only: each page.tsx under `dir` must have its path written in the map.
    // Example: [{ dir: 'apps/web/src/app', prefix: '' }]
    pages: [],
    // Route segments that are not part of the path a person sees, such as '[locale]'.
    ignoreSegments: [],
    // What those segments look like in the map, such as 'en' in `/en/store`.
    localePrefixes: [],
  },

  state: {
    dir: '.agents/skills/state-map/references/states',
    // Folders that own statuses, reducers and workflow flags. Every file under a
    // machine's `### Where` must match one of these.
    globs: ['app/state/**'],
    // An added line that matches one of these is a new or changed explicit machine.
    signals: [
      /\bcreateMachine\s*\(/,
      /\buseReducer\s*[(<]/,
      /\bpgEnum\s*\(/,
      /\b(?:enum|type)\s+\w*(?:Status|State|Phase)\b\s*[={]/,
    ],
  },
}
