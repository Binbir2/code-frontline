/* ================= 代码战线 v1.09 =================
 * 积木编辑器对标 Scratch / 源码编辑器；战斗手感对标 Krunker。
 * 单文件内联运行：three r128 + GLTFLoader + 模型 base64 + 本逻辑。
 */
'use strict';

/* ---------- 工具 ---------- */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function b64ToBuf(b64) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
let _uid = 1;
const nid = () => 'b' + (_uid++);

/* ---------- 静态数据 ---------- */
const ARM_REACH = 2.6;

/* 数值：伤害/冷却按“对标战术射击”重新平衡，敌人 100 HP */
const WEAPONS = {
  knife:  { name: '战术匕首', model: 'knife',  type: 'melee',  range: ARM_REACH, cd: 0.45, dmg: 60,  speed: 0,
            spread: 0, recoil: 0, mag: Infinity, reload: 0, adsFov: 70,
            viewPos: [0.24, -0.26, -0.48], adsPos: [0.10, -0.22, -0.46], gunScale: 1.0, viewRot: [0.14, 0.46, -0.40], adsRot: [0.0, 0.06, 0.02] },
  pistol: { name: '手枪',     model: 'pistol', type: 'ranged', range: 45, cd: 0.26, dmg: 26, speed: 60,
            spread: 0.012, recoil: 0.019, mag: 12, reload: 1.15, adsFov: 64,
            viewPos: [0.22, -0.24, -0.62], gunScale: 0.72, viewRot: [0.01, 0.08, 0.01],
            adsViewFov: 50, adsScale: 1.0, adsEye: 0.75, adsRotV: [-0.02, 0.16, 0] },
  rifle:  { name: '步枪',     model: 'rifle',  type: 'ranged', range: 55, cd: 0.105, dmg: 19, speed: 70,
            spread: 0.020, recoil: 0.015, mag: 30, reload: 1.7, adsFov: 62.4,
            viewPos: [0.24, -0.27, -0.86], gunScale: 0.62, viewRot: [0.02, 0.34, -0.26],
            adsViewFov: 50, adsScale: 0.78, adsEye: 1.06, adsRotV: [-0.02, 0.13, 0] },
  sniper: { name: '狙击枪',   model: 'sniper', type: 'ranged', range: 80, cd: 1.45, dmg: 88, speed: 90,
            spread: 0.035, recoil: 0.062, mag: 5, reload: 2.0, adsFov: 26,
            viewPos: [0.24, -0.26, -0.88], gunScale: 0.56, viewRot: [0.02, 0.34, -0.26],
            adsViewFov: 30, adsScale: 1.0, adsEye: 0.80, adsRotV: [-0.02, 0.10, 0] }
};
const SLOT_KEYS = ['s1', 's2', 's3'];
const SLOT_LABEL = { s1: '技能 1', s2: '技能 2', s3: '技能 3' };
const MODES = {
  toggle: { cn: '开关', tip: '按一下开启，再按一下关闭' },
  hold:   { cn: '长按', tip: '按住运行，松开关闭' },
  click:  { cn: '点击', tip: '点一次跑一遍，冷却 1 秒' }
};

const OWNERS = [
  { id: 'self',   en: 'self',   cn: '自己',     on: true },
  { id: 'target', en: 'target', cn: '准星目标', on: true },
  { id: 'all',    en: 'all',    cn: '全体玩家', on: false },
  { id: 'mate',   en: 'mate',   cn: '己方队员', on: false },
  { id: 'foe',    en: 'foe',    cn: '敌方队员', on: false }
];
const MOD_TARGETS = [
  { id: 'hp', en: 'hp', cn: '生命' }, { id: 'st', en: 'stamina', cn: '体力' },
  { id: 'spd', en: 'speed', cn: '移速' }, { id: 'stab', en: 'stability', cn: '据枪稳定' }
];
const STATS = [
  { id: 'hp', en: 'hp', cn: '生命' },
  { id: 'stamina', en: 'stamina', cn: '体力' },
  { id: 'energy', en: 'energy', cn: '算力' }
];
const PROBES = [
  { id: 'v_hp', en: 'hp', cn: '生命', stat: 'hp' },
  { id: 'v_st', en: 'stamina', cn: '体力', stat: 'stamina' },
  { id: 'v_en', en: 'energy', cn: '算力', stat: 'energy' },
  { id: 'v_dist', en: 'target.distance()', cn: '距离', fn: 'distance', owner: 'target' },
  { id: 'v_lock', en: 'target.aimLocked()', cn: '已瞄准', fn: 'aimLocked', owner: 'target', bool: true },
  { id: 'v_ex',   en: 'target.x()', cn: '敌人 X', fn: 'x', owner: 'target' },
  { id: 'v_ez',   en: 'target.z()', cn: '敌人 Z', fn: 'z', owner: 'target' },
  { id: 'v_eyaw', en: 'target.yaw()', cn: '敌人朝向', fn: 'yaw', owner: 'target' }
];
const OPS = ['<=', '>=', '==', '>', '<', '!='];

/* ---------- 积木库 ----------
 * 每块积木都是一行标准 C++：图形 = 语法。
 */
const BLOCKS = [
  { id: 'main',  cat: 'lib',   shape: 'wrap',  en: 'int main()', cn: '主循环', desc: '每个技能的主循环，只能有一个；所有积木都放进它的腔里。' },
  { id: 'inc',   cat: 'lib',   shape: 'stack', en: '#include <iostream>', cn: '头文件', desc: '引入头文件；整段程序里的 include 会被提到最上方。' },
  { id: 'using', cat: 'lib',   shape: 'stack', en: 'using namespace std;', cn: '命名空间', desc: '打开命名空间，让函数名直接可用。' },
  { id: 'var',   cat: 'decl',  shape: 'stack', en: 'int hp = self.hp();', cn: '声明属性', desc: '声明玩家的生命 / 体力 / 算力；声明过才能在条件和动作里引用。DEMO 只有这三项。' },
  { id: 'r_hp',   cat: 'read', shape: 'reporter', en: 'hp', cn: '生命', probe: 'v_hp', desc: '引用生命变量；必须先用「声明属性」声明 hp。' },
  { id: 'r_st',   cat: 'read', shape: 'reporter', en: 'stamina', cn: '体力', probe: 'v_st', desc: '引用体力变量；必须先用「声明属性」声明 stamina。' },
  { id: 'r_en',   cat: 'read', shape: 'reporter', en: 'energy', cn: '算力', probe: 'v_en', desc: '引用算力变量；必须先用「声明属性」声明 energy。' },
  { id: 'r_dist', cat: 'read', shape: 'reporter', en: 'target.distance()', cn: '距离', probe: 'v_dist', desc: '与准星目标的距离，单位米。' },
  { id: 'r_lock', cat: 'read', shape: 'diamond', en: 'target.aimLocked()', cn: '已瞄准', probe: 'v_lock', desc: '准星是否锁定敌方目标，返回 true / false。' },
  { id: 'r_ex',   cat: 'read', shape: 'reporter', en: 'target.x()', cn: '敌人 X', probe: 'v_ex', desc: '准星锁定敌人的世界 X 坐标（米）。' },
  { id: 'r_ez',   cat: 'read', shape: 'reporter', en: 'target.z()', cn: '敌人 Z', probe: 'v_ez', desc: '准星锁定敌人的世界 Z 坐标（米）。' },
  { id: 'r_eyaw', cat: 'read', shape: 'reporter', en: 'target.yaw()', cn: '敌人朝向', probe: 'v_eyaw', desc: '准星锁定敌人的朝向角（度，0 表示正前方）。' },
  { id: 'varref', cat: 'read', shape: 'reporter', en: 'hp', cn: '属性变量', desc: '引用一个已声明的属性变量；未声明就使用会爆红。' },
  { id: 'r_num',  cat: 'read', shape: 'reporter', en: '80', cn: '数字', desc: '数字常量，作为阈值或参数。' },
  { id: 'r_bool', cat: 'read', shape: 'diamond', en: 'true', cn: '布尔', desc: '布尔常量 true / false。' },
  { id: 'cmp',   cat: 'op', shape: 'diamond',  en: 'self.hp() <= 40', cn: '比较', desc: '比较左右两个值，返回布尔结果。' },
  { id: 'arith', cat: 'op', shape: 'reporter', en: '( hp + 10 )', cn: '算术', desc: '四则运算 + - * /，可用于赋值表达式。' },
  { id: 'logic', cat: 'op', shape: 'diamond',  en: '( true && false )', cn: '与 / 或', desc: '逻辑与 &&、逻辑或 ||，用来组合多个条件。' },
  { id: 'not',   cat: 'op', shape: 'diamond',  en: '!( true )', cn: '非', desc: '逻辑非：把条件取反，例如 !(hp <= 40)。' },
  { id: 'if',     cat: 'ctrl', shape: 'wrap',  en: 'if ( self.hp() <= 40 )', cn: '如果', desc: '条件成立执行上腔；点 + 可以加「否则如果」，点 × 删除分支。' },
  { id: 'while',  cat: 'ctrl', shape: 'wrap',  en: 'while ( true )', cn: '当循环', desc: '每次运行循环一遍腔内积木。' },
  { id: 'for',    cat: 'ctrl', shape: 'wrap',  en: 'for (int i = 0; i < 3; i++)', cn: '循环 N 次', desc: '腔内积木每拍执行 N 次，适合连发、连招、连续自救。' },
  { id: 'switch', cat: 'ctrl', shape: 'wrap',  en: 'switch (self.hp() * 100 / self.maxHp())', cn: '多分支', desc: '按生命百分比分三档：高（>66%）、中（33%~66%）、低（<33%），每档一个腔。' },
  { id: 'wait',   cat: 'ctrl', shape: 'stack', en: 'wait( 1.0 )', cn: '等待', desc: '让出当前节拍，等待指定秒数。' },
  { id: 'break',  cat: 'ctrl', shape: 'stack', en: 'break;', cn: '跳出', desc: '立即跳出当前循环。' },
  { id: 'return', cat: 'ctrl', shape: 'stack', en: 'return;', cn: '返回', desc: '结束本次技能运行。' },
  { id: 'assign', cat: 'act', shape: 'stack', hidden: true, en: 'stamina = stamina - 20', cn: '赋值（已停用）', desc: '玩家不能直接给生命 / 体力 / 算力赋值，只能通过「调参」改变。' },
  { id: 'melee',  cat: 'act', shape: 'stack', en: 'melee()', cn: '近战', desc: '挥刀攻击臂长内最近敌人，2.6 米外无效。' },
  { id: 'shoot',  cat: 'act', shape: 'stack', en: 'shoot()', cn: '射击', desc: '用当前武器射击准星方向，消耗弹匣。' },
  { id: 'heal',   cat: 'act', shape: 'stack', en: 'heal( 22 )', cn: '自救', desc: '消耗 10 算力回复指定生命。' },
  { id: 'dash',   cat: 'act', shape: 'stack', en: 'dash()', cn: '冲刺', desc: '向前快速位移一小段，可脱离接触。' },
  { id: 'blink',  cat: 'act', shape: 'stack', en: 'blink( 8 )', cn: '瞬移', desc: '朝准星方向瞬移指定距离，落点自动避开墙体，可以穿过窄缝。' },
  { id: 'phase',  cat: 'act', shape: 'stack', en: 'phase( 4 )', cn: '闪现', desc: '朝准星方向短距急冲并短暂无敌，用来进点、脱枪线。' },
  { id: 'retreat',cat: 'act', shape: 'stack', en: 'retreat()', cn: '后撤', desc: '向后撤步拉开距离。' },
  { id: 'guard',  cat: 'act', shape: 'stack', en: 'guard()', cn: '格挡', desc: '1.5 秒内减免接下来受到的伤害。' },
  { id: 'mod',    cat: 'act', shape: 'stack', en: 'adjust( hp, +6 )', cn: '调参', desc: '按点数调整生命 / 体力 / 算力，全局共 40 点额度；想加必须先减，否则自动扣体力上限。' },
  { id: 'smoke',  cat: 'tac', shape: 'stack', en: 'smoke()', cn: '烟雾弹', desc: '在身前 3 米放一团烟，持续 8 秒；敌人进烟会失去目标。每局 2 发。' },
  { id: 'flash',  cat: 'tac', shape: 'stack', en: 'flash()', cn: '闪光弹', desc: '前方 11 米内敌人致盲 2.6 秒；自己正面也会白屏。每局 2 发。' },
  { id: 'grenade',cat: 'tac', shape: 'stack', en: 'grenade()', cn: '手雷', desc: '向前抛出，落点 4.5 米内 75 点伤害。每局 1 发。' },
  { id: 'walk',   cat: 'tac', shape: 'stack', en: 'walk()', cn: '静步', desc: '5 秒内脚步无声、移速降低；敌人 7 米外无法锁定你。' },
  { id: 'slide',  cat: 'tac', shape: 'stack', hidden: true, en: 'slide()', cn: '滑铲', desc: '滑铲已经改成操作键：Shift 奔跑时按 Ctrl 触发，不再占技能位。' },
  { id: 'drift',  cat: 'tac', shape: 'stack', en: 'drift()', cn: '漂移', desc: '向右侧快速平移一小段，用来绕开枪线。' },
  { id: 'hold',      cat: 'counter', shape: 'stack', en: 'counter.hold( enemy, 2 )', cn: '暂停敌人', desc: '冻结敌方行动指定秒数。' },
  { id: 'breakLoop', cat: 'counter', shape: 'stack', en: 'counter.breakLoop()', cn: '打断循环', desc: '中断敌方循环，重置其攻击冷却。' },
  { id: 'note', cat: 'note', shape: 'stack', en: '// 残血自救', cn: '注释', desc: '中文注释，不参与执行。' }
];
const BLOCK_MAP = Object.fromEntries(BLOCKS.map(b => [b.id, b]));
const CATS = ['lib', 'decl', 'read', 'op', 'ctrl', 'act', 'tac', 'counter', 'note'];
const CAT_META = {
  lib:     { cn: '头文件', icon: '{ }', color: 'var(--c-lib)' },
  decl:    { cn: '变量',   icon: 'x',   color: 'var(--c-decl)' },
  read:    { cn: '读取',   icon: '?',   color: 'var(--c-read)' },
  op:      { cn: '运算',   icon: '±',   color: 'var(--c-op)' },
  ctrl:    { cn: '控制',   icon: '↻',   color: 'var(--c-ctrl)' },
  act:     { cn: '动作',   icon: '→',   color: 'var(--c-act)' },
  tac:     { cn: '战术',   icon: '✦',   color: 'var(--c-tac)' },
  counter: { cn: '反制',   icon: '⊘',   color: 'var(--c-counter)' },
  note:    { cn: '注释',   icon: '“',   color: 'var(--c-note)' }
};
let activeCat = 'act';

const ALLOC_DEFS = [
  { key: 'hp',        cn: '生命上限', step: 6,  min: 60,  max: 130 },
  { key: 'speed',     cn: '移速',     step: 0.06, min: 0.7, max: 1.3 },
  { key: 'damage',    cn: '伤害',     step: 0.08, min: 0.7, max: 1.6 },
  { key: 'energy',    cn: '算力上限', step: 10, min: 60,  max: 160 },
  { key: 'stability', cn: '稳定格挡', step: 6,  min: 0,   max: 30 }
];
const POINTS = 20;

/* ---------- 块模型 ---------- */
function makeBlock(id) {
  const def = BLOCK_MAP[id] || {};
  const b = { _uid: nid(), id, comment: '', children: [], elseChildren: null };
  if (def.probe) b.varId = def.probe;
  if (id === 'cmp') { b.varId = 'v_hp'; b.op = '<='; b.value = 40; }
  if (id === 'r_num') b.value = 80;
  if (id === 'r_bool') b.value = 'true';
  if (id === 'wait') b.value = 1.0;
  if (id === 'heal') b.value = 25;
  if (id === 'mod') { b.target = 'hp'; b.value = 6; }
  if (id === 'var') { b.stat = 'hp'; }
  if (id === 'varref' || id === 'r_hp' || id === 'r_st' || id === 'r_en') { b.stat = def.probe ? (PROBES.find(p => p.id === def.probe) || {}).stat || 'hp' : 'hp'; }
  if (id === 'arith') { b.an = 1; b.op = '+'; b.bn = 1; }
  if (id === 'logic') { b.av = 'true'; b.op = '&&'; b.bv = 'false'; }
  if (id === 'inc') b.value = 'iostream';
  if (id === 'using') b.value = 'std';
  if (id === 'hold') b.value = 2;
  if (id === 'note') b.text = '残血自救';
  if (id === 'for') { b.n = 3; b.children = []; }
  if (id === 'switch') {
    b.children = [];
    b.branches = [{ label: '高', children: [] }, { label: '中', children: [] }, { label: '低', children: [] }];
  }
  if (id === 'blink') b.value = 8;
  if (id === 'phase') b.value = 4;
  if (id === 'if') {
    b.branches = [{ varId: 'v_hp', op: '<=', value: 40, children: [] }];
    b.elseChildren = null;
  }
  return b;
}
/* 一个块可能拥有的所有子列表（if 的每个分支 + 否则分支） */
function childLists(blk) {
  const out = [];
  if (Array.isArray(blk.branches)) blk.branches.forEach(br => { if (Array.isArray(br.children)) out.push(br.children); });
  if (Array.isArray(blk.children)) out.push(blk.children);
  if (Array.isArray(blk.elseChildren)) out.push(blk.elseChildren);
  return out;
}

const PRESET_NAMES = ['方案 A · 突击', '方案 B · 固守', '方案 C · 游击'];
function emptySkill(key, mode) {
  const m = makeBlock('main');
  return { name: SLOT_LABEL[key], mode: mode || 'toggle', blocks: [m] };
}
const HEADER_IDS = ['inc', 'using'];
function ensureMain(slot) {
  if (!slot || !Array.isArray(slot.blocks)) return null;
  const root = slot.blocks;
  let main = root.find(b => b && b.id === 'main');
  if (!main) main = makeBlock('main');
  const headers = root.filter(b => b && b !== main && HEADER_IDS.includes(b.id));
  const rest = root.filter(b => b && b !== main && !headers.includes(b));
  root.length = 0;
  headers.forEach(h => root.push(h));      /* 头文件留在最外层，像真正的 C++ 文件 */
  root.push(main);
  rest.forEach(b => {
    if (b.id === 'main') { main.children.push(...(b.children || [])); return; }
    main.children.push(b);
  });
  return main;
}
function emptySlots() {
  return { s1: emptySkill('s1', 'toggle'), s2: emptySkill('s2', 'hold'), s3: emptySkill('s3', 'click') };
}
/* ============ v1.29 自定义键位 ============ */
const KEY_DEFS = [
  { id: 'forward',  label: '前进',          def: 'KeyW' },
  { id: 'back',     label: '后退',          def: 'KeyS' },
  { id: 'left',     label: '向左移动',      def: 'KeyA' },
  { id: 'right',    label: '向右移动',      def: 'KeyD' },
  { id: 'jump',     label: '跳跃 / 攀爬',   def: 'Space' },
  { id: 'crouch',   label: '下蹲 / 滑铲',   def: 'ControlLeft' },
  { id: 'sprint',   label: '冲刺',          def: 'ShiftLeft' },
  { id: 'interact', label: '交互 / 拾取',   def: 'KeyE' },
  { id: 'reload',   label: '换弹',          def: 'KeyR' },
  { id: 'skill1',   label: '技能 1',        def: 'Digit1' },
  { id: 'skill2',   label: '技能 2',        def: 'Digit2' },
  { id: 'skill3',   label: '技能 3',        def: 'Digit3' }
];
const KEY_RESERVED = ['Escape', 'Tab', 'F5', 'F11', 'F12'];
const KEY_DEFAULT = {};
KEY_DEFS.forEach(k => { KEY_DEFAULT[k.id] = k.def; });
function defaultKeys() { return Object.assign({}, KEY_DEFAULT); }
function normalizeKeys(raw) {
  const out = defaultKeys();
  if (raw && typeof raw === 'object') {
    KEY_DEFS.forEach(k => {
      const c = raw[k.id];
      if (typeof c === 'string' && c && !KEY_RESERVED.includes(c)) out[k.id] = c;
    });
  }
  /* 冲突去重：重复的键回退到默认值，保证每个动作只有一个主键 */
  const used = {};
  KEY_DEFS.forEach(k => {
    let c = out[k.id];
    if (used[c]) c = out[k.id] = KEY_DEFAULT[k.id];
    used[c] = true;
  });
  return out;
}
let KEYMAP = defaultKeys();
let keyCapture = null;
function keyOf(id) { return KEYMAP[id] || KEY_DEFAULT[id]; }
function keyLabel(code) {
  const S = {
    Space: '空格', Enter: '回车', Backspace: '退格', CapsLock: 'Caps',
    ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl', ShiftLeft: '左 Shift', ShiftRight: '右 Shift',
    AltLeft: '左 Alt', AltRight: '右 Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Delete: 'Del', Insert: 'Ins',
    Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn'
  };
  if (S[code]) return S[code];
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^Numpad(.+)$/.exec(code))) return '小键盘 ' + m[1];
  if (/^F\d+$/.test(code)) return code;
  return String(code || '').replace(/^Intl/, '');
}
function clearHeldKeys() {
  for (const k in keys) keys[k] = false;
  sprintHold = 0; tapDir = null; lastTap = {};
}
function endKeyCapture() {
  if (!keyCapture) return;
  const cap = keyCapture;
  keyCapture = null;
  if (cap.row) cap.row.classList.remove('listening');
  renderKeysList();
}
function beginKeyCapture(action, row) {
  endKeyCapture();
  keyCapture = { action, row };
  if (row) {
    row.classList.add('listening');
    const b = row.querySelector('button');
    if (b) b.textContent = '按下新键…';
  }
}
function onKeyCapture(e) {
  e.preventDefault();
  if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else e.stopPropagation();
  if (e.repeat || !keyCapture) return;
  const action = keyCapture.action;
  if (e.code === 'Escape' || e.key === 'Escape') { endKeyCapture(); return; }
  if (KEY_RESERVED.includes(e.code)) { toast('该按键为系统保留键'); return; }
  const cur = keyOf(action);
  if (e.code === cur) { endKeyCapture(); return; }
  const other = KEY_DEFS.find(k => k.id !== action && keyOf(k.id) === e.code);
  KEYMAP[action] = e.code;
  if (other) KEYMAP[other.id] = cur;          /* 同键冲突自动互换，不会出现两个动作抢一键 */
  save.keys = Object.assign({}, KEYMAP);
  persist();
  clearHeldKeys();
  endKeyCapture();
  if (other) toast(`已互换：${other.label} ↔ ${KEY_DEFS.find(k => k.id === action).label}`);
  else toast(`已改绑 ${KEY_DEFS.find(k => k.id === action).label} → ${keyLabel(e.code)}`);
}
function renderKeysList() {
  const box = $('keysList');
  if (!box) return;
  box.innerHTML = '';
  KEY_DEFS.forEach(k => {
    const row = document.createElement('div');
    row.className = 'keys-row' + (keyOf(k.id) !== k.def ? ' custom' : '');
    row.dataset.id = k.id;
    const nm = document.createElement('span');
    nm.textContent = k.label;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = keyLabel(keyOf(k.id));
    btn.addEventListener('click', ev => { ev.stopPropagation(); beginKeyCapture(k.id, row); });
    row.appendChild(nm); row.appendChild(btn);
    box.appendChild(row);
  });
}
function openKeysModal() {
  endKeyCapture();
  renderKeysList();
  const m = $('keysModal');
  if (m) m.classList.remove('hidden');
}
function closeKeysModal() {
  endKeyCapture();
  const m = $('keysModal');
  if (m) m.classList.add('hidden');
}
function resetKeys() {
  endKeyCapture();
  KEYMAP = defaultKeys();
  save.keys = Object.assign({}, KEYMAP);
  persist();
  clearHeldKeys();
  renderKeysList();
  toast('已恢复默认键位');
}

function defaultSave() {
  const s = {
    sensitivity: 1, weapon: 'rifle', sound: true, preset: 0, activeSlot: 's1',
    profile: { name: '指挥官', avatar: '' },
    map: 'town', mode: 'endless',
    keys: defaultKeys(),
    presets: PRESET_NAMES.map(n => ({ name: n, alloc: { hp: 0, speed: 0, damage: 0, energy: 0, stability: 0 }, slots: emptySlots() }))
  };
  Object.defineProperty(s, 'slots', { get() { return this.presets[this.preset].slots; }, enumerable: false, configurable: true });
  Object.defineProperty(s, 'alloc', { get() { return this.presets[this.preset].alloc; }, enumerable: false, configurable: true });
  return s;
}
let save = defaultSave();

/* 旧存档迁移：if 变多分支、独立 else 并入上一个 if */
function migrateBlocks(list) {
  const out = [];
  (list || []).forEach(raw => {
    if (!raw || !raw.id) return;
    const b = raw;
    if (b.id === 'bow') b.id = 'shoot';
    if (b.id === 'else') {
      const prev = out[out.length - 1];
      if (prev && prev.id === 'if' && !prev.elseChildren) prev.elseChildren = migrateBlocks(b.children || []);
      else migrateBlocks(b.children || []).forEach(x => out.push(x));
      return;
    }
    if (!Array.isArray(b.children)) b.children = [];
    if (b.id === 'if') {
      const hasBr = Array.isArray(b.branches) && b.branches.length;
      if (hasBr) {
        b.branches = b.branches.map(br => ({
          varId: br.varId || 'v_hp', op: br.op || '<=',
          value: Number.isFinite(Number(br.value)) ? Number(br.value) : 40,
          children: migrateBlocks(br.children || [])
        }));
      } else {
        b.branches = [{
          varId: b.varId || 'v_hp', op: b.op || '<=',
          value: Number.isFinite(Number(b.value)) ? Number(b.value) : 40,
          children: migrateBlocks(b.children)
        }];
      }
      b.children = [];
      b.elseChildren = (Array.isArray(b.elseChildren) && b.elseChildren.length) ? migrateBlocks(b.elseChildren) : null;
    } else {
      b.children = migrateBlocks(b.children);
      b.elseChildren = [];
    }
    if (!b._uid) b._uid = nid();
    const statMap = { v_hp: 'hp', v_st: 'stamina', v_en: 'energy', hp: 'hp', st: 'stamina', en: 'energy' };
    if (b.id === 'var') b.stat = STATS.some(x => x.id === b.vname) ? b.vname : (STATS.some(x => x.id === b.stat) ? b.stat : 'hp');
    if (b.id === 'varref' || b.id === 'r_hp' || b.id === 'r_st' || b.id === 'r_en') {
      b.stat = STATS.some(x => x.id === b.stat) ? b.stat : (statMap[b.varId] || statMap[b.vname] || 'hp');
    }
    if (b.id === 'assign') return;   /* 赋值已停用 */
    if (b.id === 'mod') {
      if (!['hp', 'stamina', 'energy'].includes(b.target)) b.target = 'hp';
      const raw = Number(b.value) || 0;
      const pts = Math.round(Math.abs(raw) / 3) || 6;
      b.value = (raw < 0 ? -1 : 1) * clamp(pts, 1, 12);
    }
    if (b.id === 'assign' && b.expr && !b.aop) {
      const m = String(b.expr).match(/^\s*[\w.]+\s*([-+*/])\s*(.+)$/);
      if (m) { b.aop = m[1]; b.expr = m[2]; }
    }
    out.push(b);
  });
  return out;
}
function loadSave() {
  const base = defaultSave();
  let raw = null;
  try {
    raw = localStorage.getItem('codefront_save_v106')
      || localStorage.getItem('codefront_save_v105')
      || localStorage.getItem('codefront_save_v104')
      || localStorage.getItem('codefront_save_v103')
      || localStorage.getItem('codefront_save_v102');
  } catch (e) {}
  if (raw) {
    try {
      const o = JSON.parse(raw);
      if (o && Array.isArray(o.presets) && o.presets.length === 3) {
        base.sensitivity = Number.isFinite(o.sensitivity) ? o.sensitivity : 1;
        base.weapon = o.weapon || 'rifle';
        base.sound = o.sound !== false;
        base.preset = clamp(o.preset | 0, 0, 2);
        base.activeSlot = o.activeSlot || 's1';
        base.keys = normalizeKeys(o.keys);
        base.map = o.map; base.mode = o.mode;          /* v1.29：地图/模式选择随存档恢复 */
        if (o.profile && typeof o.profile === 'object') {
          base.profile = {
            name: typeof o.profile.name === 'string' && o.profile.name ? o.profile.name.slice(0, 12) : '指挥官',
            avatar: typeof o.profile.avatar === 'string' ? o.profile.avatar : ''
          };
        }
        o.presets.forEach((p, i) => {
          if (!p) return;
          if (p.name) base.presets[i].name = p.name;
          if (p.alloc) Object.keys(base.presets[i].alloc).forEach(k => {
            if (Number.isFinite(p.alloc[k])) base.presets[i].alloc[k] = p.alloc[k];
          });
          if (p.slots) SLOT_KEYS.forEach(k => {
            if (!p.slots[k]) return;
            const dst = base.presets[i].slots[k];
            if (MODES[p.slots[k].mode]) dst.mode = p.slots[k].mode;
            if (Array.isArray(p.slots[k].blocks)) dst.blocks = migrateBlocks(p.slots[k].blocks);
          });
        });
      } else if (o && o.slots) {
        base.sensitivity = Number.isFinite(o.sensitivity) ? o.sensitivity : 1;
        base.weapon = o.weapon || 'rifle';
        base.sound = o.sound !== false;
        base.activeSlot = o.activeSlot || 's1';
        base.keys = normalizeKeys(o.keys);
        base.map = o.map; base.mode = o.mode;
        SLOT_KEYS.forEach(k => {
          if (o.slots[k] && Array.isArray(o.slots[k].blocks)) base.presets[0].slots[k].blocks = migrateBlocks(o.slots[k].blocks);
        });
        if (o.alloc) Object.keys(base.presets[0].alloc).forEach(k => {
          if (Number.isFinite(o.alloc[k])) base.presets[0].alloc[k] = o.alloc[k];
        });
      }
    } catch (e) {}
  }
  save = base;
  KEYMAP = normalizeKeys(save.keys);
  save.keys = Object.assign({}, KEYMAP);
  save.presets.forEach(p => SLOT_KEYS.forEach(k => ensureMain(p.slots[k])));
  if (save.mode === 'pve' || save.mode === 'online') save.mode = 'endless';
  if (save.mode !== 'practice' && save.mode !== 'endless') save.mode = 'endless';
  if (save.map !== 'town' && save.map !== 'yard') save.map = 'town';
  if (!WEAPONS[save.weapon]) save.weapon = 'rifle';
  if (!save.slots[save.activeSlot]) save.activeSlot = 's1';
}
function persist() { try { localStorage.setItem('codefront_save_v106', JSON.stringify(save)); } catch (e) {} }
function selectPreset(i) {
  i = clamp(i, 0, 2);
  if (i === save.preset) return;
  save.preset = i;
  persist();
  renderPresets(); renderSlotTabs(); renderCanvas(); renderCode(); renderAlloc();
}

function positivePoints() { return Object.values(save.alloc).reduce((s, v) => s + Math.max(0, v), 0); }
let tuning = { hp: 0, stamina: 0, energy: 0, used: 0, credit: 0 };
function computeStats() {
  const a = save.alloc;
  return {
    hpMax: clamp(100 + a.hp * 6 + tuning.hp, 40, 190),
    speed: clamp(1 + a.speed * 0.06, 0.7, 1.3),
    damage: clamp(1 + a.damage * 0.08, 0.7, 1.6),
    energyMax: clamp(100 + a.energy * 10 + tuning.energy, 40, 190),
    stMax: clamp(100 + tuning.stamina, 30, 180),
    guardReduce: Math.min(0.3, a.stability * 0.06)
  };
}

let state = 'menu';
loadSave();
const HUD_IDS = ['hudStats', 'hudDock', 'slotBar', 'crosshair', 'aimHint', 'dmgOverlay', 'lowHp', 'scope', 'hitmarker', 'adsReticle'];

/* ================= 编辑器：积木渲染 ================= */
function probeSelect(blk, attr) {
  return `<select data-f="varId">${PROBES.map(p =>
    `<option value="${p.id}" ${blk.varId === p.id ? 'selected' : ''}>${p.en}</option>`).join('')}</select>`;
}

function blockHTML(blk, def) {
  const v = blk.value;
  switch (blk.id) {
    case 'inc': return `<span class="kw">#include</span> <span class="dim">&lt;</span><select data-f="value">${['iostream', 'battle.h', 'counter.h'].map(x => `<option ${blk.value === x ? 'selected' : ''}>${x}</option>`).join('')}</select><span class="dim">&gt;</span>`;
    case 'using': return `<span class="kw">using namespace</span> <select data-f="value">${['std', 'battle'].map(x => `<option ${blk.value === x ? 'selected' : ''}>${x}</option>`).join('')}</select><span class="dim">;</span>`;
    case 'var': {
      const st = blk.stat || 'hp';
      return `<span class="kw">int</span> ${statSelect(blk)} <span class="eq">=</span><span class="dim">self.</span><span class="pw">${st}()</span><span class="dim">;</span>`;
    }
    case 'varref': return statSelect(blk);
    case 'r_hp': case 'r_st': return statSelect(blk);
    case 'r_en': return statSelect(blk);
    case 'r_dist': case 'r_lock':
      return `${probeSelect(blk)}`;
    case 'r_num': return `<input type="number" data-f="value" value="${v ?? 80}">`;
    case 'r_bool': return `<select data-f="value">${['true', 'false'].map(x => `<option ${blk.value === x ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    case 'cmp': return `${probeSelect(blk)} <select data-f="op">${OPS.map(o => `<option ${blk.op === o ? 'selected' : ''}>${o}</option>`).join('')}</select> <input type="number" data-f="value" value="${v ?? 40}">`;
    case 'arith': return `<span class="dim">(</span><input type="number" data-f="an" value="${blk.an ?? 1}"> <select data-f="op">${['+', '-', '*', '/'].map(o => `<option ${blk.op === o ? 'selected' : ''}>${o}</option>`).join('')}</select> <input type="number" data-f="bn" value="${blk.bn ?? 1}"><span class="dim">)</span>`;
    case 'logic': return `<span class="dim">(</span><select data-f="av">${['true', 'false'].map(x => `<option ${blk.av === x ? 'selected' : ''}>${x}</option>`).join('')}</select> <select data-f="op">${['&&', '||'].map(o => `<option ${blk.op === o ? 'selected' : ''}>${o}</option>`).join('')}</select> <select data-f="bv">${['true', 'false'].map(x => `<option ${blk.bv === x ? 'selected' : ''}>${x}</option>`).join('')}</select><span class="dim">)</span>`;
    case 'for': return `<span class="kw">for</span> <span class="dim">(</span>int i = 0; i &lt; <input type="number" min="1" max="20" data-f="n" value="${blk.n ?? 3}">; i++<span class="dim">)</span>`;
    case 'switch': return `<span class="kw">switch</span><span class="dim">(</span>hp%<span class="dim">)</span>`;
    case 'while': return `<span class="kw">while</span> <span class="dim">(</span><select data-f="value">${['true', 'hp > 0'].map(x => `<option ${blk.value === x ? 'selected' : ''}>${x}</option>`).join('')}</select><span class="dim">)</span>`;
    case 'wait': return `<span class="kw">wait</span><span class="dim">(</span><input type="number" step="0.2" data-f="value" value="${v ?? 1}"><span class="dim">)</span><span class="cn">秒</span>`;
    case 'break': return `<span class="kw">break</span><span class="dim">;</span>`;
    case 'return': return `<span class="kw">return</span><span class="dim">;</span>`;
    case 'assign': return `<span class="dim">/* 已停用 */</span>`;
    case 'mod': {
      const tg = blk.target || 'hp';
      return `<span class="kw">adjust</span><span class="dim">(</span><select data-f="target">${STATS.map(x =>
        `<option value="${x.id}" ${tg === x.id ? 'selected' : ''}>${x.en}</option>`).join('')}</select><span class="dim">,</span> <input type="number" step="1" min="-12" max="12" data-f="value" value="${v ?? 6}"><span class="dim">)</span>`;
    }
    case 'melee': return `<span class="pw">melee</span><span class="dim">()</span>`;
    case 'shoot': return `<span class="pw">shoot</span><span class="dim">()</span>`;
    case 'blink': return `<span class="pw">blink</span><span class="dim">(</span><input type="number" min="1" max="10" data-f="value" value="${v ?? 8}"><span class="dim">)</span>`;
    case 'phase': return `<span class="pw">phase</span><span class="dim">(</span><input type="number" min="1" max="8" data-f="value" value="${v ?? 4}"><span class="dim">)</span>`;
    case 'heal': return `<span class="pw">heal</span><span class="dim">(</span><input type="number" data-f="value" value="${v ?? 25}"><span class="dim">)</span>`;
    case 'dash': return `<span class="pw">dash</span><span class="dim">()</span>`;
    case 'retreat': return `<span class="pw">retreat</span><span class="dim">()</span>`;
    case 'guard': return `<span class="pw">guard</span><span class="dim">()</span>`;
    case 'hold': return `<span class="pw">counter.hold</span><span class="dim">(</span><span>enemy</span><span class="dim">,</span> <input type="number" step="1" data-f="value" value="${v ?? 2}"><span class="dim">)</span><span class="cn">秒</span>`;
    case 'breakLoop': return `<span class="pw">counter.breakLoop</span><span class="dim">()</span>`;
    case 'note': return `<span class="dim">//</span> <input type="text" data-f="text" value="${esc(blk.text || '')}">`;
    default: return esc(def.en || '');
  }
}

function renderRail() {
  const rail = $('catRail');
  rail.innerHTML = '';
  CATS.forEach(cat => {
    const m = CAT_META[cat];
    const n = BLOCKS.filter(b => b.cat === cat).length;
    const b = document.createElement('button');
    b.className = 'rail-btn' + (activeCat === cat ? ' on' : '');
    b.style.setProperty('--c', m.color);
    b.innerHTML = `${m.cn}<span class="n">${n} 块</span>`;
    b.addEventListener('click', () => { activeCat = cat; renderRail(); renderLib(); });
    rail.appendChild(b);
  });
}

function renderLib() {
  const lib = $('blockLib');
  const meta = CAT_META[activeCat];
  $('libTitle').textContent = `${meta.cn} · ${BLOCKS.filter(b => b.cat === activeCat && !b.hidden).length} 块`;
  $('libTip').textContent = activeCat === 'note'
    ? '注释块不参与执行，用来解释这段程序的意图。'
    : '拖动积木到中间画布落位；不方便拖动时，点一下也会加到当前程序末尾。';
  lib.innerHTML = '';
  BLOCKS.filter(b => b.cat === activeCat && !b.hidden).forEach(def => {
    const el = document.createElement('div');
    el.className = `lib-block s-${def.shape}`;
    el.style.setProperty('--c', meta.color);
    el.innerHTML = `${esc(def.en)}<span class="cn">${def.cn}</span>`;
    el.addEventListener('pointerdown', ev => startDrag(ev, { kind: 'new', def, fromLib: true }));
    el.addEventListener('contextmenu', ev => { ev.preventDefault(); openCtx(def, null, ev); });
    attachLongPress(el, ev => openCtx(def, null, ev));
    lib.appendChild(el);
  });
}

/* ---------- 块查找 / 增删 ---------- */
function findBlock(list, uid) {
  for (const b of list) {
    if (b._uid === uid) return b;
    for (const l of childLists(b)) {
      const f = findBlock(l, uid);
      if (f) return f;
    }
  }
  return null;
}
function removeBlock(list, uid) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]._uid === uid) { list.splice(i, 1); return true; }
    for (const l of childLists(list[i])) if (removeBlock(l, uid)) return true;
  }
  return false;
}
function findHostListByUid(list, uid) {
  for (const b of list) {
    if (b._uid === uid) return list;
    for (const l of childLists(b)) {
      const f = findHostListByUid(l, uid);
      if (f) return f;
    }
  }
  return null;
}

/* ---------- 右键菜单（说明 + 注释） ---------- */
let ctxTarget = null, ctxDef = null;
function openCtx(def, blk, ev) {
  ctxTarget = blk; ctxDef = def;
  $('ctxName').textContent = blk ? blockCode(blk) : (def.en || def.cn);
  $('ctxDesc').textContent = def.desc || '';
  const box = $('ctxComment');
  box.value = blk ? (blk.comment || '') : '';
  box.placeholder = blk ? '给这块积木写一句注释…' : '先在画布中选中一块积木才能添加注释';
  box.disabled = !blk;
  $('ctxCopy').style.display = blk ? '' : 'none';
  $('ctxDelete').style.display = blk ? '' : 'none';
  $('ctxSave').textContent = blk ? (blk.comment ? '更新注释' : '添加注释') : '关闭';
  const menu = $('ctxMenu');
  menu.classList.remove('hidden');
  const w = 300, h = 230;
  menu.style.left = Math.min(ev.clientX, window.innerWidth - w - 10) + 'px';
  menu.style.top = Math.min(ev.clientY, window.innerHeight - h - 10) + 'px';
}
function closeCtx() { $('ctxMenu').classList.add('hidden'); ctxTarget = null; ctxDef = null; }

function bindBlockInputs(el, blk) {
  el.querySelectorAll('select[data-f]').forEach(sel => {
    sel.addEventListener('change', () => { blk[sel.dataset.f] = sel.value; persist(); renderCanvas(); renderCode(); });
    sel.addEventListener('pointerdown', e => e.stopPropagation());
  });
  el.querySelectorAll('input[data-f]').forEach(inp => {
    inp.addEventListener('input', () => {
      const f = inp.dataset.f;
      if (inp.type === 'number' || inp.type === 'range') {
        const n = parseFloat(inp.value);
        blk[f] = Number.isFinite(n) ? n : 0;
      } else blk[f] = inp.value;
      const valEl = inp.parentElement.querySelector('.val');
      if (valEl && blk.id === 'mod') valEl.textContent = `${blk.value > 0 ? '+' : ''}${blk.value}%`;
      persist(); renderCode();
    });
    inp.addEventListener('pointerdown', e => e.stopPropagation());
  });
}

/* 条件行：if / else if 的可变字段 */
function condFields(br) {
  return `<select data-cond="varId">${PROBES.map(p =>
    `<option value="${p.id}" ${br.varId === p.id ? 'selected' : ''}>${p.en}</option>`).join('')}</select>
    <select data-cond="op">${OPS.map(o => `<option ${br.op === o ? 'selected' : ''}>${o}</option>`).join('')}</select>
    <input type="number" data-cond="value" value="${br.value ?? 40}">`;
}

function renderIfBlock(blk, def, host) {
  const el = document.createElement('div');
  el.className = 'brick c-block if-block';
  el._block = blk;
  el.dataset.uid = blk._uid;
  el.style.setProperty('--c', CAT_META[def.cat].color);
  if (!Array.isArray(blk.branches) || !blk.branches.length) {
    blk.branches = [{ varId: 'v_hp', op: '<=', value: 40, children: [] }];
  }

  blk.branches.forEach((br, i) => {
    const head = document.createElement('div');
    head.className = 'c-head';
    head.innerHTML = `<span class="kw">${i === 0 ? 'if' : 'else if'}</span><span class="dim">(</span>${condFields(br)}<span class="dim">)</span>
      <span class="cn">${i === 0 ? '如果' : '否则如果'}</span>`;
    const tools = document.createElement('span');
    tools.style.cssText = 'display:inline-flex;gap:4px;margin-left:4px';
    const add = document.createElement('button');
    add.className = 'c-tool';
    add.textContent = '+';
    add.title = i === 0 ? '增加「否则如果」分支' : '在这个分支后再加一个条件';
    add.addEventListener('pointerdown', e => e.stopPropagation());
    add.addEventListener('click', e => {
      e.stopPropagation();
      blk.branches.splice(i + 1, 0, { varId: 'v_hp', op: '<=', value: 40, children: [] });
      persist(); renderCanvas(); renderCode(); renderPresets();
    });
    tools.appendChild(add);
    if (i > 0) {
      const del = document.createElement('button');
      del.className = 'c-tool danger';
      del.textContent = '×';
      del.title = '删除这个分支';
      del.addEventListener('pointerdown', e => e.stopPropagation());
      del.addEventListener('click', e => {
        e.stopPropagation();
        blk.branches.splice(i, 1);
        persist(); renderCanvas(); renderCode(); renderPresets();
      });
      tools.appendChild(del);
    }
    head.appendChild(tools);

    head.querySelectorAll('[data-cond]').forEach(f => {
      f.addEventListener('pointerdown', e => e.stopPropagation());
      const ev = f.tagName === 'SELECT' ? 'change' : 'input';
      f.addEventListener(ev, () => {
        if (f.dataset.cond === 'value') br.value = parseFloat(f.value) || 0;
        else br[f.dataset.cond] = f.value;
        persist(); renderCode(); renderPresets();
      });
    });

    const body = document.createElement('div');
    body.className = 'c-body';
    body._list = br.children;
    if (!br.children.length) body.dataset.empty = '1';
    renderList(br.children, body);

    head.addEventListener('pointerdown', ev => startDrag(ev, { kind: 'move', blk, def }));
    attachLongPress(head, ev => openCtx(def, blk, ev));
    el.appendChild(head);
    el.appendChild(body);
  });

  if (Array.isArray(blk.elseChildren)) {
    const row = document.createElement('div');
    row.className = 'c-else';
    row.innerHTML = `<span class="kw">else</span><span class="cn">否则</span>`;
    const del = document.createElement('button');
    del.className = 'c-tool danger';
    del.textContent = '×';
    del.title = '删除否则分支';
    del.addEventListener('pointerdown', e => e.stopPropagation());
    del.addEventListener('click', e => {
      e.stopPropagation();
      blk.elseChildren = null;
      persist(); renderCanvas(); renderCode(); renderPresets();
    });
    row.appendChild(del);
    const body = document.createElement('div');
    body.className = 'c-body';
    body._list = blk.elseChildren;
    if (!blk.elseChildren.length) body.dataset.empty = '1';
    renderList(blk.elseChildren, body);
    el.appendChild(row);
    el.appendChild(body);
  } else {
    const addRow = document.createElement('div');
    addRow.className = 'c-add-row';
    const btn = document.createElement('button');
    btn.className = 'c-tool c-add';
    btn.textContent = '+ 否则';
    btn.addEventListener('pointerdown', e => e.stopPropagation());
    btn.addEventListener('click', e => {
      e.stopPropagation();
      blk.elseChildren = [];
      persist(); renderCanvas(); renderCode(); renderPresets();
    });
    addRow.appendChild(btn);
    el.appendChild(addRow);
  }

  const foot = document.createElement('div');
  foot.className = 'c-foot';
  el.appendChild(foot);
  return el;
}

function renderSwitchBlock(blk, def) {
  const el = document.createElement('div');
  el.className = 'brick c-block if-block';
  el._block = blk;
  el.dataset.uid = blk._uid;
  el.style.setProperty('--c', CAT_META[def.cat].color);
  if (!Array.isArray(blk.branches) || blk.branches.length !== 3) {
    blk.branches = [{ label: '高', children: [] }, { label: '中', children: [] }, { label: '低', children: [] }];
  }
  const top = document.createElement('div');
  top.className = 'c-head';
  top.innerHTML = `<span class="kw">switch</span><span class="dim">(</span>hp%<span class="dim">)</span><span class="cn">生命分档</span>`;
  top.addEventListener('pointerdown', ev => startDrag(ev, { kind: 'move', blk, def }));
  attachLongPress(top, ev => openCtx(def, blk, ev));
  el.appendChild(top);
  const cases = [
    ['case 2', '生命 &gt; 66%', '高'],
    ['case 1', '33% ~ 66%', '中'],
    ['case 0', '&lt; 33%', '低']
  ];
  blk.branches.forEach((br, i) => {
    const head = document.createElement('div');
    head.className = 'c-head';
    head.innerHTML = `<span class="kw">${cases[i][0]}</span><span class="dim">:</span> <span class="cn">${cases[i][2]}</span>`;
    br.children = br.children || [];
    const body = document.createElement('div');
    body.className = 'c-body';
    body._list = br.children;
    if (!br.children.length) body.dataset.empty = '1';
    renderList(br.children, body);
    head.addEventListener('pointerdown', ev => startDrag(ev, { kind: 'move', blk, def }));
    attachLongPress(head, ev => openCtx(def, blk, ev));
    el.appendChild(head);
    el.appendChild(body);
  });
  const foot = document.createElement('div');
  foot.className = 'c-foot';
  el.appendChild(foot);
  return el;
}

/* 递归渲染积木链 */
function renderList(list, host) {
  list.forEach(blk => {
    const def = BLOCK_MAP[blk.id];
    if (!def) return;
    if (blk.id === 'if') {
      host.appendChild(renderIfBlock(blk, def, host));
      return;
    }
    if (blk.id === 'switch') { host.appendChild(renderSwitchBlock(blk, def)); return; }
    if (blk.id === 'main') {
      const el = document.createElement('div');
      el.className = 'brick c-block main-block';
      el._block = blk;
      el.dataset.uid = blk._uid;
      el.style.setProperty('--c', CAT_META[def.cat].color);
      const head = document.createElement('div');
      head.className = 'c-head main-head';
      head.innerHTML = `<span class="hat-ic">▶</span><span class="kw">int main()</span>
        <span class="cn">主循环</span><span class="main-badge">唯一</span>`;
      const body = document.createElement('div');
      body.className = 'c-body';
      body._list = blk.children;
      if (!blk.children.length) body.dataset.empty = '1';
      renderList(blk.children, body);
      const foot = document.createElement('div');
      foot.className = 'c-foot';
      el.appendChild(head);
      el.appendChild(body);
      el.appendChild(foot);
      attachLongPress(head, ev => openCtx(def, blk, ev));
      bindBlockInputs(el, blk);
      host.appendChild(el);
      return;
    }
    const el = document.createElement('div');
    el._block = blk;
    el.dataset.uid = blk._uid;

    if (def.shape === 'wrap') {
      el.className = 'brick c-block';
      el.style.setProperty('--c', CAT_META[def.cat].color);
      const head = document.createElement('div');
      head.className = 'c-head';
      head.innerHTML = blockHTML(blk, def) + `<span class="cn">${def.cn}</span>`;
      const body = document.createElement('div');
      body.className = 'c-body';
      body._list = blk.children;
      if (!blk.children.length) body.dataset.empty = '1';
      renderList(blk.children, body);
      el.appendChild(head);
      el.appendChild(body);
      const foot = document.createElement('div');
      foot.className = 'c-foot';
      el.appendChild(foot);
      head.addEventListener('pointerdown', ev => startDrag(ev, { kind: 'move', blk, def }));
      attachLongPress(head, ev => openCtx(def, blk, ev));
    } else {
      el.className = `brick k-${def.cat} s-${def.shape}`;
      el.style.setProperty('--c', CAT_META[def.cat].color);
      el.innerHTML = blockHTML(blk, def) + (def.shape === 'stack' ? `<span class="cn">${def.cn}</span>` : '');
      el.draggable = false;
      el.addEventListener('pointerdown', ev => startDrag(ev, { kind: 'move', blk, def }));
      attachLongPress(el, ev => openCtx(def, blk, ev));
    }

    if (blk.comment) {
      const bub = document.createElement('span');
      bub.className = 'bub has';
      bub.textContent = '//';
      bub.title = blk.comment;
      bub.addEventListener('click', ev => { ev.stopPropagation(); openCtx(def, blk, ev); });
      (el.classList.contains('c-block') ? el.querySelector('.c-head') : el).appendChild(bub);
    }
    el.addEventListener('contextmenu', ev => { ev.preventDefault(); ev.stopPropagation(); openCtx(def, blk, ev); });
    bindBlockInputs(el, blk);
    host.appendChild(el);
  });
}

function renderCanvas() {
  const area = $('canvasArea');
  area.innerHTML = '';
  const slot = save.slots[save.activeSlot];

  ensureMain(slot);
  const hasInc = slot.blocks.some(b => b && b.id === 'inc');
  const hasUse = slot.blocks.some(b => b && b.id === 'using');
  if (!hasInc || !hasUse) {
    const pre = document.createElement('div');
    pre.className = 'preamble';
    pre.innerHTML = `<span class="pm-tag">还差开头</span>
      ${hasInc ? '' : '<span class="pm-code"><b>#include</b> &lt;iostream&gt;</span>'}
      ${hasUse ? '' : '<span class="pm-code"><b>using namespace</b> std;</span>'}
      <span class="pm-hint">把左侧「头文件」拖到画布最外层</span>`;
    area.appendChild(pre);
  }

  area._list = slot.blocks;
  renderList(slot.blocks, area);
  renderModeSwitch();
}

/* ---------- 拖拽引擎（pointer 事件，鼠标与触屏通用） ---------- */
let drag = null;
let dragStartTimer = null;

function attachLongPress(el, cb) {
  let timer = null, sx = 0, sy = 0;
  el.addEventListener('pointerdown', ev => {
    if (ev.pointerType !== 'touch') return;
    sx = ev.clientX; sy = ev.clientY;
    timer = setTimeout(() => {
      timer = null;
      if (drag) { drag.cancelled = true; endDrag(null); }
      cb({ clientX: sx, clientY: sy, preventDefault() {} });
    }, 480);
  });
  const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointermove', ev => {
    if (timer && (Math.abs(ev.clientX - sx) > 10 || Math.abs(ev.clientY - sy) > 10)) cancel();
  });
}

/* 拖到左侧：模糊成删除区 */
function leftDropZone() {
  const rail = $('catRail'), lib = document.querySelector('.lib-panel');
  if (!rail || !lib) return null;
  const r = rail.getBoundingClientRect(), l = lib.getBoundingClientRect();
  const top = Math.min(r.top, l.top) - 5;
  return { x: Math.min(r.left, l.left) - 4, y: top, w: Math.max(r.right, l.right) + 6, h: Math.max(r.bottom, l.bottom) - top + 5 };
}
function inLeftZone(x, y) {
  const z = leftDropZone();
  if (!z || z.w <= 60) return false;
  return x < z.x + z.w && x > z.x - 30 && y > z.y - 20 && y < z.y + z.h + 20;
}
let trashTimer = null;
function showTrash(on, armed) {
  const el = $('trashLayer');
  if (!el) return;
  const z = leftDropZone();
  if (on && z) {
    el.style.left = z.x + 'px';
    el.style.top = z.y + 'px';
    el.style.width = z.w + 'px';
    el.style.height = z.h + 'px';
    if (el.classList.contains('hidden')) {
      el.classList.remove('hidden');
      requestAnimationFrame(() => el.classList.add('show'));
    } else el.classList.add('show');
    el.classList.toggle('armed', !!armed);
    const tip = el.querySelector('p');
    if (tip) tip.textContent = armed ? '松手删除' : '拖到这里删除';
    clearTimeout(trashTimer);
  } else {
    el.classList.remove('show', 'armed');
    clearTimeout(trashTimer);
    trashTimer = setTimeout(() => el.classList.add('hidden'), 200);
  }
}
function deleteByUid(uid) {
  const root = save.slots[save.activeSlot].blocks;
  if (uid === (root[0] && root[0]._uid)) { toast('主循环不能删除'); return false; }
  if (!removeBlock(root, uid)) return false;
  persist(); renderCanvas(); renderCode(); renderPresets();
  toast('积木已删除');
  return true;
}

let lastWheelTs = 0;
window.addEventListener('wheel', () => { lastWheelTs = performance.now(); }, { passive: true, capture: true });
function startDrag(ev, payload) {
  if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
  if (ev.target.closest('input, select, textarea, button')) return;
  drag = Object.assign({}, payload, {
    startX: ev.clientX, startY: ev.clientY, moved: false, ghost: null, cancelled: false
  });
  window.addEventListener('pointermove', onDragMove, { passive: false });
  window.addEventListener('pointerup', onDragEnd);
  window.addEventListener('pointercancel', onDragEnd);
}

function makeGhost(ev) {
  const g = document.createElement('div');
  g.className = 'drag-ghost';
  g.style.background = 'var(--c)';
  g.style.setProperty('--c', CAT_META[drag.def.cat].color);
  g.textContent = drag.def.en;
  document.body.appendChild(g);
  drag.ghost = g;
  moveGhost(ev.clientX, ev.clientY);
}
function moveGhost(x, y) {
  if (drag && drag.ghost) { drag.ghost.style.left = x + 'px'; drag.ghost.style.top = y + 'px'; }
}
function onDragMove(ev) {
  if (!drag || drag.cancelled) return;
  const dist = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
  if (!drag.moved && dist < 6) return;
  if (!drag.moved) { drag.moved = true; makeGhost(ev); }
  ev.preventDefault();
  moveGhost(ev.clientX, ev.clientY);
  if (drag.kind === 'move') {
    const over = inLeftZone(ev.clientX, ev.clientY);
    drag.overTrash = over;
    showTrash(true, over);
    if (over) { paintDrop(null); return; }
  }
  paintDrop(planDrop(ev.clientX, ev.clientY));
}
function onDragEnd(ev) {
  if (!drag) return;
  const d = drag;
  const x = ev ? ev.clientX : d.startX, y = ev ? ev.clientY : d.startY;
  const wasMoved = d.moved, cancelled = d.cancelled;
  endDrag(d);
  if (cancelled) return;
  if (!wasMoved) {
    if (performance.now() - lastWheelTs < 320) return;
    if (d.kind === 'new' && d.fromLib) appendBlock(d.def);
    return;
  }
  if (d.kind === 'move' && d.overTrash && d.blk) {
    deleteByUid(d.blk._uid);
    return;
  }
  applyDrop(d, x, y);
}
function endDrag(d) {
  if (drag && drag.ghost) drag.ghost.remove();
  showTrash(false);
  drag = null;
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', onDragEnd);
  window.removeEventListener('pointercancel', onDragEnd);
  clearDropLine();
}
function clearDropLine() {
  const l = $('dropLine');
  if (l) l.remove();
  document.querySelectorAll('.drop-inside').forEach(e => e.classList.remove('drop-inside'));
}
function listDepth(el) {
  let n = 0, p = el;
  while (p) { if (p.classList && p.classList.contains('c-body')) n++; p = p.parentElement; }
  return n;
}
function dropContainers() {
  const area = $('canvasArea');
  const out = [];
  area.querySelectorAll('.c-body').forEach(el => {
    const host = el.closest('.c-block');
    const blk = host && host._block;
    if (blk && el._list) out.push({ el, list: el._list });
  });
  return out;
}
function planDrop(x, y) {
  let best = null, bestDepth = -1;
  dropContainers().forEach(c => {
    if (!c.list) return;
    const r = c.el.getBoundingClientRect();
    if (x >= r.left - 30 && x <= r.right + 30 && y >= r.top - 8 && y <= r.bottom + 8) {
      const d = listDepth(c.el);
      if (d >= bestDepth) { bestDepth = d; best = c; }
    }
  });
  if (!best) return null;
  const bricks = Array.from(best.el.children).filter(el => el.classList && el.classList.contains('brick'));
  let index = bricks.length;
  for (let i = 0; i < bricks.length; i++) {
    const r = bricks[i].getBoundingClientRect();
    if (y < r.top + r.height * 0.55) { index = i; break; }
  }
  return { container: best.el, list: best.list, index, bricks };
}
function paintDrop(plan) {
  clearDropLine();
  if (!plan) return;
  const line = document.createElement('div');
  line.className = 'drop-line';
  line.id = 'dropLine';
  const ref = plan.bricks[plan.index] || null;
  if (ref) plan.container.insertBefore(line, ref);
  else plan.container.appendChild(line);
}
function appendBlock(def) {
  if (def.id === 'main') { toast('每个技能只能有一个主循环'); return; }
  if (HEADER_IDS.includes(def.id)) {
    const root = save.slots[save.activeSlot].blocks;
    const m = ensureMain(save.slots[save.activeSlot]);
    root.splice(root.indexOf(m), 0, makeBlock(def.id));
    persist(); renderCanvas(); renderCode(); renderPresets();
    toast(`已加入 ${def.en}`);
    return;
  }
  const list = ensureMain(save.slots[save.activeSlot]).children;
  list.push(makeBlock(def.id));
  persist(); renderCanvas(); renderCode(); renderPresets();
  toast(`已加入 ${def.en}`);
}
function applyDrop(d, x, y) {
  const slotKey = save.activeSlot;
  const mainBlk = ensureMain(save.slots[slotKey]);
  const root = mainBlk.children;
  const fallback = { list: root, index: root.length };
  if (d.def && d.def.id === 'main') { toast('每个技能只能有一个主循环'); renderCanvas(); return; }
  if (d.kind === 'new' && d.def && HEADER_IDS.includes(d.def.id)) {
    const r = save.slots[slotKey].blocks;
    r.splice(r.indexOf(mainBlk), 0, makeBlock(d.def.id));
    persist(); renderCanvas(); renderCode(); renderPresets();
    return;
  }
  const plan = planDrop(x, y) || fallback;
  const list = plan.list || fallback.list;
  let index = clamp(plan.index != null ? plan.index : list.length, 0, list.length);
  if (d.kind === 'new') {
    list.splice(index, 0, makeBlock(d.def.id));
  } else if (d.kind === 'move' && d.blk) {
    const oldHost = findHostListByUid(root, d.blk._uid);
    if (oldHost === list) {
      const oldIdx = oldHost.indexOf(d.blk);
      if (oldIdx === index || oldIdx === index - 1) { renderCanvas(); return; }
      oldHost.splice(oldIdx, 1);
      if (oldIdx < index) index--;
    } else {
      removeBlock(root, d.blk._uid);
      if (oldHost && list === oldHost && oldHost.indexOf(d.blk) === -1) index = clamp(index, 0, -1 + 1);
    }
    list.splice(clamp(index, 0, list.length), 0, d.blk);
  }
  persist(); renderCanvas(); renderCode(); renderPresets();
}

/* ---------- 技能页签 / 启动方式 ---------- */
function renderSlotTabs() {
  const hook = $('codeHook');
  if (hook) hook.textContent = 'main()';
  [$('slotTabs'), $('menuSlotTabs')].forEach(box => {
    if (!box) return;
    box.innerHTML = '';
    SLOT_KEYS.forEach(k => {
      const slot = save.slots[k];
      const b = document.createElement('button');
      b.innerHTML = `${SLOT_LABEL[k]}<em>${MODES[slot.mode] ? MODES[slot.mode].cn : '开关'}</em>`;
      b.className = save.activeSlot === k ? 'on' : '';
      b.addEventListener('click', () => {
        save.activeSlot = k; persist();
        renderSlotTabs(); renderCanvas(); renderCode(); renderPresets();
      });
      box.appendChild(b);
    });
  });
  const hint = $('codeHint');
  if (hint) hint.textContent = MODES[save.slots[save.activeSlot].mode].tip;
  const ct = $('canvasTitle');
  if (ct) {
    const nm = save.slots[save.activeSlot].name;
    const extra = nm && nm !== SLOT_LABEL[save.activeSlot] ? nm : '程序';
    ct.textContent = `${SLOT_LABEL[save.activeSlot]} · ${extra}`;
  }
  const ch = $('codeHook');
  if (ch) ch.textContent = 'main()';
  renderSlotBar();
}

function renderModeSwitch() {
  const box = $('modeSwitch');
  if (!box) return;
  const mode = save.slots[save.activeSlot].mode;
  box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
}

function setSkillMode(mode) {
  const slot = save.slots[save.activeSlot];
  if (!MODES[mode] || slot.mode === mode) return;
  slot.mode = mode;
  persist();
  renderModeSwitch(); renderSlotTabs(); renderPresets(); renderCode();
}

/* ---------- 行数 / 语法检查 / 代码生成 ---------- */
function staticAdjust(list) {
  let n = 0;
  (list || []).forEach(b => {
    if (!b) return;
    if (b.id === 'mod') n += Math.abs(Number(b.value) || 0);
    childLists(b).forEach(l => { n += staticAdjust(l); });
  });
  return n;
}
function costOfBlocks(list) {
  let n = 0;
  (list || []).forEach(b => {
    if (!b || !BLOCK_MAP[b.id]) return;
    if (b.id === 'main') { childLists(b).forEach(l => { n += costOfBlocks(l); }); return; }
    if (b.id === 'inc' || b.id === 'using' || b.id === 'note') return;
    n += 1;
    childLists(b).forEach(l => { n += costOfBlocks(l); });
  });
  return n;
}
function programCost(key) { return costOfBlocks(save.slots[key].blocks); }

function probeCode(blk) {
  const p = PROBES.find(x => x.id === blk.varId) || PROBES.find(x => x.stat === blk.stat) || PROBES[0];
  if (p.stat) return p.stat;
  return `${p.owner || 'self'}.${p.fn}()`;
}
function statSelect(blk) {
  const cur = blk.stat || 'hp';
  return `<select data-f="stat">${STATS.map(x =>
    `<option value="${x.id}" ${cur === x.id ? 'selected' : ''}>${x.en}</option>`).join('')}</select>`;
}
function condCode(c) {
  const p = PROBES.find(x => x.id === c.varId) || PROBES[0];
  const left = p.stat || `${p.owner || 'self'}.${p.fn}()`;
  const v = Number.isFinite(Number(c.value)) ? Number(c.value) : 0;
  return `${left} ${c.op || '<='} ${v}`;
}
function blockCode(blk) {
  const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  switch (blk.id) {
    case 'inc': return `#include <${blk.value || 'iostream'}>`;
    case 'using': return `using namespace ${blk.value || 'std'};`;
    case 'var': { const st = blk.stat || 'hp'; return `int ${st} = self.${st}();`; }
    case 'varref': return `${blk.stat || 'hp'}`;
    case 'r_num': return `${n(blk.value)}`;
    case 'r_bool': return `${blk.value || 'true'}`;
    case 'r_hp': case 'r_st': case 'r_en': case 'r_dist': case 'r_lock':
    case 'r_ex': case 'r_ez': case 'r_eyaw': return probeCode(blk);
    case 'cmp': return `${probeCode(blk)} ${blk.op || '<='} ${n(blk.value)}`;
    case 'arith': return `(${n(blk.an)} ${blk.op || '+'} ${n(blk.bn)})`;
    case 'logic': return `(${blk.av || 'true'} ${blk.op || '&&'} ${blk.bv || 'false'})`;
    case 'not': return `!(${blk.value || 'false'})`;
    case 'if': return `if (${condCode((blk.branches || [])[0] || {})})`;
    case 'for': return `for (int i = 0; i < ${Math.max(1, Math.min(20, blk.n | 0 || 3))}; i++)`;
    case 'switch': return `switch (self.hp() * 100 / self.maxHp())`;
    case 'while': return `while (${blk.value || 'true'})`;
    case 'wait': return `wait(${n(blk.value).toFixed(1)});`;
    case 'break': return 'break;';
    case 'return': return 'return;';
    case 'assign': return `${blk.vname || 'x'} ${blk.aop || '='} ${blk.expr || '0'};`;
    case 'mod': return `adjust( ${blk.target || 'hp'}, ${(blk.value ?? 6) > 0 ? '+' : ''}${n(blk.value ?? 6)} );`;
    case 'melee': return 'melee();';
    case 'shoot': return 'shoot();';
    case 'blink': return `blink(${n(blk.value)});`;
    case 'phase': return `phase(${n(blk.value)});`;
    case 'heal': return `heal(${n(blk.value)});`;
    case 'dash': return 'dash();';
    case 'retreat': return 'retreat();';
    case 'guard': return 'guard();';

    case 'smoke': return 'smoke();';
    case 'flash': return 'flash();';
    case 'grenade': return 'grenade();';
    case 'walk': return 'walk();';
    case 'slide': return 'slide();';
    case 'drift': return 'drift();';
    case 'hold': return `counter.hold(enemy, ${n(blk.value)});`;
    case 'breakLoop': return 'counter.breakLoop();';
    case 'note': return `// ${blk.text || ''}`;
    default: return '';
  }
}

/* 生成完整程序（含头文件与 main），同时做语法检查 */
function compileProgram(key) {
  const slot = save.slots[key];
  const incs = [], uses = [];
  const collect = list => list.forEach(b => {
    if (!b || !BLOCK_MAP[b.id]) return;
    if (b.id === 'inc') { const v = b.value || 'iostream'; if (!incs.includes(v)) incs.push(v); return; }
    if (b.id === 'using') { const v = b.value || 'std'; if (!uses.includes(v)) uses.push(v); return; }
    childLists(b).forEach(collect);
  });
  collect(slot.blocks);
  const warns = [];
  if (!incs.length) warns.push('还没放「头文件」：把它拖到画布最外层，程序才从 #include 开始（不拖也能跑，但不像一份完整的 C++）');
  if (!uses.length) warns.push('还没放「命名空间」：拖一块 using namespace std; 到最外层，函数名才不用加前缀');

  const lines = [];
  const errs = [];
  const push = (t, uid) => { lines.push({ t, uid: uid || null }); return lines.length - 1; };
  incs.forEach(x => push(`#include <${x}>`));
  uses.forEach(x => push(`using namespace ${x};`));
  push('');
  push('int main() {', null);

  const declared = new Set();
  let statSpent = 0;
  const bad = (idx, uid, msg) => errs.push({ line: idx + 1, uid, msg });
  const checkRefs = (code, idx, uid) => {
    const hit = code.match(/\b(hp|stamina|energy)\b/g) || [];
    const miss = [...new Set(hit)].filter(nm => !declared.has(nm));
    if (miss.length) bad(idx, uid, `未声明属性「${miss.join('、')}」：先拖一块「声明属性」再用它`);
  };

  const emit = (list, depth) => {
    const pad = '  '.repeat(depth);
    list.forEach(blk => {
      const def = BLOCK_MAP[blk.id];
      if (!def) return;
      if (blk.id === 'inc' || blk.id === 'using') return;
      const uid = blk._uid;

      if (blk.id === 'if') {
        const brs = Array.isArray(blk.branches) && blk.branches.length ? blk.branches : [];
        if (!brs.length) { bad(push(pad + 'if ( ) {', uid), uid, 'if 缺少条件分支'); }
        brs.forEach((br, i) => {
          const cond = condCode(br);
          const head = i === 0 ? `${pad}if (${cond}) {` : `${pad}} else if (${cond}) {`;
          const li = push(head, uid);
          checkRefs(cond, li, uid);
          if (!br.children.length) bad(li, uid, '这个 if 分支还是空的，拖一块积木进空腔');
          emit(br.children, depth + 1);
        });
        if (Array.isArray(blk.elseChildren)) {
          push(`${pad}} else {`, uid);
          emit(blk.elseChildren, depth + 1);
        }
        push(pad + '}', uid);
        return;
      }
      if (blk.id === 'for') {
        const cnt = Math.max(1, Math.min(20, blk.n | 0 || 3));
        const li = push(pad + `for (int i = 0; i < ${cnt}; i++) {`, uid);
        if (!blk.children || !blk.children.length) bad(li, uid, 'for 循环体为空，拖一块积木进去');
        emit(blk.children || [], depth + 1);
        push(pad + '}', uid);
        return;
      }
      if (blk.id === 'switch') {
        const brs = Array.isArray(blk.branches) && blk.branches.length === 3 ? blk.branches : [];
        push(pad + 'switch (self.hp() * 100 / self.maxHp()) {', uid);
        if (!brs.length) bad(push(pad + '}', uid), uid, '多分支需要三档 case');
        else brs.forEach((br, i) => {
          push(`${pad}  case ${2 - i}:`, uid);
          if (br.children && br.children.length) emit(br.children, depth + 2);
          push(`${pad}    break;`, uid);
        });
        push(pad + '}', uid);
        return;
      }
      if (blk.id === 'while') {
        const li = push(pad + `while (${blk.value || 'true'}) {`, uid);
        if (!blk.children.length) bad(li, uid, 'while 循环体为空，至少放一块积木');
        emit(blk.children, depth + 1);
        push(pad + '}', uid);
        return;
      }
      if (blk.id === 'var') {
        const name = blk.stat || 'hp';
        const li = push(pad + blockCode(blk), uid);
        if (declared.has(name)) bad(li, uid, `「${name}」重复声明：同一属性只能声明一次`);
        declared.add(name);
        return;
      }
      if (blk.id === 'assign') {
        const li = push(pad + blockCode(blk), uid);
        bad(li, uid, '赋值已停用：生命 / 体力 / 算力不能直接赋值，请改用「调参」');
        return;
      }
      const code = blockCode(blk);
      /* 值 / 运算块可以单独成行：当作表达式语句执行（C++ 里合法） */
      const isExprStmt = def.shape === 'reporter' || def.shape === 'diamond';
      const li = push(pad + (isExprStmt ? `(void)(${code});` : code), uid);
      if (blk.id === 'mod') {
        const step = Math.abs(Number(blk.value) || 0);
        statSpent += step;
        if (!['hp', 'stamina', 'energy'].includes(blk.target)) bad(li, uid, '只能调整生命 / 体力 / 算力');
        if (statSpent > 40) bad(li, uid, `调参总额度 40 点，这里已累计 ${statSpent} 点`);
      }
      checkRefs(code, li, uid);
      /* 表达式语句已允许，不再报错 */
    });
  };
  const mainBlk = ensureMain(slot);
  emit(mainBlk.children, 1);
  if (!mainBlk.children.length) errs.push({ line: 0, uid: null, msg: '主循环是空的：至少拖一块积木进 int main()' });
  push('}', null);

  return { lines, errs, warns, cost: costOfBlocks(slot.blocks) };
}

function highlight(code) {
  const KW = /\b(if|else|while|for|return|break|continue|void|true|false)\b/g;
  const TYPES = /\b(int|float|bool|double|char|auto)\b/g;
  const FN = /\b([A-Za-z_]\w*)\s*(?=\()/g;
  const NUM = /\b(\d+(?:\.\d+)?)\b/g;
  const PP = /(#[a-z]+)/g;
  let s = esc(code);
  s = s.replace(/(\/\/[^\n]*)/g, '<span class="tok-com">$1</span>');
  s = s.replace(/(&lt;[^&\n]*&gt;)/g, '<span class="tok-str">$1</span>');
  s = s.replace(PP, '<span class="tok-pp">$1</span>');
  s = s.replace(FN, '<span class="tok-fn">$1</span>');
  s = s.replace(KW, '<span class="tok-kw">$1</span>');
  s = s.replace(TYPES, '<span class="tok-type">$1</span>');
  s = s.replace(NUM, '<span class="tok-num">$1</span>');
  return s;
}

function renderCode() {
  const slot = save.slots[save.activeSlot];
  const { lines, errs, warns, cost } = compileProgram(save.activeSlot);
  const badSet = new Set(errs.filter(e => e.line).map(e => e.line));
  $('liveCode').innerHTML = lines.map((ln, i) =>
    `<div class="cl${badSet.has(i + 1) ? ' bad' : ''}">${ln.t ? highlight(ln.t) : '&nbsp;'}</div>`).join('');
  const plain = lines.map(l => l.t).join('\n');
  $('menuCode').textContent = plain;

  const box = $('lintBox');
  if (box) {
    if (errs.length) {
      box.innerHTML = errs.slice(0, 5).map(e =>
        `<div class="er"><b>第 ${e.line} 行</b><span>${esc(e.msg)}</span></div>`).join('');
    } else if (warns && warns.length) {
      box.innerHTML = `<div class="wn"><b>可以运行</b><span>${esc(warns[0])}</span></div>`;
    } else {
      box.innerHTML = `<div class="ok">✓ 语法检查通过 · ${cost} 行</div>`;
    }
  }
  document.querySelectorAll('.brick.has-error').forEach(el => el.classList.remove('has-error'));
  new Set(errs.map(e => e.uid).filter(Boolean)).forEach(uid => {
    const el = document.querySelector(`.brick[data-uid="${uid}"]`);
    if (el) el.classList.add('has-error');
  });

  const meta = $('skillMeta');
  if (meta) {
    const mode = slot.mode;
    const adj = staticAdjust(slot.blocks);
    const spend = mode === 'click' ? (8 + cost * 5) : (5 + cost * 3);
    meta.innerHTML = `<b>${cost}</b> 行 · ${mode === 'click' ? '每次点击' : '每秒'} <b>${spend}</b> 算力（回复 9/秒）· 调参 <b>${adj}</b>/40`;
  }
  const hint = $('codeHint');
  if (hint) hint.textContent = MODES[slot.mode].tip;
}

/* ---------- 配装方案 / 属性 ---------- */
function shortName(n) { return String(n).includes('·') ? String(n).split('·')[1].trim() : String(n); }
function beginRenamePreset(i, host) {
  const pr = save.presets[i];
  const cur = pr.name || PRESET_NAMES[i];
  const inp = document.createElement('input');
  inp.className = 'rename-input';
  inp.value = cur; inp.maxLength = 18;
  host.innerHTML = ''; host.appendChild(inp);
  inp.focus(); inp.select();
  let done = false;
  const commit = ok => {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (ok && v) { pr.name = v; persist(); toast(`已改名：${v}`); }
    renderPresets(); syncMenuPicks();
  };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(true); }
    else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
    e.stopPropagation();
  });
  inp.addEventListener('blur', () => commit(true));
  inp.addEventListener('mousedown', e => e.stopPropagation());
  inp.addEventListener('dblclick', e => e.stopPropagation());
}
function renderPresets() {
  const bar = $('presetTabs');
  if (bar) {
    bar.innerHTML = '';
    save.presets.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = i === save.preset ? 'on' : '';
      b.innerHTML = `<b>${'ABC'[i]}</b>${escapeHtml(shortName(p.name || PRESET_NAMES[i]))}`;
      b.title = '双击改名：' + (p.name || PRESET_NAMES[i]);
      b.addEventListener('click', () => selectPreset(i));
      b.addEventListener('dblclick', e => { e.preventDefault(); beginRenamePreset(i, b); });
      bar.appendChild(b);
    });
  }
  const chip = $('buildWeaponChip');
  if (chip) chip.textContent = `滚轮切换武器：${WEAPONS[save.weapon].name}`;
}

/* ---------- 现成技能 / 推荐配装 ---------- */
function mkList(ids) { return ids.map(id => makeBlock(id)); }
const SKILL_SNIPPETS = [
  { id: 'tac_smoke',   icon: '☁', name: '烟雾弹',  desc: '封视线 8 秒',      blocks: ['smoke'] },
  { id: 'tac_flash',   icon: '✷', name: '闪光弹',  desc: '致盲 2.6 秒',      blocks: ['flash'] },
  { id: 'tac_grenade', icon: '✹', name: '手雷',    desc: '落点 75 伤害',     blocks: ['grenade'] },
  { id: 'tac_walk',    icon: '👣', name: '静步',   desc: '5 秒无声移动',      blocks: ['walk'] },
  { id: 'act_blink',   icon: '✧', name: '瞬移',    desc: '朝准星闪 8 米',    blocks: ['blink'] },
  { id: 'act_phase',   icon: '✵', name: '闪现',    desc: '4 米急冲 + 无敌',  blocks: ['phase'] },
  { id: 'tac_drift',   icon: '⇢', name: '漂移',    desc: '向右横移绕枪线',    blocks: ['drift'] },
  { id: 'act_dash',    icon: '➤', name: '冲刺',    desc: '向前位移脱身',      blocks: ['dash'] },
  { id: 'act_retreat', icon: '⤺', name: '后撤',    desc: '拉开交战距离',      blocks: ['retreat'] },
  { id: 'act_heal',    icon: '✚', name: '自救',    desc: '10 算力换 22 血',   blocks: ['heal'] },
  { id: 'act_guard',   icon: '⛨', name: '格挡',    desc: '1.5 秒减伤',        blocks: ['guard'] },
  { id: 'act_shoot',   icon: '⌖', name: '射击',    desc: '朝准星打一发',      blocks: ['shoot'] },
  { id: 'act_melee',   icon: '🗡', name: '近战',    desc: '2.6 米内挥刀',      blocks: ['melee'] }
];

function openSnippetTarget(sn) {
  const box = $('presetList');
  if (!box) return;
  box.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'target-head';
  head.innerHTML = `<b>${sn.icon} ${sn.name}</b><span>选择放进哪个配装的哪个技能位（追加到主循环末尾）</span>`;
  box.appendChild(head);
  const grid = document.createElement('div');
  grid.className = 'target-grid';
  save.presets.forEach((pr, pi) => {
    const row = document.createElement('div');
    row.className = 'target-row';
    row.innerHTML = `<span class="tr-name">${escapeHtml(pr.name || PRESET_NAMES[pi])}</span>`;
    SLOT_KEYS.forEach((k, si) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'target-slot';
      const nm = pr.slots[k].name && pr.slots[k].name !== SLOT_LABEL[k] ? pr.slots[k].name : '空';
      b.innerHTML = `<b>${SLOT_LABEL[k]}</b><em>${nm}</em>`;
      b.addEventListener('click', () => applySnippet(sn, pi, k));
      row.appendChild(b);
    });
    grid.appendChild(row);
  });
  box.appendChild(grid);
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'target-back';
  back.textContent = '返回上一步';
  back.addEventListener('click', renderPresetList);
  box.appendChild(back);
  box.classList.add('targeting');
}

function renderPresetList() {
  const box = $('presetList');
  if (!box) return;
  box.classList.remove('targeting');
  box.innerHTML = '';
  const grid = document.createElement('div');
  grid.className = 'snippet-grid';
  SKILL_SNIPPETS.forEach(sn => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'snippet-item';
    el.innerHTML = `<span class="sn-ic">${sn.icon}</span><b>${sn.name}</b><em>${sn.desc}</em>`;
    el.addEventListener('click', () => {
      const main = ensureMain(save.slots[save.activeSlot]);
      const at = main.children.length;
      sn.blocks.forEach(id => { const b = makeBlock(id); if (b) main.children.push(b); });
      persist(); renderCanvas(); renderCode(); renderPresets();
      el.classList.add('sn-ok');
      setTimeout(() => el.classList.remove('sn-ok'), 420);
      Sfx.tone(560, 0.06, 'sine', 0.03, 720);
      $('presetModal').classList.add('hidden');      /* 加完就收起面板，直接看画布结果 */
      toast(`「${sn.name}」已追加到 ${SLOT_LABEL[save.activeSlot]} · 共 ${main.children.length} 块`);
      setTimeout(() => {
        const rows = document.querySelectorAll('#canvasArea .blk');
        for (let i = at; i < rows.length; i++) rows[i].classList.add('blk-new');
        if (rows[rows.length - 1]) rows[rows.length - 1].scrollIntoView({ block: 'nearest' });
      }, 50);
    });
    grid.appendChild(el);
  });
  box.appendChild(grid);
}

function applySnippet(sn, presetIdx, slotKey) {
  const main = ensureMain(save.presets[presetIdx].slots[slotKey]);
  sn.blocks.forEach(id => main.children.push(makeBlock(id)));
  save.preset = presetIdx;
  save.activeSlot = slotKey;
  persist();
  renderPresets(); renderSlotTabs(); renderCanvas(); renderCode();
  $('presetModal').classList.add('hidden');
  $('presetList').classList.remove('targeting');
  toast(`已把「${sn.name}」放进 ${PRESET_NAMES[presetIdx]} · ${SLOT_LABEL[slotKey]}`);
}

function renderAlloc() {
  const wrap = $('allocList');
  if (!wrap) return;
  wrap.innerHTML = '';
  const refs = [];
  ALLOC_DEFS.forEach(d => {
    const v = save.alloc[d.key];
    const row = document.createElement('div');
    row.className = 'alloc-row';
    row.innerHTML = `<span class="an">${d.cn}</span>
      <input type="range" min="-5" max="5" step="1" value="${v}">
      <span class="av">${v > 0 ? '+' + v : v}</span>`;
    const inp = row.querySelector('input');
    const av = row.querySelector('.av');
    inp.addEventListener('input', () => {
      let want = clamp(parseInt(inp.value, 10) || 0, -5, 5);
      const others = Object.keys(save.alloc).reduce((n, k) => n + (k === d.key ? 0 : Math.max(0, save.alloc[k])), 0);
      const maxUp = Math.max(0, Math.min(5, POINTS - others));
      if (want > maxUp) want = maxUp;
      save.alloc[d.key] = want;
      inp.value = want;
      av.textContent = want > 0 ? '+' + want : want;
      persist();
      syncAllocLimits(refs);
    });
    refs.push({ key: d.key, inp, av });
    wrap.appendChild(row);
  });
  syncAllocLimits(refs);
}
function syncAllocLimits(refs) {
  const used = positivePoints();
  (refs || []).forEach(({ key, inp, av }) => {
    const others = used - Math.max(0, save.alloc[key]);
    const maxUp = Math.max(0, Math.min(5, POINTS - others));
    inp.max = maxUp;
    inp.classList.toggle('stuck', maxUp === 0 && save.alloc[key] <= 0);
    if (save.alloc[key] > maxUp) {
      save.alloc[key] = maxUp;
      inp.value = maxUp;
      av.textContent = maxUp > 0 ? '+' + maxUp : 0;
    }
  });
  const left = POINTS - positivePoints();
  const bt = $('budgetText');
  if (bt) {
    bt.textContent = left === 0 ? `已用尽 · ${POINTS} / ${POINTS}` : `${left} / ${POINTS}`;
    bt.style.color = left < 0 ? 'var(--bad)' : left === 0 ? 'var(--warn)' : 'var(--green)';
  }
}

/* 当前方案的推荐程序（其余方案保持原样，方便对比） */
function preset() {
  const s1 = save.slots.s1;
  s1.mode = 'toggle';
  const ifb = makeBlock('if');
  ifb.comment = '残血优先自救';
  ifb.branches[0].children = [
    (() => { const m = makeBlock('mod'); m.target = 'hp'; m.value = 15; return m; })(),
    (() => { const h = makeBlock('heal'); h.value = 25; return h; })()
  ];
  ifb.elseChildren = [makeBlock('shoot')];
  s1.blocks = [makeBlock('dash'), ifb];

  const s2 = save.slots.s2;
  s2.mode = 'hold';
  const note = makeBlock('note'); note.text = '准星锁定时才开火';
  const shootIf = makeBlock('if');
  shootIf.branches[0].varId = 'v_lock';
  shootIf.branches[0].op = '==';
  shootIf.branches[0].value = 1;
  shootIf.branches[0].children = [makeBlock('shoot')];
  s2.blocks = [note, shootIf];

  const s3 = save.slots.s3;
  s3.mode = 'click';
  s3.blocks = [makeBlock('hold'), makeBlock('guard')];

  save.activeSlot = 's1';
  persist(); renderSlotTabs(); renderCanvas(); renderCode(); renderPresets();
}

/* ================= 三维场景 ================= */
const EYE = 1.7;
/* ---------- 训练场地形 ---------- */
let MAP = { minX: -15.5, maxX: 15.5, minZ: -15.5, maxZ: 15.5, spawn: { x: 0, z: 12.4 }, enemySpots: [], pickupSpots: [] };
const MAP_META = {
  town: { name: '5V5 · 别墅小镇' },
  yard: { name: '3V3 · 都市球场' }
};
let mapRoot = null, mapReady = false, mapLoadPromise = null, flatMeshes = [], mapBox = null;
let scene, camera, renderer, loader, clock;
let viewScene, viewCamera;   // 视图武器专用小场景（窄 FOV，避免边缘畸变）
let enemies = [], pickups = [], colliders = [], foeTotal = 0;
let player = null, weaponPivot = null, weaponMesh = null, weaponLength = 0.6;
let muzzle = null, muzzleLight = null, flashT = 0;
let walkPhase = 0, bobT = 0;
let keys = {};
let activeEnemy = null;
let hudAcc = 0, holdAllT = 0, graceT = 0, scriptTickT = 0, dashT = 0, retreatT = 0, slideT = 0, driftT = 0;
let sceneReady = false;
let killCount = 0, shotCount = 0, hitCount = 0, startTime = 0;
let ads = false, adsT = 0, mouseHeld = false;
let recoilPitch = 0, recoilYaw = 0, viewKick = 0, shake = 0, hitMarkerT = 0;
const bufCache = {};

/* ---------- 音效（WebAudio 合成，无需外部资源） ---------- */
const Sfx = {
  ctx: null, master: null,
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  noise(dur, type, freq, q, gain, decay) {
    if (!this.ctx || !save.sound) return;
    const ctx = this.ctx, len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + decay);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(); src.stop(ctx.currentTime + dur);
  },
  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || !save.sound) return;
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(ctx.currentTime + dur);
  },
  shot(kind) {
    this.init(); this.resume();
    if (kind === 'sniper') { this.noise(0.34, 'lowpass', 1500, 0.8, 0.55, 0.32); this.tone(120, 0.3, 'sine', 0.3, 42); }
    else if (kind === 'rifle') { this.noise(0.11, 'bandpass', 2100, 0.9, 0.3, 0.1); this.tone(190, 0.1, 'square', 0.14, 70); }
    else if (kind === 'pistol') { this.noise(0.09, 'highpass', 1600, 1, 0.26, 0.08); this.tone(240, 0.07, 'square', 0.1, 90); }
    else if (kind === 'knife') { this.noise(0.15, 'bandpass', 3200, 2, 0.18, 0.12); }
  },
  hit(head) { this.init(); this.tone(head ? 1500 : 1050, 0.06, 'square', 0.11, head ? 900 : 700); },
  kill() { this.init(); this.tone(680, 0.09, 'triangle', 0.14); setTimeout(() => this.tone(980, 0.12, 'triangle', 0.12), 70); },
  hurt() { this.init(); this.noise(0.22, 'lowpass', 500, 0.6, 0.3, 0.2); this.tone(70, 0.25, 'sine', 0.18, 50); },
  empty() { this.init(); this.tone(180, 0.05, 'square', 0.08); },
  reload() { this.init(); this.tone(320, 0.06, 'square', 0.07); setTimeout(() => this.tone(210, 0.08, 'square', 0.07), 320); },
  pickup() { this.init(); this.tone(600, 0.08, 'sine', 0.14, 900); },
  step() { this.init(); this.noise(0.06, 'lowpass', 380, 1, 0.05, 0.05); }
};

const sRGB = hex => new THREE.Color(hex).convertSRGBToLinear();
function getBuf(key) {
  if (!bufCache[key]) bufCache[key] = b64ToBuf(MODEL_DATA[key]);
  return bufCache[key].slice(0);
}
function loadModel(key) {
  return new Promise(res => {
    if (!MODEL_DATA[key]) return res({ scene: new THREE.Group(), anims: [] });
    try {
      loader.parse(getBuf(key), '',
        gltf => res({ scene: gltf.scene || new THREE.Group(), anims: gltf.animations || [] }),
        () => res({ scene: new THREE.Group(), anims: [] }));
    } catch (e) { res({ scene: new THREE.Group(), anims: [] }); }
  });
}
function normalize(g, target, mode = 'height') {
  g.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(_v1);
  const ref = mode === 'longest' ? Math.max(size.x, size.y, size.z) : (size.y || 1);
  g.scale.multiplyScalar(target / (ref || 1));
  g.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(g);
  const c = box.getCenter(_v2);
  g.position.x -= c.x; g.position.z -= c.z; g.position.y -= box.min.y;
  g.updateMatrixWorld(true);
  return g;
}

/* 统一 PBR 材质表现，避免金属在无环境贴图时全黑 */
function tuneMaterials(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if (!m) return;
      if (m.metalness !== undefined) {
        m.metalness = Math.min(m.metalness, 0.25);
        m.roughness = Math.max(m.roughness, 0.55);
        m.envMapIntensity = 0.6;
      }
      m.side = THREE.FrontSide;
    });
  });
  return root;
}

const ANIM_MAP = { idle: 'idle', walk: 'walk', run: 'sprint', attack: 'attack-melee-right', die: 'die' };
function setupMixer(mesh, anims) {
  if (!anims || !anims.length) return null;
  const mixer = new THREE.AnimationMixer(mesh);
  const clips = {};
  anims.forEach(a => { clips[a.name] = a; });
  const actions = {};
  anims.forEach(a => { actions[a.name] = mixer.clipAction(a); });
  Object.keys(ANIM_MAP).forEach(k => {
    const c = clips[ANIM_MAP[k]];
    if (c) {
      const act = mixer.clipAction(c);
      actions[k] = act;
      if (k === 'die') { act.loop = THREE.LoopOnce; act.clampWhenFinished = true; }
    }
  });
  const m = { mixer, actions, cur: null };
  playAnim(m, 'idle');
  return m;
}
function playAnim(m, name) {
  if (!m || !m.actions[name] || m.cur === name) return;
  Object.values(m.actions).forEach(a => a.fadeOut(0.14));
  m.actions[name].reset().fadeIn(0.14).play();
  m.cur = name;
}

/* 简易圆形阴影贴图 */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  rg.addColorStop(0, 'rgba(0,0,0,.55)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}
const SHADOW_TEX = shadowTexture();
function flashTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 2, 64, 64, 60);
  rg.addColorStop(0, 'rgba(255,255,240,1)');
  rg.addColorStop(0.25, 'rgba(255,226,150,.95)');
  rg.addColorStop(0.55, 'rgba(255,160,60,.45)');
  rg.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = rg;
  g.beginPath(); g.arc(64, 64, 62, 0, 6.3); g.fill();
  /* 四向星芒 */
  g.strokeStyle = 'rgba(255,240,190,.85)';
  g.lineWidth = 5;
  [[64,6,64,122],[6,64,122,64]].forEach(l => { g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); g.stroke(); });
  return new THREE.CanvasTexture(c);
}

function addCollider(x, z, w, d, h) {
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h });
}

/* ---------- 地面高度 / 可站立面（两种地图后端统一接口） ---------- */
let STEP_UP = 0.62; const BODY_H = 1.72;
let sprintHold = 0, lastTap = {}, tapDir = null;   /* 双击 W 冲刺 */
let slideDist = 0, slideDX = 0, slideDZ = -1, slideAir = 0;
function surfaceTop(c) { return (c.y0 || 0) + c.h; }

/* 5V5：直接查 AABB 顶面（精确，不会和视觉模型错位） */
function floorAABB(x, z, maxY) {
  let best = 0;
  const list = nearColliders(x, z, 0.4);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c.pass) continue;
    const t = surfaceTop(c);
    if (t > maxY || t <= 0.02) continue;
    if (x > c.minX - 0.03 && x < c.maxX + 0.03 && z > c.minZ - 0.03 && z < c.maxZ + 0.03) best = Math.max(best, t);
  }
  return best;
}

function rayFloorY(x, z, maxY) {
  if (!yardMesh) return 0;
  _yrc.near = 0; _yrc.far = 3.2;
  _yrc.set(_yo.set(x, maxY - 0.02, z), _ydown);
  const hits = _yrc.intersectObject(yardMesh, true);
  for (let i = 0; i < hits.length; i++) {
    const p = hits[i].point;
    if (p.y <= maxY + 0.03) return Math.max(0, p.y);
  }
  return 0;
}
function supportY(x, z, maxY) {
  const cap = maxY === undefined ? 1.4 : maxY;
  if (mapKind === 'yard' && YARD.ready) return yardFloorAt(x, z, cap);
  return floorAABB(x, z, cap);
}

/* 某个坐标在「脚底高度 feet」下是否被挡住（墙 / 箱体 / 栏杆） */
function blockedAt(x, z, feet) {
  if (mapKind === 'yard' && YARD.ready) {
    /* 分层地表：只要这一格里有一层「抬脚能上」的站面就放行（楼梯洞不再被墙顶挡住） */
    const cap = feet + STEP_UP;
    const f = yardFloorAt(x, z, cap);
    if (f > cap + 0.02) return true;
    /* 薄墙：栏杆 / 隔断 / 半高墙 */
    const c = YARD.cell;
    const ix = Math.floor((x - YARD.ox) / c), iz = Math.floor((z - YARD.oz) / c);
    if (ix < 0 || iz < 0 || ix >= YARD.hw || iz >= YARD.hh) return true;
    const k = iz * YARD.hw + ix;
    if (YARD.wt[k] > feet + 0.55 && YARD.wb[k] < feet + BODY_H - 0.10) return true;
    /* 地表层缝隙：格内存在一块抬脚够不着的高台/裙台顶面，按墙处理，避免走进平台侧沿 */
    {
      const nL = YARD.ln[k], oL = k * 4;
      for (let q = 0; q < nL; q++) {
        const ly = YARD.ly[oL + q];
        if (ly > feet + STEP_UP + 0.02 && ly < feet + 1.2) return true;
      }
    }
    /* 墙体体素：把模型里所有竖直面都算进来，避免细柱/薄板穿模 */
    const sh = YARD.shell;
    if (sh) {
      const si = Math.floor((x - YARD.ox2) / YARD.sc), sj = Math.floor((z - YARD.oz2) / YARD.sc);
      if (si >= 0 && sj >= 0 && si < YARD.sx && sj < YARD.sz) {
        const b0 = Math.max(0, Math.ceil((feet + STEP_UP - YARD.oy) / YARD.hs));
        const b1 = Math.min(YARD.bands - 1, Math.floor((feet + BODY_H - 0.18 - YARD.oy) / YARD.hs));
        for (let b = b0; b <= b1; b++) if (sh[(sj * YARD.sx + si) * YARD.bands + b]) return true;
      }
    }
    return false;
  }
  const list = nearColliders(x, z, 0.3);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c.pass) continue;
    const t = surfaceTop(c);
    if (t <= feet + STEP_UP) continue;          /* 矮台：能迈上去 */
    if ((c.y0 || 0) >= feet + BODY_H - 0.06) continue;  /* 头顶的横梁 */
    if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return true;
  }
  return false;
}

/* v1.25 台沿托举：走向 0.45~1.28m 的台阶沿时，自动抬腿翻上去（不需要按空格）。
   只认「真站面」：同高度要有一片宽度，细栏杆/薄墙不触发。 */
const _mantleProbe = [[0.30, 0], [-0.30, 0], [0, 0.30], [0, -0.30], [0.22, 0.22], [-0.22, -0.22]];
function mantleLedge(x, z, feet) {
  if (mapKind !== 'yard' || !YARD.ready) return 0;
  const c = YARD.cell;
  const ix = Math.floor((x - YARD.ox) / c), iz = Math.floor((z - YARD.oz) / c);
  if (ix < 0 || iz < 0 || ix >= YARD.hw || iz >= YARD.hh) return 0;
  const k = iz * YARD.hw + ix, n = YARD.ln[k], o = k * 4;
  let best = 0;
  for (let q = 0; q < n; q++) {
    const ly = YARD.ly[o + q];
    const rise = ly - feet;
    if (rise < 0.45 || rise > 1.28 || ly <= best) continue;
    if (blockedAt(x, z, ly + 0.06)) continue;
    let solid = 0;
    for (const [ox, oz] of _mantleProbe) {
      const y = yardFloorAt(x + ox, z + oz, ly + 0.3);
      if (Math.abs(y - ly) < 0.13) solid++;
    }
    if (solid < 2) continue;
    best = ly;
  }
  return best;
}

/* 圆形身体是否被挡：
   - 3V3 球场：保留高度场 + 8 向采样的三角面碰撞
   - 5V5 小镇（v1.29）：精确圆 vs AABB（最近点距离判定，角落/贴边无采样盲区） */
const _ring = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
const _colOut = [];        /* 热路径复用缓冲，避免每帧分配数组 */
const _colOut2 = [];
function gatherSolid(x, z, r, out) {
  out.length = 0;
  if (!colGrid) { for (let i = 0; i < colliders.length; i++) out.push(colliders[i]); return out; }
  const x0 = Math.floor((x - r) / COL_CELL), x1 = Math.floor((x + r) / COL_CELL);
  const z0 = Math.floor((z - r) / COL_CELL), z1 = Math.floor((z + r) / COL_CELL);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const a = colGrid.get(ix + ',' + iz);
    if (!a) continue;
    for (let i = 0; i < a.length; i++) {
      const c = a[i];
      if (out.indexOf(c) < 0) out.push(c);
    }
  }
  return out;
}
function solidBlocks(c, feet) {
  if (c.pass) return false;
  if (surfaceTop(c) <= feet + STEP_UP) return false;       /* 矮台：能迈上去 */
  if ((c.y0 || 0) >= feet + BODY_H - 0.06) return false;   /* 头顶的横梁 */
  return true;
}
function blockedCircle(x, z, feet, r) {
  if (mapKind === 'yard' && YARD.ready) {
    if (blockedAt(x, z, feet)) return true;
    for (let i = 0; i < _ring.length; i++) {
      if (blockedAt(x + _ring[i][0] * r, z + _ring[i][1] * r, feet)) return true;
    }
    return false;
  }
  gatherSolid(x, z, r, _colOut2);
  const r2 = r * r - 1e-7;
  for (let i = 0; i < _colOut2.length; i++) {
    const c = _colOut2[i];
    if (!solidBlocks(c, feet)) continue;
    const cx = x < c.minX ? c.minX : x > c.maxX ? c.maxX : x;
    const cz = z < c.minZ ? c.minZ : z > c.maxZ ? c.maxZ : z;
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}

/* 供 AI / 出生点使用：这一格能不能站人 */
function walkableAt(x, z, r) {
  if (mapKind === 'yard' && YARD.ready) {
    const f = yardFloorAt(x, z, 1.4);
    if (f > 1.2) return false;
    return !blockedCircle(x, z, f, r * 0.6);
  }
  const f = floorAABB(x, z, 1.4);
  if (f > 1.2) return false;
  return !blockedCircle(x, z, f, r * 0.6);
}

/* 爬梯：站进梯子范围且朝上走时上升 */
function ladderAt(x, z, y) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.climb) continue;
    if (y > c.y0 + c.h + 0.5) continue;
    if (x > c.minX - 0.95 && x < c.maxX + 0.95 && z > c.minZ - 0.95 && z < c.maxZ + 0.95) return c;
  }
  return null;
}


/* ================= 地图：fps_lite 预制件套件（米制，1u=1m） ================= */
const KIT_NAMES = ['Building_01', 'Wall_01', 'Wall_02', 'WallPart_01', 'Box_01', 'Stairs_01', 'WoodPlank_01', 'WoodPlank_02', 'WoodPlank_03'];
const KIT = {};
let kitPromise = null;
let arenaRoot = null, yardAmbient = null, yardLight = null, mapKind = null, yardMesh = null;
/* 旧体素碰撞已弃用（3V3 改为预制件 AABB），保留占位避免分支被判真 */
const VOX = { ready: false };
const _yrc = new THREE.Raycaster();
const _ydown = new THREE.Vector3(0, -1, 0);
const _yo = new THREE.Vector3();

function loadKit() {
  if (kitPromise) return kitPromise;
  kitPromise = Promise.all(KIT_NAMES.map(name => new Promise((res, rej) => {
    const raw = window.KIT3D && window.KIT3D[name];
    if (!raw) { rej(new Error('缺少预制件 ' + name)); return; }
    new THREE.GLTFLoader().parse(b64ToBuf(raw), '', gltf => {
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      root.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          if (!m) return;
          if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.anisotropy = 4; }
          m.metalness = 0; m.roughness = 1;
        });
      });
      KIT[name] = { root, box, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()) };
      res();
    }, rej);
  })));
  return kitPromise;
}

/* 放置一块预制件：footprint 中心落在 (x,z)，底面落在 y */
function placePiece(name, x, z, rot, opt) {
  opt = opt || {};
  const k = KIT[name];
  if (!k) return null;
  const y = opt.y || 0;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot || 0;
  const inst = k.root.clone(true);
  const sc = opt.scale || 1;
  const scy = opt.scaleY || sc;            /* v1.29：可单独缩放高度（视觉高度与碰撞高度保持一致） */
  if (sc !== 1 || scy !== 1) inst.scale.set(sc, scy, sc);
  inst.position.set(-k.center.x * sc, -k.box.min.y * scy, -k.center.z * sc);
  g.add(inst);
  arenaRoot.add(g);
  if (opt.collide !== false) {
    const ca = Math.abs(Math.cos(rot || 0)), sa = Math.abs(Math.sin(rot || 0));
    const ex = (k.size.x * sc * ca + k.size.z * sc * sa) / 2;
    const ez = (k.size.x * sc * sa + k.size.z * sc * ca) / 2;
    colliders.push({
      minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez,
      y0: y, h: k.size.y * scy, name,
      solid: opt.solid !== false,
      climb: !!opt.climb || name === 'Stairs_01',
      pass: !!opt.pass || name === 'Stairs_01',
      face: opt.face || null
    });
  }
  return g;
}

/* 地面：水泥 + 轻微污渍 */
function makeFloorTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#8b8272';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = 110 + Math.random() * 46;
    g.fillStyle = `rgba(${v},${v - 4},${v - 14},${0.05 + Math.random() * 0.12})`;
    const r = 1 + Math.random() * 9;
    g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, r, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(52,52,48,.30)'; g.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    g.beginPath();
    let x = Math.random() * 512, y = Math.random() * 512;
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += rand(-38, 38); y += rand(-38, 38); g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;
  for (let i = 0; i <= 512; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 8);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}

/* ---------- 5V5 · 别墅小镇（按宣传图重建：围合院落 + 双排土坯房 + 矮墙掩体） ---------- */
/* ---------- 通用积木：混凝土盒 / 台阶 / 高台 ---------- */
const CONC = 0x8f887b, CONC2 = 0x736d63;
function boxSolid(x, y0, z, w, h, d, color, rotY) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y0 + h / 2, z);
  if (rotY) m.rotation.y = rotY;
  m.castShadow = true; m.receiveShadow = true;
  arenaRoot.add(m);
  const ca = Math.abs(Math.cos(rotY || 0)), sa = Math.abs(Math.sin(rotY || 0));
  const ex = (w * ca + d * sa) / 2, ez = (w * sa + d * ca) / 2;
  colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, y0, h, name: 'box' });
  return m;
}
/* 台阶：从 (x,z) 沿 (dx,dz) 逐级升高；每级 rise 高、run 深 */
function addStairs(x, z, w, dx, dz, steps, rise, run, color) {
  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * rise;
    boxSolid(x + dx * i * run, 0, z + dz * i * run, dx ? run : w, h, dz ? run : w, color);
  }
}
function addPlatform(cx, cz, w, d, h, color) {
  boxSolid(cx, 0, cz, w, h, d, color);
  return { cx, cz, w, d, h };
}

/* v1.29：5V5 小镇专用参数 —— 移速整体放慢 15%，所有木箱高度统一为人物碰撞体(BODY_H)的 3/4 */
const TOWN_SPEED_MUL = 0.85;
function townBoxHeightScale() {
  const k = KIT.Box_01;
  const baseH = k ? k.size.y : 0.74;
  return (BODY_H * 0.75) / baseH;
}
function townBox(x, z, rot, opt) {
  opt = opt || {};
  const o = Object.assign({}, opt);
  if (!o.scale) o.scale = 1.4;
  o.scaleY = townBoxHeightScale();
  return placePiece('Box_01', x, z, rot, o);
}

/* ---------- 5V5 · 别墅小镇：田字路网 + 四宅 ---------- */
function buildTownMap() {
  arenaRoot = new THREE.Group();
  arenaRoot.name = 'town';
  scene.add(arenaRoot);
  colliders.length = 0;
  const H = 16;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(H * 2 + 10, H * 2 + 10),
    new THREE.MeshLambertMaterial({ map: makeFloorTex(), color: 0xffffff }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  arenaRoot.add(floor);

  /* 外墙：每边 8 段 4m 墙 + 四角立柱 */
  for (let i = 0; i < 8; i++) {
    const p = -14 + i * 4;
    placePiece('Wall_01', p, -H, 0);
    placePiece('Wall_01', p, H, 0);
    placePiece('Wall_01', -H, p, Math.PI / 2);
    placePiece('Wall_01', H, p, Math.PI / 2);
  }
  [[-H, -H], [H, -H], [-H, H], [H, H]].forEach(([x, z]) => placePiece('WallPart_01', x, z, 0));

  /* 四座土坯房落在田字四格，正门朝向中央十字路 */
  [[-8.7, -8.7, 0], [8.7, -8.7, 0], [-8.7, 8.7, Math.PI], [8.7, 8.7, Math.PI]]
    .forEach(([x, z, r]) => placePiece('Building_01', x, z, r));

  /* 屋顶木箱（纯装饰，不参与碰撞；同样统一为 3/4 身位高度） */
  [[-9.8, -9.6], [7.8, -9.8], [-7.9, 9.7], [9.6, 8.0]].forEach(([x, z]) =>
    townBox(x, z, 0.4, { y: 3.5, collide: false, scale: 1 }));

  /* 四把梯子贴房墙，通往各房屋顶 */
  placePiece('Stairs_01', -8.7, -5.98, 0, { climb: true, face: [0, -1] });
  placePiece('Stairs_01', 8.7, -5.98, 0, { climb: true, face: [0, -1] });
  placePiece('Stairs_01', -8.7, 5.98, 0, { climb: true, face: [0, 1] });
  placePiece('Stairs_01', 8.7, 5.98, 0, { climb: true, face: [0, 1] });

  /* 中央十字路口：四条道路的掩体，保证对枪有掩体但视线不封死 */
  townBox(-2.6, -0.7, 0.3);
  townBox(2.6, 0.7, -0.3);
  townBox(0.7, -2.6, 0.8);
  townBox(-0.7, 2.6, -0.8);
  townBox(2.6, -2.6, 0.2);
  townBox(-2.6, 2.6, 0.2);

  /* 十字路两侧矮墙（Wall_02），形成短掩体节奏 */
  [[-4.6, -3.4], [4.6, 3.4], [-4.6, 3.4], [4.6, -3.4]].forEach(([x, z], i) =>
    placePiece('Wall_02', x, z, i % 2 ? Math.PI / 2 : 0));

  /* 外圈环路：箱堆与砖垛，封锁长直线 */
  [[-11.6, 0.4], [11.6, -0.4], [0.4, -11.6], [-0.4, 11.6]].forEach(([x, z]) =>
    townBox(x, z, 0.5));
  placePiece('Wall_02', -6.2, 0, Math.PI / 2);
  placePiece('Wall_02', 6.2, 0, Math.PI / 2);

  /* 出生点两侧的掩体 */
  townBox(-2.2, 11.0, 0.2);
  townBox(2.2, 11.0, -0.2);

  MAP.minX = -H + 0.5; MAP.maxX = H - 0.5;
  MAP.minZ = -H + 0.5; MAP.maxZ = H - 0.5;
  MAP.spawn = { x: 0, z: 13.2 };
  MAP.enemySpots = [[-8.7, -1.6], [8.7, -1.6], [-8.7, 3.0], [8.7, 3.0], [0, -9.6], [-3.0, -6.5]];
  MAP.pickupSpots = [[0, 6.6], [5.4, -4.6], [-5.4, 4.6]];
  mapBox = new THREE.Box3().setFromObject(arenaRoot);
  colGrid = null; buildColGrid();
  mapReady = true; STEP_UP = 0.62;
  window.__map = { MAP, colliders, root: arenaRoot };
  resizeShadowCam();
}

/* ---------- 3V3 · 三角面碰撞（GLB 直出：地面高度场 + 墙面 2D 壳） ---------- */
const YARD = {
  ready: false, hf: null, hw: 0, hh: 0, cell: 0.12, ox: 0, oz: 0,
  shell: null, sx: 0, sz: 0, sc: 0.32, oy: 0, hs: 0.32, bands: 0,
  minX: 0, maxX: 0, minZ: 0, maxZ: 0, top: 0
};

function _bary2(px, pz, ax, az, bx, bz, cx, cz) {
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-9) return null;
  const l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d;
  const l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d;
  return [l1, l2, 1 - l1 - l2];
}
function _segDist2(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const L = vx * vx + vz * vz;
  let t = L > 1e-9 ? ((px - ax) * vx + (pz - az) * vz) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

/* 用模型三角面直接生成碰撞：朝上的面 -> 高度场；竖直面 -> 高度分带墙面 */
function buildYardCollision(root) {
  root.updateMatrixWorld(true);
  const floors = [], walls = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9, maxY = -1e9;
  root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      A.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
      B.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld);
      C.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
      minX = Math.min(minX, A.x, B.x, C.x); maxX = Math.max(maxX, A.x, B.x, C.x);
      minZ = Math.min(minZ, A.z, B.z, C.z); maxZ = Math.max(maxZ, A.z, B.z, C.z);
      minY = Math.min(minY, A.y, B.y, C.y); maxY = Math.max(maxY, A.y, B.y, C.y);
      /* 法线 y 分量 */
      const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z;
      const vx = C.x - A.x, vy = C.y - A.y, vz = C.z - A.z;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-8) continue;
      const nyn = Math.abs(ny) / len;
      const t = { ax: A.x, ay: A.y, az: A.z, bx: B.x, by: B.y, bz: B.z, cx: C.x, cy: C.y, cz: C.z };
      /* 坡道（含陡坡）也算可站立面，只有接近垂直的面才算墙 */
      if (nyn > 0.30) floors.push(t);   /* 含翻转法线：楼梯踏步不再缺失 */
      else if (nyn <= 0.30) walls.push(t);
    }
  });

  const cell = YARD.cell;
  YARD.ox = minX - 1; YARD.oz = minZ - 1;
  YARD.hw = Math.ceil((maxX - minX + 2) / cell) + 1;
  YARD.hh = Math.ceil((maxZ - minZ + 2) / cell) + 1;
  const N = YARD.hw * YARD.hh;

  /* ---------- 分层地表：每格最多记录 4 层「可站立面」 ----------
     之前只存最高面，导致「嵌在墙洞里的楼梯」被墙顶覆盖 → 楼梯口形成空气墙。
     现在保留多层：既能认出 1.5m 处的踏步，也能认出 4m 处的台地顶面。 */
  const LY = YARD.ly = new Float32Array(N * 4);
  const LN = YARD.ln = new Uint8Array(N);
  const pushLayer = (k, y) => {
    const n = LN[k], o = k * 4;
    for (let i = 0; i < n; i++) if (Math.abs(LY[o + i] - y) < 0.05) return;
    if (n < 4) { LY[o + n] = y; LN[k] = n + 1; return; }
    /* 满了：替换掉最没用的那层（离地面最高的），保留可走层次 */
    let hi = 0;
    for (let i = 1; i < 4; i++) if (LY[o + i] > LY[o + hi]) hi = i;
    if (y < LY[o + hi]) LY[o + hi] = y;
  };

  for (const t of floors) {
    const x0 = Math.min(t.ax, t.bx, t.cx), x1 = Math.max(t.ax, t.bx, t.cx);
    const z0 = Math.min(t.az, t.bz, t.cz), z1 = Math.max(t.az, t.bz, t.cz);
    const i0 = Math.max(0, Math.floor((x0 - YARD.ox) / cell)), i1 = Math.min(YARD.hw - 1, Math.ceil((x1 - YARD.ox) / cell));
    const j0 = Math.max(0, Math.floor((z0 - YARD.oz) / cell)), j1 = Math.min(YARD.hh - 1, Math.ceil((z1 - YARD.oz) / cell));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const px = YARD.ox + (i + 0.5) * cell, pz = YARD.oz + (j + 0.5) * cell;
        const bw = _bary2(px, pz, t.ax, t.az, t.bx, t.bz, t.cx, t.cz);
        if (!bw) continue;
        if (bw[0] < -0.02 || bw[1] < -0.02 || bw[2] < -0.02) continue;
        pushLayer(j * YARD.hw + i, bw[0] * t.ay + bw[1] * t.by + bw[2] * t.cy);
      }
    }
  }
  for (let k = 0; k < N; k++) {
    const n = LN[k]; if (n < 2) continue;
    const o = k * 4;
    for (let a = 1; a < n; a++) {
      const v = LY[o + a]; let b = a - 1;
      while (b >= 0 && LY[o + b] > v) { LY[o + b + 1] = LY[o + b]; b--; }
      LY[o + b + 1] = v;
    }
  }
  /* 兼容旧代码：hf = 最高层 */
  const hf = YARD.hf = new Float32Array(N).fill(-9999);
  for (let k = 0; k < N; k++) if (LN[k]) hf[k] = LY[k * 4 + LN[k] - 1];

  /* ---------- 薄墙遮罩：栏杆 / 隔断没有顶面，靠高度场拦不住 ---------- */
  const WT = YARD.wt = new Float32Array(N).fill(-9999);
  const WB = YARD.wb = new Float32Array(N).fill(9999);
  for (const t of walls) {
    const y0 = Math.min(t.ay, t.by, t.cy), y1 = Math.max(t.ay, t.by, t.cy);
    if (y1 - y0 < 0.42) continue;                       /* 忽略踢脚线 */
    const pts = [[t.ax, t.az], [t.bx, t.bz], [t.cx, t.cz]];
    let best = null, bl = -1;
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      const d = (pts[a][0] - pts[b][0]) ** 2 + (pts[a][1] - pts[b][1]) ** 2;
      if (d > bl) { bl = d; best = [pts[a], pts[b]]; }
    }
    if (!best || bl < 0.02) continue;
    const pad = 0.14;
    const x0 = Math.min(best[0][0], best[1][0]) - pad, x1 = Math.max(best[0][0], best[1][0]) + pad;
    const z0 = Math.min(best[0][1], best[1][1]) - pad, z1 = Math.max(best[0][1], best[1][1]) + pad;
    const i0 = Math.max(0, Math.floor((x0 - YARD.ox) / cell)), i1 = Math.min(YARD.hw - 1, Math.ceil((x1 - YARD.ox) / cell));
    const j0 = Math.max(0, Math.floor((z0 - YARD.oz) / cell)), j1 = Math.min(YARD.hh - 1, Math.ceil((z1 - YARD.oz) / cell));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const px = YARD.ox + (i + 0.5) * cell, pz = YARD.oz + (j + 0.5) * cell;
      const dx = best[1][0] - best[0][0], dz = best[1][1] - best[0][1];
      const L2 = dx * dx + dz * dz || 1;
      let tt = ((px - best[0][0]) * dx + (pz - best[0][1]) * dz) / L2;
      tt = Math.max(0, Math.min(1, tt));
      const d = Math.hypot(px - (best[0][0] + dx * tt), pz - (best[0][1] + dz * tt));
      if (d > 0.16) continue;
      const k = j * YARD.hw + i;
      /* 台地侧壁（下面就是高的实心体）交给高度场判定，避免在楼梯口补出空气墙 */
      const lo = LN[k] ? LY[k * 4] : 0;
      if (lo > y0 + 0.35) continue;
      if (y1 > WT[k]) WT[k] = y1;
      if (y0 < WB[k]) WB[k] = y0;
    }
  }

  /* 墙面壳：按 0.32m 高度分带 */
  YARD.sc = 0.32; YARD.hs = 0.32;
  YARD.ox2 = minX - 1; YARD.oz2 = minZ - 1;
  YARD.oy = minY;
  YARD.bands = Math.ceil((maxY - minY) / YARD.hs) + 2;
  YARD.sx = Math.ceil((maxX - minX + 2) / YARD.sc) + 1;
  YARD.sz = Math.ceil((maxZ - minZ + 2) / YARD.sc) + 1;
  const shell = new Uint8Array(YARD.sx * YARD.sz * YARD.bands);
  const R2 = (YARD.sc * 0.62) * (YARD.sc * 0.62);

  for (const t of walls) {
    /* 取投影最长的边当作墙线 */
    const pts = [[t.ax, t.az], [t.bx, t.bz], [t.cx, t.cz]];
    let best = null, bl = -1;
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
      const d = (pts[a][0] - pts[b][0]) ** 2 + (pts[a][1] - pts[b][1]) ** 2;
      if (d > bl) { bl = d; best = [pts[a], pts[b]]; }
    }
    if (!best || bl < 0.0004) continue;
    const y0 = Math.min(t.ay, t.by, t.cy), y1 = Math.max(t.ay, t.by, t.cy);
    if (y1 - y0 < 0.06) continue;
    const x0 = Math.min(best[0][0], best[1][0]) - YARD.sc, x1 = Math.max(best[0][0], best[1][0]) + YARD.sc;
    const z0 = Math.min(best[0][1], best[1][1]) - YARD.sc, z1 = Math.max(best[0][1], best[1][1]) + YARD.sc;
    const i0 = Math.max(0, Math.floor((x0 - YARD.ox2) / YARD.sc)), i1 = Math.min(YARD.sx - 1, Math.ceil((x1 - YARD.ox2) / YARD.sc));
    const j0 = Math.max(0, Math.floor((z0 - YARD.oz2) / YARD.sc)), j1 = Math.min(YARD.sz - 1, Math.ceil((z1 - YARD.oz2) / YARD.sc));
    const b0 = Math.max(0, Math.floor((y0 - YARD.oy) / YARD.hs));
    const b1 = Math.min(YARD.bands - 1, Math.ceil((y1 - YARD.oy) / YARD.hs));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const px = YARD.ox2 + (i + 0.5) * YARD.sc, pz = YARD.oz2 + (j + 0.5) * YARD.sc;
        if (_segDist2(px, pz, best[0][0], best[0][1], best[1][0], best[1][1]) > R2) continue;
        for (let b = b0; b <= b1; b++) shell[(j * YARD.sx + i) * YARD.bands + b] = 1;
      }
    }
  }
  YARD.shell = shell;
  YARD.minX = minX; YARD.maxX = maxX; YARD.minZ = minZ; YARD.maxZ = maxZ; YARD.top = maxY;
  YARD.ready = true;
  return { floors: floors.length, walls: walls.length, hw: YARD.hw, hh: YARD.hh, sx: YARD.sx, sz: YARD.sz, bands: YARD.bands };
}

function yardFloorAt(x, z, cap) {
  if (!YARD.ready) return 0;
  const c = YARD.cell;
  const ix = Math.floor((x - YARD.ox) / c), iz = Math.floor((z - YARD.oz) / c);
  if (ix < 0 || iz < 0 || ix >= YARD.hw || iz >= YARD.hh) return 0;
  const k = iz * YARD.hw + ix, n = YARD.ln[k];
  if (!n) return 0;
  const o = k * 4;
  let best = -1e9;
  for (let i = 0; i < n; i++) { const y = YARD.ly[o + i]; if (y <= cap && y > best) best = y; }
  if (best > -1e8) return best;
  return YARD.ly[o];          /* 没有可站层 → 返回最低层（当作墙，交给调用方判定） */
}
function yardTopAt(x, z) {
  if (!YARD.ready) return 0;
  const c = YARD.cell;
  const ix = Math.floor((x - YARD.ox) / c), iz = Math.floor((z - YARD.oz) / c);
  if (ix < 0 || iz < 0 || ix >= YARD.hw || iz >= YARD.hh) return 99;
  const k = iz * YARD.hw + ix;
  if (!YARD.ln[k]) return 0;
  return YARD.ly[k * 4];
}
function yardSolidAt(x, z, y) {
  if (!YARD.ready) return false;
  const ix = Math.floor((x - YARD.ox2) / YARD.sc), iz = Math.floor((z - YARD.oz2) / YARD.sc);
  if (ix < 0 || iz < 0 || ix >= YARD.sx || iz >= YARD.sz) return true;
  const b = Math.floor((y - YARD.oy) / YARD.hs);
  if (b < 0 || b >= YARD.bands) return false;
  return YARD.shell[(iz * YARD.sx + ix) * YARD.bands + b] === 1;
}


/* 3V3：模型里的楼梯是「嵌在墙里」的装饰（被墙顶覆盖，走不进去）。
   这里按平台轮廓生成真实可走的台阶，并把地形层与薄墙遮罩一起打通。 */
function paintHf(x0, z0, x1, z1, y) {
  const c = YARD.cell;
  const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - YARD.ox) / c));
  const i1 = Math.min(YARD.hw - 1, Math.ceil((Math.max(x0, x1) - YARD.ox) / c));
  const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - YARD.oz) / c));
  const j1 = Math.min(YARD.hh - 1, Math.ceil((Math.max(z0, z1) - YARD.oz) / c));
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const k = j * YARD.hw + i, o = k * 4, n = YARD.ln[k];
    let dup = false;
    for (let q = 0; q < n; q++) if (Math.abs(YARD.ly[o + q] - y) < 0.05) { dup = true; break; }
    if (!dup) {
      if (n < 4) { YARD.ly[o + n] = y; YARD.ln[k] = n + 1; }
      else { let hi = 0; for (let q = 1; q < 4; q++) if (YARD.ly[o + q] > YARD.ly[o + hi]) hi = q; YARD.ly[o + hi] = y; }
      /* 保持层有序 */
      const cnt = YARD.ln[k];
      for (let a = 1; a < cnt; a++) {
        const v = YARD.ly[o + a]; let b2 = a - 1;
        while (b2 >= 0 && YARD.ly[o + b2] > v) { YARD.ly[o + b2 + 1] = YARD.ly[o + b2]; b2--; }
        YARD.ly[o + b2 + 1] = v;
      }
    }
    if (y > YARD.hf[k]) YARD.hf[k] = y;
  }
}

function yardClearWall(x0, z0, x1, z1) {
  const c = YARD.cell;
  const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - YARD.ox) / c));
  const i1 = Math.min(YARD.hw - 1, Math.ceil((Math.max(x0, x1) - YARD.ox) / c));
  const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - YARD.oz) / c));
  const j1 = Math.min(YARD.hh - 1, Math.ceil((Math.max(z0, z1) - YARD.oz) / c));
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const k = j * YARD.hw + i;
    YARD.wt[k] = -9999; YARD.wb[k] = 9999;
  }
}

const _stairMat = new THREE.MeshLambertMaterial({ color: 0xa8a08f });

/* 从平台边缘向 dir 方向铺一段台阶（dir 为下坡方向，单位向量） */
function yardFlight(edgeX, edgeZ, dirX, dirZ, topY, baseY, width, run) {
  const rise = topY - baseY;
  if (rise < 0.25) return false;
  const n = Math.max(3, Math.round(rise / 0.18));
  const stepRise = rise / n, stepRun = run / n;
  const alongX = Math.abs(dirX) > 0.5;
  (window.__flights = window.__flights || []).push([+edgeX.toFixed(1), +edgeZ.toFixed(1), dirX, dirZ, +topY.toFixed(2), +baseY.toFixed(2), +run.toFixed(2)]);
  for (let i = 0; i < n; i++) {
    const d0 = i * stepRun, d1 = d0 + stepRun;
    const cx = edgeX + dirX * (d0 + d1) / 2;
    const cz = edgeZ + dirZ * (d0 + d1) / 2;
    const top = topY - i * stepRise;
    const h = Math.max(0.12, top - baseY);
    const w = alongX ? stepRun : width;
    const d = alongX ? width : stepRun;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), _stairMat);
    m.position.set(cx, baseY + h / 2, cz);
    m.castShadow = true; m.receiveShadow = true;
    arenaRoot.add(m);
    /* 沿坡向两端各多涂 0.10，消除相邻踏步之间的高度缝隙 */
    const ex = alongX ? 0.10 : 0, ez = alongX ? 0 : 0.10;
    paintHf(cx - w / 2 - ex, cz - d / 2 - ez, cx + w / 2 + ex, cz + d / 2 + ez, top);
    yardClearWall(cx - w / 2 - 0.22, cz - d / 2 - 0.22, cx + w / 2 + 0.22, cz + d / 2 + 0.22);
  }
  return true;
}

/* 平台外沿裙台：四面各铺一条 0.45m 的宽沿，转到楼梯口不会踏空 */
let _apronMat = null;
function yardApron(x0, x1, z0, z1, y, w) {
  const t = 0.08;
  if (!_apronMat) _apronMat = new THREE.MeshStandardMaterial({ color: 0xb6b3ab, roughness: 0.92, metalness: 0.02 });
  const bars = [
    [(x0 + x1) / 2, z1 + w / 2, (x1 - x0) + 2 * w, w],
    [(x0 + x1) / 2, z0 - w / 2, (x1 - x0) + 2 * w, w],
    [x0 - w / 2, (z0 + z1) / 2, w, (z1 - z0)],
    [x1 + w / 2, (z0 + z1) / 2, w, (z1 - z0)]
  ];
  bars.forEach(([cx, cz, sx, sz]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, t, sz), _apronMat);
    m.position.set(cx, y - t / 2, cz);
    m.castShadow = true; m.receiveShadow = true;
    arenaRoot.add(m);
    paintHf(cx - sx / 2, cz - sz / 2, cx + sx / 2, cz + sz / 2, y);
    yardClearWall(cx - sx / 2 - 0.1, cz - sz / 2 - 0.1, cx + sx / 2 + 0.1, cz + sz / 2 + 0.1);
  });
}

/* 找出某一高度带的连通平台 */
function yardPlatforms(lo, hi, minCells) {
  const { hw, hh, ln, ly } = YARD;
  const seen = new Uint8Array(hw * hh), out = [];
  const has = k => {
    const n = ln[k];
    for (let q = 0; q < n; q++) { const y = ly[k * 4 + q]; if (y >= lo && y <= hi) return y; }
    return -1;
  };
  for (let k = 0; k < hw * hh; k++) {
    if (seen[k] || !ln[k] || has(k) < 0) continue;
    const q = [k]; seen[k] = 1;
    let cnt = 0, minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    const ys = [];
    for (let qi = 0; qi < q.length; qi++) {
      const kk = q[qi], i = kk % hw, j = (kk - i) / hw;
      cnt++;
      minx = Math.min(minx, i); maxx = Math.max(maxx, i);
      minz = Math.min(minz, j); maxz = Math.max(maxz, j);
      const y = has(kk); if (y >= 0) ys.push(y);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= hw || nj >= hh) continue;
        const nk = nj * hw + ni;
        if (seen[nk] || !ln[nk] || has(nk) < 0) continue;
        seen[nk] = 1; q.push(nk);
      }
    }
    if (cnt < minCells) continue;
    ys.sort((a, b) => a - b);
    /* 取出现最多的整档高度，避开栏杆顶面把楼梯抬到半空 */
    const modeMap = new Map();
    ys.forEach(y => { const q = Math.round(y * 8) / 8; modeMap.set(q, (modeMap.get(q) || 0) + 1); });
    let modeY = ys[ys.length - 1], modeN = -1;
    modeMap.forEach((n, y) => { if (n > modeN) { modeN = n; modeY = y; } });
    out.push({
      x0: YARD.ox + minx * YARD.cell, x1: YARD.ox + (maxx + 1) * YARD.cell,
      z0: YARD.oz + minz * YARD.cell, z1: YARD.oz + (maxz + 1) * YARD.cell,
      y: modeY, cnt
    });
  }
  return out;
}

function buildYardStairs() {
  /* 场地基准高度：取出现次数最多的最低层（中央高台不是基准） */
  const hist = new Map();
  for (let k = 0; k < YARD.ln.length; k++) {
    if (!YARD.ln[k]) continue;
    const y0 = YARD.ly[k * 4];
    if (y0 < 0.2 || y0 > 2.4) continue;
    const q = Math.round(y0 * 4) / 4;
    hist.set(q, (hist.get(q) || 0) + 1);
  }
  let base = 1, bestN = -1;
  hist.forEach((n, y) => { if (n > bestN) { bestN = n; base = y; } });
  /* 台阶面：中心高台（约 2m）+ 四个中台（约 3.5m） */
  const groups = [
    { list: yardPlatforms(base + 0.6, base + 1.45, 120), width: 2.6 }
  ];
  let built = 0;
  for (const g of groups) {
    for (const p of g.list) {
      const topY = p.y;
      if (topY - base < 0.45) continue;
      const isCenter = p.x0 < 0 && p.x1 > 0 && p.z0 < 0 && p.z1 > 0;
      if (!isCenter) continue;   /* 只给中央高台挂长楼梯，外圈看台靠「边缘托举」走上 */
      const faces = [
        { d: Math.abs(p.z1), x: (p.x0 + p.x1) / 2, z: p.z1, dx: 0, dz: 1 },
        { d: Math.abs(p.z0), x: (p.x0 + p.x1) / 2, z: p.z0, dx: 0, dz: -1 },
        { d: Math.abs(p.x1), x: p.x1, z: (p.z0 + p.z1) / 2, dx: 1, dz: 0 },
        { d: Math.abs(p.x0), x: p.x0, z: (p.z0 + p.z1) / 2, dx: -1, dz: 0 }
      ].sort((a, b) => a.d - b.d);
      const run = Math.max(1.5, Math.min(4.2, (topY - base) * 1.45));
      const maxRise = base + 3.4;
      if (topY > maxRise) continue;
      let done = 0;
      for (const f of faces) {
        if (done >= 4) break;
        const bx = f.x + f.dx * run, bz = f.z + f.dz * run;
        if (bx < MAP.minX + 0.8 || bx > MAP.maxX - 0.8 || bz < MAP.minZ + 0.8 || bz > MAP.maxZ - 0.8) continue;
        const fy = yardFloorAt(bx, bz, base + 0.45);
        if (fy > base + 0.5) continue;
        let blocked = false;
        for (let t = -1; t <= 1 && !blocked; t += 1) {
          for (let s2 = 1; s2 <= 5 && !blocked; s2++) {
            const px = f.x + f.dx * (run * s2 / 5) + (f.dx ? 0 : t * g.width / 2);
            const pz = f.z + f.dz * (run * s2 / 5) + (f.dz ? 0 : t * g.width / 2);
            if (yardTopAt(px, pz) > base + 0.55) blocked = true;
          }
        }
        if (blocked) continue;
        if (yardFlight(f.x, f.z, f.dx, f.dz, topY, base, g.width, run)) { built++; done++; }
        if (done === 1) yardApron(p.x0, p.x1, p.z0, p.z1, topY, 0.45);
      }
    }
  }
  return built;
}

function loadYardMap() {
  if (mapLoadPromise) return mapLoadPromise;
  mapLoadPromise = new Promise((resolve, reject) => {
    if (!window.MAP3_B64) { reject(new Error('缺少 3V3 地图数据')); return; }
    new THREE.GLTFLoader().parse(b64ToBuf(window.MAP3_B64), '', gltf => {
      if (mapKind !== 'yard' || save.map !== 'yard') { resolve(null); return; }
      arenaRoot = new THREE.Group();
      arenaRoot.name = 'yard';
      scene.add(arenaRoot);
      colliders.length = 0;
      const mesh = gltf.scene;
      mesh.updateMatrixWorld(true);
      const mb = new THREE.Box3().setFromObject(mesh);
      mesh.position.set(-(mb.min.x + mb.max.x) / 2, -mb.min.y, -(mb.min.z + mb.max.z) / 2);
      mesh.updateMatrixWorld(true);
      mesh.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const src = Array.isArray(o.material) ? o.material : [o.material];
        /* 按面朝向分色：地面暖灰、墙面冷灰，结构一眼可读 */
        if (o.geometry) {
          if (o.geometry.index) o.geometry = o.geometry.toNonIndexed();
          const g2 = o.geometry, pos = g2.attributes.position;
          const col = new Float32Array(pos.count * 3);
          const floorC = new THREE.Color(0xb9b1a0), wallC = new THREE.Color(0x7e8894), stepC = new THREE.Color(0xa4977f);
          const tmp = new THREE.Color(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(),
                e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
          for (let i = 0; i < pos.count; i += 3) {
            A.fromBufferAttribute(pos, i); B.fromBufferAttribute(pos, i + 1); C.fromBufferAttribute(pos, i + 2);
            e1.subVectors(B, A); e2.subVectors(C, A); nrm.crossVectors(e1, e2).normalize();
            const ny = nrm.y;
            const k = Math.max(0, Math.min(1, (ny - 0.05) / 0.55));
            tmp.copy(wallC).lerp(floorC, k);
            for (let v = 0; v < 3; v++) { col[(i + v) * 3] = tmp.r; col[(i + v) * 3 + 1] = tmp.g; col[(i + v) * 3 + 2] = tmp.b; }
          }
          g2.setAttribute('color', new THREE.BufferAttribute(col, 3));
        }
        const conv = src.map(m => {
          if (!m) return m;
          return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92, metalness: 0.03, side: THREE.FrontSide });
        });
        o.material = conv.length === 1 ? conv[0] : conv;
      });
      arenaRoot.add(mesh);
      yardMesh = mesh;
      const info = buildYardCollision(mesh);
      const stairCount = buildYardStairs();
      info.stairs = stairCount;
      if (!yardAmbient) { yardAmbient = new THREE.AmbientLight(0xb8c8d8, 0.12); scene.add(yardAmbient); }
      const half = Math.min(YARD.maxX - YARD.minX, YARD.maxZ - YARD.minZ) / 2;
      MAP.minX = YARD.minX + 0.45; MAP.maxX = YARD.maxX - 0.45;
      MAP.minZ = YARD.minZ + 0.45; MAP.maxZ = YARD.maxZ - 0.45;
      /* 出生点：从场地中线向外找一个可站立的位置 */
      let sp = { x: 0, z: half * 0.72 };
      for (let r = 0; r < 40; r++) {
        const zz = half * 0.72 - r * 0.4;
        if (!blockedCircle(0, zz, yardFloorAt(0, zz, 2.2), 0.38)) { sp = { x: 0, z: zz }; break; }
      }
      MAP.spawn = sp;
      MAP.enemySpots = [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5], [0, -9.5], [0, 9.5]];
      MAP.pickupSpots = [[4.4, 2.0], [-4.4, -2.0], [0, 0]];
      colGrid = null; buildColGrid();
      mapBox = new THREE.Box3().setFromObject(arenaRoot);
      mapReady = true; STEP_UP = 0.62;   /* 3V3 与 5V5 一致：只迈一级台阶，剩下的靠真实楼梯 */
      window.__map = { MAP, colliders, root: arenaRoot, yard: YARD, info };
      resizeShadowCam();
      resolve(arenaRoot);
    }, reject);
  });
  return mapLoadPromise;
}

function loadTownMap() {
  if (yardAmbient) { scene.remove(yardAmbient); yardAmbient = null; }
  if (yardLight) { scene.remove(yardLight); yardLight = null; }
  if (mapLoadPromise) return mapLoadPromise;
  mapLoadPromise = loadKit().then(() => {
    if (mapKind !== 'town') return null;
    buildTownMap();
    return arenaRoot;
  });
  return mapLoadPromise;
}


function resizeShadowCam() {
  /* 阴影相机覆盖整个场地，否则边缘没有影子 */
  scene.traverse(o => {
    if (o.isDirectionalLight && o.castShadow) {
      const s = Math.max(Math.abs(MAP.minX), Math.abs(MAP.maxX), Math.abs(MAP.minZ), Math.abs(MAP.maxZ)) + 2;
      o.shadow.camera.left = -s; o.shadow.camera.right = s;
      o.shadow.camera.top = s; o.shadow.camera.bottom = -s;
      o.shadow.camera.far = 70;
      o.shadow.mapSize.set(1024, 1024);
      o.shadow.camera.updateProjectionMatrix();
    }
  });
}
function ensureMap() {
  const kind = save.map || 'town';
  if (mapReady && mapKind === kind) return Promise.resolve();
  if (arenaRoot && arenaRoot.parent) scene.remove(arenaRoot);
  arenaRoot = null; colliders.length = 0; colGrid = null;
  mapReady = false; mapLoadPromise = null; mapKind = kind;
  return (kind === 'yard' ? loadYardMap() : loadTownMap()).catch(err => { console.error(err); return null; });
}

let menuScene = null, menuCamera = null, menuHero = null, menuMixer = null, menuHeroReady = false, menuRing = null, menuT = 0, menuLast = 0, menuTiltX = 0, menuTiltY = 0;
let menuFrame = { camY: 1.0, camZ: 2.0, lookY: 0.9 };
let menuYaw = 0, menuGun = null;
function buildMenuStage() {
  menuScene = new THREE.Scene();
  menuCamera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.02, 40);
  menuCamera.position.set(0, menuFrame.camY, menuFrame.camZ);
  menuScene.add(menuCamera);
  menuScene.add(new THREE.HemisphereLight(0xffffff, 0x9dbfda, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(1.4, 2.2, 1.8); menuScene.add(key);
  const rim = new THREE.DirectionalLight(0x66b6ff, 1.7); rim.position.set(-1.6, 1.3, -1.4); menuScene.add(rim);
  const fill = new THREE.DirectionalLight(0xd6ecff, 0.65); fill.position.set(0, 0.6, 2.2); menuScene.add(fill);
  loadMenuHero();
}
function posedBounds(root) {
  const min = new THREE.Vector3(1e9, 1e9, 1e9), max = new THREE.Vector3(-1e9, -1e9, -1e9);
  const v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (o.boneTransform) { o.boneTransform(i, v); v.applyMatrix4(o.matrixWorld); }
      else { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); }
      min.min(v); max.max(v);
    }
  });
  if (min.x > 1e8) return null;
  return { min, max, height: max.y - min.y };
}
async function loadMenuHero() {
  const pack = await loadModel('enemy');
  if (!pack || !pack.scene || !menuScene) return;
  const hero = pack.scene;
  hero.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  normalize(hero, 1.78, 'height');      /* 脚踩地面、左右居中 */
  hero.rotation.y = 0;
  menuScene.add(hero);
  menuHero = hero;

  /* 先跑一帧待机动作，再按真实姿态落地并取景 */
  const anims0 = pack.anims || [];
  menuMixer = new THREE.AnimationMixer(hero);
  const idle0 = anims0.find(a => /^holding-right$/i.test(a.name)) || anims0.find(a => /hold/i.test(a.name)) || anims0.find(a => /^idle$/i.test(a.name)) || anims0[0];
  if (idle0) menuMixer.clipAction(idle0).play();
  menuMixer.update(0.6);
  hero.updateMatrixWorld(true);
  let b2 = new THREE.Box3().setFromObject(hero);
  hero.position.y -= b2.min.y;
  hero.updateMatrixWorld(true);
  b2 = new THREE.Box3().setFromObject(hero);
  const H = Math.max(1.2, b2.max.y - b2.min.y);
  /* 该体素人物的蒙皮膨胀比静态包围盒大约 1.4 倍，直接按身高标定镜头 */
  menuFrame = window.innerWidth <= 760
    ? { camY: H * 0.55, camZ: H * 6.9, lookY: -H * 0.42 }   /* 窄屏：人物抬到上方独立展示带 */
    : { camY: H * 0.56, camZ: H * 3.72, lookY: H * 0.52 };

  const ringA = new THREE.Mesh(new THREE.RingGeometry(0.60, 0.617, 84),
    new THREE.MeshBasicMaterial({ color: 0x2f8fe0, transparent: true, opacity: 0.26, side: THREE.DoubleSide }));
  ringA.rotation.x = -Math.PI / 2; ringA.position.y = 0.004; menuScene.add(ringA);
  const ringB = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.852, 84),
    new THREE.MeshBasicMaterial({ color: 0x4aa6f0, transparent: true, opacity: 0.14, side: THREE.DoubleSide }));
  ringB.rotation.x = -Math.PI / 2; ringB.position.y = 0.002; menuScene.add(ringB);
  menuRing = { a: ringA, b: ringB };

  /* 手里的步枪：独立挂在场景里（避免继承人物缩放），随人物转动 */
  loadViewGLB('rifle').then(gunSrc => {
    if (!gunSrc || !menuHero) return;
    const gun = gunSrc.clone(true);
    gun.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    let bb = new THREE.Box3().setFromObject(gun);
    const sz = bb.getSize(new THREE.Vector3());
    const L = 0.80;
    gun.scale.setScalar(L / Math.max(0.001, sz.z));
    gun.updateMatrixWorld(true);
    bb = new THREE.Box3().setFromObject(gun);
    const gc = bb.getCenter(new THREE.Vector3());
    const g = new THREE.Group();
    gun.position.set(-gc.x, -gc.y, -gc.z);
    g.add(gun);
    g.position.set(H * 0.21, H * 0.40, H * 0.26);
    g.rotation.set(0.06, -0.62, 0.28);
    menuScene.add(g);
    menuGun = g;
  });

  menuHeroReady = true;
}

function renderMenu(dt) {
  if (!renderer || !menuScene) return;
  menuT += dt;
  if (menuMixer) menuMixer.update(dt);
  if (menuHero) {
    menuHero.rotation.y = menuYaw + Math.sin(menuT * 0.36) * 0.17;
    if (menuGun) menuGun.rotation.y = menuHero.rotation.y - 0.34;
    menuHero.position.y = Math.sin(menuT * 0.85) * 0.004;
  }
  if (menuRing) { menuRing.a.rotation.z += dt * 0.15; menuRing.b.rotation.z -= dt * 0.09; }
  menuTiltX += ((-(menuPointerY) * 0.025) - menuTiltX) * Math.min(1, dt * 3);
  menuTiltY += ((-(menuPointerX) * 0.045) - menuTiltY) * Math.min(1, dt * 3);
  menuCamera.position.set(menuTiltY, menuFrame.camY + menuTiltX, menuFrame.camZ);
  menuCamera.lookAt(0, menuFrame.lookY, 0);
  renderer.setClearColor(0x000000, 0);
  renderer.render(menuScene, menuCamera);
}
let menuPointerX = 0, menuPointerY = 0;

function initScene() {
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: (window.devicePixelRatio || 1) < 1.6, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.74;
  renderer.shadowMap.enabled = !isTouchDevice();
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('app').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fb4cf);
  scene.fog = new THREE.Fog(new THREE.Color(0xb9c8d4), 30, 110);
  camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 240);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  /* 武器单独一层渲染：窄 FOV + 独立灯光，枪模不会在世界边缘被拉成斜条 */
  viewScene = new THREE.Scene();
  viewCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.01, 8);
  viewScene.add(viewCamera);
  viewScene.add(new THREE.AmbientLight(0xe6f0ff, 0.55));
  const vKey = new THREE.DirectionalLight(0xfff4e6, 0.85); vKey.position.set(0.7, 1.1, 0.9);
  viewScene.add(vKey);
  const vFill = new THREE.DirectionalLight(0xa8caff, 0.22); vFill.position.set(-1, 0.3, 0.7);
  viewScene.add(vFill);
  const vRim = new THREE.DirectionalLight(0xffffff, 0.16); vRim.position.set(0.1, -0.6, -1.2);
  viewScene.add(vRim);

  /* 光照：半球 + 主光 + 冷色补光 */
  scene.add(new THREE.HemisphereLight(0xcfe3f5, 0x3a352c, 0.46));
  const dir = new THREE.DirectionalLight(0xfff0d2, 0.9);
  dir.position.set(12, 22, 10);
  dir.castShadow = !isTouchDevice();
  dir.shadow.mapSize.set(1024, 1024);
  dir.shadow.camera.left = -22; dir.shadow.camera.right = 22;
  dir.shadow.camera.top = 22; dir.shadow.camera.bottom = -22;
  dir.shadow.camera.far = 60;
  dir.shadow.bias = -0.0015;
  scene.add(dir);
  const rim = new THREE.DirectionalLight(0x6ea0d8, 0.14);
  rim.position.set(-14, 9, -12);
  scene.add(rim);

  /* 兜底地面：地图之外的远景 */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260),
    new THREE.MeshLambertMaterial({ color: new THREE.Color(0x5c6a5a) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  scene.add(ground);

  /* 地图异步载入，进入对局前会等待它 */
  ensureMap().catch(err => console.error('map load failed', err));

  /* 第一人称武器挂点 */
  weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, 0, 0);
  viewCamera.add(weaponPivot);

  /* 仅照亮枪模的近距离补光，避免暗场里枪身一片死黑 */
  const gunLight = new THREE.PointLight(0xdfefff, 0.45, 2.2);
  gunLight.position.set(0.3, 0.45, 0.35);
  viewCamera.add(gunLight);

  /* 枪口火光 */
  const flashMat = new THREE.SpriteMaterial({ map: flashTexture(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  muzzle = new THREE.Sprite(flashMat);
  muzzle.scale.setScalar(0.16);
  muzzle.visible = false;
  weaponPivot.add(muzzle);
  muzzleLight = new THREE.PointLight(0xffb347, 0, 7);
  weaponPivot.add(muzzleLight);

  /* 曳光 / 命中特效池 */
  const tracerMat = new THREE.MeshBasicMaterial({ color: sRGB(0xffe6a3), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 1), tracerMat.clone());
    m.visible = false; scene.add(m);
    tracers.push({ mesh: m, life: 0 });
  }
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6),
      new THREE.MeshBasicMaterial({ color: sRGB(0xffca7a), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.09, 12),
      new THREE.MeshBasicMaterial({ color: sRGB(0xff9a5c), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    g.add(spark); g.add(ring);
    g.visible = false; scene.add(g);
    impacts.push({ group: g, spark, ring, life: 0 });
  }

  loader = new THREE.GLTFLoader();
  clock = new THREE.Clock();
  bindTouchLook();
  buildMenuStage();
  sceneReady = true;
  window.__dbg = { scene, camera, weaponPivot, get player(){return player;}, get enemies(){return enemies;}, get weaponMesh(){return weaponMesh;},
    get mode(){return mouseLookMode;}, get locked(){return pointerLocked;}, get cursor(){return cursor;}, get skills(){return {on:{...skillOn}, cd:{...skillCd}, t:{...skillT}};},
    setClip: n => enemies.forEach(e => e.mixer && playAnimForce(e.mixer, n)),
    debugRay: () => { const dir = camDir(new THREE.Vector3()); return { dir: dir.toArray().map(n=>+n.toFixed(3)),
      cam: camera.position.toArray().map(n=>+n.toFixed(2)),
      ts: enemies.map(e => { const t = rayAABB(camera.position, dir, {x:e.pos.x-0.34,y:0,z:e.pos.z-0.34}, {x:e.pos.x+0.34,y:1.42,z:e.pos.z+0.34}); return t===null?null:+t.toFixed(2); }) }; }, setWeapon: k => { save.weapon = k; equipWeapon(true); } };
}
let tracers = [], impacts = [];

function onResize() {
  if (!renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (viewCamera) {
    viewCamera.aspect = camera.aspect;
    viewCamera.updateProjectionMatrix();
  }
  if (menuCamera) {
    menuCamera.aspect = camera.aspect;
    menuCamera.updateProjectionMatrix();
  }
  renderer.setSize(window.innerWidth, window.innerHeight);
}

/* 出生时朝向开阔处：射线最远、同时尽量对着广场中心 */
function openYawAt(x, z) {
  const o = new THREE.Vector3(x, supportY(x, z, 1.4) + 1.25, z);
  const cx = (MAP.minX + MAP.maxX) / 2, cz = (MAP.minZ + MAP.maxZ) / 2;
  const toCenter = Math.atan2(-(cx - x), -(cz - z));  /* atan2(-dx, -dz) */
  let best = 0, bestScore = -1e9;
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI + i * Math.PI / 8;
    const d = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
    let free = 18;
    for (const c of colliders) {
      const t = rayAABB(o, d, { x: c.minX, y: c.y0 || 0, z: c.minZ }, { x: c.maxX, y: c.h, z: c.maxZ });
      if (t !== null && t > 0.3 && t < free) free = t;
    }
    let cd = Math.abs(a - toCenter) % (Math.PI * 2);
    if (cd > Math.PI) cd = Math.PI * 2 - cd;
    /* 优先「看得远」的方向，再看是否朝着场地中心：出生不会再怼着墙 */
    const score = Math.min(free, 14) * 1.8 - cd * 1.0 + (free < 3 ? -8 : 0);
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}

/* ---------- 玩家 ---------- */
function resetPlayer() {
  tuning = { hp: 0, stamina: 0, energy: 0, used: 0, credit: 0 };
  const st = computeStats();
  const w = WEAPONS[save.weapon];
  player = {
    pos: new THREE.Vector3(MAP.spawn.x, supportY(MAP.spawn.x, MAP.spawn.z, 1.4), MAP.spawn.z), vy: 0,
    yaw: openYawAt(MAP.spawn.x, MAP.spawn.z), pitch: 0, onGround: true,
    hp: st.hpMax, energy: st.energyMax, stamina: st.stMax,
    alive: true, guardT: 0, meleeCd: 0, shootCd: 0,
    sneak: false, running: false, spdMul: 1, spdT: 0, stabBuff: 0, stabT: 0,
    mag: w.mag, reloading: 0, reloadTotal: 1, hitReact: 0, stepT: 0, quietT: 0,
    stance: 0, slidePose: 0, mantle: null
  };
  camera.position.copy(player.pos).add(_v3.set(0, EYE, 0));
  player.camY = player.pos.y;
  ads = false; adsT = 0; recoilPitch = recoilYaw = viewKick = shake = 0;
  slideT = driftT = 0;
  clearTactical();
}

/* ---------- 敌人生成 ---------- */
const PRACTICE_MS = 10 * 60 * 1000;
let practiceEnd = 0, nextWaveAt = 0, practiceWarned = false;
function waveSize() { return 5 + Math.floor(Math.random() * 6); }   /* 5–10 */
function wavePositions(n) {
  const base = MAP.enemySpots.length ? MAP.enemySpots : [[-8, -6], [8, -5], [0, -9], [-11, 2], [11, 3]];
  const out = [];
  const px = player ? player.pos.x : 0, pz = player ? player.pos.z : 0;
  let guard = 0;
  while (out.length < n && guard++ < n * 40) {
    const b = base[Math.floor(Math.random() * base.length)];
    const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 3.2;
    const x = b[0] + Math.cos(a) * r, z = b[1] + Math.sin(a) * r;
    if (Math.hypot(x, z) > MAP.half - 2.4) continue;
    if (Math.hypot(x - px, z - pz) < 7.5) continue;
    if (!walkableAt(x, z, 0.55)) continue;
    if (out.some(p => Math.hypot(p[0] - x, p[1] - z) < 1.9)) continue;
    out.push([x, z]);
  }
  while (out.length < n) {   /* 兜底：沿圆周撒点 */
    const a = Math.random() * Math.PI * 2, rr = MAP.half * 0.6;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (walkableAt(x, z, 0.55)) out.push([x, z]);
    else out.push([1.6 * out.length - 4, -MAP.half * 0.45]);
  }
  return out;
}
async function spawnEnemies(spotsIn) {
  const spots = spotsIn && spotsIn.length ? spotsIn
    : (MAP.enemySpots.length ? MAP.enemySpots : [[-8, -6], [8, -5], [0, -9], [-11, 2], [11, 3]]);
  enemies = [];
  foeTotal = spots.length;
  const loaded = await Promise.all(spots.map(() => loadModel('enemy')));
  for (let si = 0; si < spots.length; si++) {
    const s = spots[si];
    const { scene: g, anims } = loaded[si];
    const model = tuneMaterials(g);
    model.traverse(o => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          if (m.color) m.color.setHex(0xa8bccb).convertSRGBToLinear();
          if (m.emissive) m.emissive.setHex(0x0a1016);
          m.roughness = 0.85;
          m.metalness = 0.05;
        });
      }
    });
    normalize(model, 1.72, 'height');
    const ey = supportY(s[0], s[1], 1.4);
    model.position.set(s[0], ey, s[1]);
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    scene.add(model);

    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, opacity: 0.7, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.set(s[0], ey + 0.02, s[1]);
    scene.add(blob);

    const mixer = setupMixer(model, anims);
    const hp = 100;
    enemies.push({
      mesh: model, blob, mixer, hp, maxHp: hp,
      pos: new THREE.Vector3(s[0], ey, s[1]),
      cd: rand(0.6, 1.6), holdT: 0, alive: true,
      flashT: 0, knock: new THREE.Vector3(),
      dieT: 0, windup: 0, attackT: 0, strafe: Math.random() > 0.5 ? 1 : -1, strafeT: rand(0.8, 2.4),
      stuckT: 0, lastPx: 0, lastPz: 0, detourT: 0, detour: { x: 0, z: 0 }
    });
  }
}

function spawnPickups() {
  pickups = [];
  const spots = MAP.pickupSpots.length ? MAP.pickupSpots : [[-4, 8], [5, 5], [-10, -2], [9, -9]];
  spots.forEach((p, i) => {
    const type = i % 2 === 0 ? 'hp' : 'en';
    const colHex = type === 'hp' ? 0x4ade80 : 0x38bdf8;
    const col = sRGB(colHex);
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2),
      new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.5 }));
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 20),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = -0.5;
    g.add(core); g.add(halo);
    const py = supportY(p[0], p[1], 1.4);
    g.position.set(p[0], py + 0.6, p[1]);
    scene.add(g);
    pickups.push({ mesh: g, core, type, t: rand(0, 6) });
  });
}

/* ---------- 武器视图模型 ---------- */
function orientGun(g) {
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(_v1);
  /* 让最长轴指向 -Z（枪口朝前） */
  if (size.x > size.z * 1.15) g.rotation.y = -Math.PI / 2;
  else if (size.z < size.y * 1.15) g.rotation.x = -Math.PI / 2;
  /* 枪口朝 -Z：模型的枪口在 +Z，转半圈 */
  g.rotation.y += Math.PI;
  g.updateMatrixWorld(true);
  return g;
}
/* ---------- 程序化枪模（低多边形，Krunker 风格） ---------- */
const GUNMAT = {};
function gm(hex) {
  const k = hex.toString(16);
  if (!GUNMAT[k]) {
    /* 视图层渲染会二次做 gamma，颜色先压暗一档才不会发白 */
    const c = sRGB(hex).multiplyScalar(1.06);
    GUNMAT[k] = new THREE.MeshPhongMaterial({ color: c, emissive: c.clone().multiplyScalar(0.10), shininess: 46, specular: new THREE.Color(0x2a323a) });
  }
  return GUNMAT[k];
}
function part(group, w, h, d, x, y, z, hex, rx, ry, rz) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gm(hex));
  m.position.set(x, y, z);
  if (rx) m.rotation.x = rx;
  if (ry) m.rotation.y = ry;
  if (rz) m.rotation.z = rz;
  group.add(m);
  return m;
}
function cyl(group, r1, r2, h, x, y, z, hex, rx) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 10), gm(hex));
  m.position.set(x, y, z);
  if (rx) m.rotation.x = rx;
  group.add(m);
  return m;
}
function hand(group, x, y, z, flip) {
  part(group, 0.055, 0.075, 0.085, x, y, z, 0x232a31);
  part(group, 0.03, 0.05, 0.06, x + (flip ? -0.02 : 0.02), y - 0.02, z + 0.06, 0x1b2127);
}

/* 所有枪模：瞄具光轴固定在局部原点 (0,0,0)，枪身全部在光轴下方/-Z 方向，
   这样开镜时只需把 pivot 放到 (0,0,-eye)，任意 FOV / 宽高比瞄具都落在屏幕正中 */

let _dotTex = null;
function dotTex() {
  if (_dotTex) return _dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 1, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,70,60,1)');
  grd.addColorStop(0.35, 'rgba(255,50,40,.95)');
  grd.addColorStop(0.6, 'rgba(255,40,30,.35)');
  grd.addColorStop(1, 'rgba(255,40,30,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
  _dotTex = new THREE.CanvasTexture(c);
  return _dotTex;
}

function buildViewModel(key) {
  const g = new THREE.Group();
  const BODY = 0x63717f, DARK = 0x272f37, STEEL = 0x4b5a68, WOOD = 0x9b7449, WOOD2 = 0x7a5734;
  /* 枪身整体挂在 body 上并下移：瞄具光轴留在原点，身体压低，
     开镜时看到的是「高支架瞄具 + 下方枪身」，而不是一根正对镜头的立柱 */
  if (key === 'rifle') {
    /* 光轴 = 局部原点，枪身整体下沉 0.105（高支架红点），
       开镜时视野里是「镜环在中心 + 枪身在下方有纵深」，而不是一根正对镜头的立柱 */
    const Y = -0.066;
    part(g, 0.034, 0.056, 0.060, 0, Y + 0.028, 0.012, 0x2b333b);     // 低支架（贴死导轨，镜体不飘）
    part(g, 0.072, 0.086, 0.30, 0, Y - 0.043, 0.10, BODY);          // 机匣
    part(g, 0.064, 0.014, 0.34, 0, Y - 0.007, 0.05, DARK);          // 上导轨
    part(g, 0.066, 0.024, 0.024, 0, Y - 0.016, -0.115, DARK);       // 导轨前端
    part(g, 0.060, 0.070, 0.34, 0, Y - 0.050, -0.20, WOOD);         // 护木
    part(g, 0.052, 0.028, 0.34, 0, Y - 0.012, -0.20, WOOD2);        // 护木上盖
    part(g, 0.056, 0.058, 0.026, 0, Y - 0.048, -0.378, WOOD);       // 护木前端
    cyl(g, 0.015, 0.015, 0.34, 0, Y - 0.040, -0.55, STEEL, Math.PI / 2);   // 枪管
    cyl(g, 0.021, 0.021, 0.07, 0, Y - 0.040, -0.69, 0x161c22, Math.PI / 2); // 消焰器
    g.userData.mag = part(g, 0.048, 0.150, 0.075, 0, Y - 0.148, 0.09, 0x5a6875, 0.12);   // 弹匣
    part(g, 0.044, 0.115, 0.055, 0, Y - 0.138, 0.235, DARK, -0.28);        // 握把
    part(g, 0.050, 0.062, 0.16, 0, Y - 0.055, 0.31, BODY);                 // 枪托
    part(g, 0.054, 0.072, 0.022, 0, Y - 0.060, 0.392, DARK);               // 托底
    part(g, 0.030, 0.026, 0.05, 0.030, Y - 0.006, 0.245, 0x39434d);        // 拉机柄
    part(g, 0.056, 0.052, 0.020, 0, Y - 0.040, 0.252, 0x4a5663);           // 机匣尾板
    part(g, 0.020, 0.016, 0.020, 0.026, Y - 0.030, 0.145, 0x1e252c);       // 抛壳口
    part(g, 0.070, 0.008, 0.020, 0, Y - 0.088, 0.100, 0x39434d);           // 机匣侧筋
    /* 红点：镜筒 + 前后环 + 镜内红点，全部以光轴为轴心 */
    /* 镜筒做成空心管：开镜时能透过镜筒看到目标，红点落在正中才是真正的红点瞄准 */
    const tubeGeo = new THREE.CylinderGeometry(0.030, 0.030, 0.125, 18, 1, true);
    const tube = new THREE.Mesh(tubeGeo, new THREE.MeshPhongMaterial({ color: sRGB(0x2b333b), side: THREE.DoubleSide, shininess: 40 }));
    tube.rotation.x = Math.PI / 2; tube.position.set(0, 0, -0.005); g.add(tube);
    const ringGeo = new THREE.TorusGeometry(0.030, 0.0055, 8, 22);
    const rF = new THREE.Mesh(ringGeo, gm(0x1c232a)); rF.position.set(0, 0, -0.062); g.add(rF);
    const rB = new THREE.Mesh(ringGeo, gm(0x1c232a)); rB.position.set(0, 0, 0.056); g.add(rB);
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: 0xff3b30, depthTest: false, transparent: true }));
    dot.scale.setScalar(0.013); dot.position.set(0, 0, -0.060); dot.frustumCulled = false; g.add(dot);
    g.userData.dot = dot;
    g.userData.sight = new THREE.Vector3(0, 0, -0.010);
    g.userData.muzzle = new THREE.Vector3(0, Y - 0.040, -0.72);
  } else if (key === 'pistol') {
    /* 光轴=原点；套筒顶面 -0.022，后照门缺口与准星柱顶端都落在瞄线上，机瞄不会挡住目标 */
    part(g, 0.046, 0.052, 0.200, 0, -0.048, -0.030, BODY);        // 套筒
    part(g, 0.049, 0.009, 0.200, 0, -0.019, -0.030, DARK);        // 套筒顶面
    for (let i = 0; i < 4; i++) part(g, 0.047, 0.003, 0.006, 0, -0.028, 0.040 - i * 0.013, DARK);
    part(g, 0.040, 0.030, 0.170, 0, -0.082, -0.020, STEEL);       // 枪身
    part(g, 0.042, 0.120, 0.062, 0, -0.140, 0.052, DARK, -0.26);  // 握把
    part(g, 0.010, 0.026, 0.050, 0, -0.090, 0.012, STEEL);        // 扳机护圈
    part(g, 0.006, 0.018, 0.008, 0, -0.078, 0.012, DARK);         // 扳机
    cyl(g, 0.010, 0.010, 0.030, 0, -0.048, -0.148, 0x161c22, Math.PI / 2);  // 枪口
    part(g, 0.011, 0.020, 0.012, -0.0135, -0.012, 0.052, 0x0a0e12);        // 后照门左（顶沿=瞄线）
    part(g, 0.011, 0.020, 0.012, 0.0135, -0.012, 0.052, 0x0a0e12);         // 后照门右
    part(g, 0.009, 0.020, 0.010, 0, -0.012, -0.128, 0x0a0e12);             // 前准星柱
    part(g, 0.006, 0.006, 0.008, 0, -0.004, -0.128, 0x8dffb0);             // 准星亮点
    g.userData.sight = new THREE.Vector3(0, 0, -0.128);
    g.userData.muzzle = new THREE.Vector3(0, -0.048, -0.166);
  } else if (key === 'sniper') {
    const b = new THREE.Group(); b.position.y = -0.085; g.add(b);
    part(b, 0.066, 0.085, 0.34, 0, -0.070, 0.02, BODY);          // 机匣
    part(b, 0.032, 0.032, 0.52, 0, -0.055, -0.34, STEEL);        // 枪管
    part(b, 0.047, 0.047, 0.06, 0, -0.055, -0.62, 0x161c22);     // 制退器
    part(b, 0.058, 0.050, 0.20, 0, -0.062, -0.26, WOOD);         // 护木
    part(b, 0.050, 0.070, 0.22, 0, -0.060, 0.26, BODY);          // 枪托
    part(b, 0.052, 0.075, 0.03, 0, -0.070, 0.37, DARK);
    part(b, 0.052, 0.100, 0.05, 0, -0.150, 0.19, DARK, -0.45);   // 托腮
    part(b, 0.042, 0.105, 0.05, 0, -0.150, 0.10, DARK, -0.3);    // 握把
    part(b, 0.050, 0.140, 0.07, 0, -0.160, -0.02, 0x5a6875, 0.15); // 弹匣
    /* 瞄准镜：镜座从机匣顶面长出来，镜筒压在镜座上，不能悬空 */
    part(b, 0.036, 0.058, 0.030, 0, 0.002, 0.085, DARK);          // 前镜座：压在机匣顶面
    part(b, 0.036, 0.058, 0.030, 0, 0.002, -0.130, DARK);         // 后镜座
    part(b, 0.048, 0.014, 0.26, 0, 0.033, -0.02, 0x2a323a);       // 镜筒底座
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.30, 18, 1, true), gm(0x39434d));
    tube.rotation.x = Math.PI / 2; tube.position.set(0, 0.067, -0.02); tube.material.side = THREE.DoubleSide; b.add(tube);
    cyl(b, 0.040, 0.040, 0.040, 0, 0.067, 0.140, 0x3c454e, Math.PI / 2);   // 目镜
    cyl(b, 0.039, 0.039, 0.038, 0, 0.067, -0.180, 0x3c454e, Math.PI / 2);  // 物镜
    cyl(b, 0.014, 0.014, 0.026, 0, 0.104, 0.02, 0x1b2228, 0);              // 调节旋钮
    g.userData.sight = new THREE.Vector3(0, -0.085 + 0.067, -0.02);
    g.userData.muzzle = new THREE.Vector3(0, -0.140, -0.66);
  } else {
    part(g, 0.014, 0.052, 0.20, 0, 0.06, -0.09, 0xc3d1dd);
    part(g, 0.016, 0.050, 0.06, 0, 0.10, -0.20, 0xdde8f2);
    part(g, 0.030, 0.012, 0.03, 0, 0.035, 0.012, STEEL);
    part(g, 0.032, 0.100, 0.04, 0, 0.0, 0.06, STEEL, -0.12);
    part(g, 0.036, 0.016, 0.042, 0, -0.055, 0.075, 0x1d2329);
    g.userData.muzzle = new THREE.Vector3(0, 0.06, -0.22);
  }
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}

/* ============ v1.15：真枪 GLB 视图模型 + 程序化射击/换弹/举枪动作 ============ */
const VIEW_GUN = {
  rifle:  { len: 0.36, eye: 0.52, sightZ: 0.34, sightOff: 0.008, ys: 0.80, xs: 0.90, rotY: 0 },
  pistol: { len: 0.18, eye: 0.36, sightZ: 0.16, sightOff: 0.004, ys: 0.86, xs: 0.92, rotY: 0 },
  sniper: { len: 0.44, eye: 0.56, sightZ: 0.40, sightOff: 0.010, ys: 0.86, xs: 0.92, rotY: 0 },
  knife:  { len: 0.44, eye: 0.62, sightZ: 0,    sightOff: 0 }
};
const viewCache = {}, viewClips = {};
function loadViewGLB(key) {
  if (viewCache[key]) return Promise.resolve(viewCache[key]);
  return new Promise(res => {
    if (!window.MODEL2 || !MODEL2[key]) return res(null);
    try {
      loader.parse(b64ToBuf(MODEL2[key]), '', gltf => {
        const root = gltf.scene || gltf.scenes[0];
        root.traverse(o => {
          if (!o.isMesh) return;
          o.frustumCulled = false;
          o.castShadow = false; o.receiveShadow = false;
          /* 保留原厂木纹 / 金属配色，改成不受金属度影响的 Phong，暗处也不会发黑 */
          const src = Array.isArray(o.material) ? o.material : [o.material];
          const conv = src.map(m => {
            if (!m) return m;
            return new THREE.MeshPhongMaterial({
              color: m.color ? m.color.clone() : new THREE.Color(0x8a8f94),
              map: m.map || null,
              vertexColors: !!m.vertexColors,
              shininess: 26,
              specular: new THREE.Color(0x2a2f34)
            });
          });
          o.material = conv.length === 1 ? conv[0] : conv;
        });
        viewCache[key] = root; viewClips[key] = gltf.animations || []; res(root);
      }, () => res(null));
    } catch (e) { res(null); }
  });
}
/* 把枪摆到「光轴朝 -Z、握把靠近原点」的姿态，并记录瞄具/枪口 */
function fitGunToView(holder, root, key) {
  const cfg = VIEW_GUN[key] || VIEW_GUN.rifle;
  holder.add(root);
  if (key === 'knife') root.rotation.x = -Math.PI / 2;   /* 刀模是竖直的，转成刃口朝前 */
  else if (cfg.rotY) root.rotation.y = cfg.rotY;
  holder.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root);
  let size = box.getSize(new THREE.Vector3());
  const s = cfg.len / Math.max(0.0001, size.z);
  root.scale.multiplyScalar(s);
  root.scale.x *= (cfg.xs || 1);
  root.scale.y *= (cfg.ys || 1);
  holder.updateMatrixWorld(true);
  box.setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  root.position.x -= c.x;
  root.position.y -= c.y;
  root.position.z -= box.max.z;      /* 枪尾贴住原点，整枪朝 -Z 伸出（与旧枪模一致） */
  holder.updateMatrixWorld(true);
  box.setFromObject(root);
  size = box.getSize(new THREE.Vector3());
  root.userData.basePos = root.position.clone();
  root.userData.baseRot = root.rotation.clone();
  holder.userData.gunRoot = root;
  if (key !== 'knife') {
    const sz = box.min.z + (box.max.z - box.min.z) * cfg.sightZ;
    /* 真枪模型没有可用机瞄：在导轨上加一颗红点镜，开镜时镜筒正好压在屏幕中心 */
    const opticY = box.max.y + 0.030;
    const optic = new THREE.Group();
    optic.position.set(0, opticY, sz);
    const tubeGeo = new THREE.CylinderGeometry(0.030, 0.030, 0.085, 18, 1, true);
    const tube = new THREE.Mesh(tubeGeo, new THREE.MeshPhongMaterial({ color: sRGB(0x22282f), side: THREE.DoubleSide, shininess: 60 }));
    tube.rotation.x = Math.PI / 2; optic.add(tube);
    const ringGeo = new THREE.TorusGeometry(0.030, 0.0055, 8, 22);
    const rf = new THREE.Mesh(ringGeo, gm(0x1a2027)); rf.position.z = -0.043; optic.add(rf);
    const rb = new THREE.Mesh(ringGeo, gm(0x1a2027)); rb.position.z = 0.043; optic.add(rb);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.028, 0.10), gm(0x2b333b));
    base.position.y = -0.040; optic.add(base);
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: 0xff3b30, depthTest: false, transparent: true }));
    dot.scale.setScalar(0.011); dot.position.z = -0.040; dot.frustumCulled = false;
    optic.add(dot);
    holder.add(optic);
    holder.userData.dot = dot;
    holder.userData.sight = new THREE.Vector3(0, opticY, sz);
  }
  holder.userData.muzzle = new THREE.Vector3(0, box.min.y + size.y * 0.62, box.min.z + 0.012);
  holder.userData.box = box;
}

const gunHolders = {};   /* 每把枪只适配一次，之后复用同一个 holder，避免反复 fit 出错 */
function equipWeapon(instant) {
  if (weaponMesh) { weaponPivot.remove(weaponMesh); weaponMesh = null; }
  const w = WEAPONS[save.weapon];
  const key = save.weapon;
  let holder = gunHolders[key];
  if (!holder) {
    holder = new THREE.Group();
    gunHolders[key] = holder;
    loadViewGLB(key).then(src => {
      if (true) {                       /* 第一人称统一用程序化枪模：比例、瞄具光轴、动作都可控 */
        const fb = buildViewModel(key);
        holder.add(fb);
        alignAds(w, fb);
        fb.userData.basePos = fb.position.clone();
        fb.userData.baseRot = fb.rotation.clone();
        holder.userData.gunRoot = fb;
        holder.userData.ready = true;
        return;
      }
      fitGunToView(holder, src.clone(true), key);
      alignAds(WEAPONS[key], holder);
      holder.userData.ready = true;
      const mz = holder.userData.muzzle;
      if (mz && weaponMesh === holder) { muzzle.position.copy(mz); muzzleLight.position.copy(mz); }
    });
  }
  weaponMesh = holder;
  weaponPivot.add(holder);
  if (holder.userData.ready) {
    alignAds(w, holder);
    const mz = holder.userData.muzzle;
    if (mz) { muzzle.position.copy(mz); muzzleLight.position.copy(mz); }
  }
  if (!instant) viewKick = 0.55;

  player.mag = w.mag;
  player.reloading = 0;
  $('ammoText').textContent = w.mag === Infinity ? '∞' : player.mag;
}

/* 手臂：从握把/护木往画面右下延伸，让枪看起来是「被端着的」 */
function limb(group, w, d, from, to, hex) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.02, dir.length());
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), gm(hex));
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.frustumCulled = false;
  group.add(m);
  return m;
}
function addHoldArms(model, key, off) {
  const SLEEVE = 0x2b3846, GLOVE = 0x161c22, SKIN = 0xb0805f;
  const arms = new THREE.Group();
  arms.name = 'arms';
  model.add(arms);
  model.userData.arms = arms;
  const to = (p) => new THREE.Vector3(p[0], p[1], p[2]).add(off);
  const anchors = {
    rifle: [[0, -0.085, 0.10, 1], [0, -0.045, -0.19, -1]],
    sniper: [[0, -0.09, 0.10, 1], [0, -0.05, -0.20, -1]],
    pistol: [[0, -0.085, 0.055, 1], [0, -0.075, 0.045, -1]],
    knife: [[0, -0.01, 0.06, 1], null]
  }[key] || [];
  anchors.forEach(([x, y, z, side], i) => {
    if (!side) return;
    const hand = to([x, y, z]);
    const elbow = to([x + side * (i === 0 ? 0.19 : 0.10), y - 0.30, z + (i === 0 ? 0.46 : 0.34)]);
    /* 手套 */
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.066, 0.07), gm(GLOVE));
    g.position.copy(hand); g.frustumCulled = false; arms.add(g);
    /* 小臂 + 袖口 */
    limb(arms, 0.058, 0.068, hand.clone().add(new THREE.Vector3(0, -0.03, 0.03)), elbow, SLEEVE);
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.03, 0.076), gm(0x1f2830));
    cuff.position.copy(hand).add(new THREE.Vector3(0, -0.055, 0.045));
    cuff.frustumCulled = false; arms.add(cuff);
  });
}

/* 瞄具在模型原点：开镜时把 pivot 放到 (0,0,-eye)，任意 FOV / 宽高比都正中 */
function alignAds(w, model) {
  if (!model.userData.sight) { w.adsPos = w.adsPos || [0.1, -0.15, -0.45]; w.adsRot = [0, 0, 0]; return; }
  w.adsPos = [0, 0, -(w.adsEye || 0.7)];
  w.adsRot = w.adsRotV || [0, 0, 0];   /* 光轴靠逐帧投影校正，允许轻微偏转露出枪身侧面 */
}

/* 三倍镜分划：运行时画布生成，不依赖外部图片 */
function makeScopeReticle() {
  const el = $('scopeLens');
  if (!el) return;
  const S = 720, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  /* 镜筒内暗角 */
  const g = x.createRadialGradient(cx, cy, S * 0.28, cx, cy, S * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.72)');
  x.fillStyle = g;
  x.beginPath(); x.arc(cx, cy, S * 0.5, 0, Math.PI * 2); x.fill();
  /* 外圈 */
  x.strokeStyle = 'rgba(10,14,10,0.95)'; x.lineWidth = 14;
  x.beginPath(); x.arc(cx, cy, S * 0.475, 0, Math.PI * 2); x.stroke();
  /* 十字 */
  x.strokeStyle = 'rgba(15,25,18,0.9)'; x.lineWidth = 3;
  x.beginPath();
  x.moveTo(cx - S * 0.44, cy); x.lineTo(cx - S * 0.06, cy);
  x.moveTo(cx + S * 0.06, cy); x.lineTo(cx + S * 0.44, cy);
  x.moveTo(cx, cy - S * 0.44); x.lineTo(cx, cy - S * 0.06);
  x.moveTo(cx, cy + S * 0.06); x.lineTo(cx, cy + S * 0.44);
  x.stroke();
  /* 密位刻度 */
  x.lineWidth = 2;
  for (let i = 1; i <= 5; i++) {
    const off = i * S * 0.065;
    const len = i % 2 ? S * 0.016 : S * 0.026;
    x.beginPath();
    x.moveTo(cx - off, cy - len); x.lineTo(cx - off, cy + len);
    x.moveTo(cx + off, cy - len); x.lineTo(cx + off, cy + len);
    x.moveTo(cx - len, cy + off); x.lineTo(cx + len, cy + off);
    x.moveTo(cx - len, cy - off); x.lineTo(cx + len, cy - off);
    x.stroke();
  }
  /* 中心点 */
  x.fillStyle = 'rgba(200,40,40,0.95)';
  x.beginPath(); x.arc(cx, cy, 2.4, 0, Math.PI * 2); x.fill();
  el.style.backgroundImage = `url(${c.toDataURL('image/png')})`;
}

/* ---------- 瞄准辅助 ---------- */
function camDir(out) { return camera.getWorldDirection(out); }
function aimedEnemy() {
  const dir = camDir(_v1);
  const origin = _v4.copy(camera.position);
  let best = null, bestD = 999;
  enemies.forEach(e => {
    if (!e.alive) return;
    _v2.copy(e.pos).setY(1.1).sub(origin);
    const d = _v2.length();
    if (d > 70) return;
    _v2.normalize();
    const dot = dir.dot(_v2);
    const allow = Math.max(0.965, 1 - 1.6 / Math.max(d, 1));
    if (dot > allow && d < bestD) { bestD = d; best = e; }
  });
  return best;
}
function nearestEnemy(maxDist) {
  let best = null, bd = maxDist;
  enemies.forEach(e => {
    if (!e.alive) return;
    const d = e.pos.distanceTo(player.pos);
    if (d < bd) { bd = d; best = e; }
  });
  return best;
}
function nearestPickup(maxDist) {
  let best = null, bd = maxDist;
  pickups.forEach(p => {
    const d = p.mesh.position.distanceTo(player.pos);
    if (d < bd) { bd = d; best = p; }
  });
  return best;
}

/* ---------- 射线判定 ---------- */
function rayAABB(o, d, min, max) {
  let tmin = 0, tmax = 1e9;
  for (const ax of ['x', 'y', 'z']) {
    const inv = 1 / (d[ax] || 1e-8);
    let t1 = (min[ax] - o[ax]) * inv, t2 = (max[ax] - o[ax]) * inv;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}
function raySphere(o, d, c, r) {
  const oc = _v3.copy(o).sub(c);
  const b = oc.dot(d);
  const cc = oc.dot(oc) - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : null;
}
function worldHit(o, d, maxDist) {
  let best = maxDist, normal = null;
  for (const c of colliders) {
    const t = rayAABB(o, d,
      { x: c.minX, y: c.y0 || 0, z: c.minZ }, { x: c.maxX, y: c.h, z: c.maxZ });
    if (t !== null && t > 0.2 && t < best) {
      best = t;
      normal = new THREE.Vector3(0, 0, 1);
    }
  }
  return { dist: best, normal };
}
const KDA = { kills: 0, deaths: 0, shots: 0, hits: 0 };
function hitscan(dir, dmg, weaponName) {
  KDA.shots++;
  const origin = camera.position.clone();
  let target = null, head = false, tBest = 160;
  enemies.forEach(e => {
    if (!e.alive) return;
    const boxMin = { x: e.pos.x - 0.34, y: 0, z: e.pos.z - 0.34 };
    const boxMax = { x: e.pos.x + 0.34, y: 1.42, z: e.pos.z + 0.34 };
    const tBody = rayAABB(origin, dir, boxMin, boxMax);
    const headC = new THREE.Vector3(e.pos.x, 1.62, e.pos.z);
    const tHead = raySphere(origin, dir, headC, 0.26);
    let t = null, isHead = false;
    if (tHead !== null) { t = tHead; isHead = true; }
    if (tBody !== null && (t === null || tBody < t)) { t = tBody; isHead = false; }
    if (t !== null && t > 0.2 && t < tBest) { tBest = t; target = e; head = isHead; }
  });
  let remoteHit = null;
  if (save.mode === 'online' && MP.inMatch && MP.remotes.size) {
    const rh = MP.rayTargets(origin, dir, tBest);
    if (rh) { tBest = rh.t; remoteHit = rh.rec; head = rh.head; }
  }
  const block = worldHit(origin, dir, tBest);
  window.__lastHit = { tBest: +tBest.toFixed(2), blockDist: +block.dist.toFixed(2), hasTarget: !!target || !!remoteHit, head, dir: dir.toArray().map(n=>+n.toFixed(3)) };
  const end = origin.clone().addScaledVector(dir, Math.min(tBest, block.dist));
  spawnTracer(end, dir);
  if (remoteHit && tBest <= block.dist) {
    const d = dmg * computeStats().damage * (head ? 2 : 1);
    KDA.hits++;
    MP.sendHit(remoteHit.id, d, head);
    spawnImpact(end, dir.clone().negate());
    Sfx.hit(head);
    if (head) toast('命中头部');
    return true;
  }
  if (target && tBest <= block.dist) {
    const d = dmg * (head ? 2 : 1) * computeStats().damage;
    KDA.hits++;
    damageEnemy(target, d, head);
    spawnImpact(end, dir.clone().negate());
    return true;
  }
  if (block.dist < 160) spawnImpact(end, dir.clone().negate());
  return false;
}
/* 枪口火光在视图小场景里，需要换算成世界坐标上的同一条视线，弹道才不会偏 */
function muzzleWorld(out) {
  out = out || new THREE.Vector3();
  const dirv = camDir(new THREE.Vector3());
  if (!muzzle || !viewCamera) return camera.position.clone().addScaledVector(dirv, 1.1);
  muzzle.updateWorldMatrix(true, false);
  viewCamera.updateMatrixWorld(true);
  const sp = muzzle.getWorldPosition(new THREE.Vector3());
  const ndc = sp.project(viewCamera);
  const far = new THREE.Vector3(ndc.x, ndc.y, 0.5).unproject(camera);
  far.sub(camera.position).normalize();
  return out.copy(camera.position).addScaledVector(far, 1.1);
}
function spawnTracer(end, dir) {
  const t = tracers.find(x => x.life <= 0);
  const start = muzzleWorld(new THREE.Vector3());
  if (!t) return;
  const len = start.distanceTo(end);
  t.mesh.position.copy(start).add(end).multiplyScalar(0.5);
  t.mesh.lookAt(end);
  t.mesh.scale.set(1, 1, Math.max(0.2, len));
  t.mesh.material.opacity = 0.85;
  t.mesh.visible = true;
  t.life = 0.055;
}
function spawnImpact(pos, normal) {
  const im = impacts.find(x => x.life <= 0);
  if (!im) return;
  im.group.position.copy(pos);
  im.group.lookAt(pos.clone().add(normal));
  im.spark.scale.setScalar(1);
  im.ring.scale.setScalar(1);
  im.group.visible = true;
  im.life = 0.26;
}

/* ---------- 敌人受击 ---------- */
function damageEnemy(e, dmg, head) {
  if (!e.alive) return;
  e.hp -= dmg;
  flashEnemy(e);
  _v2.copy(e.pos).sub(player.pos).setY(0).normalize().multiplyScalar(head ? 0.18 : 0.1);
  e.knock.add(_v2);
  hitCount++;
  showHitMarker(head, e.hp <= 0);
  Sfx.hit(head);
  if (e.hp <= 0) {
    e.alive = false;
    e.dieT = 2.6;
    e.blob.visible = false;
    playAnim(e.mixer, 'die');
    killCount++; KDA.kills++;
    Sfx.kill();
    addKillFeed(WEAPONS[save.weapon].name, head);
    toast(head ? '爆头击倒' : '击倒一名敌人');
  }
}
function flashEnemy(e) {
  e.flashT = 0.12;
  e.mesh.traverse(o => {
    if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0xb01818);
  });
}
function restoreEnemy(e) {
  e.mesh.traverse(o => {
    if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0x000000);
  });
}
function hurtPlayer(dmg, from) {
  if (!player.alive) return;
  if (player.iframe > 0) { toast('闪现无敌'); return; }
  const reduce = computeStats().guardReduce + player.stabBuff + (player.guardT > 0 ? 0.5 : 0);
  const real = dmg * (1 - clamp(reduce, 0, 0.75));
  player.hp -= real;
  player.hitReact = 0.25;
  shake = Math.min(0.05, shake + 0.02);
  Sfx.hurt();
  showDamage(from);
  if (player.hp <= 0) { player.hp = 0; KDA.deaths++; onDeath(); }
}
function showDamage(from) {
  $('dmgOverlay').style.opacity = 1;
  setTimeout(() => { const el = $('dmgOverlay'); if (el) el.style.opacity = 0; }, 90);
  if (!from) return;
  const ang = Math.atan2(from.x - player.pos.x, from.z - player.pos.z);
  const dir = ang - player.yaw;
  const el = document.createElement('div');
  el.className = 'hitdir';
  el.style.transform = `rotate(${dir}rad)`;
  el.style.opacity = 1;
  $('hitDir').appendChild(el);
  setTimeout(() => { el.style.opacity = 0; }, 60);
  setTimeout(() => el.remove(), 700);
}

/* ---------- 开火 ---------- */
function currentSpread() {
  const w = WEAPONS[save.weapon];
  let sp = w.spread;
  const speed = player ? Math.hypot(player.velX || 0, player.velZ || 0) : 0;
  sp += speed * 0.0016;
  if (!player.onGround) sp += 0.03;
  if (ads) sp *= 0.28;
  return sp;
}
function tryAttack() {
  if (!player.alive || state !== 'playing') return;
  const w = WEAPONS[save.weapon];
  if (w.type === 'melee') {
    if (player.meleeCd > 0) return;
    player.meleeCd = w.cd;
    Sfx.shot('knife');
    viewKick = 1;
    flashT = 0;
    const t = nearestEnemy(w.range);
    if (t) {
      _v2.copy(t.pos).setY(1.1).sub(camera.position);
      damageEnemy(t, w.dmg * computeStats().damage, false);
      spawnImpact(_v2.add(camera.position), _v2.clone().normalize());
    }
    return;
  }
  if (player.reloading > 0) return;
  if (player.shootCd > 0) return;
  if (player.mag <= 0) { Sfx.empty(); startReload(); return; }
  player.shootCd = w.cd;
  player.mag--;
  shotCount++;
  $('ammoText').textContent = player.mag;

  const dir = camDir(_v1).clone();
  const sp = currentSpread();
  if (sp > 0) {
    dir.x += rand(-sp, sp); dir.y += rand(-sp, sp); dir.z += rand(-sp, sp) * 0.3;
    dir.normalize();
  }
  hitscan(dir, w.dmg, w.name);

  /* 反馈：火光、后坐、屏幕抖动、枪模回弹 */
  flashT = 0.06;
  muzzle.rotation.z = rand(0, 6.28);
  viewKick = 1;
  recoilPitch += w.recoil * (ads ? 0.75 : 1);
  recoilYaw += rand(-w.recoil * 0.35, w.recoil * 0.35);
  shake = Math.min(0.035, shake + (w.type === 'ranged' ? 0.008 : 0.004));
  Sfx.shot(save.weapon);
  if (player.mag <= 0) setTimeout(() => { if (player.mag <= 0) startReload(); }, 180);
}
function startReload() {
  const w = WEAPONS[save.weapon];
  if (w.type === 'melee' || player.reloading > 0 || player.mag >= w.mag) return;
  player.reloading = w.reload;
  player.reloadTotal = w.reload;
  Sfx.reload();
}
function tryInteract() {
  const best = nearestPickup(ARM_REACH);
  if (!best) return;
  if (best.type === 'hp') player.hp = Math.min(computeStats().hpMax, player.hp + 30);
  else player.energy = Math.min(computeStats().energyMax, player.energy + 35);
  scene.remove(best.mesh);
  pickups.splice(pickups.indexOf(best), 1);
  Sfx.pickup();
  toast(best.type === 'hp' ? '拾取生命 +30' : '拾取算力 +35');
}

/* ---------- 技能程序执行 ---------- */
function probeValueById(id) {
  const t = activeEnemy || nearestEnemy(99);
  switch (id) {
    case 'v_hp': return player.hp;
    case 'v_st': return player.stamina;
    case 'v_en': return player.energy;
    case 'v_dist': return t ? t.pos.distanceTo(player.pos) : 99;
    case 'v_lock': return activeEnemy ? 1 : 0;
    case 'v_ex': return t ? +t.pos.x.toFixed(2) : 0;
    case 'v_ez': return t ? +t.pos.z.toFixed(2) : 0;
    case 'v_eyaw': return t ? +((t.yaw || 0) * 180 / Math.PI).toFixed(1) : 0;
  }
  return 0;
}
function evalCond(br) {
  const v = probeValueById(br.varId), ref = Number(br.value ?? 40);
  switch (br.op) {
    case '<=': return v <= ref;
    case '>=': return v >= ref;
    case '==': return Math.abs(v - ref) < 1;
    case '>': return v > ref;
    case '<': return v < ref;
    case '!=': return Math.abs(v - ref) >= 1;
  }
  return true;
}
/* 调参：全局 40 点额度；先减后加，没减就加会自动扣体力上限 */
function applyStatAdjust(target, points) {
  const n = Math.round(Number(points) || 0);
  if (!n || !['hp', 'stamina', 'energy'].includes(target)) return;
  const left = 40 - tuning.used;
  if (left <= 0) { toast('调参额度已用完（40 点）'); return; }
  const use = Math.min(Math.abs(n), left);
  if (use <= 0) return;
  const up = n > 0;
  tuning.used += use;
  if (up) {
    let need = use;
    if (tuning.credit > 0) { const c = Math.min(tuning.credit, need); tuning.credit -= c; need -= c; }
    if (need > 0) {
      tuning.stamina = Math.max(-70, tuning.stamina - need);
      toast(`先加后减：体力上限 −${need}`);
    }
  } else {
    tuning.credit += use;
  }
  tuning[target] += up ? use : -use;
  const st = computeStats();
  if (target === 'hp') player.hp = clamp(player.hp + (up ? use : -use), 1, st.hpMax);
  if (target === 'stamina') player.stamina = clamp(player.stamina, 0, st.stMax);
  if (target === 'energy') player.energy = clamp(player.energy + (up ? use : -use), 0, st.energyMax);
  if (up) toast(`adjust(${target}, +${use})`);
}

function applyMod(blk) {
  const d = (blk.value || 0) / 100;
  switch (blk.target) {
    case 'hp':
      if (d > 0) { if (player.energy >= 8) { player.energy -= 8; player.hp = Math.min(computeStats().hpMax, player.hp + computeStats().hpMax * d); } }
      else player.hp = Math.max(1, player.hp + computeStats().hpMax * d);
      break;
    case 'st': player.stamina = clamp(player.stamina + 100 * d, 0, 100); break;
    case 'spd': player.spdMul = Math.max(0.5, 1 + d); player.spdT = 3; break;
    case 'stab': player.stabBuff = clamp(player.stabBuff + d, 0, 0.5); player.stabT = 3; break;
  }
}
function doAction(blk) {
  switch (blk.id) {
    case 'melee': case 'shoot': tryAttack(); break;
    case 'heal':
      if (player.energy >= 10) { player.energy -= 10; player.hp = Math.min(computeStats().hpMax, player.hp + (blk.value || 22)); }
      break;
    case 'dash': dashT = 0.35; break;
    case 'blink': teleportForward(blk.value || 8, true); break;
    case 'phase': teleportForward(blk.value || 4, false); break;
    case 'retreat': retreatT = 0.35; break;
    case 'guard': player.guardT = 1.5; break;
    case 'mod':
      if (['hp', 'stamina', 'energy'].includes(blk.target)) applyStatAdjust(blk.target, blk.value);
      else applyMod(blk);
      break;
    case 'hold': enemies.forEach(e => { if (e.alive) e.holdT = Math.max(e.holdT, blk.value || 2); }); break;
    case 'breakLoop': enemies.forEach(e => { e.holdT = 0; e.cd = 0; }); break;
    case 'smoke': castSmoke(); break;
    case 'flash': castFlash(); break;
    case 'grenade': castGrenade(); break;
    case 'walk': player.quietT = 5; toast('静步：5 秒无声移动'); break;
    case 'slide': slideT = 0.55; break;
    case 'drift': driftT = 0.45; break;
  }
}
const SKIP_IDS = ['inc', 'using', 'var', 'varref', 'r_hp', 'r_st', 'r_en', 'r_dist', 'r_lock', 'r_num', 'r_bool', 'cmp', 'arith', 'logic', 'note', 'wait', 'assign'];
function execList(list, ctx) {
  for (const blk of list) {
    if (ctx.breakAll) return;
    const def = BLOCK_MAP[blk.id];
    if (!def || SKIP_IDS.includes(blk.id)) continue;
    if (blk.id === 'main') { execList(blk.children, ctx); continue; }
    if (blk.id === 'if') {
      const brs = Array.isArray(blk.branches) ? blk.branches : [];
      let hit = false;
      for (const br of brs) {
        if (evalCond(br)) { execList(br.children, ctx); hit = true; break; }
      }
      if (!hit && Array.isArray(blk.elseChildren)) execList(blk.elseChildren, ctx);
      continue;
    }
    if (blk.id === 'for') {
      const cnt = Math.max(1, Math.min(12, blk.n | 0 || 3));
      for (let i = 0; i < cnt && !ctx.breakAll; i++) execList(blk.children || [], ctx);
      continue;
    }
    if (blk.id === 'switch') {
      const mx = computeStats().hpMax || 100;
      const pct = mx > 0 ? player.hp / mx * 100 : 100;
      const idx = pct > 66 ? 0 : (pct > 33 ? 1 : 2);
      const br = (blk.branches || [])[idx];
      if (br) execList(br.children || [], ctx);
      continue;
    }
    if (blk.id === 'while') { execList(blk.children, ctx); continue; }
    if (blk.id === 'break' || blk.id === 'return') { ctx.breakAll = true; return; }
    doAction(blk);
  }
}

/* 三个技能的运行状态：开关 / 长按 / 点击 */
const SKILL_CD_CLICK = 3.0;      /* 点击技能冷却 */
const SKILL_CD_OFF = 0.8;        /* 关闭 / 松开后的再启动冷却 */
const ENERGY_REGEN = 3.0;         /* 基础算力回复 / 秒（与消耗同时结算） */
function skillDrain(k) { return 2.0 + Math.max(1, programCost(k)) * 1.6; }  /* 每秒 */
function skillClickCost(k) { return 6 + Math.max(1, programCost(k)) * 3.0; } /* 单次 */
const skillOn = { s1: false, s2: false, s3: false };
const skillT = { s1: 0, s2: 0, s3: 0 };
const skillCd = { s1: 0, s2: 0, s3: 0 };
function skillReset() {
  SLOT_KEYS.forEach(k => { skillOn[k] = false; skillT[k] = 0; skillCd[k] = 0; });
  renderSlotBar();
}
function renderSlotBar() {
  const bar = $('slotBar');
  if (!bar) return;
  bar.innerHTML = '';
  bar.classList.remove('hidden');
  SLOT_KEYS.forEach((k, i) => {
    const slot = save.slots[k];
    const el = document.createElement('div');
    el.className = 'slot';
    el.dataset.s = k;
    el.innerHTML = `<div class="head"><span class="key">${escapeHtml(keyLabel(keyOf('skill' + (i + 1))))}</span><b>${slot.name || MODES[slot.mode].cn}</b></div>
      <div class="smeta"><em>${MODES[slot.mode].cn}</em><span>—</span></div>
      <div class="sbar"><i></i></div>
      <div class="cdBlur"></div>`;
    el.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      if (state !== 'playing') return;
      if (slot.mode === 'hold') skillPress(k);
    });
    el.addEventListener('pointerup', ev => {
      ev.preventDefault();
      if (state === 'playing' && slot.mode === 'hold') skillRelease(k);
    });
    el.addEventListener('pointercancel', () => { if (slot.mode === 'hold') skillRelease(k); });
    bar.appendChild(el);
  });
}
function flashSlot(k) {
  const el = document.querySelector(`.slot[data-s="${k}"]`);
  if (!el) return;
  el.classList.add('fire');
  setTimeout(() => el.classList.remove('fire'), 180);
}
function runSkillOnce(k) {
  if (!player || !player.alive) return;
  flashSlot(k);
  execList(save.slots[k].blocks, {});
}
function skillPress(k) {
  if (!player || !player.alive || state !== 'playing') return;
  const slot = save.slots[k];
  const mode = slot.mode || 'toggle';
  const cost = programCost(k);
  if (cost <= 0) { toast(`技能 ${k.slice(1)} 还没写代码 · Tab → 配装 从零搭一段`); Sfx.tone(300, 0.08, 'square', 0.04); return; }
  if (mode === 'click') {
    if (skillCd[k] > 0) { toast(`技能 ${k.slice(1)} 冷却 ${skillCd[k].toFixed(1)} 秒`); return; }
    const need = skillClickCost(k);
    if (player.energy < need) { toast(`算力不足：这次要 ${need}，只剩 ${Math.floor(player.energy)}`); return; }
    player.energy -= need;
    skillCd[k] = SKILL_CD_CLICK;
    runSkillOnce(k);
    return;
  }
  if (mode === 'hold') {
    if (!skillOn[k]) {
      if (player.energy < 4) { toast('算力不足'); return; }
      skillOn[k] = true; skillT[k] = 0; runSkillOnce(k);
    }
    return;
  }
  if (skillCd[k] > 0) { toast(`技能 ${k.slice(1)} 冷却 ${skillCd[k].toFixed(1)} 秒`); return; }
  if (!skillOn[k] && player.energy < 4) { toast('算力不足，先等算力回复'); return; }
  skillOn[k] = !skillOn[k];
  if (skillOn[k]) { skillT[k] = 0; runSkillOnce(k); }
  else skillCd[k] = SKILL_CD_OFF;
}
function skillRelease(k) {
  if (save.slots[k].mode === 'hold' && skillOn[k]) { skillOn[k] = false; skillCd[k] = SKILL_CD_OFF; }
}
function updateSkills(dt) {
  if (!player || !player.alive) return;
  let drain = 0;
  SLOT_KEYS.forEach(k => {
    skillCd[k] = Math.max(0, skillCd[k] - dt);
    if (!skillOn[k]) return;
    const cost = programCost(k);
    if (cost <= 0) { skillOn[k] = false; return; }
    drain += skillDrain(k);
    skillT[k] -= dt;
    if (skillT[k] <= 0) { skillT[k] = 1.0; runSkillOnce(k); }
  });
  const max = computeStats().energyMax;
  /* 回复与消耗同时结算：待机净回复，开技能只是变成净流出 */
  const regen = ENERGY_REGEN * (1 + 0.15 * Math.max(0, save.alloc.energy));
  player.energy = clamp(player.energy + (regen - drain) * dt, 0, max);
  if (player.energy <= 0.01 && drain > 0) {
    let any = false;
    SLOT_KEYS.forEach(k => { if (skillOn[k]) { skillOn[k] = false; skillCd[k] = SKILL_CD_OFF; any = true; } });
    if (any) { toast('算力耗尽，技能自动关闭'); Sfx.tone(220, 0.25, 'sawtooth', 0.05, 120); }
  }
}

/* ================= 输入 ================= */
let pointerLocked = false, mouseLookMode = 'lock';
let lockTimer = null, lastLockTry = -1e9, lockFailUntil = 0, lockErrName = '';
let needLockClick = false;          /* 首击只锁定，不射击 */
let dragPrev = null;                /* 拖动兜底的上一次坐标 */
let cursor = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
let touchLook = null;

function isTouchDevice() {
  /* 真触屏：以"粗指针且没有精细指针"为准，避免带触摸屏的笔记本被误判 */
  try {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const fine = window.matchMedia('(any-pointer: fine)').matches;
    if (coarse && !fine) return true;
  } catch (e) {}
  return ('ontouchstart' in window) && !('onmousemove' in window);
}
let _noticeOnce = {};
function notice(msg, key) {
  key = key || msg;
  if (_noticeOnce[key]) return;
  _noticeOnce[key] = true;
  toast(msg);
}
function enterPointerMode() {
  document.body.classList.add('playing');
  if (!isTouchDevice()) { mouseLookMode = 'drag'; needLockClick = true; dragPrev = null; _noticeOnce = {}; }
}
function refreshLockHint() {}
/* 先请求普通指针锁定；raw 输入不再作为首步，避免被浏览器直接拒绝 */
function lockPointer() {
  const el = renderer && renderer.domElement;
  if (!el) return;
  if (isTouchDevice()) return;
  const now = performance.now();
  if (now < lockFailUntil) { needLockClick = false; useDragFallback('冷却中，按住左键拖动转视角'); return; }
  if (now - lastLockTry < 400) return;
  lastLockTry = now;
  if (!el.requestPointerLock) { useDragFallback('这个浏览器不支持鼠标锁定'); return; }
  try {
    const p = el.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(err => onLockFail(err));
  } catch (err) { onLockFail(err); }
  clearTimeout(lockTimer);
  lockTimer = setTimeout(() => {
    if (!pointerLocked && state === 'playing' && !isTouchDevice()) useDragFallback('鼠标锁定失败');
  }, 900);
}
function onLockFail(err) {
  lockErrName = (err && err.name) || 'Error';
  console.warn('[pointerlock]', lockErrName, (err && err.message) || '');
  lockFailUntil = performance.now() + 1200;   /* 1.2s 冷却，避开浏览器的退出锁定冷却期 */
  clearTimeout(lockTimer);
  if (state === 'playing') useDragFallback('鼠标锁定失败（' + lockErrName + '）');
}
function useDragFallback(reason) {
  if (mouseLookMode === 'drag') return;
  mouseLookMode = 'drag';
  document.body.classList.add('playing');
  if (reason) notice(reason + '：按住左键拖动转视角，点画面可再试锁定', 'lockfail');
}
function applyLook(dx, dy, sens) {
  if (!player) return;
  player.yaw -= dx * sens;
  player.pitch = clamp(player.pitch - dy * sens, -1.45, 1.45);
}
/* 旧的虚拟瞄准已废弃：拖动兜底由 mousemove 的坐标差值处理 */
function updateVirtualLook(dt) {}
function inGameUI(target) {
  return !!(target && target.closest && target.closest('button, input, select, textarea, .modal, #tabMenu, #buildScreen, #menuScreen, #ctxMenu, #slotBar'));
}


/* v1.28：Esc 依次关闭最上层的弹层（预设技能 / 属性权衡 / 玩法说明 / 右键菜单） */
function closeTopModal() {
  const ids = ['ctxMenu', 'presetModal', 'allocModal', 'keysModal', 'introModal'];
  for (const id of ids) {
    const el = $(id);
    if (!el) continue;
    const hidden = el.classList.contains('hidden') || getComputedStyle(el).display === 'none';
    if (hidden) continue;
    el.classList.add('hidden');
    if (id === 'presetModal') { const pl = $('presetList'); if (pl) pl.classList.remove('targeting'); }
    if (id === 'keysModal') endKeyCapture();
    return true;
  }
  return false;
}
window.addEventListener('keydown', e => {
  if (keyCapture) { onKeyCapture(e); return; }          /* v1.29 键位录制中：独占按键 */
  const wasDown = !!keys[e.code];
  keys[e.code] = true;
  /* 双击方向键（前进/后退/左移/右移） = 持续奔跑（松手取消），跟随自定义键位 */
  if (!wasDown && (e.code === keyOf('forward') || e.code === keyOf('left') || e.code === keyOf('back') || e.code === keyOf('right'))) {
    const now = performance.now();
    if (lastTap.dir === e.code && now - lastTap.t < 300) { sprintHold = 999; tapDir = e.code; }
    else { lastTap = { dir: e.code, t: now }; }
  }
  if (e.code === keyOf('jump')) e.preventDefault();
  if (e.code === 'Escape' && closeTopModal()) { e.preventDefault(); return; }
  if (state !== 'playing') return;
  if (e.code === keyOf('interact')) tryInteract();
  if (e.code === keyOf('reload')) startReload();
  if (e.code === keyOf('skill1')) skillPress('s1');
  if (e.code === keyOf('skill2')) skillPress('s2');
  if (e.code === keyOf('skill3')) skillPress('s3');
  if (e.code === 'Tab') { e.preventDefault(); pauseGame(); }
});
window.addEventListener('keyup', e => {
  keys[e.code] = false;
  if (state !== 'playing') return;
  if (e.code === keyOf('skill1')) skillRelease('s1');
  if (e.code === keyOf('skill2')) skillRelease('s2');
  if (e.code === keyOf('skill3')) skillRelease('s3');
});
/* v1.29：窗口失焦时清空按键状态，避免切出后角色一直往前走 */
window.addEventListener('blur', () => { clearHeldKeys(); });
window.addEventListener('mousedown', e => {
  if (state !== 'playing' || inGameUI(e.target)) return;
  cursor.x = e.clientX; cursor.y = e.clientY;
  if (e.button === 0) {
    if (!pointerLocked && !isTouchDevice()) {
      if (needLockClick || mouseLookMode !== 'drag') {
        /* 只负责锁定，不射击；成功后下一次按压才开火 */
        needLockClick = false;
        dragPrev = { x: e.clientX, y: e.clientY };
        lockPointer();
        return;
      }
      dragPrev = { x: e.clientX, y: e.clientY };
    }
    mouseHeld = true; tryAttack();
  }
  if (e.button === 2) { ads = true; e.preventDefault(); }
});
window.addEventListener('mouseup', e => {
  if (e.button === 0) { mouseHeld = false; dragPrev = null; }
  if (e.button === 2) ads = false;
});
window.addEventListener('contextmenu', e => { if (state === 'playing') e.preventDefault(); });
window.addEventListener('wheel', e => {
  if (state !== 'playing') return;
  const list = Object.keys(WEAPONS);
  const i = list.indexOf(save.weapon);
  const n = e.deltaY > 0 ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
  save.weapon = list[n]; persist(); equipWeapon(); renderPresets();
  toast(`切换武器：${WEAPONS[save.weapon].name}`);
}, { passive: true });
document.addEventListener('pointerlockchange', () => {
  pointerLocked = !!renderer && document.pointerLockElement === renderer.domElement;
  if (pointerLocked) {
    mouseLookMode = 'lock';
    clearTimeout(lockTimer);
    lockFailUntil = 0;
    needLockClick = false;
  } else if (state === 'playing' && !isTouchDevice()) {
    /* 失锁（Esc / Alt+Tab）：立刻切到拖动兜底，下一次点击先重新锁定 */
    mouseLookMode = 'drag';
    dragPrev = null;
    needLockClick = true;
  }
});
document.addEventListener('pointerlockerror', () => {
  onLockFail({ name: lockErrName || 'PointerLockError', message: 'browser refused' });
});
document.addEventListener('DOMContentLoaded', () => {
  const hint = $('lockHint');
  if (hint) hint.addEventListener('click', e => { e.stopPropagation(); lastLockTry = 0; lockPointer(); });
});
window.addEventListener('mousemove', e => {
  cursor.x = e.clientX; cursor.y = e.clientY;
  if (state !== 'playing' || !player) return;
  if (pointerLocked) { applyLook(e.movementX, e.movementY, 0.0021 * save.sensitivity); return; }
  /* 兜底：未锁定时按住左键拖动，用坐标差值（此时 movementX/Y 多为 0） */
  if (mouseLookMode === 'drag' && (e.buttons & 1)) {
    if (!dragPrev) { dragPrev = { x: e.clientX, y: e.clientY }; return; }
    applyLook(e.clientX - dragPrev.x, e.clientY - dragPrev.y, 0.0026 * save.sensitivity);
    dragPrev = { x: e.clientX, y: e.clientY };
  }
});
/* 触屏：画布区域拖动转视角 */
function bindTouchLook() {
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => {
    if (state !== 'playing' || e.pointerType !== 'touch') return;
    touchLook = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', e => {
    if (!touchLook || e.pointerId !== touchLook.id || state !== 'playing') return;
    const dx = e.clientX - touchLook.x, dy = e.clientY - touchLook.y;
    touchLook.x = e.clientX; touchLook.y = e.clientY;
    applyLook(dx, dy, 0.0034 * save.sensitivity);
  }, { passive: true });
  const drop = e => { if (touchLook && e.pointerId === touchLook.id) touchLook = null; };
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
}

/* ================= 帧更新 ================= */
/* 碰撞体空间网格：墙角不会一格一格地反复推挤 */
let colGrid = null;
const COL_CELL = 2.0;
function buildColGrid() {
  colGrid = new Map();
  colliders.forEach(c => {
    const x0 = Math.floor(c.minX / COL_CELL), x1 = Math.floor(c.maxX / COL_CELL);
    const z0 = Math.floor(c.minZ / COL_CELL), z1 = Math.floor(c.maxZ / COL_CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = ix + ',' + iz;
      let a = colGrid.get(k);
      if (!a) { a = []; colGrid.set(k, a); }
      a.push(c);
    }
  });
}
function nearColliders(x, z, r) {
  if (!colGrid) return colliders;
  const out = [];
  const x0 = Math.floor((x - r) / COL_CELL), x1 = Math.floor((x + r) / COL_CELL);
  const z0 = Math.floor((z - r) / COL_CELL), z1 = Math.floor((z + r) / COL_CELL);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const a = colGrid.get(ix + ',' + iz);
    if (!a) continue;
    for (let i = 0; i < a.length; i++) if (out.indexOf(a[i]) < 0) out.push(a[i]);
  }
  return out;
}
function sweep(pos, radius, axis, delta) {
  if (!delta) return;
  const start = axis === 'x' ? pos.x : pos.z;
  pos[axis] = start + delta;
  if (!blockedCircle(pos.x, pos.z, pos.y, radius)) return;
  /* 3V3 窄楼梯 / 门洞：贴身半径再试一次，避免两侧墙面把身体夹住（v1.25 逻辑保持） */
  if (mapKind === 'yard' && YARD.ready && !blockedCircle(pos.x, pos.z, pos.y, radius * 0.45)) return;
  let lo = 0, hi = delta;
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) * 0.5;
    pos[axis] = start + mid;
    if (blockedCircle(pos.x, pos.z, pos.y, radius)) hi = mid; else lo = mid;
  }
  pos[axis] = start + lo;
}
/* 已经嵌进模型时，朝最近的空位推出来（防止卡进箱体/墙角） */
function unstuck(pos, radius) {
  if (!blockedCircle(pos.x, pos.z, pos.y, radius)) return;
  if (mapKind === 'yard' && YARD.ready && !blockedCircle(pos.x, pos.z, pos.y, radius * 0.45)) return;
  /* 5V5：优先沿精确法线推出（一步到位，不靠离散跳点） */
  if (!(mapKind === 'yard' && YARD.ready)) {
    circleResolve(pos.x, pos.z, pos.y, radius, _mcRes);
    if (!blockedCircle(_mcRes.x, _mcRes.z, pos.y, radius)) { pos.x = _mcRes.x; pos.z = _mcRes.z; return; }
  }
  for (let d = 0.08; d <= 1.4; d += 0.08) {
    for (let i = 0; i < _ring.length; i++) {
      const nx = pos.x + _ring[i][0] * d, nz = pos.z + _ring[i][1] * d;
      if (!blockedCircle(nx, nz, pos.y, radius)) { pos.x = nx; pos.z = nz; return; }
    }
  }
}
/* v1.29 · 5V5 精确圆形推出：把圆从所有相交的 AABB 沿最近点法线推出，
   天然保留切向位移 → 贴墙/贴箱/墙角滑动顺滑，不会一格一格卡壳。 */
const _mcRes = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
function circleResolve(x, z, feet, r, out) {
  let hit = false, nx = 0, nz = 0;
  const r2 = r * r - 1e-7;
  for (let iter = 0; iter < 5; iter++) {
    let moved = false;
    gatherSolid(x, z, r, _colOut);
    for (let i = 0; i < _colOut.length; i++) {
      const c = _colOut[i];
      if (!solidBlocks(c, feet)) continue;
      const cx = x < c.minX ? c.minX : x > c.maxX ? c.maxX : x;
      const cz = z < c.minZ ? c.minZ : z > c.maxZ ? c.maxZ : z;
      let dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r2) continue;
      hit = true; moved = true;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2), pen = r - d;
        dx /= d; dz /= d;
        x += dx * pen; z += dz * pen; nx = dx; nz = dz;
      } else {
        /* 圆心落在矩形内部（极端穿透）：沿最近的面推出 */
        const lx = x - c.minX, rx = c.maxX - x, lz = z - c.minZ, rz = c.maxZ - z;
        const m = Math.min(lx, rx, lz, rz);
        if (m === lx) { x = c.minX - r; nx = -1; nz = 0; }
        else if (m === rx) { x = c.maxX + r; nx = 1; nz = 0; }
        else if (m === lz) { z = c.minZ - r; nx = 0; nz = -1; }
        else { z = c.maxZ + r; nx = 0; nz = 1; }
      }
    }
    if (!moved) break;
  }
  out.x = x; out.z = z; out.hit = hit; out.nx = nx; out.nz = nz;
  return out;
}
function moveTown(pos, dx, dz, radius) {
  let x = pos.x, z = pos.z;
  /* 起点若已轻微嵌入，先推回表面再走 */
  circleResolve(x, z, pos.y, radius, _mcRes);
  x = _mcRes.x; z = _mcRes.z;
  /* 子步 ≤ 9cm：不穿薄墙，贴边时每个子步都沿法线滑开 */
  const steps = Math.min(8, Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.09)));
  const sx = dx / steps, sz = dz / steps;
  for (let i = 0; i < steps; i++) {
    const rx = x + sx, rz = z + sz;
    circleResolve(rx, rz, pos.y, radius, _mcRes);
    x = _mcRes.x; z = _mcRes.z;
  }
  pos.x = clamp(x, MAP.minX, MAP.maxX);
  pos.z = clamp(z, MAP.minZ, MAP.maxZ);
}
function moveAndCollide(pos, dx, dz, radius) {
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-5) return;
  if (mapKind === 'yard' && YARD.ready) {
    const steps = Math.min(5, Math.max(1, Math.ceil(dist / 0.16)));
    const sx = dx / steps, sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      sweep(pos, radius, 'x', sx);
      sweep(pos, radius, 'z', sz);
    }
    if (blockedCircle(pos.x, pos.z, pos.y, radius)) unstuck(pos, radius);
    pos.x = clamp(pos.x, MAP.minX, MAP.maxX);
    pos.z = clamp(pos.z, MAP.minZ, MAP.maxZ);
    return;
  }
  moveTown(pos, dx, dz, radius);
}
/* 兼容旧调用：只做推出，不推进 */
function collide(pos, radius) {
  unstuck(pos, radius);
  pos.x = clamp(pos.x, MAP.minX, MAP.maxX);
  pos.z = clamp(pos.z, MAP.minZ, MAP.maxZ);
}
/* ================= 战术道具：烟雾 / 闪光 / 手雷 ================= */
const TACTICAL = {
  smoke:   { left: 2, cd: 7,  t: 0 },
  flash:   { left: 2, cd: 9,  t: 0 },
  grenade: { left: 1, cd: 12, t: 0 }
};
let smokes = [], grenades = [], blasts = [], smokeTex = null;

function getSmokeTex() {
  if (smokeTex) return smokeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 3, 64, 64, 62);
  rg.addColorStop(0, 'rgba(238,244,250,.97)');
  rg.addColorStop(.5, 'rgba(210,220,230,.85)');
  rg.addColorStop(1, 'rgba(180,192,204,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
  smokeTex = new THREE.CanvasTexture(c);
  return smokeTex;
}
function forwardVec() {
  return new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
}
function spendTac(key) {
  const t = TACTICAL[key];
  if (t.t > 0) { toast(`道具冷却 ${t.t.toFixed(1)}s`); return false; }
  t.left = Infinity; t.t = t.cd;
  updateTacHUD();
  return true;
}
function clearTactical() {
  smokes.forEach(s => { if (s.group.parent) scene.remove(s.group); });
  grenades.forEach(g => { if (g.mesh.parent) scene.remove(g.mesh); });
  blasts.forEach(b => { if (b.mesh.parent) scene.remove(b.mesh); });
  smokes = []; grenades = []; blasts = [];
  Object.keys(TACTICAL).forEach(k => { TACTICAL[k].left = Infinity; TACTICAL[k].t = 0; });
  updateTacHUD();
}
function inSmoke(pos, r) {
  return smokes.some(s => s.life > 0 && pos.distanceTo(s.group.position) < r);
}
/* 朝准星方向瞬移；pierce=true 时可越过障碍找最远空位 */
const _rayUp = new THREE.Raycaster();
const _rayUpDir = new THREE.Vector3(0, 1, 0);
/* 头顶 1.75m 内是否有实体（判断"站在楼梯/高台内部"最可靠的一招） */
function solidAbove(x, z, feet) {
  if (!arenaRoot) return false;
  _rayUp.set(new THREE.Vector3(x, feet + 0.12, z), _rayUpDir);
  _rayUp.far = 1.75;
  return _rayUp.intersectObject(arenaRoot, true).length > 0;
}
function standClear(x, z, feet, r) {
  if (blockedCircle(x, z, feet, r)) return false;
  if (mapKind === 'yard' && YARD.ready && solidAbove(x, z, feet)) return false;
  return true;
}

function teleportForward(dist, pierce) {
  if (!player || !player.alive) return;
  const dir = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const r = 0.42;
  const feet = player.pos.y;
  let best = null, bestY = feet;
  const steps = Math.ceil(dist / 0.3);
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const offsets = [0, 0.5, -0.5, 0.9, -0.9];
  for (let i = steps; i >= 1 && !best; i--) {
    const base = player.pos.clone().addScaledVector(dir, dist * i / steps);
    for (const off of offsets) {
      const p = base.clone().addScaledVector(side, off);
      p.x = clamp(p.x, MAP.minX + r, MAP.maxX - r);
      p.z = clamp(p.z, MAP.minZ + r, MAP.maxZ - r);
      if (!walkableAt(p.x, p.z, r) || !walkableAt(p.x, p.z, r * 0.6)) continue;
      const fy = supportY(p.x, p.z, feet + STEP_UP);
      if (fy > feet + STEP_UP + 0.02) continue;
      if (fy < feet - 14) continue;
      /* 落点必须是"脚踩实地面、头顶空着"的空位：不钻进台阶、不埋进高台 */
      if (!standClear(p.x, p.z, fy, 0.38)) continue;
      best = p; bestY = fy; break;
    }
  }
  if (!best) { toast('前方没有落脚点'); return; }
  const fx = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.55, 24), new THREE.MeshBasicMaterial({ color: 0x7cd8ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  fx.rotation.x = -Math.PI / 2; fx.position.copy(player.pos).setY(0.06); scene.add(fx);
  blasts.push({ mesh: fx, t: 0, life: 0.45, kind: 'ring', from: player.pos.clone() });
  const from = player.pos.clone();
  player.pos.copy(best);
  player.pos.y = bestY;
  collide(player.pos, r);
  /* 落地后再验一次；被挤进模型就尝试微调，仍不行就退回原地 */
  if (!standClear(player.pos.x, player.pos.z, player.pos.y, 0.32)) {
    let fixed = false;
    for (const [ox, oz] of [[0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]]) {
      const nx = player.pos.x + ox, nz = player.pos.z + oz;
      if (!walkableAt(nx, nz, 0.3)) continue;
      const ny = supportY(nx, nz, player.pos.y + STEP_UP);
      if (ny > player.pos.y + STEP_UP + 0.02) continue;
      if (!standClear(nx, nz, ny, 0.3)) continue;
      player.pos.set(nx, ny, nz);
      fixed = true; break;
    }
    if (!fixed) { player.pos.copy(from); toast('落点被挡住'); return; }
  }
  player.mantle = null;
  player.iframe = Math.max(player.iframe || 0, pierce ? 0.35 : 0.5);
  Sfx.tone(720, 0.16, 'sine', 0.05, 1200);
}

function castSmoke() {
  if (!spendTac('smoke')) return;
  const dir = forwardVec();
  const base = player.pos.clone().addScaledVector(dir, 4.3);
  base.x = clamp(base.x, MAP.minX + 0.4, MAP.maxX - 0.4);
  base.z = clamp(base.z, MAP.minZ + 0.4, MAP.maxZ - 0.4);
  const group = new THREE.Group();
  group.position.copy(base);
  for (let i = 0; i < 42; i++) {
    const mat = new THREE.SpriteMaterial({ map: getSmokeTex(), color: 0xb6c3d0, transparent: true, opacity: 0, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    const a = Math.random() * Math.PI * 2, r = Math.random() * 2.5;
    const sc = 1.7 + Math.random() * 1.5;
    sp.position.set(Math.cos(a) * r, 0.45 + Math.random() * 2.3, Math.sin(a) * r);
    sp.scale.setScalar(sc);
    sp.userData = { ox: sp.position.x, oy: sp.position.y, oz: sp.position.z, ph: Math.random() * 6.28, sc };
    group.add(sp);
  }
  scene.add(group);
  smokes.push({ group, life: 9, t: 0 });
  Sfx.tone(150, 0.55, 'sine', 0.05, 80);
  toast('烟雾已投放');
}
function castFlash() {
  if (!spendTac('flash')) return;
  const dir = forwardVec();
  let n = 0;
  enemies.forEach(e => {
    if (!e.alive) return;
    const v = e.pos.clone().sub(player.pos);
    const d = v.length();
    if (d > 12 || d < 0.01) return;
    if (v.normalize().dot(dir) < 0.15) return;
    e.blindT = 2.6;
    flashEnemy(e); e.flashT = 2.6;
    n++;
  });
  const fl = $('flashOverlay');
  fl.style.transition = 'none'; fl.style.opacity = 0.9;
  requestAnimationFrame(() => { fl.style.transition = 'opacity 720ms ease-out'; fl.style.opacity = 0; });
  Sfx.tone(1400, 0.2, 'sine', 0.07, 420);
  toast(n ? `闪光命中 ${n} 名敌人` : '闪光已投出');
}
function castGrenade() {
  if (!spendTac('grenade')) return;
  const dir = forwardVec();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x33414d, emissive: 0x101a20, roughness: 0.6 })
  );
  mesh.position.copy(player.pos).add(new THREE.Vector3(0, 1.4, 0)).addScaledVector(dir, 0.6);
  scene.add(mesh);
  grenades.push({ mesh, v: dir.clone().multiplyScalar(12).add(new THREE.Vector3(0, 3.4, 0)), fuse: 0.95 });
  Sfx.tone(420, 0.08, 'square', 0.04, 260);
}
function explodeGrenade(pos) {
  enemies.forEach(e => {
    if (!e.alive) return;
    const d = e.pos.distanceTo(pos);
    if (d < 4.6) damageEnemy(e, Math.max(32, 96 - d * 14), false);
  });
  if (player.pos.distanceTo(pos) < 3.6) hurtPlayer(30, pos);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.9, 28),
    new THREE.MeshBasicMaterial({ color: 0xffb457, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(pos); ring.position.y = 0.12;
  scene.add(ring);
  blasts.push({ mesh: ring, life: 0.5 });
  shake = Math.min(0.07, shake + 0.05);
  Sfx.tone(90, 0.35, 'triangle', 0.09, 40);
}
function updateTactical(dt) {
  Object.keys(TACTICAL).forEach(k => {
    const t = TACTICAL[k];
    if (t.t > 0) { t.t = Math.max(0, t.t - dt); if (t.t === 0) updateTacHUD(); }
  });
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.life -= dt; s.t += dt;
    const fadeIn = clamp(s.t / 0.5, 0, 1);
    const fadeOut = clamp(s.life / 1.4, 0, 1);
    const op = 0.62 * fadeIn * fadeOut;
    s.group.children.forEach((sp, idx) => {
      sp.material.opacity = op;
      const u = sp.userData;
      const wob = Math.sin(s.t * 0.9 + u.ph) * 0.22;
      sp.position.set(u.ox + wob, u.oy + Math.sin(s.t * 0.7 + idx) * 0.12 + s.t * 0.05, u.oz + wob * 0.7);
      sp.scale.setScalar(u.sc * (0.85 + fadeIn * 0.45));
    });
    if (s.life <= 0) { scene.remove(s.group); s.group.children.forEach(c => c.material.dispose()); smokes.splice(i, 1); }
  }
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.fuse -= dt;
    g.v.y -= 22 * dt;
    g.mesh.position.addScaledVector(g.v, dt);
    g.mesh.position.y = Math.max(0.13, g.mesh.position.y);
    if (g.mesh.position.y <= 0.14) { g.v.x *= 0.82; g.v.z *= 0.82; }
    if (g.fuse <= 0) {
      explodeGrenade(g.mesh.position.clone());
      scene.remove(g.mesh);
      grenades.splice(i, 1);
    }
  }
  for (let i = blasts.length - 1; i >= 0; i--) {
    const b = blasts[i];
    b.life -= dt;
    const k = 1 - b.life / 0.5;
    b.mesh.scale.setScalar(1 + k * 6);
    b.mesh.material.opacity = Math.max(0, 0.9 * (1 - k));
    if (b.life <= 0) { scene.remove(b.mesh); blasts.splice(i, 1); }
  }
}
function updateTacHUD() {
  const el = $('tacText');
  if (!el) return;
  const fmt = t => (t.left > 1e6 ? '∞' : t.left) + (t.t > 0.05 ? `(${t.t.toFixed(0)}s)` : '');
  el.textContent = `烟${fmt(TACTICAL.smoke)} 闪${fmt(TACTICAL.flash)} 雷${fmt(TACTICAL.grenade)}`;
}

function updatePlayer(dt) {
  if (!player.alive) return;
  player.meleeCd = Math.max(0, player.meleeCd - dt);
  player.shootCd = Math.max(0, player.shootCd - dt);
  player.guardT = Math.max(0, player.guardT - dt);
  player.spdT = Math.max(0, player.spdT - dt);
  player.stabT = Math.max(0, player.stabT - dt);
  player.hitReact = Math.max(0, player.hitReact - dt);
  player.quietT = Math.max(0, player.quietT - dt);
  player.iframe = Math.max(0, (player.iframe || 0) - dt);
  player.slideLock = Math.max(0, (player.slideLock || 0) - dt);
  slideT = Math.max(0, slideT - dt);
  driftT = Math.max(0, driftT - dt);
  if (player.spdT <= 0) player.spdMul = 1;
  if (player.stabT <= 0) player.stabBuff = 0;

  /* 换弹 */
  if (player.reloading > 0) {
    player.reloading -= dt;
    if (player.reloading <= 0) {
      player.reloading = 0;
      player.mag = WEAPONS[save.weapon].mag;
      $('ammoText').textContent = player.mag;
    }
  }

  const st = computeStats();
  player.sneak = !!keys[keyOf('crouch')];
  /* 蹲姿平滑：动作、视角、枪模共用同一条 0~1 曲线 */
  const stanceTarget = (player.sneak || slideT > 0) ? 1 : 0;
  const stance0 = player.stance === undefined ? stanceTarget : player.stance;
  /* v1.29：指数平滑（1-e^(-k·dt)），60/120/144Hz 下蹲/滑铲过渡时长完全一致 */
  player.stance = clamp(stance0 + (stanceTarget - stance0) * (1 - Math.exp(-dt * 11)), 0, 1);
  const slideTarget = slideT > 0 ? 1 : 0;
  const slide0 = player.slidePose || 0;
  player.slidePose = clamp(slide0 + (slideTarget - slide0) * (1 - Math.exp(-dt * 14)), 0, 1);
  if (sprintHold > 0 && !keys[tapDir]) sprintHold = 0;          /* 松手即停 */
  player.running = (!!keys[keyOf('sprint')] || sprintHold > 0) && player.stamina > 2 && !ads
    && !(sprintHold > 0 && tapDir && !keys[tapDir]);

  const landMul = mapKind === 'yard' ? 1 : TOWN_SPEED_MUL;   /* v1.29：5V5 小镇移速放慢 */
  let base = 5.4 * st.speed;
  if (player.running) base = 8.6 * st.speed;
  if (player.sneak) base = player.running ? 4.6 : 3.0;
  base *= landMul;
  if (ads) base *= 0.55;
  base *= player.spdMul;
  if (player.quietT > 0) base *= 0.55;
  if (slideT > 0) base *= 0.7;

  const fwd = _v1.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = _v2.set(-fwd.z, 0, fwd.x);
  const move = _v3.set(0, 0, 0);
  if (keys[keyOf('forward')]) move.add(fwd);
  if (keys[keyOf('back')]) move.sub(fwd);
  if (keys[keyOf('right')]) move.add(right);
  if (keys[keyOf('left')]) move.sub(right);
  const moving = move.lengthSq() > 0;
  /* 滑铲：奔跑中按下蹲，消耗体力触发，不占技能位 */
  if (moving && player.running && player.sneak && slideT <= 0 && player.slideLock <= 0 && player.stamina > 12 && player.onGround) {
    slideT = 0.75; player.slideLock = 1.15; player.stamina = Math.max(0, player.stamina - 12);
    slideDist = 0; slideDX = fwd.x; slideDZ = fwd.z;
    toast('滑铲'); Sfx.tone(220, 0.18, 'sawtooth', 0.03, 90);
  }
  if (moving) move.normalize().multiplyScalar(base * dt);
  if (player.climb) move.set(0, 0, 0);            /* 攀爬中锁水平位移，避免抖动 */
  if (dashT > 0) { dashT -= dt; move.addScaledVector(fwd, 7 * landMul * dt); }
  if (retreatT > 0) { retreatT -= dt; move.addScaledVector(fwd, -6 * landMul * dt); }
  if (slideT > 0) {
    const step = 8.4 * landMul * dt;
    move.x += slideDX * step; move.z += slideDZ * step;
    slideDist += step;
    if (slideDist > 3.6) slideT = 0;          /* 滑铲最大长度约 3.6m */
  }
  if (slideAir > 0) {                          /* 跳断滑铲后保留前冲惯性 */
    slideAir -= dt;
    move.x += slideDX * 5.2 * landMul * dt; move.z += slideDZ * 5.2 * landMul * dt;
  }
  if (driftT > 0) move.addScaledVector(right, 8.6 * landMul * dt);

  const before = player.pos.clone();
  moveAndCollide(player.pos, move.x, move.z, mapKind === 'yard' ? 0.28 : 0.36);
  /* 台沿托举：走路撞到 0.45~1.28m 的台沿，自动翻上去（代替"必须跳一下"） */
  if (mapKind === 'yard' && YARD.ready && player.onGround && !player.mantle && (move.x || move.z)) {
    const ml0 = Math.hypot(move.x, move.z) || 1;
    const mdx = move.x / ml0, mdz = move.z / ml0;
    const h = mantleLedge(player.pos.x + mdx * 0.46, player.pos.z + mdz * 0.46, player.pos.y);
    if (h > 0) {
      player.mantle = { t: 0, dur: 0.26, y0: player.pos.y, y1: h, dx: mdx, dz: mdz };
      player.vy = 0;
      player.onGround = true;
      Sfx.tone(180, 0.09, 'triangle', 0.025, 240);
    }
  }
  if (player.mantle) {
    const m = player.mantle;
    m.t += dt;
    const k = Math.min(1, m.t / m.dur), e = k * k * (3 - 2 * k);
    player.pos.y = m.y0 + (m.y1 - m.y0) * e;
    player.vy = 0; player.onGround = true;
    moveAndCollide(player.pos, m.dx * 3.6 * dt, m.dz * 3.6 * dt, mapKind === 'yard' ? 0.28 : 0.36);
    if (k >= 1) player.mantle = null;
  }

  /* 楼梯助力：前方 0.55m 有 ≤1.2m 的抬升就顺势抬脚，避免踏步边缘顶住 */
  if (mapKind === 'yard' && YARD.ready && (move.x || move.z)) {
    const ml = Math.hypot(move.x, move.z) || 1;
    const ax = player.pos.x + move.x / ml * 0.55, az = player.pos.z + move.z / ml * 0.55;
    const ahead = yardTopAt(ax, az);
    if (ahead > player.pos.y + 0.04 && ahead <= player.pos.y + 1.2) {
      player.pos.y = Math.min(ahead, player.pos.y + 7 * dt);
      player.vy = 0; player.onGround = true;
    }
  }
  player.velX = (player.pos.x - before.x) / Math.max(dt, 0.001);
  player.velZ = (player.pos.z - before.z) / Math.max(dt, 0.001);

  if (keys[keyOf('jump')] && player.onGround && !player.climb) {
    const nearLad = ladderAt(player.pos.x, player.pos.z, player.pos.y);
    if (nearLad && player.pos.y < nearLad.y0 + nearLad.h - 0.3) {
      player.climb = nearLad; player.vy = 0; player.onGround = false;
      player.pos.y = Math.max(player.pos.y, nearLad.y0 + 0.02);
      toast('攀爬 · W 上 / S 下');
    } else {
      player.vy = 8.2; player.onGround = false;
      if (slideT > 0) { slideT = 0; slideAir = 0.42; }   /* 滑铲中起跳：中断并保留惯性 */
      Sfx.tone(320, 0.08, 'sine', 0.05, 520);
    }
  }
  /* ---- 爬梯：空格上梯，W/S 升降，到顶自动翻上屋顶 ---- */
  if (player.climb) {
    const L = player.climb, topY = L.y0 + L.h;
    const dir = keys[keyOf('forward')] ? 1 : (keys[keyOf('back')] ? -1 : 0);
    player.pos.y = clamp(player.pos.y + dir * 3.0 * dt, L.y0, topY);
    player.vy = 0; player.onGround = false;
    if (dir > 0 && player.pos.y >= topY - 0.02) {
      const f = L.face || [0, 0];
      player.pos.x = clamp(player.pos.x + f[0] * 0.80, MAP.minX, MAP.maxX);
      player.pos.z = clamp(player.pos.z + f[1] * 0.80, MAP.minZ, MAP.maxZ);
      player.pos.y = topY; player.climb = null; player.onGround = true;
    } else if (dir < 0 && player.pos.y <= L.y0 + 0.02) {
      player.climb = null; player.onGround = true;
    }
  } else {
    player.vy -= 24 * dt;
    player.pos.y += player.vy * dt;
  }
  const under = supportY(player.pos.x, player.pos.z, player.pos.y + STEP_UP);
  if (under > player.pos.y + STEP_UP + 0.02) {
    /* 脚下是够不着的高台：退回上一帧位置，避免被台阶"弹"起来 */
    player.pos.x = before.x; player.pos.z = before.z;
  }
  const stepGap = under - player.pos.y;
  const fallStep = Math.max(0.06, -player.vy * dt * 2.0);
  if (player.vy <= 0.02 && stepGap <= 0.04 && stepGap >= -fallStep) {
    /* 落地 / 平地：直接吸附 */
    if (!player.onGround && player.vy < -3) { Sfx.step(); viewKick = Math.max(viewKick, 0.3); }
    player.pos.y = under; player.vy = 0; player.onGround = true;
  } else if (stepGap > 0.04 && stepGap <= STEP_UP && player.vy <= 0.02) {
    /* 台阶 / 斜坡：按 12m/s 抬脚贴上去，不瞬移 */
    player.pos.y = Math.min(under, player.pos.y + 12 * dt);
    if (under - player.pos.y < 0.02) { player.pos.y = under; player.vy = 0; player.onGround = true; }
  } else if (stepGap < -0.04 && stepGap > -0.32 && player.onGround && player.vy <= 0.2) {
    /* 下台阶：贴住下一级，避免"掉落—落地"的顿挫 */
    player.pos.y = under; player.vy = 0; player.onGround = true;
  } else {
    player.onGround = false;
  }

  const moved = Math.hypot(player.velX, player.velZ);
  const movingNow = moved > 0.4;
  const sprinting = player.running && movingNow;
  let stRate;
  if (sprinting) stRate = player.sneak ? -24 : -20;   /* 冲刺 −10 / 蹲冲 −12 每 0.5s */
  else if (player.sneak) stRate = 20;                  /* 蹲下 +10 每 0.5s */
  else stRate = 14;                                    /* 走路 / 站立 +7 每 0.5s */
  player.stamina = clamp(player.stamina + stRate * dt, 0, st.stMax);

  /* 脚步音 */
  if (moved > 1.2 && player.onGround && player.quietT <= 0) {
    player.stepT -= dt * (player.running ? 1.9 : 1);
    if (player.stepT <= 0) { player.stepT = 0.5; Sfx.step(); }
  }

  /* 相机：基础姿态 + 后坐 + 抖动 */
  recoilPitch *= Math.exp(-dt * 9);
  recoilYaw *= Math.exp(-dt * 9);
  shake *= Math.exp(-dt * 7);
  /* 相机高度平滑：踩上台阶/箱体时不会"一顿"，视觉连续 */
  if (player.camY === undefined) player.camY = player.pos.y;
  player.camY += (player.pos.y - player.camY) * (1 - Math.exp(-dt * 16));
  camera.position.copy(player.pos);
  camera.position.y = player.camY;
  camera.position.add(_v4.set(0, EYE - 0.46 * player.stance, 0));
  if (shake > 0.0005) {
    camera.position.x += rand(-shake, shake);
    camera.position.y += rand(-shake, shake);
  }
  camera.rotation.set(
    clamp(player.pitch + recoilPitch + player.slidePose * 0.09, -1.5, 1.5),
    player.yaw + recoilYaw,
    (player.hitReact > 0 ? Math.sin(player.hitReact * 40) * 0.02 : 0) - player.slidePose * 0.085
  );

  /* 机瞄 FOV */
  const w = WEAPONS[save.weapon];
  if (mouseHeld && (save.weapon === 'rifle' || save.weapon === 'knife')) tryAttack();
  adsT = clamp(adsT + (ads ? dt * 9 : -dt * 9), 0, 1);
  /* 冲刺时视场轻微推拉（+3°），速度感更直接；开镜时自动回落到瞄具 FOV */
  const sprintFov = (player.running && moved > 4.2 && player.onGround) ? 3.0 : 0;
  const targetFov = lerp(78, w.adsFov, adsT) + player.slidePose * 5.5 + sprintFov * (1 - adsT);
  if (Math.abs(camera.fov - targetFov) > 0.01) {
    camera.fov = lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 14));
    camera.updateProjectionMatrix();
  }
  /* 视图层跟着机瞄轻微推近，准星视觉大小更接近真实瞄具 */
  if (viewCamera) {
    const vf = lerp(58, w.adsViewFov || 54, adsT);
    if (Math.abs(viewCamera.fov - vf) > 0.05) {
      viewCamera.fov = vf;
      viewCamera.updateProjectionMatrix();
    }
  }
  const scoped = save.weapon === 'sniper' && adsT > 0.7;
  if (weaponPivot) weaponPivot.visible = !scoped;
  $('scope').style.opacity = scoped ? 1 : 0;
  $('scope').style.display = scoped ? 'block' : 'none';
  $('crosshair').classList.toggle('ads', adsT > 0.55);
  $('crosshair').style.opacity = scoped ? 0 : '';

  /* 枪模：摆动 + 后坐 + 换弹下压 */
  const speedRatio = clamp(moved / 8.6, 0, 1);
  if (player.onGround) walkPhase += dt * (6 + speedRatio * 9);
  bobT += dt;
  const bobY = Math.sin(walkPhase) * 0.012 * (0.4 + speedRatio);
  const bobX = Math.cos(walkPhase * 0.5) * 0.014 * (0.3 + speedRatio);
  const breathe = Math.sin(bobT * 1.6) * 0.004;
  viewKick = Math.max(0, viewKick - dt * 9);
  const reloadT = player.reloading > 0 ? Math.sin((1 - player.reloading / player.reloadTotal) * Math.PI) : 0;

  const hipPos = w.viewPos, aimPos = w.adsPos || w.viewPos;
  const xScale = clamp(camera.aspect / 1.6, 0.42, 1);
  const px = lerp(hipPos[0] * xScale, aimPos[0], adsT) + bobX * (1 - adsT) * 0.6 * xScale;
  const py = lerp(hipPos[1], aimPos[1], adsT) + bobY * (1 - adsT) + breathe * (1 - adsT) - reloadT * 0.07
    - player.stance * 0.055 + player.slidePose * 0.02;
  const pz = lerp(hipPos[2], aimPos[2], adsT) + viewKick * 0.055;
  weaponPivot.position.set(px, py, pz);
  const vr = w.viewRot || [0, 0, 0], ar = w.adsRot || [0, 0, 0];
  weaponPivot.rotation.x = lerp(vr[0], ar[0], adsT) + viewKick * 0.10 + reloadT * 0.26
    + player.stance * 0.07 + player.slidePose * 0.16;
  weaponPivot.rotation.y = lerp(vr[1], ar[1], adsT) - bobX * 0.6 * (1 - adsT) - player.stance * 0.05;
  weaponPivot.rotation.z = lerp(vr[2], ar[2], adsT) - bobX * 1.2 * (1 - adsT) + reloadT * 0.12
    + player.stance * 0.10 + player.slidePose * 0.12;
  const adsScale = lerp(1, w.adsScale || 1, adsT);
  weaponPivot.scale.setScalar(adsScale);
  /* 枪模本体动作：开火后坐（枪身后推+枪口上跳）、换弹（下压+侧倾+退匣抖动） */
  const gunRoot = weaponMesh && weaponMesh.userData.gunRoot;
  if (gunRoot) {
    const bp = gunRoot.userData.basePos, br = gunRoot.userData.baseRot;
    const rp = player.reloading > 0 ? 1 - player.reloading / player.reloadTotal : 0;
    const dip = rp > 0 ? Math.sin(Math.min(1, rp) * Math.PI) : 0;
    const shove = rp > 0 ? Math.sin(rp * Math.PI * 6) * 0.006 * dip : 0;
    /* 换弹两段：退匣（0~0.5）与推匣（0.5~0.9）各一次抽动 */
    const magBeat = rp > 0 ? Math.max(0, Math.sin((rp - 0.12) * Math.PI * 4)) * 0.012 * dip : 0;
    gunRoot.position.set(bp.x, bp.y - dip * 0.052 + shove + magBeat, bp.z + viewKick * 0.085);
    gunRoot.rotation.set(br.x - viewKick * 0.16 + dip * 0.10, br.y + dip * 0.12, br.z + dip * 0.40);
  }
  /* 逐帧用投影把瞄具压回屏幕中心：换 FOV / 换宽高比都不会偏 */
  if (adsT > 0.02 && weaponMesh && weaponMesh.userData.sight) {
    viewScene.updateMatrixWorld(true);
    viewCamera.updateMatrixWorld(true);
    const sp = weaponMesh.localToWorld(weaponMesh.userData.sight.clone());
    const ndc = sp.clone().project(viewCamera);
    const halfH = Math.tan(viewCamera.fov * Math.PI / 360) * Math.max(0.05, -sp.z);
    const dxCam = -ndc.x * halfH * viewCamera.aspect;
    const dyCam = -ndc.y * halfH;
    weaponPivot.position.x += dxCam;
    weaponPivot.position.y += dyCam;
  }

  flashT = Math.max(0, flashT - dt);
  muzzle.visible = flashT > 0;
  muzzle.material.opacity = flashT > 0 ? 0.95 : 0;
  muzzleLight.intensity = flashT > 0 ? 3.2 : 0;

  /* 准星扩散 */
  const gap = 5 + currentSpread() * 420 + (player.running ? 4 : 0);
  $('crosshair').style.setProperty('--gap', gap.toFixed(1) + 'px');
}

const _probe = new THREE.Vector3();
function walkableProbe(x, z, dx, dz, len) {
  _probe.set(x + dx * len, 0, z + dz * len);
  const tx = _probe.x, tz = _probe.z;
  collide(_probe, 0.45);
  return Math.hypot(_probe.x - tx, _probe.z - tz) < 0.3;
}

function updateEnemies(dt) {
  enemies.forEach(e => {
    if (e.mixer) e.mixer.mixer.update(dt);
    if (!e.alive) {
      if (e.dieT > 0) {
        e.dieT -= dt;
        if (e.dieT < 0.8) {
          e.mesh.traverse(o => {
            if (o.isMesh && o.material) {
              o.material.transparent = true;
              o.material.opacity = clamp(e.dieT / 0.8, 0, 1);
            }
          });
        }
        if (e.dieT <= 0) { scene.remove(e.mesh); scene.remove(e.blob); }
      }
      return;
    }
    if (e.flashT > 0) { e.flashT -= dt; if (e.flashT <= 0) restoreEnemy(e); }

    if (e.knock.lengthSq() > 0.0001) {
      e.pos.add(e.knock);
      e.knock.multiplyScalar(Math.max(0, 1 - dt * 8));
    }

    if (holdAllT > 0 || graceT > 0) {
      playAnim(e.mixer, 'idle');
      return;
    }
    if (e.holdT > 0) {
      e.holdT -= dt;
      playAnim(e.mixer, 'idle');
      return;
    }
    e.cd = Math.max(0, e.cd - dt);
    if (e.blindT > 0) { e.blindT -= dt; playAnim(e.mixer, 'idle'); return; }
    if (player.quietT > 0 && e.pos.distanceTo(player.pos) > 7) { playAnim(e.mixer, 'idle'); return; }
    if (inSmoke(e.pos, 3.6)) { playAnim(e.mixer, 'idle'); return; }

    const dir = _v1.copy(player.pos).sub(e.pos).setY(0);
    const dist = dir.length();
    if (dist > 0.01) dir.normalize();

    /* 与其它敌人保持间距 */
    enemies.forEach(o => {
      if (o === e || !o.alive) return;
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.9 && d > 0.001) {
        e.pos.x += (dx / d) * (0.9 - d) * 0.5;
        e.pos.z += (dz / d) * (0.9 - d) * 0.5;
      }
    });

    /* 与玩家保持贴身距离，避免糊在镜头上 */
    if (dist < 1.55 && dist > 0.001) {
      const push = (1.55 - dist) * Math.min(1, dt * 9);
      e.pos.x -= dir.x * push; e.pos.z -= dir.z * push;
      collide(e.pos, 0.4);
    }

    e.strafeT -= dt;
    if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = rand(1.2, 2.6); }

    /* 卡墙检测：0.7 秒内几乎没挪动，就沿墙侧向绕行一段时间 */
    e.stuckT += dt;
    if (e.stuckT > 0.7) {
      const moved = Math.hypot(e.pos.x - e.lastPx, e.pos.z - e.lastPz);
      if (moved < 0.22 && dist > 2.2) {
        const base = Math.atan2(dir.x, dir.z);
        let bestA = base + e.strafe * 1.15;
        for (const off of [e.strafe * 1.15, -e.strafe * 1.15, e.strafe * 1.7, Math.PI]) {
          const a = base + off;
          const px = Math.sin(a), pz = Math.cos(a);
          if (walkableProbe(e.pos.x, e.pos.z, px, pz, 1.5)) { bestA = a; break; }
        }
        e.detour.x = Math.sin(bestA); e.detour.z = Math.cos(bestA);
        e.detourT = rand(0.75, 1.35);
      }
      e.lastPx = e.pos.x; e.lastPz = e.pos.z; e.stuckT = 0;
    }

    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0 && e.alive && dist < 2.2 && player.alive) {
        hurtPlayer(14, e.pos);
      }
    } else if (dist > 1.75) {
      const sp = 3.1 * (mapKind === 'yard' ? 1 : TOWN_SPEED_MUL);
      let mvx, mvz;
      if (e.detourT > 0) {
        e.detourT -= dt;
        mvx = e.detour.x; mvz = e.detour.z;
      } else {
        const strafeAmt = dist > 4 ? 0.55 : 0.25;
        mvx = dir.x + -dir.z * e.strafe * strafeAmt;
        mvz = dir.z + dir.x * e.strafe * strafeAmt;
      }
      const ml = Math.hypot(mvx, mvz) || 1;
      moveAndCollide(e.pos, (mvx / ml) * sp * dt, (mvz / ml) * sp * dt, 0.4);
      playAnim(e.mixer, dist > 6 ? 'run' : 'walk');
    } else {
      if (e.attackT > 0) {
        e.attackT -= dt;
      } else if (e.cd <= 0) {
        e.cd = 1.25;
        e.windup = 0.32;
        e.attackT = 0.62;
        playAnimForce(e.mixer, 'attack');
        Sfx.noise(0.1, 'bandpass', 900, 1, 0.12, 0.1);
      } else {
        playAnim(e.mixer, 'idle');
      }
    }
    const ey = supportY(e.pos.x, e.pos.z, e.pos.y + 0.7);
    if (Math.abs(ey - e.pos.y) < 1.1) e.pos.y = ey;
    e.mesh.position.copy(e.pos);
    e.mesh.lookAt(player.pos.x, e.pos.y, player.pos.z);
    e.blob.position.set(e.pos.x, e.pos.y + 0.02, e.pos.z);
  });
}
function playAnimForce(m, name) {
  if (!m || !m.actions[name]) return;
  m.actions[name].reset().fadeIn(0.08).play();
  m.cur = name;
}

function updateTracers(dt) {
  tracers.forEach(t => {
    if (t.life <= 0) return;
    t.life -= dt;
    if (t.life <= 0) { t.mesh.visible = false; return; }
    t.mesh.material.opacity = clamp(t.life / 0.055, 0, 1) * 0.85;
  });
  impacts.forEach(im => {
    if (im.life <= 0) return;
    im.life -= dt;
    if (im.life <= 0) { im.group.visible = false; return; }
    const k = 1 - im.life / 0.26;
    im.spark.scale.setScalar(1 - k * 0.6);
    im.ring.scale.setScalar(1 + k * 5);
    im.ring.material.opacity = (1 - k) * 0.9;
    im.spark.material.opacity = 1 - k;
  });
}
function updatePickups(dt) {
  pickups.forEach(p => {
    p.t += dt;
    p.core.rotation.y += dt * 1.6;
    p.core.rotation.x += dt * 0.9;
    p.mesh.position.y = 0.62 + Math.sin(p.t * 2.4) * 0.1;
  });
}

/* ---------- HUD ---------- */
function showHitMarker(head, kill) {
  const hm = $('hitmarker');
  hm.classList.remove('show', 'head', 'kill');
  void hm.offsetWidth;
  if (head) hm.classList.add('head');
  if (kill) hm.classList.add('kill');
  hm.classList.add('show');
}
function addKillFeed(weapon, head) {
  const kf = document.createElement('div');
  kf.className = 'kf' + (head ? ' hs' : '');
  kf.textContent = `你  [${weapon}${head ? ' · 爆头' : ''}]  敌人`;
  $('killfeed').appendChild(kf);
  setTimeout(() => kf.remove(), 3200);
}
function updateHUD() {
  if (!player) return;
  const st = computeStats();
  $('hpFill').style.width = clamp(player.hp / st.hpMax * 100, 0, 100) + '%';
  $('stFill').style.width = clamp(player.stamina / st.stMax * 100, 0, 100) + '%';
  $('enFill').style.width = clamp(player.energy / st.energyMax * 100, 0, 100) + '%';
  $('hpText').textContent = `${Math.ceil(player.hp)} / ${Math.ceil(st.hpMax)}`;
  $('stText').textContent = `${Math.ceil(player.stamina)} / ${Math.ceil(st.stMax)}`;
  $('enText').textContent = `${Math.ceil(player.energy)} / ${Math.ceil(st.energyMax)}`;
  const foeEl = $('foeText');
  if (foeEl) {
    const alive = Math.max(0, (foeTotal || enemies.length) - killCount);
    foeEl.textContent = save.mode === 'practice' ? '练习场' : `${alive} / ${foeTotal || enemies.length}`;
  }
  const gl = $('goalLabel'), gt = $('goalText');
  if (gl && gt && save.mode === 'online' && MP.room) {
    gl.textContent = '比分';
    gt.textContent = `蓝 ${MP.room.score.A || 0} : ${MP.room.score.B || 0} 红 · ${MP.room.scoreLimit} 分制 · 存活 ${MP.aliveCount()}`;
  } else if (gl && gt) {
    if (save.mode === 'practice') {
      const left = Math.max(0, Math.ceil((practiceEnd - performance.now()) / 1000));
      gl.textContent = '练习';
      gt.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    } else {
      gl.textContent = '无尽';
      gt.textContent = wavePending
        ? `第 ${wave + 1} 波 · ${Math.max(0, Math.ceil((nextWaveAt - performance.now()) / 1000))}s`
        : `第 ${wave} 波`;
    }
  }
  const wEl = $('weaponText'), aEl = $('ammoText');
  if (wEl) wEl.textContent = WEAPONS[save.weapon].name;
  if (aEl) aEl.textContent = WEAPONS[save.weapon].mag === Infinity ? '∞' : (player.reloading > 0 ? '…' : player.mag);
  $('crosshair').classList.toggle('lock', !!activeEnemy);
  $('lowHp').classList.toggle('on', player.hp / st.hpMax < 0.32);

  updateTacHUD();
  const near = nearestPickup(ARM_REACH);
  const hint = $('aimHint');
  if (near) {
    const ik = keyLabel(keyOf('interact'));
    hint.textContent = near.type === 'hp' ? `按 ${ik} 拾取生命 +30` : `按 ${ik} 拾取算力 +35`;
    hint.style.opacity = 1;
  } else hint.style.opacity = 0;

  const running = SLOT_KEYS.filter(k => skillOn[k]).length;
  const cooling = SLOT_KEYS.filter(k => skillCd[k] > 0).length;
  const burn = SLOT_KEYS.reduce((n, k) => n + (skillOn[k] ? skillDrain(k) : 0), 0);
  const regen = (ENERGY_REGEN * (1 + 0.15 * Math.max(0, save.alloc.energy))).toFixed(1);
  const ss = $('scriptState');
  if (ss) ss.textContent = running ? `${running} 个运行中` : `算力 +${regen}/秒`;
  const ret = $('adsReticle');
  if (ret) {
    ret.dataset.w = save.weapon;
    ret.classList.toggle('on', adsT > 0.6 && save.weapon !== 'sniper' && save.weapon !== 'knife');
    const lens = $('adsLens');
    if (lens) lens.style.opacity = (save.weapon === 'sniper' || save.weapon === 'knife') ? 0 : (adsT * 0.95).toFixed(2);

  }
  SLOT_KEYS.forEach(k => {
    const el = document.querySelector(`.slot[data-s="${k}"]`);
    if (!el) return;
    const on = !!skillOn[k], cd = skillCd[k];
    const empty = programCost(k) <= 0;
    const mode = save.slots[k].mode;
    el.classList.toggle('run', on && !empty);
    el.classList.toggle('cool', cd > 0.05);
    el.classList.toggle('dry', empty || (!on && cd <= 0.05 && player.energy < (mode === 'click' ? skillClickCost(k) : 3)));
    const em = el.querySelector('.smeta em');
    if (em) em.textContent = empty ? '未装配' : (on ? '已开启' : MODES[mode].cn);
    const sp = el.querySelector('.smeta span');
    if (sp) sp.textContent = empty ? 'Tab 配装'
      : (mode === 'click' ? `−${skillClickCost(k).toFixed(0)}/次` : `−${skillDrain(k).toFixed(1)}/秒`);
    const bar = el.querySelector('.sbar i');
    const cdTotal = mode === 'click' ? SKILL_CD_CLICK : SKILL_CD_OFF;
    if (bar) bar.style.width = cd > 0.05 ? clamp(100 - cd / (cdTotal + 0.001) * 100, 0, 100).toFixed(0) + '%' : (on ? '100%' : '0%');
    const cdb = el.querySelector('.cdBlur');
    if (cdb) cdb.textContent = cd > 0.05 ? `${cd.toFixed(1)}s` : '';
  });
  const kt = $('kText'), dt = $('dText'), at = $('accText'), wt = $('waveText'), wl = $('waveLabel');
  if (kt) kt.textContent = KDA.kills;
  if (dt) dt.textContent = KDA.deaths;
  if (at) at.textContent = KDA.shots ? `${Math.round(KDA.hits / KDA.shots * 100)}%` : '—';
  if (wt) wt.textContent = save.mode === 'practice' ? '练习' : (save.mode === 'online' ? '联机' : wave);
  if (wl) wl.textContent = save.mode === 'practice' ? '模式' : (save.mode === 'online' ? '房间' : '回合');
}

let toastTimer = null;
function toast(msg, kind) {
  const t = $('toast');
  t.textContent = msg;
  t.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.opacity = 0; }, 1500);
}

/* ================= 界面调度 ================= */
function purgeUI() {
  ['menuScreen', 'buildScreen', 'tabMenu', 'resultPanel', 'allocModal', 'introModal', 'presetModal', 'keysModal', 'lanScreen', 'roomScreen', 'mpDeath'].forEach(id => {
    const el = $(id); if (el) el.classList.add('hidden');
  });
  HUD_IDS.forEach(id => { const el = $(id); if (el) el.classList.add('hidden'); });
  if ($('adsReticle')) $('adsReticle').classList.remove('on');
  $('scope').style.opacity = 0; $('scope').style.display = 'none';
  $('toast').style.opacity = 0;
  $('killfeed').innerHTML = '';
  $('hitDir').innerHTML = '';
  document.querySelectorAll('.drag-ghost, .drop-line').forEach(el => el.remove());
  const trash = $('trashLayer');
  if (trash) { trash.classList.remove('show', 'armed'); trash.classList.add('hidden'); }
  document.querySelectorAll('.drop-inside').forEach(el => el.classList.remove('drop-inside'));
  closeCtx();
}
function showScreen(name) {
  if (name === 'menu') syncMenuPicks();
  purgeUI();
  state = name;
  if (name === 'menu') $('menuScreen').classList.remove('hidden');
  else if (name === 'build') {
    $('buildScreen').classList.remove('hidden');
    renderCanvas(); renderSlotTabs(); renderAlloc(); renderPresets(); renderCode(); renderRail(); renderLib();
  } else if (name === 'playing') {
    HUD_IDS.forEach(id => $(id).classList.remove('hidden'));
    $('scope').style.opacity = 0;
    renderSlotBar();
    document.body.classList.add('playing');
  } else if (name === 'paused') {
    $('tabMenu').classList.remove('hidden');
    renderSlotTabs(); renderCode();
  }
}

function syncMenuPicks() {
  document.querySelectorAll('#mapPick .m-map').forEach(c => c.classList.toggle('on', c.dataset.map === (save.map || 'town')));
  document.querySelectorAll('.m-mode').forEach(c => c.classList.toggle('on', c.dataset.mode === (save.mode || 'endless')));
  const box = $('loadoutPick');
  if (box) {
    box.innerHTML = '';
    save.presets.forEach((pr, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'm-loadout' + (i === save.preset ? ' on' : '');
      b.innerHTML = `<b>方案 ${i + 1}</b><span>${escapeHtml(pr.name || PRESET_NAMES[i])}</span>`;
      b.addEventListener('click', () => { selectPreset(i); syncMenuPicks(); });
      box.appendChild(b);
    });
  }
  const hint = $('startHint');
  if (hint) hint.textContent = `${save.mode === 'practice' ? '练习模式' : '无尽模式'} · ${MAP_META[save.map || 'town'].name}`;
}
function escapeHtml(t) { return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
async function startGame() {
  const online = save.mode === 'online';
  showScreen('playing');
  Sfx.init(); Sfx.resume();
  enterPointerMode();   /* 先隐藏光标 */
  try {
    if (!sceneReady) initScene();
    lockPointer();        /* 渲染器刚就绪，仍在点击手势内，立刻请求锁定 */
    const tip = $('mapLoading');
    if (tip) tip.classList.remove('hidden');
    await ensureMap();
    if (tip) tip.classList.add('hidden');
    clearField();
    resetPlayer();
    killCount = 0; shotCount = 0; hitCount = 0; startTime = performance.now();
    wave = 1; wavePending = false; nextWaveAt = 0;
    practiceEnd = save.mode === 'practice' ? performance.now() + PRACTICE_MS : 0;
    const idle = save.mode === 'practice' || online;
    const spawnTask = idle ? Promise.resolve() : spawnEnemies(wavePositions(waveSize()));
    await Promise.all([spawnTask, idle ? Promise.resolve() : spawnPickups(), equipWeapon(true)]);
    if (online) { MP.placeSelf(); KDA.kills = 0; KDA.deaths = 0; KDA.shots = 0; KDA.hits = 0; shotCount = 0; hitCount = 0; killCount = 0; }
    holdAllT = 0; dashT = 0; retreatT = 0; graceT = 2.6;
    skillReset();
    camera.fov = 78; camera.updateProjectionMatrix();
    lockPointer();
  } catch (e) {
    console.error(e);
    toast('场景初始化失败，返回菜单');
    showScreen('menu');
  }
}
function clearField() {
  tracers.forEach(t => { t.life = 0; t.mesh.visible = false; });
  impacts.forEach(i => { i.life = 0; i.group.visible = false; });
  pickups.forEach(p => scene.remove(p.mesh)); pickups = [];
  enemies.forEach(e => { if (e.mesh.parent) scene.remove(e.mesh); if (e.blob.parent) scene.remove(e.blob); });
  enemies = [];
  $('killfeed').innerHTML = '';
  clearTactical();
}
function pauseGame() {
  if (state !== 'playing') return;
  if (save.mode === 'online') {
    /* 联机中不冻结世界：只放开鼠标，点画面继续 */
    if (document.pointerLockElement) document.exitPointerLock();
    toast('对局进行中 · 点击画面继续');
    return;
  }
  showScreen('paused');
  document.body.classList.remove('playing');
  if (document.pointerLockElement) document.exitPointerLock();
}
function resumeGame() { showScreen('playing'); lockPointer(); }
function endRound(win) {
  player.alive = false;
  document.body.classList.remove('playing');
  if (document.pointerLockElement) document.exitPointerLock();
  const acc = shotCount ? Math.round(hitCount / shotCount * 100) : 0;
  const secs = Math.max(1, Math.round((performance.now() - startTime) / 1000));
  $('resultTitle').textContent = win ? '区域已肃清' : '行动失败';
  $('resultTitle').style.color = win ? '#0f9d63' : '#d64545';
  $('resultStats').textContent = `击倒 ${killCount} · 命中率 ${acc}% · 用时 ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('resultPanel').classList.remove('hidden');
}
function onDeath() {
  if (save.mode === 'online') { MP.localDie(MP.me() || {}); return; }
  endRound(false);
}
let wave = 1, wavePending = false;
function winCheck() {
  if (!player.alive || !mapReady) return;
  if (save.mode === 'online') return;
  if (save.mode === 'practice') {
    if (practiceEnd && performance.now() >= practiceEnd) { endRound(true); return; }
    if (!practiceWarned && practiceEnd && practiceEnd - performance.now() < 30000) {
      practiceWarned = true; toast('练习时间还剩 30 秒');
    }
    return;
  }
  if (wavePending || !enemies.length) return;
  if (enemies.some(e => e.alive)) return;
  /* 无尽模式：清场后 10 秒刷新下一波 */
  wavePending = true;
  const next = wave + 1;
  const size = waveSize();
  nextWaveAt = performance.now() + 10000;
  toast(`第 ${wave} 波肃清 · 10 秒后第 ${next} 波（${size} 个敌人）`);
  setTimeout(async () => {
    if (state !== 'playing' || !player || !player.alive) { wavePending = false; return; }
    try {
      clearEnemies();
      pickups.forEach(p => scene.remove(p.mesh)); pickups = [];
      await spawnEnemies(wavePositions(size));
      spawnPickups();
      wave = next; nextWaveAt = 0; graceT = 2.2;
      toast(`第 ${next} 波来袭 · ${size} 个敌人`);
    } catch (e) { console.warn('wave spawn failed', e); }
    wavePending = false;
  }, 10000);
}
function clearEnemies() {
  enemies.forEach(e => { if (e.mesh.parent) scene.remove(e.mesh); if (e.blob.parent) scene.remove(e.blob); });
  enemies = [];
}

/* ================= 主循环 ================= */
let _frameAvg = 16, _quality = 0;
function autoQuality(dtms) {
  _frameAvg = _frameAvg * 0.9 + dtms * 0.1;
  if (_quality === 0 && _frameAvg > 26) {
    _quality = 1;
    renderer.setPixelRatio(Math.min(1, window.devicePixelRatio || 1));
    if (renderer.shadowMap.enabled) {
      scene.traverse(o => {
        if (!o.isDirectionalLight || !o.castShadow) return;
        if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
        o.shadow.mapSize.set(512, 512);
      });
    }
  } else if (_quality === 1 && _frameAvg > 34) {
    _quality = 2;
    renderer.shadowMap.enabled = false;
    scene.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m) m.needsUpdate = true; });
    });
  }
}
function loop() {
  requestAnimationFrame(loop);
  const _now = performance.now();
  const _mdt = menuLast ? Math.min(0.05, (_now - menuLast) / 1000) : 0.016;
  menuLast = _now;
  if (state === 'menu') { if (sceneReady) renderMenu(_mdt); return; }
  if (!sceneReady || state === 'build') return;
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state === 'playing') autoQuality(dt * 1000);
  if (state === 'playing' && player && mapReady) {
    activeEnemy = aimedEnemy();
    updatePlayer(dt);
    updateTactical(dt);
    updateEnemies(dt);
    updateTracers(dt);
    updatePickups(dt);
    holdAllT = Math.max(0, holdAllT - dt);
    graceT = Math.max(0, graceT - dt);
    updateSkills(dt);
    if (save.mode === 'online') MP.update(dt);
    hudAcc += dt;
    if (hudAcc >= 0.05) { hudAcc = 0; updateHUD(); }   /* HUD 20Hz，避免每帧写 DOM 拖慢输入响应 */
    winCheck();
    if (enemies.length && enemies.every(e => !e.alive && e.dieT <= 0)) { /* 清理完成 */ }
  }
  if (renderer) {
    renderer.render(scene, camera);
    if (viewScene && viewCamera && state === 'playing') {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(viewScene, viewCamera);
      renderer.autoClear = true;
    }
  }
}

/* ================= 事件接线 ================= */
function deepCopy(blk) {
  const c = JSON.parse(JSON.stringify(blk));
  const re = b => {
    b._uid = nid();
    (b.children || []).forEach(re);
    (b.elseChildren || []).forEach(re);
    (b.branches || []).forEach(br => (br.children || []).forEach(re));
  };
  re(c);
  return c;
}
function syncSens() {
  const v = save.sensitivity;
  const s = $('sensSlider'); if (s) s.value = v;
  const sv = $('sensVal'); if (sv) sv.textContent = v.toFixed(1);
  const mv = $('menuSensVal'); if (mv) mv.textContent = v.toFixed(1);
  const sb = $('btnSound'); if (sb) { sb.textContent = save.sound ? '音效：开' : '音效：关'; sb.classList.toggle('on', !!save.sound); }
}
function bindUI() {
  $('btnStart').addEventListener('click', startGame);
  const launchBtn = $('btnLaunch');
  if (launchBtn) launchBtn.addEventListener('click', () => { persist(); startGame(); });
  document.querySelectorAll('#mapPick .m-map').forEach(c => c.addEventListener('click', () => {
    save.map = c.dataset.map; persist();
    mapReady = false;
    syncMenuPicks();
  }));
  document.querySelectorAll('.m-mode').forEach(c => c.addEventListener('click', () => {
    save.mode = c.dataset.mode === 'practice' ? 'practice' : 'endless';
    persist(); syncMenuPicks();
  }));
  /* 联机入口由 MP.init 接线（v1.2.0） */
  $('btnBuild').addEventListener('click', () => showScreen('build'));
  $('btnInfo').addEventListener('click', () => $('introModal').classList.remove('hidden'));
  $('btnCloseInfo').addEventListener('click', () => $('introModal').classList.add('hidden'));
  /* v1.29 键位设置 */
  const btnKeys = $('btnKeys');
  if (btnKeys) btnKeys.addEventListener('click', openKeysModal);
  const btnKeysDone = $('btnKeysDone');
  if (btnKeysDone) btnKeysDone.addEventListener('click', closeKeysModal);
  const btnKeysReset = $('btnKeysReset');
  if (btnKeysReset) btnKeysReset.addEventListener('click', resetKeys);
  const keysModal = $('keysModal');
  if (keysModal) keysModal.addEventListener('click', e => { if (e.target === keysModal) closeKeysModal(); });
  $('backToMenu').addEventListener('click', () => { document.body.classList.remove('playing'); if (document.pointerLockElement) document.exitPointerLock(); showScreen('menu'); });
  $('modeSwitch').querySelectorAll('button').forEach(b => {
    b.addEventListener('click', () => setSkillMode(b.dataset.mode));
  });
  ['blockLib', 'catRail'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('wheel', ev => {
      ev.preventDefault();
      if (el.scrollWidth > el.clientWidth + 4 && el.clientWidth < el.scrollHeight) el.scrollLeft += ev.deltaY;
      else el.scrollTop += ev.deltaY;
    }, { passive: false });
  });
  $('btnPreset').addEventListener('click', () => { renderPresetList(); $('presetModal').classList.remove('hidden'); });
  $('btnClosePreset').addEventListener('click', () => { $('presetList').classList.remove('targeting'); $('presetModal').classList.add('hidden'); });
  $('presetModal').addEventListener('click', e => { if (e.target.id === 'presetModal') e.currentTarget.classList.add('hidden'); });
  $('btnAlloc').addEventListener('click', () => { renderAlloc(); $('allocModal').classList.remove('hidden'); });
  $('btnCloseAlloc').addEventListener('click', () => $('allocModal').classList.add('hidden'));
  const clearBtn = $('btnClear');
  if (clearBtn) clearBtn.addEventListener('click', () => {
    const m = ensureMain(save.slots[save.activeSlot]);
    if (m) m.children.length = 0;
    persist(); renderCanvas(); renderCode(); renderPresets();
  });
  $('btnApply').addEventListener('click', () => { persist(); toast('配装与底盘已保存'); });
  $('btnResume').addEventListener('click', resumeGame);
  $('btnRestart').addEventListener('click', startGame);
  $('btnQuit').addEventListener('click', () => { document.body.classList.remove('playing'); if (document.pointerLockElement) document.exitPointerLock(); showScreen('menu'); });
  $('btnReplay').addEventListener('click', startGame);
  $('btnExitResult').addEventListener('click', () => { document.body.classList.remove('playing'); showScreen('menu'); });

  /* 右键菜单：注释 / 复制 / 删除 */
  $('ctxSave').addEventListener('click', () => {
    if (!ctxTarget) { closeCtx(); return; }
    const val = $('ctxComment').value.trim();
    ctxTarget.comment = val;
    persist(); renderCanvas(); closeCtx();
    if (val) toast('注释已保存');
  });
  $('ctxCopy').addEventListener('click', () => {
    if (!ctxTarget) return;
    const slot = save.slots[save.activeSlot];
    const cp = deepCopy(ctxTarget);
    const list = findHostListByUid(slot.blocks, ctxTarget._uid) || slot.blocks;
    const idx = list.findIndex(b => b._uid === ctxTarget._uid);
    list.splice(idx + 1, 0, cp);
    persist(); renderCanvas(); renderCode(); closeCtx();
  });
  $('ctxDelete').addEventListener('click', () => {
    if (!ctxTarget) return;
    if (ctxTarget.id === 'main') { closeCtx(); toast('主循环不能删除'); return; }
    removeBlock(save.slots[save.activeSlot].blocks, ctxTarget._uid);
    persist(); renderCanvas(); renderCode(); closeCtx();
  });
  document.addEventListener('click', ev => { if (!$('ctxMenu').contains(ev.target)) closeCtx(); });
  document.addEventListener('contextmenu', ev => {
    if (!ev.target.closest('#ctxMenu') && !ev.target.closest('.brick, .lib-block, .c-head')) closeCtx();
  });

  $('sensSlider').addEventListener('input', () => { save.sensitivity = parseFloat($('sensSlider').value); persist(); syncSens(); });
  $('menuSens').addEventListener('click', () => { save.sensitivity = save.sensitivity >= 3 ? 0.3 : +(save.sensitivity + 0.3).toFixed(1); persist(); syncSens(); });
  $('btnSound').addEventListener('click', () => { save.sound = !save.sound; persist(); syncSens(); if (save.sound) { Sfx.init(); Sfx.resume(); } });

  document.addEventListener('keydown', e => {
    if (e.code === 'Escape') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
    }
  });
  window.addEventListener('resize', onResize);
  window.addEventListener('pointermove', e => {
    if (state !== 'menu') return;
    menuPointerX = (e.clientX / window.innerWidth) * 2 - 1;
    menuPointerY = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

}

/* ---------- 启动 ---------- */
makeScopeReticle();
if (!sceneReady) { try { initScene(); } catch (e) { console.warn('menu scene init failed', e); } }
renderRail();
renderLib();
renderSlotTabs();
renderPresets();
renderAlloc();
renderCode();
bindUI();
syncSens();
showScreen('menu');
loop();
