# TatoGames

TatoGames is a collection of browser games in English and Simplified Chinese. The lobby lists
published games, each of which opens on its own page. No account or backend is required.

## Run locally

Use Node.js 22.18.0 or later (24 LTS recommended) and npm. From the repository root, run:

```sh
npm ci
npm run dev
```

Open the [lobby](http://127.0.0.1:5173/). If the default port is busy, use the URL printed in
the terminal.

In the commands below, replace `<id>` with the game's directory name under `games/`.

| Command | Purpose |
| --- | --- |
| `npm run dev -- <id>` | Start the dev server and open a game directly, including unpublished drafts. |
| `npm run typecheck` | Check TypeScript in the lobby, scripts, and workspaces. |
| `npm test` | Run catalog, build, and workspace tests. |
| `npm test -w @tatogames/<id>` | Run tests for one game. |
| `npm run build` | Check types and build the lobby and all published games. |
| `npm run preview` | Serve the production build locally on port 4173 by default. |

## Repository layout

The root package contains the lobby and build tools. Each game and shared package is an npm
workspace. All workspaces use the root `package-lock.json`.

```text
index.html           Lobby entry point
portal/              Lobby UI, translations, and SVG logo
public/              Files copied to the site root as they are, such as caching rules
games/<id>/          Game metadata, HTML entry point, source, assets, and tests
packages/platform/   Shared language preferences and recent visits
scripts/             Game discovery, scaffolding, and site builds
test/                Catalog and build tests
```

## Add a game

Choose a stable, lowercase, hyphen-separated ID such as `my-game`. The ID `platform` is reserved.

```sh
npm run create-game -- my-game
npm install
npm run dev -- my-game
```

The new workspace starts as an unpublished draft. You can open it directly during development,
but it won't appear in the lobby or the production build.

1. Develop in `games/my-game/`. Install any engine in that workspace only, for example with
   `npm install three -w @tatogames/my-game`. You can also use the DOM or Canvas without an engine.
2. Fill in `game.json` according to the [catalog schema](./scripts/catalog.ts):
   - Match `id` to the directory name.
   - Provide `title` and `description` in both `en` and `zh`.
   - Choose one `category`: `arcade`, `action`, `casual`, `puzzle`, or `strategy`.
   - List only supported inputs in `controls`: `keyboard`, `touch`, `mouse`, or `gamepad`.
3. Replace `icon.svg` with a lightweight SVG. The lobby and browser tab share this icon. If you
   rename it, update the `icon` filename in `game.json` and the favicon link in `index.html`.
4. Explain the goal and controls in both languages, keep the main menu's `../../` link to the
   lobby, and add tests.
5. Set `published` to `true` and run `npm test` and `npm run build`. The lobby discovers the
   game automatically. No manual listing or route changes are needed.

See [AGENTS.md](./AGENTS.md) for coding, testing, storage, and commit conventions.

## Build and deploy

The [site script](./scripts/site.ts) builds the lobby and all published games together as a Vite
multi-page site. The lobby loads game icons but no game engines. Vite bundles Phaser and Three.js
separately so games can share an engine without loading unrelated engines or add-ons.

- Deploy the entire `dist/` directory. Each game's HTML and icon live in `dist/games/<id>/`,
  while shared assets live in `dist/assets/`.
- Serve `index.html` for directory URLs, including when hosting under a subdirectory. Do not
  rewrite game URLs to the lobby.
- [public/_headers](./public/_headers) makes Cloudflare send
  `Cache-Control: public, max-age=31536000, immutable` for content-hashed files. HTML and icons
  have stable filenames, so browsers revalidate them. Set up other hosts in the same way.
- These rules also apply to missing files. A new deployment takes a few seconds to reach every
  location, and whoever gets a 404 in that time keeps it until they clear the browser cache.

## Local storage

The platform stores the language preference in `tatogames.language` and up to 12 recently
visited game IDs in `tatogames.recent`. Each game stores its own progress and settings under a
unique, versioned key such as `my-game.v1`.

Browser `localStorage` is scoped to the origin. To keep using the same saves, use the same
protocol, hostname, and port. For example, `127.0.0.1` and `localhost` have separate storage.

## Audio credits

The following [CC0](https://creativecommons.org/publicdomain/zero/1.0/) recordings from Freesound
were edited and converted to FLAC: [ball impact](https://freesound.org/people/Za-Games/sounds/539854/)
by Za-Games, [cue strike](https://freesound.org/people/ChloePieterse/sounds/763603/) and
[pocket drop](https://freesound.org/people/ChloePieterse/sounds/763601/) by ChloePieterse, and
[cushion impact](https://freesound.org/people/mccarthy@bedmas.com/sounds/42364/) by mccarthy.
