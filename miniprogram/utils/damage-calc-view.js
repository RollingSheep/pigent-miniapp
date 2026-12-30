/**
 * 原生伤害计算页的纯视图 / 状态辅助。
 *
 * 计算口径与 public/damage-ui-damage.js 保持一致，但不依赖 DOM / wx：
 * - 默认 UI、技能标志、天赋、封印物、目标归一化；
 * - 组装 createDamageState 并调用引擎；
 * - 结果摘要 / 结算拆解 / 连招构成 / 分段明细 / 配装建议 / 目标提示的展示模型。
 * 所有数字格式化与文案均在此完成，WXML 只负责原生渲染。
 */
const engine = require('./damage-engine.js');

const STORAGE_VERSION = 3;
const PVE_TARGET_IDS = ['hardEmperor', 'standardBoss', 'chaosFairyTale', 'redemptionTempleUpper', 'redemptionTempleLower', 'custom'];
const PVP_TARGET_IDS = ['standardPlayer', 's2MidPlayer', 's2HighPlayer', 'custom'];
const CLASS_OPTIONS = [
  { id: 'apprentice', label: '学徒' },
  { id: 'witch', label: '魔女' },
];
const ATTACK_MODE_OPTIONS = [
  { id: 'mid', label: '区间中点' },
  { id: 'min', label: '攻击下限' },
  { id: 'max', label: '攻击上限' },
];
const FLAG_DEFS = [
  { key: 'studyBuff', label: '研习 Buff', desc: '技能研习增益' },
  { key: 'footprintBuff', label: '足迹', desc: '足迹增益' },
  { key: 'starryInvite', label: '星空之邀', desc: '星空之邀增益' },
  { key: 'groupStarCage', label: '群星囚笼', desc: '群星囚笼增益' },
];
const SKILL_EXTRA_DEFS = [
  { key: 'hitTargets', label: '命中目标数', unit: '个', min: 1, max: 99, step: 1, hint: '超过满额目标数时按目标数折算' },
  { key: 'fullTargets', label: '满额目标数', unit: '个', min: 1, max: 99, step: 1, hint: '前 N 个目标吃满伤害' },
  { key: 'factionBase', label: '阵营基础倍率', unit: '×', step: 0.01, hint: '默认 1' },
  { key: 'comboBonus', label: '连招额外增伤', unit: '%', step: 0.1, hint: '默认 0，直接填百分数' },
];
const TALENT_PATH_OPTIONS = [
  { id: 'flash', label: '闪现' },
  { id: 'patrol', label: '巡逻' },
];
const SEAL_SLOTS = [
  { slot: 'attack', label: '攻击槽' },
  { slot: 'defense', label: '防御槽' },
  { slot: 'special', label: '特殊槽' },
];
const CONDITION_LABELS = {
  always: '始终生效',
  study: '研习生效',
  noStudy: '非研习',
  footprint: '足迹生效',
  noFootprint: '无足迹',
  stackDoorTalent: '星空之邀',
  spaceCageTalent: '群星囚笼',
};

const TARGET_NUMERIC_KEYS = [
  'level', 'sourceLevel', 'armor', 'defense', 'block', 'antiCrit', 'critDamageReduction',
  'skillResist', 'specialDefense', 'suppressionResistance', 'damageReduction', 'damageAvoidance',
  'crossImmunity', 'finalDamageResist', 'leaderWeakness', 'weakpoint', 'defenseCorrection', 'healingAmplify',
];
const TARGET_COMPARE_KEYS = [
  'armor', 'defense', 'block', 'antiCrit', 'critDamageReduction', 'skillResist', 'specialDefense',
  'suppressionResistance', 'damageReduction', 'damageAvoidance', 'crossImmunity', 'finalDamageResist',
  'leaderWeakness', 'weakpoint', 'defenseCorrection', 'healingAmplify',
];

const TARGET_FIELD_DEFS = {
  pve: {
    main: [
      { key: 'defense', label: '防御', unit: '点', step: 1, hint: '与破防固定值、破防百分比计算有效防御' },
      { key: 'armor', label: '护甲', unit: '点', step: 1, hint: '与破甲求破甲差' },
      { key: 'block', label: '格挡', unit: '点', step: 1, hint: '与穿刺求差，换算穿刺率 / 格挡率' },
      { key: 'antiCrit', label: '抗暴击', unit: '点', step: 1, hint: '与暴击求差，换算实际暴击率' },
      { key: 'critDamageReduction', label: '暴击伤害减免', unit: '%', step: 0.1, hint: '' },
      { key: 'skillResist', label: '技能抵挡', unit: '点', step: 1, hint: '与技能增强相减' },
      { key: 'specialDefense', label: '怪物专防', unit: '点', step: 1, hint: '与怪物专攻求差' },
      { key: 'suppressionResistance', label: '压制抵抗', unit: '%', step: 0.1, hint: '与怪物压制相减' },
      { key: 'damageReduction', label: '减伤', unit: '%', step: 0.1, hint: '与增伤同一乘区' },
      { key: 'damageAvoidance', label: '伤害规避', unit: '%', step: 0.1, hint: '与伤害加深相减' },
      { key: 'crossImmunity', label: '跨类免疫', unit: '%', step: 0.1, hint: '与跨类增伤相减' },
      { key: 'finalDamageResist', label: '最终伤害抵挡', unit: '点', step: 1, hint: '每段固定减去的数值' },
    ],
    extra: [
      { key: 'leaderWeakness', label: '队长弱点', unit: '%', step: 0.1, hint: '进入怪物修正乘区' },
      { key: 'weakpoint', label: '弱点', unit: '%', step: 0.1, hint: '独立弱点乘区' },
      { key: 'defenseCorrection', label: '防御修正', unit: '×', step: 0.01, hint: '进入怪物修正乘区，默认 1' },
      { key: 'healingAmplify', label: '治疗加成', unit: '%', step: 0.1, hint: '仅记录，不参与伤害计算' },
    ],
  },
  pvp: {
    main: [
      { key: 'defense', label: '防御', unit: '点', step: 1, hint: '与破防固定值、破防百分比计算有效防御' },
      { key: 'armor', label: '护甲', unit: '点', step: 1, hint: '与破甲求破甲差' },
      { key: 'block', label: '格挡', unit: '点', step: 1, hint: '与穿刺求差，换算穿刺率 / 格挡率' },
      { key: 'antiCrit', label: '抗暴击', unit: '点', step: 1, hint: '与暴击求差，换算实际暴击率' },
      { key: 'critDamageReduction', label: '暴击伤害减免', unit: '%', step: 0.1, hint: '' },
      { key: 'skillResist', label: '技能抵挡', unit: '点', step: 1, hint: '与技能增强相减' },
      { key: 'specialDefense', label: '途径专防', unit: '点', step: 1, hint: '与途径专攻求差' },
      { key: 'suppressionResistance', label: '压制抵抗', unit: '%', step: 0.1, hint: '与途径压制相减' },
      { key: 'damageReduction', label: '减伤', unit: '%', step: 0.1, hint: '与增伤同一乘区' },
      { key: 'damageAvoidance', label: '伤害规避', unit: '%', step: 0.1, hint: '与伤害加深相减' },
      { key: 'crossImmunity', label: '跨类免疫', unit: '%', step: 0.1, hint: '与跨类增伤相减' },
      { key: 'finalDamageResist', label: '最终伤害抵挡', unit: '点', step: 1, hint: '每段固定减去的数值' },
    ],
    extra: [
      { key: 'leaderWeakness', label: '队长弱点', unit: '%', step: 0.1, hint: '进入怪物修正乘区' },
      { key: 'weakpoint', label: '弱点', unit: '%', step: 0.1, hint: '独立弱点乘区' },
      { key: 'defenseCorrection', label: '防御修正', unit: '×', step: 0.01, hint: '进入怪物修正乘区，默认 1' },
      { key: 'healingAmplify', label: '治疗加成', unit: '%', step: 0.1, hint: '仅记录，不参与伤害计算' },
    ],
  },
};

const TARGET_HINTS = {
  hardEmperor: '困难大帝木桩：等级参与战斗等级换算，属性取最近标准首领表项。',
  standardBoss: '标准首领模板：按输入等级取最近内置表项。',
  chaosFairyTale: '错乱童话（普通）：使用内置固定首领属性，等级仅作展示。',
  redemptionTempleUpper: '救赎圣殿上卷（普通）：使用内置固定首领属性，等级仅作展示。',
  redemptionTempleLower: '救赎圣殿下卷（普通）：使用内置固定首领属性，等级仅作展示。',
  standardPlayer: '标准玩家模板：按输入等级取最近内置玩家表项。',
  s2MidPlayer: 'S2 赛季中战玩家模板：使用内置固定属性。',
  s2HighPlayer: 'S2 赛季高战玩家模板：使用内置固定属性。',
  custom: '自定义目标：按标准首领表生成初始属性，可逐项手动调整并保留。',
};

/* ------------------------------------------------------------------ utils */

function finite(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return clamp(Math.round(n), min, max);
}
function clone(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error) {
    return value;
  }
}
function fmt(value, digits) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const precision = digits === undefined ? 1 : digits;
  const fixed = n.toFixed(precision);
  const parts = fixed.split('.');
  const sign = parts[0].charAt(0) === '-' ? '-' : '';
  const intPart = sign ? parts[0].slice(1) : parts[0];
  parts[0] = sign + intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}
function pct(value, digits) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return (n * 100).toFixed(digits === undefined ? 2 : digits) + '%';
}
function targetIdsFor(mode) {
  return mode === 'pvp' ? PVP_TARGET_IDS : PVE_TARGET_IDS;
}
function targetsFor(mode) {
  return targetIdsFor(mode)
    .filter((id) => Boolean(engine.TARGET_LABELS && engine.TARGET_LABELS[id]))
    .map((id) => ({ id, name: engine.TARGET_LABELS[id] }));
}
function skillsFor(classId) {
  const wanted = classId === 'witch' ? 'witch' : 'apprentice';
  return (engine.SKILLS || []).filter((skill) => (skill.classId || 'apprentice') === wanted && skill.id !== 'custom');
}
function skillLookup(id) {
  try {
    const skill = engine.getSkill(id);
    if (skill && skill.id) return skill;
  } catch (error) {
    // fall through
  }
  return (engine.SKILLS || []).find((item) => item.id === id) || clone(engine.SKILLS && engine.SKILLS[0]);
}
function defaultSkillForClass(classId) {
  const pool = skillsFor(classId);
  if (!pool.length) return null;
  const preferredId = classId === 'witch' ? 'witch_calamity_black_flame' : 'nebula_aria';
  return pool.find((skill) => skill.id === preferredId) || pool[0];
}

/* ------------------------------------------------------- class & metric */

const WITCH_PATH_ALIASES = ['魔女', '刺客', '魔女途径', '刺客途径', '刺客（魔女）', '刺客(魔女)'];

/** 成员档案职业 -> 计算器职业；无法识别返回 ''（保留本地/默认职业）。 */
function classFromPath(path) {
  const text = String(path === null || path === undefined ? '' : path).trim();
  if (!text) return '';
  if (text === '学徒') return 'apprentice';
  if (WITCH_PATH_ALIASES.indexOf(text) >= 0) return 'witch';
  return '';
}

function normalizeClassId(classId) {
  return classId === 'witch' ? 'witch' : 'apprentice';
}

function normalizeProfileClass(value) {
  if (value === 'apprentice' || value === 'witch') return value;
  return classFromPath(value);
}

/** 连招模拟仅适用于学徒 + PVE 桩子测试；PVP 与魔女不套用。 */
function comboAvailable(mode, classId) {
  return mode === 'pve' && classId === 'apprentice';
}

function defaultMetric(mode, classId) {
  return comboAvailable(mode, classId) ? 'combo' : 'skill';
}

/** PVE 学徒：连招秒伤 / 单技能；PVE 魔女：仅单技能；PVP：仅当前技能。 */
function metricOptions(mode, classId) {
  if (mode === 'pvp') return [{ id: 'skill', label: '技能' }];
  if (classId === 'apprentice') {
    return [{ id: 'combo', label: '连招秒伤' }, { id: 'skill', label: '单技能' }];
  }
  return [{ id: 'skill', label: '单技能' }];
}

function normalizeMetric(mode, classId, metric) {
  const options = metricOptions(mode, classId);
  if (options.some((item) => item.id === metric)) return metric;
  return defaultMetric(mode, classId);
}

function metricLabelFor(mode, classId, metric) {
  const normalized = normalizeMetric(mode, classId, metric);
  const found = metricOptions(mode, classId).find((item) => item.id === normalized);
  if (found) return found.label;
  return normalized === 'combo' ? '连招秒伤' : (mode === 'pvp' ? '技能' : '单技能');
}

function rankForSkill(skillId) {
  const skill = (engine.SKILLS || []).find((item) => item.id === skillId);
  return clampInt(skill && skill.rank, 1, 4, 2);
}
function defaultSkillFlags(skill) {
  const src = skill || skillLookup('');
  return {
    level: clampInt(src.level, 1, engine.MAX_SKILL_LEVEL || 100, 49),
    studyBuff: Boolean(src.studyBuff),
    footprintBuff: Boolean(src.footprintBuff),
    starryInvite: Boolean(src.starryInvite),
    groupStarCage: Boolean(src.groupStarCage),
    rank: clampInt(src.rank, 1, 4, 2),
    hitTargets: 1,
    fullTargets: 1,
    factionBase: 1,
    comboBonus: 0,
  };
}
function normalizeSkillFlags(saved, skill) {
  const def = defaultSkillFlags(skill);
  const src = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  return {
    level: clampInt(src.level, 1, engine.MAX_SKILL_LEVEL || 100, def.level),
    studyBuff: src.studyBuff === true,
    footprintBuff: src.footprintBuff === true,
    starryInvite: src.starryInvite === true,
    groupStarCage: src.groupStarCage === true,
    rank: clampInt(src.rank, 1, 4, def.rank),
    hitTargets: clampInt(src.hitTargets, 1, 99, 1),
    fullTargets: clampInt(src.fullTargets, 1, 99, 1),
    factionBase: finite(src.factionBase, 1),
    comboBonus: finite(src.comboBonus, 0),
  };
}
function normalizeTalents(saved, fallback) {
  const base = clone(fallback || { path: 'flash', sequenceLevel: 8, userAdjusted: false, starEnergy: 3, selections: { flash: {}, patrol: {} } });
  if (!base.selections) base.selections = { flash: {}, patrol: {} };
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const path = saved.path === 'patrol' ? 'patrol' : 'flash';
  const baseSelections = base.selections || {};
  const savedSelections = saved.selections && typeof saved.selections === 'object' && !Array.isArray(saved.selections) ? saved.selections : {};
  const selections = { flash: {}, patrol: {} };
  ['flash', 'patrol'].forEach((key) => {
    const hasSavedPath = Object.prototype.hasOwnProperty.call(savedSelections, key);
    // 缺少整段/整分支时回退引擎默认；显式保存的空对象表示用户已清空该分支。
    if (!hasSavedPath) {
      selections[key] = clone(baseSelections[key] || {});
      return;
    }
    const src = savedSelections[key];
    if (!src || typeof src !== 'object' || Array.isArray(src)) {
      selections[key] = clone(baseSelections[key] || {});
      return;
    }
    Object.keys(src).forEach((level) => {
      const arr = Array.isArray(src[level]) ? src[level].filter((id) => typeof id === 'string') : [];
      if (arr.length) selections[key][String(level)] = Array.from(new Set(arr));
    });
  });
  base.path = path;
  base.sequenceLevel = clampInt(saved.sequenceLevel, 1, 10, clampInt(base.sequenceLevel, 1, 10, 8));
  base.starEnergy = clampInt(saved.starEnergy, 0, 10, finite(base.starEnergy, 3));
  base.userAdjusted = Boolean(saved.userAdjusted);
  base.selections = selections;
  return base;
}
function normalizeSeals(saved, fallback) {
  const base = Object.assign({ attack: '', defense: '', special: '' }, fallback || {});
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  ['attack', 'defense', 'special'].forEach((slot) => {
    const id = typeof saved[slot] === 'string' ? saved[slot] : '';
    const seal = (engine.SEALS || []).find((item) => item.id === id && item.slot === slot);
    base[slot] = seal ? seal.id : '';
  });
  return base;
}

/* ----------------------------------------------------------- state adapters */

function defaultUi(mode, classId) {
  const normalizedClass = normalizeClassId(classId);
  const state = engine.createDamageState(mode);
  const skill = defaultSkillForClass(normalizedClass) || state.skill;
  return {
    mode,
    classId: normalizedClass,
    classTouched: false,
    metric: defaultMetric(mode, normalizedClass),
    skillId: skill.id,
    skillFlags: defaultSkillFlags(skill),
    attackMode: state.attackMode || 'mid',
    targetPreset: state.targetPreset || state.target.preset,
    target: clone(state.target),
    targetManual: false,
    talents: normalizeTalents(state.talents, engine.DEFAULT_TALENTS),
    seals: normalizeSeals(state.seals, engine.DEFAULT_SEALS),
  };
}

function normalizeTarget(mode, preset, rawTarget, fallbackLevel) {
  const validPreset = targetIdsFor(mode).indexOf(preset) >= 0 ? preset : (mode === 'pvp' ? 'standardPlayer' : 'hardEmperor');
  const src = rawTarget && typeof rawTarget === 'object' && !Array.isArray(rawTarget) ? rawTarget : null;
  let level = fallbackLevel;
  if (src && Number.isFinite(Number(src.level))) level = Number(src.level);
  const defaults = engine.DEFAULT_TARGET_LEVELS || {};
  if (!Number.isFinite(Number(level))) level = defaults[validPreset] || (mode === 'pvp' ? 90 : 100);
  level = clampInt(level, 1, engine.TARGET_MAX_LEVEL || 500, defaults[validPreset] || 100);
  let target;
  try {
    target = engine.createTarget(validPreset, level, { combatType: mode });
  } catch (error) {
    target = clone(engine.createDamageState(mode).target);
  }
  if (src) {
    TARGET_NUMERIC_KEYS.forEach((key) => {
      if (key in src && Number.isFinite(Number(src[key]))) target[key] = Number(src[key]);
    });
  }
  target.preset = validPreset;
  target.combatType = mode;
  target.level = clampInt(target.level, 1, engine.TARGET_MAX_LEVEL || 500, level);
  if (!Number.isFinite(Number(target.sourceLevel))) target.sourceLevel = target.level;
  return target;
}

/** 从本地存储记录恢复 UI；兼容旧 v2（无 skillFlags / metric / target / talents / seals）。 */
function loadControls(mode, stored, options) {
  const opts = options || {};
  const def = defaultUi(mode);
  const profileClass = normalizeProfileClass(opts.profileClass);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return profileClass ? defaultUi(mode, profileClass) : def;
  }
  const ui = def;

  const classTouched = stored.classTouched === true;
  const savedClass = normalizeClassId(stored.classId);
  // 用户显式选过职业则永远尊重本地选择；否则档案职业 > 上次保存职业 > 学徒。
  const classId = classTouched ? savedClass : (profileClass || savedClass || 'apprentice');
  const classChanged = classId !== savedClass;
  ui.classId = classId;
  ui.classTouched = classTouched;
  const pool = skillsFor(classId);
  const preferred = defaultSkillForClass(classId);
  let picked;
  if (classChanged) {
    // 职业由档案/默认切换时，技能与 flags 取新职业默认值，避免沿用旧职业技能配置。
    picked = preferred || pool[0] || skillLookup(stored.skillId);
  } else {
    const requested = pool.find((skill) => skill.id === stored.skillId);
    picked = requested || preferred || pool[0] || skillLookup(stored.skillId);
  }
  ui.skillId = picked ? picked.id : def.skillId;

  if (classChanged) {
    ui.skillFlags = defaultSkillFlags(picked);
  } else {
    let savedFlags = stored.skillFlags;
    if (!savedFlags || typeof savedFlags !== 'object' || Array.isArray(savedFlags)) {
      // 旧版 v2：flags 平铺在记录顶层。
      savedFlags = {
        level: stored.skillLevel !== undefined ? stored.skillLevel : stored.level,
        studyBuff: stored.studyBuff,
        footprintBuff: stored.footprintBuff,
        starryInvite: stored.starryInvite,
        groupStarCage: stored.groupStarCage,
        rank: stored.rank,
      };
    }
    ui.skillFlags = normalizeSkillFlags(savedFlags, picked);
  }

  ui.attackMode = ATTACK_MODE_OPTIONS.some((item) => item.id === stored.attackMode) ? stored.attackMode : 'mid';
  // 旧缓存里 PVP / 魔女的 combo 指标统一回落为单技能。
  // 档案职业覆盖旧默认职业时，指标回到新职业的默认值（学徒 PVE 为连招），避免沿用旧职业配置。
  ui.metric = classChanged ? defaultMetric(mode, classId) : normalizeMetric(mode, classId, stored.metric);
  ui.targetManual = Boolean(stored.targetManual);

  const presetList = targetIdsFor(mode);
  const storedPreset = stored.targetPreset || (stored.target && stored.target.preset);
  const targetPreset = presetList.indexOf(storedPreset) >= 0 ? storedPreset : def.targetPreset;
  ui.targetPreset = targetPreset;
  const savedTarget = stored.target && typeof stored.target === 'object' ? stored.target : null;
  const fallbackLevel = stored.targetLevel !== undefined ? stored.targetLevel : (savedTarget && savedTarget.level);
  if (savedTarget) {
    ui.target = normalizeTarget(mode, targetPreset, savedTarget, fallbackLevel);
  } else if (fallbackLevel !== undefined && fallbackLevel !== null && fallbackLevel !== '') {
    try {
      const t = engine.createTarget(targetPreset, fallbackLevel, { combatType: mode });
      ui.target = Object.assign({}, t, { preset: targetPreset, combatType: mode });
    } catch (error) {
      // 保留默认目标
    }
  }

  ui.talents = normalizeTalents(stored.talents, def.talents);
  ui.seals = normalizeSeals(stored.seals, def.seals);
  return ui;
}

function serializeControls(mode, ui) {
  const src = ui || {};
  const classId = normalizeClassId(src.classId);
  return {
    v: STORAGE_VERSION,
    mode,
    classId,
    classTouched: src.classTouched === true,
    metric: normalizeMetric(mode, classId, src.metric),
    skillId: src.skillId,
    skillFlags: normalizeSkillFlags(src.skillFlags, skillLookup(src.skillId)),
    attackMode: ATTACK_MODE_OPTIONS.some((item) => item.id === src.attackMode) ? src.attackMode : 'mid',
    targetPreset: src.targetPreset,
    target: clone(src.target || {}),
    targetManual: Boolean(src.targetManual),
    talents: clone(src.talents || {}),
    seals: Object.assign({ attack: '', defense: '', special: '' }, src.seals || {}),
  };
}

function mergePlayer(basePlayer, source) {
  const player = Object.assign({}, basePlayer);
  if (source && typeof source === 'object') {
    Object.keys(player).forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(source, key) && Number.isFinite(Number(source[key]))) {
        player[key] = Number(source[key]);
      }
    });
  }
  player.level = clampInt(player.level, 1, 200, basePlayer.level || 103);
  player.starEnergy = Math.max(0, finite(player.starEnergy, 5));
  return player;
}

function mergeTarget(target, source) {
  if (!source || typeof source !== 'object') return target;
  TARGET_NUMERIC_KEYS.forEach((key) => {
    if (key in source && Number.isFinite(Number(source[key]))) target[key] = Number(source[key]);
  });
  return target;
}

function buildSkillState(ui) {
  const skill = skillLookup(ui.skillId);
  const flags = normalizeSkillFlags(ui.skillFlags, skill);
  skill.level = clampInt(flags.level, 1, engine.MAX_SKILL_LEVEL || 100, skill.level || 49);
  skill.studyBuff = Boolean(flags.studyBuff);
  skill.footprintBuff = Boolean(flags.footprintBuff);
  skill.starryInvite = Boolean(flags.starryInvite);
  skill.groupStarCage = Boolean(flags.groupStarCage);
  if (flags.rank != null && skill.id === 'record_exile') skill.rank = clampInt(flags.rank, 1, 4, 2);
  skill.hitTargets = clampInt(flags.hitTargets, 1, 99, 1);
  skill.fullTargets = clampInt(flags.fullTargets, 1, 99, 1);
  skill.factionBase = finite(flags.factionBase, 1);
  skill.comboBonus = finite(flags.comboBonus, 0);
  return skill;
}

/** 与 Web buildEngineState 对齐：以引擎默认 state 为底，拼入 UI 覆盖。 */
function buildState(mode, ui, player) {
  const base = engine.createDamageState(mode);
  const mergedPlayer = mergePlayer(Object.assign({}, base.player), player);

  const target = Object.assign({}, base.target);
  mergeTarget(target, ui.target);
  target.preset = ui.targetPreset || base.targetPreset || target.preset;
  target.combatType = mode;
  target.level = clampInt(target.level, 1, engine.TARGET_MAX_LEVEL || 500, base.target.level || 100);

  const overrides = {
    mode,
    attackMode: ATTACK_MODE_OPTIONS.some((item) => item.id === ui.attackMode) ? ui.attackMode : 'mid',
    player: mergedPlayer,
    target,
    targetPreset: ui.targetPreset || base.targetPreset,
    skill: buildSkillState(ui),
    talents: clone(ui.talents || base.talents),
    seals: Object.assign({}, ui.seals || base.seals),
  };
  return engine.createDamageState(mode, overrides);
}

function computeAll(mode, ui, player) {
  const classId = normalizeClassId(ui.classId);
  const metric = normalizeMetric(mode, classId, ui.metric);
  const comboAllowed = comboAvailable(mode, classId);
  const state = buildState(mode, ui, player);
  const result = engine.calculateDamageState(state, mode);
  let combo = null;
  let comboError = '';
  // 仅学徒 PVE 且指标为连招秒伤时才计算连招模拟。
  if (comboAllowed && metric === 'combo') {
    try {
      combo = engine.calculateComboSimulation(state, mode);
    } catch (error) {
      comboError = String((error && error.message) || error || '连招模拟失败');
    }
  }
  return { mode, classId, metric, comboAvailable: comboAllowed, ui, state, result, combo, comboError };
}

/* --------------------------------------------------------- target handlers */

function applyTargetPreset(mode, ui, preset) {
  if (targetIdsFor(mode).indexOf(preset) < 0) return ui;
  if (preset === 'custom') {
    ui.targetPreset = 'custom';
    ui.targetManual = false;
    const current = Object.assign({}, ui.target || {});
    current.preset = 'custom';
    current.combatType = mode;
    current.level = clampInt(current.level, 1, engine.TARGET_MAX_LEVEL || 500, 90);
    delete current.name;
    delete current.bossName;
    delete current.explicitStats;
    ui.target = current;
    return ui;
  }
  try {
    const defaults = engine.DEFAULT_TARGET_LEVELS || {};
    const target = engine.createTarget(preset, defaults[preset], { combatType: mode });
    ui.target = Object.assign({}, target, { preset, combatType: mode });
    ui.targetPreset = preset;
    ui.targetManual = false;
  } catch (error) {
    // 创建失败保留原目标
  }
  return ui;
}

function applyTargetLevel(mode, ui, level, options) {
  const opts = options || {};
  const clamped = clampInt(level, 1, engine.TARGET_MAX_LEVEL || 500, (ui.target && ui.target.level) || 90);
  if (!ui.target) ui.target = clone(engine.createDamageState(mode).target);
  if (ui.targetPreset !== 'custom') {
    try {
      const target = engine.createTarget(ui.targetPreset, clamped, { combatType: mode });
      ui.target = Object.assign({}, target, { preset: ui.targetPreset, combatType: mode });
      ui.targetManual = false;
      return ui.target.level;
    } catch (error) {
      // 回退为仅改等级
    }
  }
  ui.target.level = clamped;
  if (opts.sourceLevel !== false) ui.target.sourceLevel = clamped;
  ui.target.preset = ui.targetPreset;
  ui.target.combatType = mode;
  return clamped;
}

function parseTargetField(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  const text = String(raw).trim();
  if (text === '') return fallback;
  const value = Number(text);
  return Number.isFinite(value) ? value : fallback;
}

function parseSkillFlag(key, raw, fallback) {
  if (key === 'hitTargets' || key === 'fullTargets') {
    if (raw === null || raw === undefined || String(raw).trim() === '') return fallback;
    return clampInt(raw, 1, 99, fallback);
  }
  if (raw === null || raw === undefined || String(raw).trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

/* ------------------------------------------------------------- view models */

function targetValueString(target, key) {
  const fallback = key === 'defenseCorrection' ? 1 : 0;
  const value = target && target[key] !== undefined && target[key] !== null ? target[key] : fallback;
  return String(value);
}

function buildTargetFields(mode, target) {
  const defs = TARGET_FIELD_DEFS[mode === 'pvp' ? 'pvp' : 'pve'];
  return {
    targetFields: defs.main,
    targetExtraFields: defs.extra,
    targetValues: defs.main.concat(defs.extra).reduce((out, def) => {
      out[def.key] = targetValueString(target, def.key);
      return out;
    }, {}),
  };
}

function buildTalentView(talents) {
  const value = normalizeTalents(talents, engine.DEFAULT_TALENTS);
  const path = value.path === 'patrol' ? 'patrol' : 'flash';
  const seq = clampInt(value.sequenceLevel, 1, 10, 8);
  const tree = (engine.TALENT_TREES && engine.TALENT_TREES[path]) || {};
  const selected = (value.selections && value.selections[path]) || {};
  const levels = Object.keys(tree)
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
    .map((level) => {
      const items = tree[level] || [];
      if (!items.length) return null;
      const disabled = level < seq;
      const arr = Array.isArray(selected[level])
        ? selected[level]
        : (Array.isArray(selected[String(level)]) ? selected[String(level)] : []);
      return {
        level,
        label: '序列 ' + level + ' 层' + (disabled ? ' · 未达到生效序列' : ''),
        disabled,
        items: items.map((item) => ({
          id: item.id,
          name: item.name,
          effectsText: (Array.isArray(item.effects) ? item.effects : []).join('；'),
          checked: arr.indexOf(item.id) >= 0,
          disabled,
        })),
      };
    })
    .filter(Boolean);
  return {
    path,
    pathLabel: path === 'patrol' ? '巡逻' : '闪现',
    pathNames: TALENT_PATH_OPTIONS.map((item) => item.label),
    pathIndex: path === 'patrol' ? 1 : 0,
    sequenceLevel: seq,
    starEnergy: clampInt(value.starEnergy, 0, 10, 3),
    userAdjusted: Boolean(value.userAdjusted),
    levels,
    emptyText: '当前流派暂无可配置天赋。',
    note: '低于生效序列层的天赋不生效（引擎仅计入 ≥ 生效序列层）；默认 8 层瞬身 / 无限牢笼、9 层残影。已建模效果随计算实时生效，其余天赋文本仅作展示。',
  };
}

function buildSealsView(seals) {
  const value = normalizeSeals(seals, engine.DEFAULT_SEALS);
  return SEAL_SLOTS.map((item) => {
    const options = (engine.SEALS || []).filter((seal) => seal.slot === item.slot);
    const currentId = value[item.slot] || '';
    const currentIndex = options.findIndex((seal) => seal.id === currentId);
    const current = currentIndex >= 0 ? options[currentIndex] : null;
    let effectText = '';
    if (current) {
      const effects = (current.effects || [])
        .map((effect) => effect && (effect.label || effect.description || effect.type))
        .filter(Boolean);
      effectText = effects.slice(0, 2).join('；') + (effects.length > 2 ? '；等 ' + effects.length + ' 条效果' : '');
    }
    return {
      slot: item.slot,
      label: item.label,
      names: ['不装备'].concat(options.map((seal) => seal.name)),
      index: currentIndex + 1,
      id: current ? current.id : '',
      active: Boolean(current),
      name: current ? current.name : '',
      note: current ? (effectText || current.description || '') : '',
    };
  });
}

function buildUiData(mode, ui) {
  const classId = normalizeClassId(ui.classId);
  const pool = skillsFor(classId);
  const skills = pool.map((skill) => ({ id: skill.id, name: skill.name }));
  let skillIndex = skills.findIndex((skill) => skill.id === ui.skillId);
  let skill = skills[skillIndex];
  if (!skill) {
    skillIndex = 0;
    skill = skills[0] || { id: ui.skillId, name: (skillLookup(ui.skillId) || {}).name || '' };
  }
  const targets = targetsFor(mode);
  let targetIndex = targets.findIndex((item) => item.id === ui.targetPreset);
  if (targetIndex < 0) {
    targetIndex = 0;
    ui.targetPreset = targets[0] ? targets[0].id : ui.targetPreset;
  }
  const target = targets[targetIndex] || { id: ui.targetPreset, name: '' };
  const skillObj = skillLookup(ui.skillId);
  const skillFlags = normalizeSkillFlags(ui.skillFlags, skillObj);
  const flags = FLAG_DEFS.map((item) => ({
    key: item.key,
    label: item.label,
    desc: item.desc,
    on: Boolean(skillFlags[item.key]),
  }));
  const targetFields = buildTargetFields(mode, ui.target || {});
  const cooldown = Number(skillObj.cooldownSeconds) || 0;
  const metric = normalizeMetric(mode, classId, ui.metric);
  return {
    classId,
    metric,
    metricOptions: metricOptions(mode, classId),
    metricLabel: metricLabelFor(mode, classId, metric),
    skillNames: skills.map((item) => item.name),
    skillIndex,
    skillId: ui.skillId,
    skillName: skill.name || skillObj.name || '',
    skillCooldownText: fmt(cooldown, 0),
    skillLevel: String(skillFlags.level),
    skillLevelDisplay: String(skillFlags.level),
    flags,
    isRecordExile: ui.skillId === 'record_exile',
    rank: String(skillFlags.rank),
    skillFlagValues: {
      hitTargets: String(skillFlags.hitTargets),
      fullTargets: String(skillFlags.fullTargets),
      factionBase: String(skillFlags.factionBase),
      comboBonus: String(skillFlags.comboBonus),
    },
    attackMode: ui.attackMode,
    targetNames: targets.map((item) => item.name),
    targetIndex,
    targetPreset: ui.targetPreset,
    targetName: target.name,
    targetLevel: targetValueString(ui.target, 'level'),
    targetMaxLevel: engine.TARGET_MAX_LEVEL || 500,
    targetHint: TARGET_HINTS[ui.targetPreset] || '按引擎内置目标模板换算。',
    targetFields: targetFields.targetFields,
    targetExtraFields: targetFields.targetExtraFields,
    targetValues: targetFields.targetValues,
    talents: buildTalentView(ui.talents),
    talentSeqInput: String((ui.talents && ui.talents.sequenceLevel) || 8),
    talentStarInput: String(ui.talents && ui.talents.starEnergy !== undefined ? ui.talents.starEnergy : 3),
    seals: buildSealsView(ui.seals),
  };
}

function buildResultView(computed) {
  const { mode, state, result, combo, comboError } = computed;
  const classId = normalizeClassId(computed.classId);
  const metric = normalizeMetric(mode, classId, computed.metric);
  const isPvp = mode === 'pvp';
  const comboAllowed = comboAvailable(mode, classId);
  const skill = state.skill;
  const attackLabel = (ATTACK_MODE_OPTIONS.find((item) => item.id === state.attackMode) || ATTACK_MODE_OPTIONS[0]).label;
  const badge = isPvp ? 'PVP · 属性分析' : 'PVE · 桩子测试';
  const options = metricOptions(mode, classId);
  const metricLabel = metricLabelFor(mode, classId, metric);

  let label = '当前技能总期望伤害';
  let heroValue = fmt(result.totalDamage, 2);
  let heroUnit = skill.name + ' · ' + fmt(skill.level, 0) + ' 级'
    + (skill.cooldownSeconds > 0 ? ' · ' + fmt(skill.cooldownSeconds, 0) + ' 秒冷却' : '')
    + ' · 单次完整技能期望';
  let miniStats = [];
  let singleStrip = null;
  let useCombo = false;

  if (metric === 'combo' && combo && comboAllowed) {
    useCombo = true;
    label = '连招期望秒伤';
    heroValue = fmt(combo.dps, 1);
    heroUnit = (combo.comboName || '三星云一键连招') + ' · ' + fmt(combo.durationSeconds, 0)
      + ' 秒 · 模拟总伤害 ' + fmt(combo.totalDamage, 0);
    miniStats = [
      { label: '模拟总伤害', value: fmt(combo.totalDamage, 0) },
      { label: '连招时长', value: fmt(combo.durationSeconds, 0) + ' 秒' },
      { label: '研习覆盖率', value: fmt((Number(combo.studyCoverage) || 0) * 100, 1) + '%' },
      { label: '技能总次数', value: fmt(combo.totalSkills == null ? 0 : combo.totalSkills, 0) },
    ];
    singleStrip = {
      label: '当前单技能结算 · ' + skill.name + ' ' + fmt(skill.level, 0) + ' 级',
      stats: [
        { label: '总期望伤害', value: fmt(result.totalDamage, 2) },
        { label: '平均段伤', value: fmt(result.averageSegmentDamage, 2) },
        { label: '技能冷却', value: skill.cooldownSeconds > 0 ? fmt(skill.cooldownSeconds, 0) + ' 秒' : '—' },
        { label: '实际战斗等级', value: fmt(result.battleLevel, 0) },
      ],
    };
  } else {
    if (metric === 'combo' && comboAllowed && comboError) {
      label = '当前技能总期望伤害';
      heroUnit = skill.name + ' · 连招模拟暂不可用，已回退为单技能口径';
    }
    miniStats = [
      { label: '平均段伤', value: fmt(result.averageSegmentDamage, 2) },
      { label: '技能冷却', value: skill.cooldownSeconds > 0 ? fmt(skill.cooldownSeconds, 0) + ' 秒' : '—' },
      { label: '实际战斗等级', value: fmt(result.battleLevel, 0) },
    ];
  }

  const rates = [
    { label: '当前实际暴击率', value: pct(result.critRate, 2), note: '判定值限制 5%～75%' },
    { label: '实战暴击率', value: pct(result.critProbability, 2), note: '未被格挡 × 暴击判定' },
    { label: '暴击伤害占比', value: pct(result.critDamageShare, 2), note: '暴击段 ÷ 总期望伤害' },
    { label: '当前实际穿刺率', value: pct(result.penetrationRate, 2), note: '判定值限制 25%～100%' },
    { label: '当前防御率', value: pct(result.defenseRate, 2), note: '目标防御率限制 25%～80%' },
    { label: '当前技能增强率', value: pct(result.skillIncreaseRate, 2), note: '技能增强 − 技能抵挡，限制 -95%～150%' },
  ];

  const footnote = useCombo
    ? '连招期望秒伤 = 240 秒连招模拟总伤害 ÷ 时长；概率类指标与结算拆解取当前单技能结算。'
    : (comboAllowed
      ? '当前为单技能完整期望，连招请切换到「连招秒伤」口径。'
      : '当前为单技能完整期望；连招模拟仅适用于学徒 PVE 桩子测试，PVP 与魔女不套用。');

  return {
    metric,
    metricLabel,
    metricOptions: options,
    comboAvailable: comboAllowed,
    heroLabel: label + ' · ' + badge,
    heroValue,
    heroUnit,
    heroSub: heroUnit,
    heroTag: badge + ' · ' + metricLabel + ' · ' + attackLabel,
    heroKind: useCombo ? 'combo' : 'skill',
    useCombo,
    miniStats,
    singleStrip,
    rates,
    resultFootnote: footnote,
    singleValue: fmt(result.totalDamage, 2),
    singleSub: skill.name + ' · ' + fmt(skill.level, 0) + ' 级 · 冷却 '
      + (skill.cooldownSeconds > 0 ? fmt(skill.cooldownSeconds, 0) + ' 秒' : '—') + ' · 单次完整结算',
    comboError: comboAllowed && metric === 'combo' ? (comboError || '') : '',
  };
}

function breakdownValue(item) {
  let value = item.display;
  if (value === null || value === undefined || value === '') {
    value = Number.isFinite(Number(item.value)) ? fmt(item.value, 2) : String(item.value === undefined || item.value === null ? '—' : item.value);
  }
  const unit = item.unit && String(value).indexOf(item.unit) < 0 ? ' ' + item.unit : '';
  return String(value) + unit;
}

function buildBreakdownView(computed) {
  const { state, result, combo } = computed;
  const mode = computed.mode;
  const classId = normalizeClassId(computed.classId);
  const useCombo = Boolean(combo) && comboAvailable(mode, classId);
  const rows = [];
  if (useCombo) {
    rows.push({
      label: '连招 · 期望秒伤',
      note: (combo.comboName || '三星云一键连招') + ' · ' + fmt(combo.durationSeconds, 0) + ' 秒窗口',
      value: fmt(combo.dps, 1),
      emph: true,
    });
    rows.push({
      label: '连招 · 模拟总伤害',
      note: '按连招表次数与研习占比逐行加权求和',
      value: fmt(combo.totalDamage, 0),
    });
    rows.push({
      label: '连招 · 研习覆盖率',
      note: '研习次数 ÷ 技能总次数',
      value: fmt((Number(combo.studyCoverage) || 0) * 100, 1) + '%',
    });
  }
  const source = Array.isArray(result.breakdown) ? result.breakdown : [];
  const items = source.map((item, index) => ({
    key: item.key || 'bd-' + index,
    label: item.label || item.key || '',
    note: item.note || '',
    value: breakdownValue(item),
  }));
  return {
    title: '结算拆解',
    desc: useCombo ? '连招模拟摘要 + 单技能逐项公式代入' : '单技能逐项公式与代入结果',
    skillName: state.skill.name,
    comboRows: rows,
    items,
    hasCombo: rows.length > 0,
    emptyText: '当前没有可展示的拆解项。',
  };
}

function displaySegmentName(seg, index) {
  const raw = String(seg.name || seg.id || '第 ' + (index + 1) + ' 段');
  const match = raw.match(/^投影[:：]\s*(.+)$/);
  if (match) {
    const target = (engine.SKILLS || []).find((skill) => skill.id === match[1].trim());
    if (target) return '投影 · ' + target.name;
  }
  return raw;
}

function buildSegmentRows(result) {
  const segments = Array.isArray(result.segments) ? result.segments : [];
  if (!segments.length) return [];
  return segments.map((seg, index) => {
    const condition = CONDITION_LABELS[seg.condition] || seg.condition || '';
    const parts = [];
    if (Number.isFinite(Number(seg.skillBasePart))) parts.push('基础 ' + fmt(seg.skillBasePart, 2));
    if (Number.isFinite(Number(seg.attackPart))) parts.push('攻击 ' + fmt(seg.attackPart, 2));
    if (Number(seg.hitCount) > 1) parts.push('×' + fmt(seg.hitCount, 0) + ' 段');
    if (Number.isFinite(Number(seg.probability)) && Number(seg.probability) < 0.9999) {
      parts.push('概率 ' + (Number(seg.probability) * 100).toFixed(1) + '%');
    }
    if (seg.requiresStudyBuff) parts.push('研习生效');
    let share = Number(seg.share);
    if (!Number.isFinite(share)) share = result.totalDamage > 0 ? Number(seg.damage) / result.totalDamage : 0;
    share = clamp(share, 0, 1);
    return {
      index,
      name: displaySegmentName(seg, index),
      condition,
      meta: parts.join(' · '),
      damage: fmt(seg.damage, 2),
      shareText: (share * 100).toFixed(1) + '%',
      shareWidth: (share * 100).toFixed(2) + '%',
    };
  });
}

function buildComboRows(combo) {
  const rows = Array.isArray(combo && combo.rows) ? combo.rows : [];
  if (!rows.length) return [];
  const total = Number(combo.totalDamage) || 0;
  return rows.map((row, index) => {
    const count = Number(row.count);
    const sub = [];
    if (Number.isFinite(count)) sub.push('×' + fmt(count, 0) + ' 次');
    if (Number.isFinite(Number(row.averageDamage))) sub.push('均值 ' + fmt(row.averageDamage, 1));
    const studyCasts = Number(row.studyCasts);
    const nonStudyCasts = Number(row.nonStudyCasts);
    if (Number.isFinite(studyCasts) && studyCasts > 0) sub.push('研习 ' + fmt(studyCasts, 1) + ' 次');
    if (Number.isFinite(nonStudyCasts) && nonStudyCasts > 0) sub.push('非研习 ' + fmt(nonStudyCasts, 1) + ' 次');
    const rowTotal = Number(row.totalDamage) || 0;
    let share = Number(row.share);
    if (!Number.isFinite(share)) share = total > 0 ? rowTotal / total : 0;
    share = clamp(share, 0, 1);
    return {
      index,
      name: row.name || row.skillId || '条目',
      tag: '连招',
      meta: sub.join(' · '),
      total: fmt(rowTotal, 0),
      shareText: (share * 100).toFixed(1) + '%',
      shareWidth: (share * 100).toFixed(2) + '%',
    };
  });
}

function buildSegmentsCard(computed) {
  const { state, result, combo } = computed;
  const mode = computed.mode;
  const classId = normalizeClassId(computed.classId);
  const useCombo = Boolean(combo) && comboAvailable(mode, classId);
  const comboRows = useCombo ? buildComboRows(combo) : [];
  const segmentRows = buildSegmentRows(result);
  const skill = state.skill;
  return {
    useCombo,
    kicker: useCombo ? 'COMBO ROWS' : 'SEGMENTS',
    title: useCombo ? '连招构成' : '分段明细',
    desc: useCombo
      ? '240 秒三星云连招按行汇总：次数 × 加权平均伤害；展开可看当前单技能逐段明细。'
      : '当前技能各启用段：基础 + 攻击，逐段独立结算。',
    tag: useCombo ? comboRows.length + ' 项' : segmentRows.length + ' 段',
    comboRows,
    segmentRows,
    skillLabel: skill.name + ' · ' + fmt(skill.level, 0) + ' 级',
    comboEmpty: useCombo ? '连招表为空。' : '',
    segmentEmpty: '该技能没有直接伤害组件（或当前条件未启用）。',
  };
}

function buildRecommendations(state, result) {
  const unavailable = { available: false, rows: [], note: '当前战斗等级无效，无法给出配装建议。' };
  if (!result || !state) return { available: false, rows: [], note: '暂无建议。' };
  const bl = Number(result.battleLevel);
  if (!Number.isFinite(bl) || bl <= 0) return unavailable;
  const coeff = Number(result.events && result.events.coefficient);
  const n = Number.isFinite(coeff) && coeff > 0 ? coeff : (bl > 45 ? 0.48 * (bl - 45) + 50.4 : 1.12 * bl);
  const player = state.player;
  const target = state.target;
  const breakPercent = clamp(finite(player.breakDefensePercent, 0), 0, 100) / 100;
  const remain = 1 - breakPercent;
  const defense = Math.max(0, finite(target.defense, 0));
  const flat = Math.max(0, finite(player.breakDefenseFlat, 0));
  const currentRate = Number.isFinite(Number(result.defenseRate)) ? Number(result.defenseRate) : 0.25;
  const floor = 13.2 * bl;
  const recFlat = currentRate <= 0.2500001 || remain <= 0
    ? 0
    : Math.max(0, Math.ceil(defense - floor / remain - 1e-9));
  const needFlat = Math.max(0, recFlat - flat);
  const breakText = currentRate <= 0.2500001
    ? '当前 ' + fmt(flat, 0) + ' · 防御率已到 25% 下限'
    : '当前 ' + fmt(flat, 0) + ' · 还需 ' + fmt(needFlat, 0);
  const penFor = (rateTarget) => {
    const a = clamp(rateTarget, 0.25, 1);
    const s = n * (180 * a - 135) / (1.5 - a);
    return Math.max(0, Math.ceil(finite(target.block, 0) + s - 1e-9));
  };
  const penetration = finite(player.penetration, 0);
  const makePen = (rate, label) => {
    const need = penFor(rate);
    const reached = penetration >= need;
    return {
      label: label + ' 穿刺率需 ≥',
      value: fmt(need, 0),
      detail: '当前穿刺 ' + fmt(penetration, 0) + ' · ' + (reached ? '已达标' : '还需 ' + fmt(need - penetration, 0)),
      reached,
    };
  };
  const rows = [
    {
      label: '推荐破防固定值',
      value: fmt(recFlat, 0),
      detail: breakText + '；目标防御率已到 25% 时不再需要堆破防',
      reached: currentRate <= 0.2500001,
    },
    makePen(0.91, '91%'),
    makePen(0.93, '93%'),
    makePen(0.95, '95%'),
  ];
  const note = currentRate > 0.2500001 && recFlat === 0
    ? '当前百分比破防已覆盖全部有效防御，固定破防无需继续提高。'
    : '按当前角色等级、目标等级与面板实时估算，仅针对当前目标，供配装参考。';
  return { available: true, rows, note };
}

function buildTargetMeta(mode, ui, computed) {
  const target = computed ? computed.state.target : (ui.target || {});
  const result = computed ? computed.result : null;
  const targetPreset = ui.targetPreset || (target && target.preset);
  const presetLabel = (engine.TARGET_LABELS && engine.TARGET_LABELS[targetPreset])
    || (targetPreset === 'custom' ? '自定义目标' : targetPreset || '自定义目标');
  const isPvp = mode === 'pvp';
  let changed = false;
  if (targetPreset !== 'custom') {
    try {
      const base = engine.createTarget(targetPreset, target.level, { combatType: mode });
      changed = TARGET_COMPARE_KEYS.some((key) => Math.abs(Number(base[key] === undefined ? 0 : base[key]) - Number(target[key] === undefined ? 0 : target[key])) > 1e-9);
    } catch (error) {
      changed = false;
    }
  }
  const tags = [
    presetLabel,
    isPvp ? 'PVP · 玩家目标' : 'PVE · 怪物目标',
    '目标等级 ' + fmt(target.level === undefined ? 0 : target.level, 0) + (result ? ' · 战斗等级 ' + fmt(result.battleLevel, 0) : ''),
    isPvp ? '我方途径专攻 / 途径压制 对 目标途径专防 / 压制抵抗' : '我方怪物专攻 / 怪物压制 对 目标怪物专防 / 压制抵抗',
  ];
  const manual = changed || Boolean(ui.targetManual);
  if (manual) tags.push('已手动调整');
  return {
    tags,
    changed: manual,
    manualText: manual ? '已手动调整：当前字段以手动输入为准，切换预设或修改非自定义目标等级会按模板重新生成。' : '',
  };
}

function buildSkillMeta(state) {
  const skill = state.skill;
  const tags = Array.isArray(skill.tags) ? skill.tags.filter(Boolean) : [];
  const effects = Array.isArray(skill.specialEffects) ? skill.specialEffects.filter(Boolean) : [];
  const archetype = skill.archetypeLabel || '';
  return {
    rows: [
      { label: '冷却', value: skill.cooldownSeconds > 0 ? fmt(skill.cooldownSeconds, 0) + ' 秒' : '无冷却' },
      { label: '技能等级', value: fmt(skill.level, 0) + ' 级' + (skill.calibrated ? ' · 已校准' : '') },
      { label: '类型 / 范围', value: [skill.damageType, skill.targetShape].filter(Boolean).join(' · ') || '—' },
      { label: archetype ? '流派 / 标签' : '标签', value: [archetype].concat(tags).filter(Boolean).join(' / ') || '—' },
    ],
    effectsText: effects.length
      ? '效果：' + effects.slice(0, 4).join('；') + (effects.length > 4 ? '；等 ' + effects.length + ' 条' : '')
      : '',
  };
}

function buildOutputs(mode, computed) {
  const { state, result, combo } = computed;
  const classId = normalizeClassId(computed.classId);
  const computedMetric = normalizeMetric(mode, classId, computed.metric);
  const useCombo = Boolean(combo) && computedMetric === 'combo' && comboAvailable(mode, classId);
  const ui = computed.ui || {};
  const resultView = buildResultView(computed);
  const skill = state.skill;
  const target = state.target;
  const targetLabel = (engine.TARGET_LABELS && engine.TARGET_LABELS[target.preset]) || target.preset || '';
  const cooldown = Number(result.cooldownSeconds || skill.cooldownSeconds || 0);
  const valid = result.valid !== false;
  const comboView = useCombo && combo ? combo : {};
  const skillMeta = buildSkillMeta(state);
  return Object.assign({}, resultView, {
    skillName: skill.name,
    skillLevelDisplay: String(skill.level),
    skillCooldownText: fmt(cooldown, 0),
    skillMetaRows: skillMeta.rows,
    skillEffectsText: skillMeta.effectsText,
    breakdown: buildBreakdownView(computed),
    segmentsCard: buildSegmentsCard(computed),
    recommendations: buildRecommendations(state, result),
    targetMeta: buildTargetMeta(mode, ui, computed),
    targetText: (targetLabel || '目标') + ' · ' + fmt(target.level, 0) + ' 级',
    hasCombo: useCombo,
    comboName: useCombo ? (comboView.comboName || '三星云一键连招') : '',
    comboDurationText: useCombo && comboView.durationSeconds !== undefined ? fmt(comboView.durationSeconds, 0) : '—',
    comboTotalText: useCombo && comboView.totalDamage !== undefined ? fmt(comboView.totalDamage, 0) : '—',
    comboDpsText: useCombo && comboView.dps !== undefined ? fmt(comboView.dps, 1) : '—',
    studyCoverageText: useCombo ? fmt((Number(comboView.studyCoverage) || 0) * 100, 1) + '%' : '—',
    statusText: valid ? '计算正常 · 结果随当前面板 / 技能 / 目标实时更新' : '当前输入无效，请检查技能等级或面板数值',
    statusWarn: !valid,
    engineVersion: engine.ENGINE_VERSION || '',
    rawSingle: result.totalDamage,
    rawComboDps: useCombo ? combo.dps : null,
    rawComboTotal: useCombo ? combo.totalDamage : null,
  });
}

module.exports = {
  STORAGE_VERSION,
  PVE_TARGET_IDS,
  PVP_TARGET_IDS,
  CLASS_OPTIONS,
  ATTACK_MODE_OPTIONS,
  FLAG_DEFS,
  SKILL_EXTRA_DEFS,
  TALENT_PATH_OPTIONS,
  SEAL_SLOTS,
  CONDITION_LABELS,
  TARGET_NUMERIC_KEYS,
  TARGET_COMPARE_KEYS,
  TARGET_FIELD_DEFS,
  TARGET_HINTS,
  targetsFor,
  skillsFor,
  skillLookup,
  defaultSkillForClass,
  classFromPath,
  comboAvailable,
  defaultMetric,
  normalizeMetric,
  metricLabelFor,
  rankForSkill,
  defaultSkillFlags,
  normalizeSkillFlags,
  normalizeTalents,
  normalizeSeals,
  defaultUi,
  normalizeTarget,
  loadControls,
  serializeControls,
  buildSkillState,
  buildState,
  computeAll,
  applyTargetPreset,
  applyTargetLevel,
  parseTargetField,
  parseSkillFlag,
  buildTargetFields,
  buildTalentView,
  buildSealsView,
  buildUiData,
  metricOptions,
  buildResultView,
  buildBreakdownView,
  buildSegmentRows,
  buildComboRows,
  buildSegmentsCard,
  buildRecommendations,
  buildTargetMeta,
  buildSkillMeta,
  buildOutputs,
};
