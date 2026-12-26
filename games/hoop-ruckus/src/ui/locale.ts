import type { Level } from '../ai/brain.ts'
import type { Plan } from '../simulation/match.ts'
import type { AttackId, CourtId, PlayerId, SkillId, TeamId } from '../simulation/roster.ts'

const en = {
  first: 'Hoop', second: 'Ruckus', tagline: '2-on-2 all over a town shut for the winter',
  start: 'Tip off', lobby: 'Back to games', help: 'How to play', close: 'Close',
  mute: 'Mute sound', unmute: 'Enable sound', pause: 'Pause match',

  chooseTeam: 'Choose your team', choosePlayer: 'Choose who you play', you: 'You', previousTeam: 'Previous team', nextTeam: 'Next team',
  teams: { puddle: 'Puddle Jumpers', deep: 'Deep Enders' } as Record<TeamId, string>,
  against: 'Rivals', venue: 'Court',
  courts: { lido: 'The Lido' } as Record<CourtId, string>,
  tricks: { lido: 'The drain throws you sky high, and floods are slippery.' } as Record<CourtId, string>,
  players: { juno: 'Juno', bram: 'Bram', sable: 'Sable', moss: 'Moss' } as Record<PlayerId, string>,
  roles: { juno: 'Quick guard', bram: 'Immovable big', sable: 'Deep shooter', moss: 'Bruiser' } as Record<PlayerId, string>,
  skills: { skip: 'Skipping Stone', cannonball: 'Cannonball', cloudburst: 'Cloudburst', undertow: 'Undertow' } as Record<SkillId, string>,
  speed: 'Speed', power: 'Power', touch: 'Shooting',
  rating: (name: string, value: number) => `${name}: ${value} of 5`,

  chooseLevel: 'Choose the opposition',
  levels: { chill: 'Chill', scrappy: 'Scrappy', ruthless: 'Ruthless' } as Record<Level, string>,
  record: (wins: number, best: number) => wins ? `Wins ${wins}  ·  Best margin +${best}` : 'No wins at this level yet',

  move: 'Walk', run: 'Hold to run', shoot: 'Shoot', dunk: 'Dunk', pass: 'Pass', spin: 'Spin',
  lift: 'Pick up', drop: 'Drop', grab: 'Grab', pull: 'Keep holding', climb: 'Climb', throw: 'Throw',
  jump: 'Jump', call: 'Call for it', again: 'Jump again', fight: 'Fight', stick: 'Move with this stick',
  attacks: {
    shove: 'Shove', bump: 'Hip bump', swat: 'Swat', tackle: 'Tackle', slide: 'Slide', dive: 'Dive',
    stomp: 'Stomp', kick: 'Flying kick', whirl: 'Whirl', heave: 'Heave', sweep: 'Sweep', spring: 'Spring',
  } as Record<AttackId, string>,
  touchTip: 'Drag on the left to walk, all the way out to run',
  plan: 'Teammate', plans: { free: 'Free play', attack: 'Attack', guard: 'Guard', fetch: 'Fetch hoops' } as Record<Plan, string>,

  go: 'Go!', perfect: 'Perfect!', early: 'Too early', late: 'Too late',
  calls: {
    dunk: 'Dunk!', oop: 'Alley-oop!', cannonball: 'Cannonball!', three: 'From deep!', basket: 'Bucket!',
    block: 'Stuffed!', ankles: 'Spun out!', slam: 'Into the tiles!', steal: 'Picked off!', loose: 'Hoop loose!', hung: 'Hoop up!', stolen: 'Hoop stolen!', drain: 'The drain is about to blow!', slip: 'Slipped!', overtime: 'Next basket wins!',
  },
  scored: (name: string, points: number, home: number, away: number) => `${name} scores ${points}. ${home} to ${away}.`,
  hoops: (team: string, count: number) => `${team}: ${count} of 6 hoops`,
  stacked: (count: number) => count === 6 ? 'Clean sweep!' : `${count} hoops!`,
  overtime: 'Next basket', halves: ['1st half', '2nd half'],

  paused: 'Match paused', won: 'You win!', lost: 'You lose', resume: 'Resume', retry: 'Play again', menu: 'Main menu',
  interval: 'Half-time', rehung: 'Every hoop is back on its own ladder.', playOn: 'Second half',
  newBest: 'New best margin!', best: 'Star of the match',
  table: { player: 'Player', points: 'PTS', dunks: 'DNK', threes: '3PT', assists: 'AST', boards: 'REB', steals: 'STL', blocks: 'BLK' },
  full: { points: 'Points', dunks: 'Dunks', threes: 'Threes', assists: 'Assists', boards: 'Rebounds', steals: 'Steals', blocks: 'Blocks' },

  goal: 'Outscore the other pair over two halves. Your team shoots at the hoop on the right. The pool walls keep the ball in play, so there is no out of bounds and there are no fouls. A tie is settled by the next basket.',
  controls: 'Controls',
  keysHelp: 'Walk with the arrow keys or W A S D. Tap a direction twice and hold it to run. The other three keys change with the ball. With it: K or X shoots, J or Z passes, L or C spins. Without it: K or X jumps, J or Z calls for a pass, L or C fights. You play the same person all match, and your teammate plays for themselves.',
  touchHelp: 'Touch: drag anywhere on the left to walk, and push the stick to its edge to run. The three buttons on the right show what they do at that moment.',
  scoring: 'Scoring',
  stackHelp: 'Three backboards climb the ladder at each end, and each has room for two hoops. The first hoop a ball drops through is worth 2 points, or 3 from outside the arc, and every further hoop adds 1. A walking dunk reaches the lowest board and a running one the middle. At half-time every hoop goes back to its own ladder.',
  shotHelp: 'Hold Shoot to jump and let go at the top, when the marker crosses the bright band. Shots go for the lowest hoop. Hold ↑, or push the stick up, to aim for the top one instead: it is harder to hit, but the ball falls through every hoop below. Press Shoot on the run near the hoop to dunk.',
  oopHelp: 'Pass to a teammate who is open near the hoop for an alley-oop, or call for the ball there and finish one yourself. Hold the ball too long and both rivals close in on you, which leaves your teammate free.',
  planHelp: 'Press Q or U, or tap the Teammate button, to change what your teammate does. Attack keeps them near the hoops, waiting for a pass. Guard keeps them back to protect your end. Fetch hoops sends them after fallen hoops and the ones on the other ladder.',
  ruckus: 'Ruckus',
  fightHelp: 'Every player has four attacks on the same button: one standing, one running, one in the air, and one out of the crouch just after landing or getting up. From standing, most only rock a steady player back, but hit them again while they stumble and they lose the ball. A running attack usually knocks it loose at once. Low moves pass under anyone in the air, and hitting the wall floors anybody. Spin just as an attack arrives and the attacker stumbles instead.',
  airHelp: 'Everyone can jump a second time in the air. Without the ball, press Jump again. With it, press Spin: near the hoops that becomes a dunk on a higher board, if your player can reach it.',
  hoopsTitle: 'Stealing hoops',
  hoopsHelp: 'Dunks work a hoop loose until it drops, and a board holding two gives way sooner. Stand by a fallen hoop and press Pass to pick it up, then hold and release Shoot to throw it onto your own ladder, just like a shot. To pull a hoop off the other ladder, hold Pass underneath it. Press Jump while hanging to climb to the next one up. A shove makes anyone let go. Six hoops exist, so you can take all of theirs, and a side with none cannot score.',
  waterTitle: 'Water',
  waterHelp: 'When the drain at mid-court starts to gurgle, stand clear or ride it. It throws anyone on it high into the air, and pressing Shoot up there with the ball dunks on the top board. The inlets in the far wall sometimes flood a patch of floor. Runners slip on it, so walk across.',
  skillsTitle: 'Skills',
  runUpHelp: 'Run three steps with the ball and press Shoot on the third to use your player’s own skill. The ring under them lights up with each step. Skills always go for the top hoop. Miss the moment and you take a normal shot instead.',
  skillsHelp: 'Skipping Stone (Juno) skips off the floor and under raised hands, but anyone in its path can pick it off. Cannonball (Bram) cannot be blocked and flattens everyone under the hoop. Cloudburst (Sable) falls out of the sky, so jump as it drops to swat it away. Undertow (Moss) charges through anyone in front of him, but he cannot turn: step aside, then shove him.',
  shortcuts: 'P / Esc to pause  ·  R to restart while paused',

  courtError: 'That court did not load. Check your connection and pick it again.',
  storage: 'Local storage is unavailable. Your progress may not be saved.',
  webgl: 'WebGL 2 is unavailable. Enable hardware acceleration or try another browser.',
  interrupted: '3D rendering interrupted. Waiting for graphics to recover.',
}

const zh: typeof en = {
  first: '闹翻', second: '篮场', tagline: '在冬歇的海边小镇到处打二对二',
  start: '跳球开赛', lobby: '返回大厅', help: '玩法说明', close: '关闭',
  mute: '关闭声音', unmute: '开启声音', pause: '暂停比赛',

  chooseTeam: '选择球队', choosePlayer: '选择你的球员', you: '你', previousTeam: '上一支球队', nextTeam: '下一支球队',
  teams: { puddle: '踩水队', deep: '深水队' },
  against: '对手', venue: '球场',
  courts: { lido: '露天泳池' },
  tricks: { lido: '排水口会把你喷上天，积水的地面很滑。' },
  players: { juno: '朱诺', bram: '布拉姆', sable: '夜貂', moss: '阿苔' },
  roles: { juno: '快速后卫', bram: '铁塔中锋', sable: '远投手', moss: '硬汉前锋' },
  skills: { skip: '打水漂', cannonball: '炸弹扣篮', cloudburst: '倾盆雨', undertow: '暗流' },
  speed: '速度', power: '力量', touch: '投篮',
  rating: (name, value) => `${name}：${value} / 5`,

  chooseLevel: '选择对手强度',
  levels: { chill: '悠闲', scrappy: '难缠', ruthless: '无情' },
  record: (wins, best) => wins ? `胜 ${wins} 场 · 最大分差 +${best}` : '此难度尚未取胜',

  move: '行走', run: '按住跑动', shoot: '投篮', dunk: '扣篮', pass: '传球', spin: '转身',
  lift: '捡起', drop: '放下', grab: '抓筐', pull: '按住别放', climb: '上爬', throw: '投掷',
  jump: '起跳', call: '要球', again: '二段跳', fight: '动手', stick: '拖动摇杆移动',
  attacks: {
    shove: '推人', bump: '顶胯', swat: '拍打', tackle: '冲撞', slide: '滑铲', dive: '飞扑',
    stomp: '跺地', kick: '飞踢', whirl: '旋臂', heave: '上掀', sweep: '扫腿', spring: '弹射',
  },
  touchTip: '在左侧拖动行走，推到边缘跑动',
  plan: '队友', plans: { free: '自由发挥', attack: '进攻', guard: '防守', fetch: '抢篮筐' },

  go: '开始！', perfect: '完美出手！', early: '出手太早', late: '出手太晚',
  calls: {
    dunk: '扣篮！', oop: '空中接力！', cannonball: '炸弹扣篮！', three: '远投命中！', basket: '进球！',
    block: '盖帽！', ankles: '晃倒了！', slam: '撞上瓷砖！', steal: '抢断！', loose: '篮筐掉了！', hung: '篮筐装好了！', stolen: '抢到篮筐！', drain: '排水口要喷了！', slip: '滑倒了！', overtime: '下一球定胜负！',
  },
  scored: (name, points, home, away) => `${name}得 ${points} 分，比分 ${home} 比 ${away}。`,
  hoops: (team, count) => `${team}：篮筐 ${count} / 6`,
  stacked: count => count === 6 ? '六筐全穿！' : `${count} 筐连穿！`,
  overtime: '一球定胜负', halves: ['上半场', '下半场'],

  paused: '比赛暂停', won: '你赢了！', lost: '你输了', resume: '继续比赛', retry: '再来一场', menu: '返回主菜单',
  interval: '中场休息', rehung: '所有篮筐都回到了原来的梯子上。', playOn: '开始下半场',
  newBest: '刷新最大分差！', best: '本场最佳',
  table: { player: '球员', points: '得分', dunks: '扣篮', threes: '三分', assists: '助攻', boards: '篮板', steals: '抢断', blocks: '盖帽' },
  full: { points: '得分', dunks: '扣篮', threes: '三分球', assists: '助攻', boards: '篮板', steals: '抢断', blocks: '盖帽' },

  goal: '比赛分上下两个半场，总分高的一方获胜。你的球队进攻右侧篮筐。泳池的墙会把球弹回场内，没有出界，也没有犯规。平局时，下一个进球定胜负。',
  controls: '操作',
  keysHelp: '方向键或 W A S D 行走，连按两次同一方向并按住即可跑动。另外三个键随是否持球而变化。持球时：K 或 X 投篮，J 或 Z 传球，L 或 C 转身。无球时：K 或 X 起跳，J 或 Z 要球，L 或 C 动手。整场比赛你只操控自己选的球员，队友会自行行动。',
  touchHelp: '触屏：在左侧任意位置拖动来行走，把摇杆推到边缘即可跑动。右侧三个按钮会显示当前的作用。',
  scoring: '得分',
  stackHelp: '两端的梯子上各有三块篮板，每块可以挂两个篮筐。球穿过的第一个篮筐得 2 分，三分线外得 3 分，之后每多穿一个再加 1 分。走动中扣篮只能够到最低的篮板，跑动中能扣到中间那块。中场休息时，所有篮筐都会回到原来的梯子上。',
  shotHelp: '按住投篮起跳，标记经过亮色区域（最高点）时松开。普通投篮瞄准最低的篮筐。按住 ↑ 或把摇杆推向上方，就会瞄准最高的篮筐：更难命中，但球会穿过下面所有的篮筐。跑动中靠近篮筐按投篮即可扣篮。',
  oopHelp: '队友在篮下无人防守时传球给他，可打出空中接力。你在篮下空位时要球，也能亲自完成。持球太久，两名对手会一起围上来，这时队友就空了。',
  planHelp: '按 Q 或 U，或点一下“队友”按钮，可以改变队友的打法。“进攻”让他守在篮下等传球；“防守”让他留在后场保护你们这一端；“抢篮筐”让他去捡掉落的篮筐，或抢对方梯子上的。',
  ruckus: '混战',
  fightHelp: '每名球员都有四种招式，用同一个键：站立、跑动、空中，以及刚落地或刚起身蹲着的那一瞬间。站着出招大多只会让站稳的对手后退，但趁他踉跄时再来一下，球就会掉。跑动中的招式通常能直接把球撞掉。低位招式打不到空中的人，被打到墙上则必定倒地。在对方出招的瞬间转身，踉跄的就是他。',
  airHelp: '每个人都能在空中再跳一次。没有球时再按一次起跳；持球时按转身。如果离篮筐够近、跳得够高，就会变成更高一块篮板上的扣篮。',
  hoopsTitle: '抢篮筐',
  hoopsHelp: '扣篮会让篮筐松动，直到掉落；挂了两个篮筐的篮板掉得更快。站在掉落的篮筐旁按传球捡起，再像投篮一样按住并松开投篮键，把它扔上自己的梯子。想拽下对方的篮筐，就在它下方按住传球。悬挂时按起跳可爬到上面一个。被推就会松手。全场共六个篮筐，可以全部抢走，而一个都没有的球队无法得分。',
  waterTitle: '水',
  waterHelp: '中场排水口开始咕噜作响时，要么躲开，要么借力。它会把上面的人高高喷起，此时持球按投篮可直接扣进最高的篮板。远处池壁的进水口有时会放水，淹湿一片地面。跑过去会滑倒，走过去就没事。',
  skillsTitle: '绝招',
  runUpHelp: '持球跑三步，在第三步落地时按投篮，就能使出球员的绝招。脚下的圆环每跑一步亮一段。绝招总是瞄准最高的篮筐。错过时机则只是普通投篮。',
  skillsHelp: '打水漂（朱诺）：球贴地弹起，从举起的手下穿过，但站在路线上的人可以断下。炸弹扣篮（布拉姆）：无法阻挡，震倒篮下所有人。倾盆雨（夜貂）：球从高空落下，看准落点起跳就能扇掉。暗流（阿苔）：撞开正前方的所有人，但他不能转弯，闪到一旁再推他。',
  shortcuts: 'P / Esc 暂停 · 暂停时按 R 重新开始',

  courtError: '球场加载失败。请检查网络，然后重新选择。',
  storage: '本地存储不可用，进度可能无法保存。',
  webgl: '无法使用 WebGL 2。请开启硬件加速，或尝试其他浏览器。',
  interrupted: '三维画面中断，正在等待图形环境恢复。',
}

export type Words = typeof en
export const words = { en, zh }
