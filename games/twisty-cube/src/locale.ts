const en = {
  lobby: 'Back to games', size: 'Cube size', help: 'How to play', close: 'Close',
  mute: 'Mute sound', unmute: 'Enable sound', time: 'Time', moves: 'Moves', best: 'Best time',
  turns: 'Turn a face', U: 'Up', D: 'Down', L: 'Left', R: 'Right', F: 'Front', B: 'Back',
  reverse: 'Reverse', inner: 'Inner layer', shuffle: 'Scramble', undo: 'Undo', reset: 'Reset cube',
  home: 'Reset view', twist: 'Drag a tile to twist a layer', orbit: 'Drag outside the cube to orbit',
  solved: 'Cube solved!', record: 'New best time!', board: 'Interactive 3D twisty cube',

  goal: 'Make each face a single color. Scramble to start a timed challenge. The clock starts on your first turn.',

  pointer: 'Mouse & touch',
  dragHelp: 'Swipe along a row or column to turn it. Drag the background or right-drag anywhere on the board to look around.',

  keyboard: 'Keyboard',
  keyHelp: 'U D L R F B turn the top, bottom, left, right, front and back clockwise as seen from that face. The letters stay fixed when you orbit.',
  modifierHelp: 'Hold Shift to reverse. Hold 2 to turn the second layer in from a face on a 3×3 or 4×4. You can also click these modifiers to toggle them.',

  shortcuts: 'Arrow keys orbit · V resets the view · Z undoes a turn',

  storage: 'Local storage is unavailable. Changes may not be saved.',
  webgl: '3D rendering is unavailable. Enable WebGL 2 or try another browser.',
  lost: 'The 3D view was interrupted. Waiting for the graphics context to recover.',
}

const zh: typeof en = {
  lobby: '返回大厅', size: '魔方阶数', help: '玩法说明', close: '关闭',
  mute: '关闭音效', unmute: '开启音效', time: '用时', moves: '步数', best: '最佳用时',
  turns: '转动魔方', U: '上', D: '下', L: '左', R: '右', F: '前', B: '后',
  reverse: '逆时针', inner: '转内层', shuffle: '打乱魔方', undo: '撤销', reset: '复原魔方',
  home: '视角归位', twist: '拖动色块转动一层', orbit: '拖动空白处旋转视角',
  solved: '魔方已还原！', record: '刷新最佳用时！', board: '可操作的三维魔方',

  goal: '让魔方的每一面都变成单一颜色。点击「打乱魔方」挑战最佳用时，转动第一步时开始计时。',

  pointer: '鼠标与触屏',
  dragHelp: '沿一行或一列拖动色块即可转层。拖动空白处，或按住鼠标右键拖动魔方，可以从不同角度观察。',

  keyboard: '键盘',
  keyHelp: 'U D L R F B 分别转动上、下、左、右、前、后面。正对该面看时默认顺时针转动。旋转视角不会改变按键对应的面。',
  modifierHelp: '按住 Shift 反向转动。三阶和四阶可按住数字 2，转动从指定面往里数的第二层。也可以点击这两个按键切换模式。',

  shortcuts: '方向键旋转视角 · V 视角归位 · Z 撤销一步',

  storage: '本地存储不可用，改动可能无法保存。',
  webgl: '无法显示三维魔方。请启用 WebGL 2 或尝试其他浏览器。',
  lost: '三维画面中断，正在等待图形环境恢复。',
}

export const words = { en, zh }
