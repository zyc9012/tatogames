const en = {
  first: 'Tato', second: 'Kart', mode: 'Time trial', track: 'Coral Bay', start: 'Start race',
  lobby: 'Back to games', help: 'How to race', close: 'Close', ghost: 'Best ghost',
  mute: 'Mute sound', unmute: 'Enable sound', pause: 'Pause race',

  gas: 'Accelerate', steer: 'Steer', brake: 'Brake', drift: 'Drift', nitro: 'Nitro',
  left: 'Steer left', right: 'Steer right', lap: 'Lap', laps: 'laps', go: 'Go!',
  lapName: (n: number) => `Lap ${n}`,
  touchTip: 'Auto throttle  ·  Steer first, then tap Drift',
  shortDrift: 'Short drift', fullDrift: 'Full drift', counter: 'Countersteer', cut: 'Drift cut',
  ready: 'Space to boost', tap: 'Tap Nitro', boosting: 'Boost!', slow: 'Off track', hit: 'Barrier!', wrongWay: 'Wrong way',

  paused: 'Race paused', finish: 'Finish!', record: 'New record!', best: 'Previous best',
  fastest: 'Best lap', resume: 'Resume', retry: 'Race again', menu: 'Main menu',
  goal: 'Complete three laps of Coral Bay as fast as you can. Your best run returns as a ghost you can race through.',
  controls: 'Driving',
  driveHelp: 'Use ↑ or W to accelerate, ← → or A D to steer, and ↓ or S to brake. Hold the throttle during the countdown to launch at GO. Steer through bends. When you let go, the kart keeps its heading.',
  mobileHelp: 'On touchscreens, acceleration is automatic. Use the arrows to steer and hold Brake to slow down.',
  boosts: 'Drift & boost',
  driftHelp: 'At 55 km/h or more on asphalt, tap a direction and Shift (or Drift) together for a flick. Steer first for a deeper slide. Release early: the tail keeps swinging and charging nitro.',
  recovery: 'Tap the opposite direction to trim the slide, or hold it to straighten up. Add it without releasing the original keys for a stronger correction. To cut, wait at least 0.6 s from entry, then countersteer and press Shift or Drift again.',
  pads: 'Drifting charges nitro. Press Space or tap Nitro when full. Blue arrows give a free boost. Shoulders and barriers slow you down.',
  shortcuts: 'P / Esc to pause  ·  R to restart',

  storage: 'Local storage is unavailable. Your records may not be saved.',
  webgl: 'WebGL 2 is unavailable. Enable hardware acceleration or try another browser.',
  lost: '3D rendering interrupted. Waiting for graphics to recover.',
}

const zh: typeof en = {
  first: '土豆', second: '飞车', mode: '单人计时赛', track: '珊瑚湾', start: '开始比赛',
  lobby: '返回大厅', help: '玩法说明', close: '关闭', ghost: '纪录幽灵车',
  mute: '关闭音效', unmute: '开启音效', pause: '暂停比赛',

  gas: '加速', steer: '转向', brake: '刹车', drift: '漂移', nitro: '氮气',
  left: '左转', right: '右转', lap: '圈数', laps: '圈', go: '出发！',
  lapName: n => `第 ${n} 圈`,
  touchTip: '自动油门 · 先转向，再轻点「漂移」',
  shortDrift: '点漂', fullDrift: '完整漂移', counter: '反打修正', cut: '断漂',
  ready: '按空格加速', tap: '点击氮气', boosting: '加速！', slow: '驶离赛道', hit: '碰到护栏！', wrongWay: '逆向行驶',

  paused: '比赛暂停', finish: '完成比赛！', record: '刷新纪录！', best: '此前最佳',
  fastest: '历史最快单圈', resume: '继续比赛', retry: '再跑一次', menu: '返回主菜单',
  goal: '用最短时间跑完珊瑚湾的三圈。下次可以挑战自己最快一局的幽灵车，它不会和你碰撞。',
  controls: '驾驶操作',
  driveHelp: '↑ 或 W 加速，← → 或 A D 转向，↓ 或 S 刹车。倒计时期间可以提前按住油门，发令时立即起步。出弯时对准前方再松开方向键，车辆会沿车头方向直行。',
  mobileHelp: '触屏模式自动加速，按左右箭头转向，按住刹车减速。',
  boosts: '漂移与加速',
  driftHelp: '在柏油路上达到 55 km/h 后，同时轻点方向键和 Shift（或「漂移」）可点漂。先打方向再起漂，车尾甩得更开。提前松键，侧滑时仍会集气。',
  recovery: '轻点反方向微调，按久一些收漂。保持原方向和漂移键，再加按反方向，回正更快。起漂约 0.6 秒后，反打并再次按下漂移键可断漂。',
  pads: '集满后按空格或点击「氮气」加速。蓝色箭头可免费加速，路肩和护栏会让车减速。',
  shortcuts: 'P / Esc 暂停 · R 重新开始',

  storage: '本地存储不可用，成绩可能无法保存。',
  webgl: '无法使用 WebGL 2。请开启硬件加速，或尝试其他浏览器。',
  lost: '三维画面中断，正在等待图形环境恢复。',
}

export const words = { en, zh }
