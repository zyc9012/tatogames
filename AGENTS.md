# TatoGames contributor instructions

These rules apply to the entire repository, including new games. A game may add to them in an
`AGENTS.md` of its own, such as [Signal Break](./games/signal-break/AGENTS.md). Read that as well
before you work on the game.

## Architecture

- Use npm workspaces and the root lockfile. Keep each game under `games/<id>/` with its own
  `package.json`, `game.json`, `index.html`, TypeScript source, assets and tests.
- Organize each game's `src/` by responsibility rather than putting every module at the
  top level. Keep the entry point and game-wide modules at the root. Use folders such as
  `simulation/`, `render/`, `ui/`, `rules/` and `ai/` where needed. For multi-file features
  such as tracks, group each one under `maps/<id>/` and keep shared map code in `maps/`.
- The root page is the game library, not a game runtime. Render one equal entry per published
  game, with no featured section, dummy cards or hardcoded game list.
- Navigate through real links: `./games/<id>/` from the lobby and `../../` from the game's
  main menu. Direct visits, refresh, browser Back and subdirectory deployments must work.
- Declare each engine in the workspaces that use it. Never import a game's runtime, CSS,
  audio or engine into the lobby. Set `icon` in `game.json` to the game's local SVG favicon
  filename and reuse it in the lobby. Do not add separate covers or embedded bitmaps.
- Build the lobby and published game HTML entries together in one Vite multi-page build.
  Share hashed chunks only among their consumers. Keep engines separate, not in a single
  vendor bundle, and verify that games do not preload unrelated engines or add-ons.
- Share only small, engine-independent capabilities with actual consumers. Do not make games
  depend on another game's source or the lobby DOM.

## Game and UI design

- Support English (`en`) and Simplified Chinese (`zh`, HTML `zh-CN`) from the first playable
  version. Localize metadata, controls, accessible labels, instructions, errors and results.
  Update both languages together. Avoid embedded text in icons and sprites.
- Use `@tatogames/platform` for language selection and recent visits. Respect the player's
  choice across pages and use the browser locale when there is no saved preference.
- Explain the goal and controls in the game. Make restart and return to the lobby obvious;
  pause real-time play when the document is hidden. Start sound only after user input and
  provide a mute control for games with audio.
- Keep controls usable on small touch screens and with a keyboard. Declare only supported
  inputs in `game.json`. Test portrait, landscape, keyboard focus, text wrapping and
  pointer cancellation. Avoid color-only instructions and support reduced motion for decoration.
- Keep gameplay independent of display refresh rate. Preserve timing and progress on resize.
  Use original or appropriately licensed assets and keep SVG icons lightweight.

## Persistence

- All games on the site share an origin. Use a stable, unique, versioned save key based on
  the game ID, e.g. `submarine-hunter.v2`, never a generic `save` or `score`.
  Never call `localStorage.clear()` or mutate another game's data.
- `tatogames.language` and `tatogames.recent` belong to the platform. Keep scores, progress,
  sound preferences and other gameplay state in the game's own save.
- Validate saved data before use. Report malformed data or unavailable storage and keep play
  possible. Do not rename IDs, reset saves or introduce migrations without an explicit reason.

## Code and verification

- Use strict TypeScript, existing conventions and small focused modules. Maintain a useful
  amount of concise **English** commentary: explain non-obvious decisions, state transitions,
  coordinate systems, timing units and invariants. For example, explain why a splitting mine
  reserves two slots. Do not narrate obvious statements or leave stale comments.
- Use one blank line between logical sections, including within longer functions. For example,
  separate input validation, state updates and rendering. Keep tightly related statements
  together rather than inserting a blank line after every line. Separate distinct CSS rule
  groups and major HTML sections the same way.
- Add focused regression tests for changed behavior. Run `npm test` and `npm run build`
  before committing code. For UI or routing changes, verify a production preview, direct
  game URLs, returning to the lobby, both languages and isolation of engine requests.
- Use isolated test profiles, never a player's real storage. Do not commit generated builds,
  local dependencies, temporary screenshots or secrets. Keep README instructions current.

## Git

- Commit verified changes in focused local commits. Preserve unrelated work, do not amend
  existing commits, and do not push without an explicit request.
- **Prefix every game-specific commit subject with `[game name]`**, using the English title
  in that game's `game.json`. Example: `[Submarine Hunter] Tune the flagship salvo`.
  This includes fixes, assets, tests and docs specific to that game.
- Keep unrelated games in separate commits. Use unprefixed subjects for changes that only
  concern the lobby, repository tooling or shared packages.
