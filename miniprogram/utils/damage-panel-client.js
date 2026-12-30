/**
 * 原生伤害计算页共用的自身属性面板定义与读写辅助。
 *
 * - 字段顺序 / 单位 / 提示对齐 Web 端 playerFieldDefs(mode)（public/damage-ui-damage.js）。
 * - 默认值取自主项目引擎 PLAYER_DEFAULTS，保证默认面板与 Web / 引擎基准一致。
 * - 只处理纯数据，不依赖 wx / Page，可在 Node 中直接 require 验证。
 */
const engine = require('./damage-engine.js');

const MAX_PANEL_LEVEL = 200;
const MAX_IMAGE_DATA_URL = 8000000; // 与后端单张 data URL 上限（字符）对齐

const PVE_SPECIAL_FIELDS = [
  { key: 'monsterSpecialAttack', label: '怪物专攻', unit: '点', hint: 'PVE 生效：与目标怪物专防求差' },
  { key: 'monsterSuppression', label: '怪物压制', unit: '%', hint: 'PVE 生效：受阵营基础倍率并减去目标抵抗' },
];

const PVP_SPECIAL_FIELDS = [
  { key: 'pathSpecialAttack', label: '途径专攻', unit: '点', hint: 'PVP 生效：与目标途径专防求差' },
  { key: 'pathSuppression', label: '途径压制', unit: '%', hint: 'PVP 生效：对途径抵抗生效' },
];

const SECTION_ORDER = ['basic', 'offense', 'damage', 'crit'];

const SECTION_META = {
  basic: {
    key: 'basic',
    title: '基础与能量',
    note: '等级取 1–200 整数；攻击区间按当前「攻击取值」方式参与计算。',
  },
  offense: {
    key: 'offense',
    title: '破防与专攻',
    note: '百分比字段填 6.8 表示 6.8%；PVE 怪物专攻 / 压制与 PVP 途径专攻 / 压制分别生效。',
  },
  damage: {
    key: 'damage',
    title: '增伤乘区',
    note: '技能增强、增伤、加深、跨类与最终增强按引擎乘区实时结算。',
  },
  crit: {
    key: 'crit',
    title: '暴击与穿透',
    note: '暴击为点数；暴击伤害填 154 表示 154%。',
  },
};

function fieldDefs(mode) {
  const special = mode === 'pvp' ? PVP_SPECIAL_FIELDS : PVE_SPECIAL_FIELDS;
  const defs = [
    { key: 'level', label: '角色等级', unit: '级', step: 1, min: 1, max: MAX_PANEL_LEVEL, hint: '换算战斗等级（上限 200）', section: 'basic' },
    { key: 'attackMin', label: '攻击下限', unit: '点', step: 1, hint: '', section: 'basic' },
    { key: 'attackMax', label: '攻击上限', unit: '点', step: 1, hint: '攻击取值默认按区间中点', section: 'basic' },
    { key: 'starEnergy', label: '星空能量', unit: '点', step: 1, hint: '叠层之门等能量缩放技能使用', section: 'basic' },
    { key: 'breakArmor', label: '破甲', unit: '点', step: 1, hint: '与目标护甲求破甲差', section: 'offense' },
    { key: 'breakDefenseFlat', label: '破防固定值', unit: '点', step: 1, hint: '先减目标防御，再乘破防百分比', section: 'offense' },
    { key: 'breakDefensePercent', label: '破防百分比', unit: '%', step: 0.1, hint: '填 6.8 表示 6.8%', section: 'offense' },
    Object.assign({}, special[0], { step: 1, section: 'offense' }),
    Object.assign({}, special[1], { step: 0.1, section: 'offense' }),
    { key: 'skillBoost', label: '技能增强', unit: '点', step: 1, hint: '作用于技能基础伤害部分', section: 'damage' },
    { key: 'increaseDamage', label: '增伤', unit: '%', step: 0.1, hint: '与目标减伤同一乘区', section: 'damage' },
    { key: 'deepenDamage', label: '伤害加深', unit: '%', step: 0.1, hint: '独立于增伤的第二个百分比乘区', section: 'damage' },
    { key: 'crossDamage', label: '跨类增伤', unit: '%', step: 0.1, hint: '独立跨类乘区', section: 'damage' },
    { key: 'finalDamageIncrease', label: '最终伤害增强', unit: '点', step: 1, hint: '所有乘区之后每段固定加值', section: 'damage' },
    { key: 'attackCorrection', label: '攻击修正', unit: '×', step: 0.01, hint: '副本改写攻击修正时使用，默认 1', section: 'damage' },
    { key: 'crit', label: '暴击', unit: '点', step: 1, hint: '与目标抗暴击求差，换算实际暴击率', section: 'crit' },
    { key: 'critDamage', label: '暴击伤害', unit: '%', step: 0.1, hint: '面板 154% 填 154', section: 'crit' },
    { key: 'penetration', label: '穿刺', unit: '点', step: 1, hint: '与目标格挡求差，换算实际穿刺率', section: 'crit' },
  ];
  return defs.map((def) => Object.assign({ inputType: Number(def.step) < 1 ? 'digit' : 'number' }, def));
}

/** 当前模式下的 18 个可编辑字段（PVE / PVP 各 16 公共 + 2 专有）。 */
function panelSections(mode) {
  const defs = fieldDefs(mode);
  return SECTION_ORDER.map((key) => Object.assign({}, SECTION_META[key], {
    fields: defs
      .filter((def) => def.section === key)
      .map((def) => ({
        key: def.key,
        label: def.label,
        unit: def.unit,
        hint: def.hint || '',
        inputType: def.inputType,
      })),
  }));
}

function clampLevel(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_PANEL_LEVEL, Math.max(1, Math.round(n)));
}

/** 清洗单个字段：忽略空串 / null / 布尔 / 非数字；等级取整并限制 1–200。 */
function sanitizeValue(key, raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean' || typeof raw === 'object') return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  if (key === 'level') return clampLevel(value);
  return value;
}

/** 默认面板：与引擎 PLAYER_DEFAULTS 对齐（默认基准：PVE 13589.21 / 29001.3，PVP 4225.38 / 8657.9）。 */
function defaultPanel(mode) {
  const defaults = engine.PLAYER_DEFAULTS || {};
  const out = {};
  fieldDefs(mode).forEach((def) => {
    const fallback = def.key === 'attackCorrection' ? 1 : (def.key === 'level' ? 1 : 0);
    const value = sanitizeValue(def.key, defaults[def.key]);
    out[def.key] = value === null ? fallback : value;
  });
  return out;
}

/**
 * 合并面板：base 先铺底、source 只覆盖当前模式合法字段；缺省回退默认值。
 * 与 Web applyPlayerPanel 的容错一致：null / 空串 / 布尔 / 非数字一律忽略。
 */
function mergePanel(base, source, mode) {
  const resolvedMode = mode === 'pvp' ? 'pvp' : 'pve';
  const defaults = defaultPanel(resolvedMode);
  const fromBase = base && typeof base === 'object' && !Array.isArray(base) ? base : {};
  const fromSource = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
  const out = {};
  fieldDefs(resolvedMode).forEach((def) => {
    let value = defaults[def.key];
    const baseValue = sanitizeValue(def.key, fromBase[def.key]);
    if (baseValue !== null) value = baseValue;
    const sourceValue = sanitizeValue(def.key, fromSource[def.key]);
    if (sourceValue !== null) value = sourceValue;
    out[def.key] = value;
  });
  return out;
}

/** 只保留当前模式合法字段的完整面板副本。 */
function snapshotPanel(player, mode) {
  return mergePanel(null, player, mode);
}

/** 把引擎 / 接口的 player 对象转成当前模式的完整面板。 */
function panelFromPlayer(player, mode) {
  return mergePanel(null, player, mode);
}

/** 面板 → 输入框字符串（保留小数，如 6.8 / 0.01 / 1）。 */
function toInputValues(player, mode) {
  const panel = panelFromPlayer(player, mode);
  const values = {};
  Object.keys(panel).forEach((key) => {
    values[key] = String(panel[key]);
  });
  return values;
}

/** 输入框原始文本 → 参与计算的数值；空值按 0（等级按 1）。 */
function parseInputValue(key, raw) {
  if (raw === null || raw === undefined || raw === '') return key === 'level' ? 1 : 0;
  const value = Number(raw);
  if (!Number.isFinite(value)) return key === 'level' ? 1 : 0;
  if (key === 'level') return clampLevel(value);
  return value;
}

/** 汇总面板摘要（折叠时展示）。 */
function panelSummary(player, mode) {
  const panel = panelFromPlayer(player, mode);
  return '等级 ' + panel.level + ' · 攻击 ' + formatNumber(panel.attackMin, 0) + '–' + formatNumber(panel.attackMax, 0)
    + ' · 暴击 ' + formatNumber(panel.crit, 0) + ' · 暴伤 ' + formatNumber(panel.critDamage, 1) + '%';
}

const PANEL_KEYS = {};
fieldDefs('pve').concat(fieldDefs('pvp')).forEach((def) => {
  PANEL_KEYS[def.key] = true;
});

/** 统计若干面板对象里有效（可映射）的字段数，用于 OCR 提示 N 的回退口径。 */
function countValidFields() {
  const seen = {};
  Array.prototype.slice.call(arguments).forEach((source) => {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return;
    Object.keys(source).forEach((key) => {
      if (!PANEL_KEYS[key]) return;
      if (sanitizeValue(key, source[key]) !== null) seen[key] = true;
    });
  });
  return Object.keys(seen).length;
}

function formatNumber(value, digits) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const precision = digits === undefined ? 2 : digits;
  const fixed = n.toFixed(precision);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

/** 按扩展名推断 data URL 的 MIME；未知扩展名按 jpeg（与需求一致）。 */
function mimeForPath(path) {
  const clean = String(path || '').split('?')[0].split('#')[0];
  const index = clean.lastIndexOf('.');
  const ext = index >= 0 ? clean.slice(index + 1).toLowerCase() : '';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

/** 取文件名用于缩略图（去掉目录与查询串）。 */
function fileNameFromPath(path) {
  const clean = String(path || '').split('?')[0].split('#')[0];
  const index = clean.lastIndexOf('/');
  return index >= 0 ? clean.slice(index + 1) : clean;
}

module.exports = {
  MAX_PANEL_LEVEL,
  MAX_IMAGE_DATA_URL,
  FIELD_KEYS: Object.keys(PANEL_KEYS),
  fieldDefs,
  panelSections,
  sanitizeValue,
  defaultPanel,
  mergePanel,
  snapshotPanel,
  panelFromPlayer,
  toInputValues,
  parseInputValue,
  panelSummary,
  countValidFields,
  formatNumber,
  mimeForPath,
  fileNameFromPath,
};
