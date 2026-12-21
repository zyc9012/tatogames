# TatoGames

TatoGames 是一个支持简体中文和英文的浏览器小游戏合集。大厅只展示已发布的游戏，点击卡片在独立页面启动游戏。无需登录或后端服务。

TatoGames is a bilingual browser arcade. The lobby lists published games and loads each game in a separate page, with its own assets and engine.

## 本地运行

推荐 Node.js 24 LTS 和 npm。在仓库根目录执行：

```sh
npm ci
npm run dev
```

打开 [游戏大厅](http://127.0.0.1:5173/) 或直接进入下方游戏。以终端实际打印的端口为准。

| 命令 | 用途 |
| --- | --- |
| `npm run dev -- twisty-cube` | 启动开发服务器并打开指定游戏，支持未发布的游戏 |
| `npm run typecheck` | 检查大厅、脚本和各工作区的 TypeScript 类型 |
| `npm test` | 运行目录校验测试及各工作区的测试 |
| `npm test -w @tatogames/submarine-hunter` | 只运行《逆潮猎潜》的测试 |
| `npm run build` | 类型检查，一次构建大厅和所有已发布游戏的独立页面 |
| `npm run preview` | 本地预览生产构建，默认端口为 4173 |

## 游戏

- [绅士台球 / Cue Club](http://127.0.0.1:5173/games/cue-club/)：3D 美式 8 球，支持自由练习和本地双人对战。需电脑、键鼠和 WebGL 2，不支持手机。
  - 选择「本地双人对战」可设置姓名、首局开球方、单局 / 抢三 / 抢五和每杆时限（默认不限时）。之后轮流开球。换人时交接键鼠，点击开始回合后计时。比赛比分只在本场保留。
  - 比赛参考 [WPA 美式 8 球规则](https://wpapool.com/rules/)。开球不分组，须进球或至少 4 颗不同目标球碰库。开球进黑 8 可选复位或重开；若同时母球落袋，由对手选择。开球不合规时，对手可接受台面或选择由谁重新开球。
  - 除开球外，按出杆前显示的目标球和袋口判定，也可按 `F` 声明安全球。合法打进指定球后分组并连杆。先碰本组球，之后须进球或碰库。犯规后对手获得自由球（开球母球落袋为线后自由球）。清完本组后，另起一杆将黑 8 打入指定袋才算获胜。比赛中不可摆球或撤销，`Esc` 暂停后可认输本局或返回练习，`R` 确认后重新比赛。
  - 点击进入瞄准，鼠标左右转向、前后调整视角，按住 `Shift` 微调，按住左键前后移动缩放。按住 `S` 后拉再前推击球，触球瞬间的速度决定力度，提前松开取消。
  - 按住 `E` 移动鼠标设置击球点。杆尾需要抬高越过库边时，斜线区标出无法击打的位置。顺库瞄准同侧底袋时，只要杆尾不受阻，贴库也能打中杆和低杆。
  - 瞄准时根据母球最先碰到的目标球和切球角度自动指袋。翻袋、组合球或想改选时，按一次 `C` 或单击右键，依次单击目标球和袋口，选完自动返回，手动选择在本杆内锁定。选择时点空白处恢复自动；再次按 `C` 则取消改选。触控板无需同时按左右键。
  - `M` 移动母球，`V` 平移自由视角（按 `S` 返回）。
  - 按 `H` 调节「旋转强度」（0%–200%，默认 100%）。设置按实际倍率自动保存（100% 对应 `1`，200% 对应 `2`），只影响出杆时施加的高低杆和侧旋，不改变击球点或出杆速度。
  - 在 `H` 设置中勾选「在母球上显示瞄点」，可通过随球转动的红点观察滚动和侧旋。默认关闭，选择会自动保存，不影响球的运动。
  - 球与球的碰撞声取自 Za-Games 的 [billiard ball clack](https://freesound.org/people/Za-Games/sounds/539854/)（[CC0](https://creativecommons.org/publicdomain/zero/1.0/)）。录音经裁剪、滤波和电平调整后以 FLAC 无损压缩，首次启用音效时加载，按撞击速度和同时接触的球数混音。
  - `T` 俯视，`H` 打开操作与设置，`Esc` 暂停并释放鼠标。自由练习不设判罚，可用 `B` 摆球（拖动、右键移除、点击球号放回、保存或载入球型），`Z` 重练上一杆，`R` 重新开球。
- [漂移海岸 / Drift Coast](http://127.0.0.1:5173/games/drift-coast/)：在珊瑚湾挑战三圈卡丁车计时赛，需要 WebGL 2。完赛后记录最快单圈和三圈总成绩；再次出发时可与自己的最佳幽灵车比拼走线。
  - `↑` / `W` 加速，`↓` / `S` 刹车，`←` / `→` 或 `A` / `D` 转向。转弯时按住 `Shift` 漂移集气，充满后按 `Space` 使用氮气加速。蓝色箭头可免费加速。
  - 触屏自动加速，使用屏幕按键转向、刹车、漂移和使用氮气。`P` / `Esc` 暂停或继续，`R` 重新开始。
- [逆潮猎潜 / Submarine Hunter](http://127.0.0.1:5173/games/submarine-hunter/)：6 个海域、36 个关卡。使用 `←` / `→` 或 `A` / `D` 移动，`Space` 投弹，`P` 暂停，失败后按 `R` 重试。触屏设备可使用屏幕按键。
- [幻彩魔方 / Twisty Cube](http://127.0.0.1:5173/games/twisty-cube/)：支持二阶、三阶、四阶，需要 WebGL 2。拖动色块拧动一层，拖动空白处或按住右键拖动来旋转视角。打乱后从第一步开始计时，六面各自同色即完成。各阶进度和最佳用时独立保存。
  - `U D L R F B` 分别转动上、下、左、右、前、后面，按住 `Shift` 反转。视角改变时，按键仍对应初始方位。
  - 三阶、四阶按住数字 `2` 再按面键即可转动第二层。例如，四阶的 `2` + `L` 和 `2` + `R` 分别转动左右两个内层。
  - 方向键旋转视角，`V` 视角归位，`Z` 撤销一步。

游戏左上角的箭头可返回大厅。

## 仓库结构

根包负责大厅与构建工具，游戏和共享库各自是 npm workspace。所有依赖通过根目录的锁文件管理。

```text
index.html                  大厅入口
portal/                     大厅界面、双语文字和像素背景
games/cue-club/             桌面端 Three.js 台球练习、本地双人、物理模拟和规则测试
games/drift-coast/          独立的 Three.js 卡丁车计时赛、图标、配置和测试
games/submarine-hunter/     独立的 Phaser 4 游戏、图标、配置和测试
games/twisty-cube/          独立的 Three.js 魔方游戏、图标、配置和测试
packages/platform/          语言偏好和最近游玩记录，不依赖游戏引擎
scripts/                    游戏发现、构建和脚手架
test/                       平台测试
```

## 接入新游戏

1. 选定稳定的英文小写 ID，用短横线分词。下面用 `my-game` 举例：

   ```sh
   npm run create-game -- my-game
   npm install
   npm run dev -- my-game
   ```

2. 在 `games/my-game/` 内开发。只在需要的工作区安装引擎，例如 3D 游戏可使用 `npm install three -w @tatogames/my-game`。不需要引擎的游戏可直接使用 DOM 或 Canvas。
3. 填写 `game.json`，参考[现有游戏配置](./games/submarine-hunter/game.json)。`id` 必须与目录名一致，`title` 和 `description` 均须提供 `zh`、`en`。`category` 可选 `arcade`、`action`、`casual`、`puzzle`、`strategy`；`controls` 按实际支持填写 `keyboard`、`touch`、`mouse`。
4. 替换脚手架生成的 `icon.svg`。大厅和游戏标签页共用一个轻量 SVG 图标，不再单独制作封面。`icon` 只填游戏目录中的 SVG 文件名；若改名，同步修改 `index.html` 中的图标链接。完善双语操作说明、返回大厅入口和游戏测试。
5. 将 `published` 改为 `true`，执行 `npm test` 和 `npm run build`。大厅会自动发现游戏，不需要修改列表或路由。草稿仅供本地开发，不进入生产构建。

协作、代码注释、存档和提交规范见 [AGENTS.md](./AGENTS.md)。

## 构建与部署

- [站点脚本](./scripts/site.ts) 将大厅和已发布游戏的 HTML 作为同一次 Vite 多页面构建的入口。大厅只加载平台代码和游戏图标，不加载游戏引擎。
- 游戏入口和图标保留在 `dist/games/<id>/`。`dist/assets/` 存放共享模块、样式等资源。Phaser 和 Three.js 分开打包，使用同一引擎的游戏可复用相同的文件；只有部分游戏使用的扩展按需拆分。依赖仍声明在使用它的工作区。
- 将整个 `dist/` 一起部署，不要单独复制游戏子目录。支持挂在子路径下，服务器需为目录 URL 提供 `index.html`，不要把游戏路径统一重写到大厅。
- 建议对带内容哈希的资源设置长期缓存（`Cache-Control: public, max-age=31536000, immutable`）。HTML 和固定文件名的图标应允许重新验证，避免发布后继续引用旧版本。

## 存档

- 平台只使用 `tatogames.language` 和 `tatogames.recent`，后者最多保留 12 个游戏 ID。各游戏独立保存进度：`cue-club.v1`（设置和一组练习球型）、`drift-coast.v1`（含最佳幽灵车轨迹）、`submarine-hunter.v2` 和 `twisty-cube.v1`。
- 存档位于浏览器的 `localStorage`。协议、域名、端口相同即可沿用原有进度；切换端口或从 `127.0.0.1` 换成 `localhost` 会使用不同的存储。
