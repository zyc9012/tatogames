import type { Level } from '../ai/brain.ts'
import type { PlayerId, TeamId } from '../simulation/roster.ts'

const en = {
  first: 'Hoop', second: 'Ruckus', tagline: '2-on-2 at the bottom of a drained pool',
  start: 'Tip off', lobby: 'Back to games', help: 'How to play', close: 'Close',
  mute: 'Mute sound', unmute: 'Enable sound', pause: 'Pause match',

  chooseTeam: 'Choose your team', previousTeam: 'Previous team', nextTeam: 'Next team',
  teams: { puddle: 'Puddle Jumpers', deep: 'Deep Enders' } as Record<TeamId, string>,
  players: { juno: 'Juno', bram: 'Bram', sable: 'Sable', moss: 'Moss' } as Record<PlayerId, string>,
  roles: { juno: 'Quick guard', bram: 'Immovable big', sable: 'Deep shooter', moss: 'Bruiser' } as Record<PlayerId, string>,
  speed: 'Speed', power: 'Power', touch: 'Shooting',
  rating: (name: string, value: number) => `${name}: ${value} of 5`,

  chooseLevel: 'Choose the opposition',
  levels: { chill: 'Chill', scrappy: 'Scrappy', ruthless: 'Ruthless' } as Record<Level, string>,
  record: (wins: number, best: number) => wins ? `Wins ${wins}  ·  Best margin +${best}` : 'No wins at this level yet',

  move: 'Walk', run: 'Hold to run', shoot: 'Shoot', dunk: 'Dunk', cannonball: 'Cannonball', pass: 'Pass', spin: 'Spin',
  jump: 'Jump', change: 'Switch', shove: 'Shove', stick: 'Move with this stick',
  touchTip: 'Drag on the left to walk, all the way out to run',

  go: 'Go!', perfect: 'Perfect!', early: 'Too early', late: 'Too late',
  calls: {
    dunk: 'Dunk!', oop: 'Alley-oop!', cannonball: 'Cannonball!', three: 'From deep!', basket: 'Bucket!',
    block: 'Stuffed!', ankles: 'Spun out!', slam: 'Into the tiles!', steal: 'Picked off!', charged: 'Cannonball ready!', overtime: 'Next basket wins!',
  },
  scored: (name: string, points: number, home: number, away: number) => `${name} scores ${points}. ${home} to ${away}.`,
  meter: (team: string, percent: number) => `${team} Cannonball meter: ${percent}%`,
  overtime: 'Next basket',

  paused: 'Match paused', won: 'You win!', lost: 'You lose', resume: 'Resume', retry: 'Play again', menu: 'Main menu',
  newBest: 'New best margin!', best: 'Star of the match',
  table: { player: 'Player', points: 'PTS', dunks: 'DNK', threes: '3PT', assists: 'AST', boards: 'REB', steals: 'STL', blocks: 'BLK' },
  full: { points: 'Points', dunks: 'Dunks', threes: 'Threes', assists: 'Assists', boards: 'Rebounds', steals: 'Steals', blocks: 'Blocks' },

  goal: 'Outscore the other pair before the clock runs out. Your team shoots at the hoop on the right. The pool walls keep the ball in play, so there is no out of bounds and there are no fouls. A tie is settled by the next basket.',
  controls: 'Controls',
  keysHelp: 'Walk with the arrow keys or W A S D. Tap a direction twice and hold it to run. The other three keys change with the ball. With it: K or X shoots, J or Z passes, L or C spins. Without it: K or X jumps, J or Z switches player, L or C shoves.',
  touchHelp: 'Touch: drag anywhere on the left to walk, and push the stick to its edge to run. The three buttons on the right show what they do at that moment.',
  scoring: 'Scoring',
  shotHelp: 'Hold Shoot to jump and let go at the top, when the marker crosses the bright band. Shots from outside the arc are worth 3. Press Shoot on the run near the hoop to dunk.',
  oopHelp: 'Pass to a teammate who is open near the hoop for an alley-oop.',
  ruckus: 'Ruckus',
  shoveHelp: 'A shove on the run knocks the ball loose. From standing it only rocks a steady player back, but shove them again while they stumble and they lose it. Running into the wall floors anyone. Spin just as a shove arrives and the shover stumbles instead.',
  meterHelp: 'Shoves, blocks, assists and big plays fill your meter. When it is full, press Shoot while running at the hoop from inside the arc for a Cannonball: it cannot be stopped, flattens anyone under the hoop and is worth 3.',
  shortcuts: 'P / Esc to pause  ·  R to restart while paused',

  storage: 'Local storage is unavailable. Your progress may not be saved.',
  webgl: 'WebGL 2 is unavailable. Enable hardware acceleration or try another browser.',
  interrupted: '3D rendering interrupted. Waiting for graphics to recover.',
}

const zh: typeof en = {
  first: '闹翻', second: '篮场', tagline: '在抽干的泳池底打二对二',
  start: '跳球开赛', lobby: '返回大厅', help: '玩法说明', close: '关闭',
  mute: '关闭声音', unmute: '开启声音', pause: '暂停比赛',

  chooseTeam: '选择球队', previousTeam: '上一支球队', nextTeam: '下一支球队',
  teams: { puddle: '踩水队', deep: '深水队' },
  players: { juno: '朱诺', bram: '布拉姆', sable: '夜貂', moss: '阿苔' },
  roles: { juno: '快速后卫', bram: '铁塔中锋', sable: '远投手', moss: '硬汉前锋' },
  speed: '速度', power: '力量', touch: '投篮',
  rating: (name, value) => `${name}：${value} / 5`,

  chooseLevel: '选择对手强度',
  levels: { chill: '悠闲', scrappy: '难缠', ruthless: '无情' },
  record: (wins, best) => wins ? `胜 ${wins} 场 · 最大分差 +${best}` : '此难度尚未取胜',

  move: '行走', run: '按住跑动', shoot: '投篮', dunk: '扣篮', cannonball: '炸弹扣', pass: '传球', spin: '转身',
  jump: '起跳', change: '换人', shove: '推人', stick: '拖动摇杆移动',
  touchTip: '在左侧拖动行走，推到边缘跑动',

  go: '开始！', perfect: '完美出手！', early: '出手太早', late: '出手太晚',
  calls: {
    dunk: '扣篮！', oop: '空中接力！', cannonball: '炸弹扣篮！', three: '远投命中！', basket: '进球！',
    block: '盖帽！', ankles: '晃倒了！', slam: '撞上瓷砖！', steal: '抢断！', charged: '炸弹扣篮就绪！', overtime: '下一球定胜负！',
  },
  scored: (name, points, home, away) => `${name}得 ${points} 分，比分 ${home} 比 ${away}。`,
  meter: (team, percent) => `${team}炸弹扣篮能量：${percent}%`,
  overtime: '一球定胜负',

  paused: '比赛暂停', won: '你赢了！', lost: '你输了', resume: '继续比赛', retry: '再来一场', menu: '返回主菜单',
  newBest: '刷新最大分差！', best: '本场最佳',
  table: { player: '球员', points: '得分', dunks: '扣篮', threes: '三分', assists: '助攻', boards: '篮板', steals: '抢断', blocks: '盖帽' },
  full: { points: '得分', dunks: '扣篮', threes: '三分球', assists: '助攻', boards: '篮板', steals: '抢断', blocks: '盖帽' },

  goal: '在时间结束前得分超过对手。你的球队进攻右侧篮筐。泳池的墙会把球弹回场内，没有出界，也没有犯规。平局时，下一个进球定胜负。',
  controls: '操作',
  keysHelp: '方向键或 W A S D 行走，连按两次同一方向并按住即可跑动。另外三个键随是否持球而变化。持球时：K 或 X 投篮，J 或 Z 传球，L 或 C 转身。无球时：K 或 X 起跳，J 或 Z 换人，L 或 C 推人。',
  touchHelp: '触屏：在左侧任意位置拖动来行走，把摇杆推到边缘即可跑动。右侧三个按钮会显示当前的作用。',
  scoring: '得分',
  shotHelp: '按住投篮起跳，标记经过亮色区域（最高点）时松开。三分线外命中得 3 分。跑动中靠近篮筐按投篮即可扣篮。',
  oopHelp: '队友在篮下无人防守时传球给他，可打出空中接力。',
  ruckus: '混战',
  shoveHelp: '跑动中推人能把球撞掉。站着推只会让站稳的对手后退，但趁他踉跄时再推一次，球就会掉。把人推到墙上会直接撞倒。在对方推来的瞬间转身，踉跄的就是他。',
  meterHelp: '推人、盖帽、助攻和精彩表现都会积攒能量。能量满后，在三分线内冲向篮筐时按投篮，可使出炸弹扣篮：无法阻挡，震倒篮下所有对手，并得 3 分。',
  shortcuts: 'P / Esc 暂停 · 暂停时按 R 重新开始',

  storage: '本地存储不可用，进度可能无法保存。',
  webgl: '无法使用 WebGL 2。请开启硬件加速，或尝试其他浏览器。',
  interrupted: '三维画面中断，正在等待图形环境恢复。',
}

export type Words = typeof en
export const words = { en, zh }
