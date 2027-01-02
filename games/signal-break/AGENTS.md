# Signal Break contributor instructions

These rules add to the [instructions of the repository](../../AGENTS.md), which apply here as well.

Signal Break (断讯行动) is a 5v5 demolition shooter for desktop browsers, with one player, nine bots
and four maps. It should look realistic and feel like Counter-Strike 2.

## Settled decisions

The owner of the game has decided these. Ask before you change any of them.

- **CS2 is the model** for movement, recoil, spread, penetration, fall damage, buying and the way
  hands hold things. Use published figures where there are any, and say in a comment where and
  why the game departs from them.
- Art is realistic. Low-poly or cartoon stand-ins are not acceptable, not even for a start.
- The plan of each map is approved: walls, sites, spawns, cover and routes. Repairs are welcome,
  other layouts are not.
- First-person arms wear black sleeves and show little of the forearm. Wrists are nearly straight,
  and a gun stays where it is held during a reload.
- Neither side has an edge. Between equal bots, attackers win 45 to 57 % of the rounds on every map.

## Source

| Folder | What it holds |
| --- | --- |
| `src/simulation/` | Rules, bodies, guns, grenades and rounds at 64 ticks a second |
| `src/ai/` | Routes, senses, aim, squad tactics and the use of grenades |
| `src/maps/` | Code for all maps, and one folder for each |
| `src/render/` | The picture of a round: world, soldiers, hands, effects, light and quality |
| `src/ui/` | HUD, menus, radar and the texts in both languages |
| `tools/` | The light baker and the tools below |

- `simulation/`, `ai/` and the `plan`, `layout`, `level` and `orders` of a map know nothing of
  Three.js or the DOM. Tests, the radar and the tools load them in Node.
- Lengths are metres: X runs east, Y up and Z south. Yaw 0 looks north and grows clockwise.
  Angles are radians, and times seconds of the simulation.
- `Match.step()` advances one tick. `View.draw(round, blend)` shows a moment between two ticks and
  must not change the round.
- A `Team` is the side somebody plays now. A squad, `allies` or `enemies`, keeps its score when the
  sides change, so count wins by squad. `Round.human` is the player, and `Round.viewer` whoever
  one looks through, which is a teammate after death. The HUD and the hands follow the viewer.
- Game modes are a table in [`src/modes.ts`](./src/modes.ts). Each also needs its texts.

## Maps

A map is `plan.ts` (the survey), `layout.ts` (all solids), `orders.ts` (setups for the bots),
`level.ts` (what the simulation needs), `scene.ts` and its parts (what one sees), `lighting.ts`,
`probes.ts` and `stage.ts` (loading). A new one is entered in `src/maps/index.ts` and `stages.ts`,
in `tools/lighting/maps/`, in the table of `test/scenes.test.ts` and in the texts.

- **Solids are what one touches, the scene is what one sees.** Change both together. Anything
  drawn that is bigger than a pebble needs a body, and no body may stand where nothing is drawn.
- An `open` solid stops bodies, but neither shots nor sight. Use it above fences and roof edges
  where nothing is drawn. A plain solid there would collect bullet marks in the air.
- A `shut` solid has no top for bodies. `shut()` in [`roofs.ts`](./src/maps/roofs.ts) closes the
  roofs of a map, which is only right where they lead out of it. On other maps it becomes an
  invisible wall above roofs that one can reach.
- `upright()` in [`faces.ts`](./src/maps/faces.ts) draws a wall only where its survey finds ground
  in front. For walls that one sees only from above or across water, add ground there, as
  `outside` does in `rimewell/faces.ts` and `water` in `emberhalt/faces.ts`.
- Stairs are `step` solids on a smooth bed. Leave the steps out of `Navigation` and the bed in, or
  the way breaks into ledges. Bots need `linkDrop` and `linkLadder` to jump down and to climb.
- In `Fabric`, lathe profiles run upwards for a face that looks outwards and downwards for one that
  looks inwards. The ends of a `rod` are open unless you ask for them. `block` can leave out faces
  by letter: `f` and `k` look along +Z and −Z, `l` and `r` along −X and +X, `t` and `b` up and down.
- Two faces in one plane flicker. Keep them 3 mm apart, or 4 mm where a scope may see them.

After a change, run `inspect` and look at its pictures, then bake and do both again.

## Light

The light of a map is traced in Blender for exactly one scene. Moving a single vertex or lamp
makes the test "the baked light … was made for this exact scene" fail until you bake again:

```sh
npm run bake -w @tatogames/signal-break -- rimewell
```

- It needs Chrome, Blender (or its path in `BLENDER`), and `avifenc`, `avifdec` and `cwebp` from
  libavif and libwebp. It takes 4 to 9 minutes on an M4 Max. `QUALITY=.05` in the environment
  gives a grainy preview in about one.
- **Every bake adds about a megabyte to the repository for good**, and no two are quite the same.
  Collect all changes of a map, try them with a preview, and commit a single full bake.
- Broad faces have light maps. Everything finer, called trim, takes the light of probes, one for
  each cubic metre, times a shade for each vertex. Beyond the probes it takes that at their edge.
- The baker leaves out trim whose corners all lie within `building` or `paving` solids.

## Picture and speed

- Every frame counts: the game should reach the refresh rate of fast displays. Compare `frames`
  with the version before whenever you touch the renderer, materials or geometry.
- The three qualities run different passes. Fast draws world and hands together, without ambient
  occlusion or bloom. Look at all three after a change of shaders or passes.
- Set `mesh.static` only for what never moves. Its shadow is cached and it may be culled behind
  walls. Meshes that sway or ride on something must stay live.
- Mesh layers are taken: 0 is visible, 1 explosions, 2 fixed shadows and 3 hidden from the player,
  though not from the sun.
- Hands and gear are a scene of their own with a longer lens than the world. Muzzles and brass
  have to be projected from one to the other, see `worldPoint` in `render/actors.ts`.
- One undefined number in a shader spreads through the bloom as black squares. `soak` finds them.
- On macOS, GPU timer queries of later passes include the earlier ones. Time whole frames that end
  with `readPixels`, as `frames` does.
- Ambient occlusion draws its noise at random for each new `View`. The tools seed `Math.random`, or
  two pictures of the same thing would differ in single pixels.
- Decoration rests when `prefers-reduced-motion` is set, and flashes get weaker.

## Bots

- They see, hear, spend and carry what a player in their place could. Skill changes their reaction,
  aim and timing, see [`difficulty.ts`](./src/ai/difficulty.ts), but not their health or damage.
- Keep the same object in `Order.investigate` while the goal is the same. `Walker` compares it by
  identity, and a copy in every tick starts the search for a way again.
- Call `Inventory.stepGear` once in every tick of a living bot, also when it does nothing.
- Anything that changes guns, movement, sight, prices or a map can tilt the balance. Compare
  `balance` with the version before. Differences below its ± are noise.

## Guns and hands

- A gun is an entry in [`firearm.ts`](./src/simulation/firearm.ts). The compiler then asks for its
  price, sounds, model, stance, holds, reload and silhouette. Bots choose theirs in `equipBot`.
- Its GLB has the grip at the origin and the barrel along −Z, in metres. Scene 0 holds `Receiver`,
  `Magazine`, `Slide` or `Bolt`, `Sight`, `Muzzle` and `Ejection`. Scene 1 holds one mesh `Distant`
  with the same material, for guns far away that do not move.
- A hold is where a wrist is, how it is turned and how each finger bends. Describe the grip in
  [`tools/hands/grips.ts`](./tools/hands/grips.ts) and let `fit-hand` find the numbers. They have to
  be exact to a few millimetres, so do not guess them.
- Reloads are tracks in `render/hands/reload.ts`. The sounds in `sound.ts` name the same moments.

## Assets

- Models are GLB with meshopt and AVIF textures, packed once more with gzip. Broad textures are
  compressed for the GPU while they load, so they are plain AVIF.
- Keep originals and work files out of the repository. `asset-sources/` is ignored.
- Use only what its licence allows, and credit it under `#thanks` in `index.html`.
- All clips have the same loudness. The gains in `src/sound.ts` are the mix. Start cues at least
  0.2 s into an `OfflineAudioContext` when you measure them, or its limiter distorts the first.

## Tools

Run them with `npm run <tool> -w @tatogames/signal-break -- <arguments>`. Without valid arguments
they explain themselves. They need Chrome, use a server and a browser of their own, and never touch
the dev server or saves. `--against <folder>` compares with another checkout that has these tools,
such as a git worktree with a link to `node_modules`.

| Tool | Purpose |
| --- | --- |
| `bake <map>` | Trace the light of a map. |
| `inspect <map>` | Find everywhere a player can get to, and from there holes, unlit things and ways out of the map. Takes under a minute. |
| `film <map> <eye> <target>` | Take pictures of places or of gear in the hands. `--plain-sky` shows holes in magenta. |
| `balance [<map>…]` | Play rounds between bots in all threads and show who wins. |
| `frames [<map>…]` | Measure the time of a frame, draw calls and triangles in each quality. |
| `soak [<map>…]` | Play and draw whole rounds and report errors and black squares. |
| `walkthrough` | Go through the production build in both languages. Run `npm run build` first. |
| `fit-hand <grip>…` | Lay a hand round a piece of gear and print its hold. |

`inspect` also reports a few things that are fine: sky behind the grove above the clay pit of
Ashglaze, charred fire pots, and the insides of ducts and louvres.

## Before a commit

Besides `npm test` and `npm run build`, run what fits the change. The tests use the real models and
maps, and most of them guard something that once broke.

| After a change of | Run |
| --- | --- |
| a map | `inspect`, and `balance` if bodies or routes have changed |
| the renderer, shaders or materials | `frames`, `soak`, and `film` in each quality |
| guns, bots or movement | `balance`, and `inspect --against` for movement |
| hands or gear | `film --gear <name>`, also with `--press fire`, `aim` and `reload` |
| menus or texts | `walkthrough` |
