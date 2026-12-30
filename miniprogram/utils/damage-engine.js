// Pigent 伤害引擎（学徒 / 魔女）—— 纯计算，无 DOM 依赖。
// 公式移植自目标站 82ba6c9:public/damage-tools/（app-v253.min.js 的 ve / at / Ye / lt 等），
// 界面、品牌、图片与样式不在此模块内。数据见 ./damage-engine-data.js，API 契约见 docs/damage-engine-api.md。
/* eslint-disable */

const { PLAYER_DEFAULTS, DEFAULT_TALENTS, DEFAULT_SEALS, MAX_SKILL_LEVEL, TARGET_LABELS, DEFAULT_TARGET_LEVELS, TARGET_PRESETS, TARGET_TABLES, PVP_TARGET_TEMPLATES, PVE_TARGET_TEMPLATES, TALENT_TREES, COMBO_PRESETS, SEAL_SLOTS, SEALS, SKILLS, NORMALIZED_STEPS, EXTENDED_STEPS } = require('./damage-engine-data.js');


const ENGINE_VERSION = 1;
const MODES = Object.freeze(['pve', 'pvp']);
const DEFAULT_SKILL_ID = 'nebula_aria';
const DEFAULT_SKILL_LEVEL = 49;
const DEFAULT_TARGET_ID = 'hardEmperor';
const DEFAULT_PVP_TARGET_ID = 'standardPlayer';
const DEFAULT_ATTACK_MODE = 'mid';
const DEFAULT_COMBO_ID = 'three_nebula';
const TARGET_MAX_LEVEL = 500;

const SKILL_BY_ID = new Map(SKILLS.map(s => [s.id, s]));
const SEAL_BY_ID = new Map(SEALS.map(s => [s.id, s]));
const TARGET_STAT_KEYS = [
  'armor', 'defense', 'block', 'antiCrit', 'critDamageReduction', 'skillResist', 'specialDefense',
  'suppressionResistance', 'damageReduction', 'damageAvoidance', 'crossImmunity', 'finalDamageResist',
  'leaderWeakness', 'weakpoint', 'defenseCorrection', 'healingAmplify',
];

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function cloneValue(v) {
  if (Array.isArray(v)) return v.map(cloneValue);
  if (isPlainObject(v)) {
    const out = {};
    for (const k of Object.keys(v)) out[k] = cloneValue(v[k]);
    return out;
  }
  return v;
}

function deepMerge(base, patch) {
  const out = isPlainObject(base) ? cloneValue(base) : {};
  if (!isPlainObject(patch)) return out;
  for (const k of Object.keys(patch)) {
    const val = patch[k];
    if (val === undefined) continue;
    if (isPlainObject(val) && isPlainObject(out[k])) out[k] = deepMerge(out[k], val);
    else out[k] = cloneValue(val);
  }
  return out;
}

function num(v, fallback = 0) {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'string' && v.trim() === '') return fallback;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (s === '' || s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
    if (s === 'true' || s === '1' || s === 'on' || s === 'yes') return true;
  }
  return Boolean(v);
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function pct(v) {
  return num(v, 0) / 100;
}

function resolveMode(mode) {
  if (mode === undefined || mode === null) return 'pve';
  if (mode === 'pve' || mode === 'pvp') return mode;
  throw new RangeError(`[damage-engine] mode 必须是 "pve" 或 "pvp"，收到：${String(mode)}`);
}

/** 战斗等级 E(level)，与目标站一致。 */
function battleLevel(level) {
  const t = Math.max(1, Math.floor(num(level, 1)));
  if (t <= 10) return 1;
  if (t <= 29) return 2;
  if (t <= 40) return 3;
  if (t <= 44) return 4;
  if (t <= 48) return 5;
  if (t <= 53) return 6;
  if (t <= 56) return 7;
  if (t === 57) return 8;
  if (t <= 59) return 9;
  if (t <= 61) return 10;
  if (t === 62) return 11;
  if (t === 63) return 12;
  if (t === 64) return 13;
  if (t === 65) return 14;
  if (t === 66) return 15;
  if (t === 67) return 16;
  if (t === 68) return 17;
  if (t === 69) return 18;
  if (t <= 70) return 19;
  if (t <= 72) return 20;
  if (t === 73) return 21;
  if (t <= 75) return 22;
  if (t <= 77) return 23;
  if (t <= 79) return 24;
  if (t === 80) return 25;
  return t - 81 + 26;
}

/** 面板等级对应的旧版“战斗等级档位” C(level)（原站用于展示，不参与伤害）。 */
function playerCombatLevel(level) {
  const t = Math.max(1, Math.floor(num(level, 1)));
  if (t < 40) return 9;
  if (t <= 46) return 14;
  if (t <= 56) return 20;
  if (t <= 66) return 25;
  if (t <= 69) return 29;
  return 45;
}

function battleCoefficient(level) {
  return level > 45 ? 0.48 * (level - 45) + 50.4 : 1.12 * level;
}

// ---------------------------------------------------------------------------
// 技能 / 封印物 / 目标 数据访问
// ---------------------------------------------------------------------------

/** 取技能数据深拷贝；未知 id 按原站规则回退到 SKILLS[0]（nebula_aria）。 */
function getSkill(id) {
  const found = SKILL_BY_ID.get(id);
  return cloneValue(found || SKILLS[0]);
}

/** 按职业 / 关键字筛选技能（返回深拷贝）。 */
function listSkills(filter = {}) {
  const classId = filter && filter.classId ? String(filter.classId) : '';
  const query = filter && filter.query ? String(filter.query).trim().toLowerCase() : '';
  return SKILLS
    .filter(s => {
      if (classId && (s.classId || 'apprentice') !== classId) return false;
      if (!query) return true;
      const hay = [s.id, s.name, s.category, s.archetypeLabel, ...(s.tags || []), ...(s.specialEffects || [])]
        .filter(Boolean).join(' ').toLowerCase();
      return hay.includes(query);
    })
    .map(cloneValue);
}

/** 取封印物数据深拷贝；未知 id 返回 null。 */
function getSeal(id) {
  if (id === undefined || id === null || id === '') return null;
  const found = SEAL_BY_ID.get(String(id));
  return found ? cloneValue(found) : null;
}

/** 列出某一分支的天赋 id（默认 flash）。 */
function listTalentIds(path = 'flash') {
  const tree = TALENT_TREES[path] || {};
  const ids = [];
  for (const tier of Object.keys(tree)) {
    for (const item of tree[tier] || []) if (item && item.id) ids.push(item.id);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// 目标预设
// ---------------------------------------------------------------------------

function clampTargetLevel(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(TARGET_MAX_LEVEL, Math.max(1, Math.floor(n)));
}

function nearestTableLevel(tableName, level) {
  const table = TARGET_TABLES[tableName] || TARGET_TABLES.standardBoss;
  const keys = Object.keys(table).map(Number).sort((a, b) => a - b);
  if (!keys.length) return 90;
  return keys.reduce((best, k) => (Math.abs(k - level) < Math.abs(best - level) ? k : best), keys[0]);
}

function emptyTarget(preset, combatType, level, sourceLevel) {
  return {
    preset,
    combatType,
    level,
    sourceLevel,
    armor: 0,
    defense: 0,
    block: 0,
    antiCrit: 0,
    critDamageReduction: 0,
    skillResist: 0,
    specialDefense: 0,
    suppressionResistance: 0,
    damageReduction: 0,
    damageAvoidance: 0,
    crossImmunity: 0,
    finalDamageResist: 0,
    leaderWeakness: 0,
    weakpoint: 0,
    defenseCorrection: 1,
    healingAmplify: 0,
  };
}

function buildTableTarget(tableName, level, preset, combatType, fallbackLevel) {
  const snapped = nearestTableLevel(tableName, clampTargetLevel(level, fallbackLevel));
  const row = (TARGET_TABLES[tableName] || {})[snapped] || [];
  // 两张表的列顺序不同（与原站 targetFromPreset 一致）：
  // standardPlayer: [defense, armor, skillResist, antiCrit, critDamageReduction, block, damageReduction, damageAvoidance, finalDamageResist, specialDefense]
  // standardBoss:   [defense, armor, block, antiCrit, critDamageReduction, skillResist]
  const isPlayerTable = tableName === 'standardPlayer';
  return {
    preset,
    combatType,
    level: snapped,
    sourceLevel: snapped,
    armor: num(row[1]),
    defense: num(row[0]),
    block: num(isPlayerTable ? row[5] : row[2]),
    antiCrit: num(row[3]),
    critDamageReduction: num(row[4]),
    skillResist: num(isPlayerTable ? row[2] : row[5]),
    specialDefense: isPlayerTable ? num(row[9]) : 0,
    suppressionResistance: 0,
    damageReduction: isPlayerTable ? num(row[6]) : 0,
    damageAvoidance: isPlayerTable ? num(row[7]) : 0,
    crossImmunity: 0,
    finalDamageResist: isPlayerTable ? num(row[8]) : 0,
    leaderWeakness: 0,
    weakpoint: 0,
    defenseCorrection: 1,
    healingAmplify: 0,
  };
}

/**
 * 按目标预设生成目标对象（与 state.target 同结构）。
 * presetId: hardEmperor | standardBoss | standardPlayer | s2MidPlayer | s2HighPlayer |
 *           chaosFairyTale | redemptionTempleUpper | redemptionTempleLower | custom
 * 未知预设回退 standardBoss 并取最近等级。
 */
function createTarget(presetId = DEFAULT_TARGET_ID, level, options = {}) {
  const preset = typeof presetId === 'string' && presetId ? presetId : DEFAULT_TARGET_ID;
  const opts = isPlainObject(options) ? options : {};
  const overrideCombatType = opts.combatType === 'pve' || opts.combatType === 'pvp' ? opts.combatType : null;
  const defaults = DEFAULT_TARGET_LEVELS || {};

  if (preset === 'hardEmperor') {
    const raw = clampTargetLevel(level, defaults.hardEmperor || 100);
    const snapped = nearestTableLevel('standardBoss', raw);
    const base = buildTableTarget('standardBoss', snapped, 'hardEmperor', 'pve', defaults.hardEmperor || 100);
    // 原站 hardEmperor 会保留输入等级（如 103），但属性取最近表项（100）。
    return Object.assign(base, { preset: 'hardEmperor', sourceLevel: raw, level: raw, antiCrit: 0, combatType: overrideCombatType || 'pve' });
  }
  if (preset === 'standardPlayer') {
    const target = buildTableTarget('standardPlayer', level, 'standardPlayer', 'pvp', defaults.standardPlayer || 90);
    target.combatType = overrideCombatType || 'pvp';
    return target;
  }
  if (preset === 'standardBoss') {
    const target = buildTableTarget('standardBoss', level, 'standardBoss', 'pve', defaults.standardBoss || 90);
    target.combatType = overrideCombatType || 'pve';
    return target;
  }
  if (Object.prototype.hasOwnProperty.call(PVP_TARGET_TEMPLATES, preset)) {
    const tpl = PVP_TARGET_TEMPLATES[preset];
    const lvl = clampTargetLevel(level, defaults[preset] || tpl.level || 90);
    return Object.assign(emptyTarget(preset, overrideCombatType || 'pvp', lvl, lvl), {
      name: tpl.name,
      armor: num(tpl.armor),
      defense: num(tpl.defense),
      block: num(tpl.block),
      antiCrit: num(tpl.antiCrit),
      skillResist: num(tpl.skillResist),
      damageReduction: num(tpl.damageReduction),
      finalDamageResist: num(tpl.finalDamageResist),
      explicitStats: true,
    });
  }
  if (Object.prototype.hasOwnProperty.call(PVE_TARGET_TEMPLATES, preset)) {
    const tpl = PVE_TARGET_TEMPLATES[preset];
    const lvl = clampTargetLevel(level, defaults[preset] || tpl.baseLevel || 100);
    return Object.assign(emptyTarget(preset, overrideCombatType || 'pve', lvl, lvl), {
      bossName: tpl.bossName,
      armor: num(tpl.armor),
      defense: num(tpl.defense),
      block: num(tpl.block),
      antiCrit: num(tpl.antiCrit),
      critDamageReduction: num(tpl.critDamageReduction),
      skillResist: num(tpl.skillResist),
      explicitStats: true,
    });
  }
  if (preset === 'custom') {
    const target = buildTableTarget('standardBoss', level, 'custom', 'pve', defaults.custom || 68);
    target.combatType = overrideCombatType || 'pve';
    return target;
  }
  // 未知预设：回退 standardBoss 最近等级（与原站一致）。
  const target = buildTableTarget('standardBoss', level, 'standardBoss', 'pve', defaults.standardBoss || 90);
  target.combatType = overrideCombatType || 'pve';
  return target;
}

/** 返回切换目标预设后的新状态（不修改原状态）。 */
function applyTargetPreset(state, presetId, level) {
  if (!isPlainObject(state)) throw new TypeError('[damage-engine] applyTargetPreset(state) 需要状态对象');
  const target = createTarget(presetId, level);
  const next = cloneValue(state);
  next.target = target;
  next.targetPreset = target.preset;
  next.mode = target.combatType;
  return next;
}

// ---------------------------------------------------------------------------
// 默认状态与归一化
// ---------------------------------------------------------------------------

function defaultSkillState() {
  const base = cloneValue(SKILL_BY_ID.get(DEFAULT_SKILL_ID) || SKILLS[0]);
  return Object.assign(base, {
    level: base.level || DEFAULT_SKILL_LEVEL,
    studyBuff: false,
    footprintBuff: false,
    starryInvite: false,
    groupStarCage: false,
    hitTargets: 1,
    fullTargets: 1,
    factionBase: 1,
    comboBonus: 0,
  });
}

function baseState(mode) {
  const target = createTarget(mode === 'pvp' ? DEFAULT_PVP_TARGET_ID : DEFAULT_TARGET_ID);
  return {
    version: ENGINE_VERSION,
    mode,
    attackMode: DEFAULT_ATTACK_MODE,
    player: cloneValue(PLAYER_DEFAULTS),
    target,
    targetPreset: target.preset,
    skill: defaultSkillState(),
    talents: cloneValue(DEFAULT_TALENTS),
    seals: cloneValue(DEFAULT_SEALS),
    materialSkillLevelBonus: 0,
  };
}

function normalizeAttackMode(v) {
  return v === 'min' || v === 'max' || v === 'mid' ? v : DEFAULT_ATTACK_MODE;
}

function normalizeSkill(raw) {
  const src = isPlainObject(raw) ? raw : {};
  const rawId = typeof src.id === 'string' && src.id ? src.id : DEFAULT_SKILL_ID;
  // 未知 id 且没有自带 components 时，按原站 GameData.getSkill 规则回退到 nebula_aria（含 id 本身）。
  const id = SKILL_BY_ID.has(rawId) || Array.isArray(src.components) ? rawId : DEFAULT_SKILL_ID;
  let base;
  if (SKILL_BY_ID.has(id)) base = cloneValue(SKILL_BY_ID.get(id));
  else if (Array.isArray(src.components)) {
    base = {
      id, name: src.name || id, category: src.category || '', level: 1, studyBuff: false, cooldownSeconds: 0,
      damageType: '', targetShape: '', tags: [], components: [], specialEffects: [],
    };
  } else base = cloneValue(SKILL_BY_ID.get(DEFAULT_SKILL_ID) || SKILLS[0]);
  const skill = deepMerge(base, Object.assign({}, src, { id }));
  skill.id = id;
  skill.hitTargets = num(skill.hitTargets, 1);
  skill.fullTargets = num(skill.fullTargets, 1);
  skill.factionBase = num(skill.factionBase, 1);
  skill.comboBonus = num(skill.comboBonus, 0);
  skill.cooldownSeconds = Math.max(0, num(skill.cooldownSeconds, 0));
  skill.studyBuff = toBool(skill.studyBuff);
  skill.footprintBuff = toBool(skill.footprintBuff);
  skill.starryInvite = toBool(skill.starryInvite);
  skill.groupStarCage = toBool(skill.groupStarCage);
  skill.rank = num(skill.rank, 1);
  const fallbackLevel = num(base.level, 1);
  skill.level = clamp(Math.round(num(skill.level, fallbackLevel)), 1, MAX_SKILL_LEVEL);
  if (Array.isArray(skill.components)) {
    skill.components = skill.components.filter(isPlainObject).map(c => {
      const comp = Object.assign({}, c);
      comp.baseDamage = Math.max(0, num(comp.baseDamage, 0));
      comp.attackCoefficient = Math.max(0, num(comp.attackCoefficient, 0));
      comp.condition = typeof comp.condition === 'string' && comp.condition ? comp.condition : 'always';
      comp.hitCount = Math.max(1, Math.round(num(comp.hitCount, 1)));
      comp.probability = num(comp.probability, 1);
      if (comp.baseDamageByLevel && comp.baseDamageByLevel[skill.level] !== undefined) {
        comp.baseDamage = Math.max(0, num(comp.baseDamageByLevel[skill.level], 0));
      }
      return comp;
    });
  } else skill.components = [];
  return skill;
}

// 合并 skill 覆盖：切换 id 时以目标技能自身数据为底（避免残留默认星云组件）。
function mergeSkillOverride(currentSkill, patch) {
  const cur = isPlainObject(currentSkill) ? currentSkill : {};
  const patchObj = isPlainObject(patch) ? patch : {};
  const id = typeof patchObj.id === 'string' && patchObj.id
    ? patchObj.id
    : (typeof cur.id === 'string' && cur.id ? cur.id : DEFAULT_SKILL_ID);
  let base;
  if (SKILL_BY_ID.has(id)) base = cloneValue(SKILL_BY_ID.get(id));
  else if (cur.id === id && Array.isArray(cur.components)) base = cloneValue(cur);
  else if (Array.isArray(patchObj.components)) base = {};
  else base = cloneValue(cur);
  return deepMerge(base, patchObj);
}

function normalizeStateInternal(state, mode) {
  if (!isPlainObject(state)) throw new TypeError('[damage-engine] state 必须是对象');
  const resolvedMode = mode === undefined || mode === null
    ? resolveMode(state.mode === undefined ? (state.target && state.target.combatType) : state.mode)
    : resolveMode(mode);
  const base = baseState(resolvedMode);
  const next = base;

  if (isPlainObject(state.player)) next.player = deepMerge(base.player, state.player);
  for (const k of Object.keys(PLAYER_DEFAULTS)) next.player[k] = num(next.player[k], PLAYER_DEFAULTS[k]);
  next.player.level = Math.max(1, Math.floor(next.player.level));
  next.player.attackMin = Math.max(0, next.player.attackMin);
  next.player.attackMax = Math.max(0, next.player.attackMax);

  if (isPlainObject(state.talents)) {
    next.talents = deepMerge(base.talents, state.talents);
    // selections 按分支整体替换（传入 {flash:{}} 表示清空该分支，而不是与默认合并）。
    if (isPlainObject(state.talents.selections)) {
      const selections = cloneValue(base.talents.selections || {});
      for (const path of Object.keys(state.talents.selections)) {
        selections[path] = cloneValue(state.talents.selections[path]);
      }
      next.talents.selections = selections;
    }
  }
  next.talents.path = typeof next.talents.path === 'string' && next.talents.path ? next.talents.path : 'flash';
  next.talents.sequenceLevel = num(next.talents.sequenceLevel, DEFAULT_TALENTS.sequenceLevel);
  next.talents.starEnergy = num(next.talents.starEnergy, DEFAULT_TALENTS.starEnergy);
  if (!isPlainObject(next.talents.selections)) next.talents.selections = {};
  next.talents.userAdjusted = toBool(next.talents.userAdjusted);

  if (isPlainObject(state.seals)) next.seals = deepMerge(base.seals, state.seals);
  for (const slot of ['attack', 'defense', 'special']) {
    next.seals[slot] = next.seals[slot] === undefined || next.seals[slot] === null ? '' : String(next.seals[slot]);
  }

  next.attackMode = normalizeAttackMode(state.attackMode);
  next.materialSkillLevelBonus = Math.max(0, num(state.materialSkillLevelBonus, 0));

  // 目标：支持传完整对象、只传 { preset, level } 或只传 targetPreset。
  const rawTarget = isPlainObject(state.target) ? state.target : null;
  const presetOnly = !rawTarget && typeof state.targetPreset === 'string' && state.targetPreset;
  if (presetOnly) {
    next.target = createTarget(state.targetPreset, state.targetLevel);
  } else if (rawTarget) {
    const preset = typeof rawTarget.preset === 'string' && rawTarget.preset ? rawTarget.preset : null;
    const hasStats = TARGET_STAT_KEYS.some(k => rawTarget[k] !== undefined);
    let targetBase;
    if (preset && (!hasStats || preset !== base.target.preset)) {
      targetBase = createTarget(preset, rawTarget.level !== undefined ? rawTarget.level : rawTarget.sourceLevel);
    } else targetBase = base.target;
    next.target = deepMerge(targetBase, rawTarget);
  } else next.target = base.target;
  next.target.combatType = resolvedMode; // mode 优先，避免专攻/压制取错
  next.target.preset = (rawTarget && rawTarget.preset) || state.targetPreset || next.target.preset || base.target.preset;
  next.targetPreset = next.target.preset;
  // 目标数值清洗：纯数字字段回退 0；防御/护甲/格挡等按原站公式处理。
  for (const k of TARGET_STAT_KEYS) {
    const fallback = k === 'defenseCorrection' ? 1 : 0;
    next.target[k] = num(next.target[k], fallback);
  }
  next.target.level = Math.max(1, Math.floor(num(next.target.level, next.target.sourceLevel ?? 90)));
  next.target.combatType = resolvedMode;

  next.skill = normalizeSkill(state.skill);
  next.mode = resolvedMode;
  next.version = ENGINE_VERSION;
  return next;
}

/** 归一化状态（纯函数）：补齐默认值、清洗非法数值。主要供调试/测试使用。 */
function normalizeState(state, mode) {
  return normalizeStateInternal(state, mode);
}

function validateOverrides(overrides) {
  if (overrides === undefined || overrides === null) return {};
  if (!isPlainObject(overrides)) throw new TypeError('[damage-engine] overrides 必须是对象');
  return overrides;
}

/**
 * 创建默认伤害状态。
 * @param {'pve'|'pvp'} [mode='pve']
 * @param {object} [overrides] 深合并到默认状态；支持 { player, target, targetPreset, targetLevel, skill, talents, seals, attackMode }
 */
function createDamageState(mode = 'pve', overrides = {}) {
  const resolvedMode = resolveMode(mode);
  const patch = validateOverrides(overrides);
  const state = baseState(resolvedMode);
  const rest = Object.assign({}, patch);
  delete rest.targetPreset;
  delete rest.targetLevel;
  delete rest.target;
  delete rest.mode;
  delete rest.version;
  delete rest.skill;
  delete rest.talents;

  if (patch.targetPreset) {
    state.target = createTarget(patch.targetPreset, patch.targetLevel);
    state.targetPreset = state.target.preset;
  } else if (patch.targetLevel !== undefined) {
    state.target = createTarget(resolvedMode === 'pvp' ? DEFAULT_PVP_TARGET_ID : DEFAULT_TARGET_ID, patch.targetLevel);
    state.targetPreset = state.target.preset;
  }
  if (isPlainObject(patch.target)) {
    const tr = patch.target;
    const hasStats = TARGET_STAT_KEYS.some(k => tr[k] !== undefined);
    if (tr.preset && !hasStats) {
      state.target = createTarget(tr.preset, tr.level !== undefined ? tr.level : tr.sourceLevel);
      state.targetPreset = state.target.preset;
      const copy = Object.assign({}, tr);
      delete copy.preset;
      delete copy.level;
      delete copy.sourceLevel;
      delete copy.combatType;
      state.target = deepMerge(state.target, copy);
    } else {
      state.target = deepMerge(state.target, tr);
      if (tr.preset) state.targetPreset = tr.preset;
    }
  }
  const merged = deepMerge(state, rest);
  if (isPlainObject(patch.skill)) merged.skill = mergeSkillOverride(merged.skill, patch.skill);
  if (isPlainObject(patch.talents)) {
    const talents = deepMerge(merged.talents, patch.talents);
    if (isPlainObject(patch.talents.selections)) {
      const selections = cloneValue(merged.talents.selections || {});
      for (const path of Object.keys(patch.talents.selections)) {
        selections[path] = cloneValue(patch.talents.selections[path]);
      }
      talents.selections = selections;
    }
    merged.talents = talents;
  }
  merged.mode = resolvedMode;
  return normalizeStateInternal(merged, resolvedMode);
}

// ---------------------------------------------------------------------------
// 单技能计算
// ---------------------------------------------------------------------------

function effectOf(seal, type) {
  if (!seal || !Array.isArray(seal.effects)) return null;
  return seal.effects.find(e => e && e.type === type) || null;
}

function effectUptime(effect) {
  const duration = num(effect && effect.durationSeconds, 0);
  const cooldown = num(effect && effect.cooldownSeconds, 0);
  return cooldown > 0 ? clamp(duration / cooldown, 0, 1) : 0;
}

function computeSealMultiplier(state, skillId) {
  let a = 1;
  const attackSeal = getSeal(state.seals.attack);
  if (attackSeal) {
    const suppression = effectOf(attackSeal, 'soulSuppression');
    if (suppression) a *= 1 + pct(suppression.value) * effectUptime(suppression);
    if (String(skillId).startsWith('seal_writhing_hunger')) a *= 1.25;
    const cdr = effectOf(attackSeal, 'cooldownRecoveryPerSecond');
    const speed = effectOf(attackSeal, 'attackSpeed');
    const buff = effectOf(attackSeal, 'buffDuration');
    const buffRatio = clamp(num(buff && buff.value, 20) / 60, 0, 1);
    if (cdr && skillId !== 'flash_strike') {
      const rate = num(cdr.value) * buffRatio;
      a *= 1 / Math.max(0.1, 1 - rate);
    }
    if (speed && skillId === 'flash_strike') a *= 1 + pct(speed.value) * buffRatio;
  }
  const specialSeal = getSeal(state.seals.special);
  if (specialSeal) {
    const inc = effectOf(specialSeal, 'increaseDamage');
    if (inc) a *= 1 + pct(inc.value) * effectUptime(inc);
    const backwater = effectOf(specialSeal, 'backwaterBattle');
    const crossbow = effectOf(specialSeal, 'strongCrossbowEnd');
    if (backwater && skillId === 'flash_strike') {
      a *= (1 + pct(backwater.value) + (1 + pct(crossbow ? crossbow.value : -50))) / 2;
    }
  }
  return clamp(a, 0.1, 5);
}

function getTalentIds(talents) {
  const path = talents && talents.path ? talents.path : 'flash';
  const selections = (talents && talents.selections && talents.selections[path]) || {};
  const minLevel = num(talents && talents.sequenceLevel, 8);
  const out = [];
  for (const [key, value] of Object.entries(selections)) {
    if (Number(key) >= minLevel) {
      const list = Array.isArray(value) ? value : [value];
      for (const id of list) if (id) out.push(id);
    }
  }
  return out;
}

function componentConditionSatisfied(skill, comp, state) {
  switch (comp.condition) {
    case 'study': return Boolean(skill.studyBuff);
    case 'noStudy': return !skill.studyBuff;
    case 'footprint': return Boolean(skill.footprintBuff);
    case 'noFootprint': return !skill.footprintBuff;
    case 'stackDoorTalent':
      return Boolean(skill.starryInvite && num(state.talents && state.talents.starEnergy, 0) >= num(comp.minimumEnergy, 6));
    case 'spaceCageTalent':
      return Boolean(skill.groupStarCage);
    default: return true;
  }
}

function computeContext(state, mode, skill) {
  const player = state.player;
  const target = state.target;
  const talentIds = getTalentIds(state.talents);
  const hasTalent = id => talentIds.includes(id);

  const playerBL = battleLevel(player.level);
  const targetBL = battleLevel(target.level);
  const level = Math.min(playerBL, targetBL);

  const studyBlink = Boolean(skill.studyBuff && hasTalent('blink'));
  const attackMin = Math.max(0, num(player.attackMin, 0));
  const attackMax = Math.max(0, num(player.attackMax, 0));
  const attackMode = state.attackMode;
  const attackBase = attackMode === 'min' ? attackMin : attackMode === 'max' ? attackMax : (attackMin + attackMax) / 2;
  const attack = attackBase + (studyBlink ? 2352 : 0);

  // 破甲差（原站 ue）
  const breakArmor = num(player.breakArmor, 0);
  const armor = Math.max(0, num(target.armor, 0));
  const breakDiff = armor <= breakArmor
    ? (breakArmor - armor) / 3
    : breakArmor <= armor / 4
      ? 2 * breakArmor - armor
      : 2 * (breakArmor - armor) / 3;

  const ownSpecial = mode === 'pvp' ? num(player.pathSpecialAttack, 0) : num(player.monsterSpecialAttack, 0);
  const specialDiff = Math.max(0, ownSpecial - num(target.specialDefense, 0));

  // 防御
  const effectiveDefense = Math.max(0, num(target.defense, 0) - num(player.breakDefenseFlat, 0))
    * (1 - clamp(pct(player.breakDefensePercent), 0, 1));
  const defenseRate = clamp(0.85 * effectiveDefense / (effectiveDefense + 31.68 * level), 0.25, 0.8);
  const defenseMultiplier = 1 - defenseRate;
  const targetDefense = Math.max(0, num(target.defense, 0));
  const targetDefenseRate = clamp(0.85 * targetDefense / (targetDefense + 31.68 * level), 0.25, 0.8);
  const breakDefenseFlat = Math.max(0, num(player.breakDefenseFlat, 0));
  const ownBreakDefenseRate = 0.85 * breakDefenseFlat / (breakDefenseFlat + 31.68 * level);

  // 技能增强
  const skillBoost = num(player.skillBoost, 0) + (studyBlink ? 490 : 0);
  const rawSkillIncreaseRate = 0.025 * (skillBoost - num(target.skillResist, 0)) / level;
  const enhanceMultiplier = 1 + clamp(rawSkillIncreaseRate, -0.95, 1.5);

  // 暴击 / 穿刺 / 格挡
  const coefficient = battleCoefficient(level);
  const critDiff = num(player.crit, 0) - num(target.antiCrit, 0);
  const critRate = clamp((2 * critDiff + 45 * coefficient) / (critDiff + 180 * coefficient), 0.05, 0.75);
  const penetrationDiff = num(player.penetration, 0) - num(target.block, 0);
  const penetrationRate = clamp((1.5 * penetrationDiff + 135 * coefficient) / (penetrationDiff + 180 * coefficient), 0.25, 1);
  const blockRate = 1 - penetrationRate;
  const critMultiplier = clamp(pct(player.critDamage) - pct(target.critDamageReduction), 1.25, 2.5);
  const critProbability = (1 - blockRate) * critRate;
  const normalProbability = (1 - blockRate) * (1 - critRate);
  const blockProbability = blockRate;
  const expectedMultiplier = 0.3 * blockProbability + critProbability * critMultiplier + normalProbability;
  const blockContribution = 0.3 * blockProbability;
  const critContribution = critProbability * critMultiplier;
  const normalContribution = normalProbability;
  const contributionTotal = blockContribution + critContribution + normalContribution;
  const critDamageShare = contributionTotal > 0 ? critContribution / contributionTotal : 0;
  const blockDamageShare = contributionTotal > 0 ? blockContribution / contributionTotal : 0;
  const normalDamageShare = contributionTotal > 0 ? normalContribution / contributionTotal : 0;

  // 百分比乘区
  const ownSuppression = mode === 'pvp' ? num(player.pathSuppression, 0) : num(player.monsterSuppression, 0);
  const suppressionMultiplier = num(skill.factionBase, 1) * Math.max(0, 1 + pct(ownSuppression) - pct(target.suppressionResistance));
  const increaseMultiplier = Math.max(0, 1 + pct(skill.comboBonus) + pct(player.increaseDamage) - pct(target.damageReduction));
  const deepenMultiplier = Math.max(0, 1 + pct(player.deepenDamage) - pct(target.damageAvoidance));
  const crossMultiplier = Math.max(0, 1 + pct(player.crossDamage) - pct(target.crossImmunity));
  const weakpointMultiplier = 1 + pct(target.weakpoint);
  const hitTargets = num(skill.hitTargets, 1);
  const fullTargets = num(skill.fullTargets, 1);
  const targetCoefficient = hitTargets <= fullTargets ? 1 : Math.max(0.08, fullTargets / hitTargets);
  const monsterCorrection = (1 + pct(target.leaderWeakness)) * num(player.attackCorrection, 1) * num(target.defenseCorrection, 1);
  const finalFlat = num(player.finalDamageIncrease, 0) - num(target.finalDamageResist, 0);
  const sealMultiplier = computeSealMultiplier(state, skill.id);
  const globalMultiplier = suppressionMultiplier * increaseMultiplier * deepenMultiplier * expectedMultiplier
    * crossMultiplier * weakpointMultiplier * targetCoefficient * monsterCorrection * sealMultiplier;

  // 能量
  const energyCap = skill.energyScaling
    ? Math.max(1, num(skill.energyScaling.maximum, 10))
    : (num(state.talents && state.talents.sequenceLevel, 8) >= 9 && hasTalent('recorder') ? 10 : 5);
  const energyMultiplier = skill.energyScaling
    ? 1 + Math.max(0, clamp(num(player.starEnergy, skill.energyScaling.minimum || 0), 0, energyCap) - num(skill.energyScaling.minimum, 0))
      * num(skill.energyScaling.bonusPerPoint, 0) / 100
    : 1;

  // 全技能天赋倍率
  let talentMultiplier = 1;
  if (hasTalent('afterimage') || hasTalent('spirit_walker')) talentMultiplier *= skill.id === 'stack_door' ? 1.075 : 1.05;
  if (skill.id === 'spirit_travel' && hasTalent('spirit_walker')) talentMultiplier *= 1.1;

  return {
    state, mode, skill, player, target, talentIds, hasTalent, studyBlink,
    playerBattleLevel: playerBL, targetBattleLevel: targetBL, battleLevel: level,
    attack, attackMin, attackMax, attackMode,
    breakDiff, specialDiff, effectiveDefense, defenseRate, defenseMultiplier,
    targetDefenseRate, ownBreakDefenseRate,
    rawSkillIncreaseRate, enhanceMultiplier,
    coefficient, critDiff, critRate, critMultiplier, critProbability, blockProbability, normalProbability,
    penetrationDiff, penetrationRate, blockRate, expectedMultiplier,
    critDamageShare, blockDamageShare, normalDamageShare,
    suppressionMultiplier, increaseMultiplier, deepenMultiplier, crossMultiplier, weakpointMultiplier,
    targetCoefficient, monsterCorrection, finalFlat, sealMultiplier, globalMultiplier,
    energyCap, energyMultiplier, talentMultiplier,
  };
}

function componentTalentMultiplier(ctx, comp) {
  const skill = ctx.skill;
  let m = 1;
  if (skill.id === 'flash_strike' && comp.condition === 'footprint' && ctx.hasTalent('blink')) m *= 1.5;
  if (skill.id === 'space_cage' && comp.id === 'coordination') {
    let stacks = 0;
    if (ctx.hasTalent('afterimage')) stacks += 1;
    if (ctx.hasTalent('infinite_cage')) stacks += 1;
    m *= 1 + stacks;
  }
  return m;
}

function componentEnergyMultiplier(ctx, comp) {
  if (!comp.energyScaling) return ctx.energyMultiplier;
  const scaling = comp.energyScaling;
  const cap = num(scaling.maximum, ctx.energyCap);
  return 1 + Math.max(0, clamp(num(ctx.player.starEnergy, scaling.minimum || 0), 0, cap) - num(scaling.minimum, 0))
    * num(scaling.bonusPerPoint, 0) / 100;
}

function componentRankMultiplier(skill, comp) {
  if (skill.id === 'record_exile') {
    const rank = clamp(num(skill.rank, 1), 1, 4);
    let m = rank >= 4 ? 1.26 : 1;
    if (comp.id === 'final_hit' && rank >= 2) m *= 2.3;
    m *= num(skill.componentMultipliers && skill.componentMultipliers[comp.id], 1);
    m *= rank >= 4 ? 1.189 : rank >= 2 ? 1.162 : 1;
    return m;
  }
  return num(skill.componentMultipliers && skill.componentMultipliers[comp.id], 1);
}

function selectComponents(ctx) {
  const skill = ctx.skill;
  const all = Array.isArray(skill.components) ? skill.components : [];
  const include = Array.isArray(skill.includeComponents) && skill.includeComponents.length
    ? new Set(skill.includeComponents)
    : null;
  const exclude = new Set(Array.isArray(skill.excludeComponents) ? skill.excludeComponents : []);
  return all.filter(comp => {
    if (include && !include.has(comp.id)) return false;
    if (exclude.has(comp.id)) return false;
    return componentConditionSatisfied(skill, comp, ctx.state);
  });
}

function evaluateComponents(ctx) {
  const skill = ctx.skill;
  const target = ctx.target;
  const comps = selectComponents(ctx);
  let totalDamage = 0;
  let skillBaseValue = 0;
  let skillBasePart = 0;
  let attackPart = 0;
  let attackCoefficient = 0;
  let panelSkillDamage = 0;
  let hitCount = 0;
  const segments = [];

  comps.forEach((comp, index) => {
    const hits = Math.max(1, Math.round(num(comp.hitCount, 1)));
    const probabilityValue = skill.componentProbabilities && skill.componentProbabilities[comp.id] !== undefined && skill.componentProbabilities[comp.id] !== null
      ? skill.componentProbabilities[comp.id]
      : comp.probability;
    const probability = Math.max(0, num(probabilityValue, 1));
    const base = Math.max(0, num(comp.baseDamage, 0));
    const coef = Math.max(0, num(comp.attackCoefficient, 0));
    const energy = componentEnergyMultiplier(ctx, comp);
    const talentMult = componentTalentMultiplier(ctx, comp);
    const pveMult = comp.pveMultiplier && target.combatType === 'pve' ? num(comp.pveMultiplier, 1) : 1;
    const rankMult = componentRankMultiplier(skill, comp);
    const multiplier = energy * ctx.talentMultiplier * talentMult * pveMult * rankMult;

    const skillBase = base * ctx.enhanceMultiplier * multiplier;
    const attack = coef * Math.max(0, ctx.attack + ctx.breakDiff + ctx.specialDiff) * ctx.defenseMultiplier * multiplier;
    const baseTotal = skillBase + attack;
    const preFloor = baseTotal * ctx.globalMultiplier + ctx.finalFlat;
    const count = hits * probability;
    const damage = (base > 0 || coef > 0 ? Math.max(preFloor, 0.005 * baseTotal, 1) : 0) * count;

    totalDamage += damage;
    // 原站汇总口径：W/J/K/X/Y 分别累计（天赋/目标/技能组件倍率只进 J/K，不进 W/X/Y）。
    skillBaseValue += base * energy * count;
    skillBasePart += skillBase * count;
    attackPart += attack * count;
    attackCoefficient += coef * energy * count;
    panelSkillDamage += (base + coef * ctx.attack) * energy * count;
    hitCount += count;

    segments.push({
      index: index + 1,
      id: comp.id || `component_${index + 1}`,
      name: comp.name || comp.id || `段 ${index + 1}`,
      condition: comp.condition || 'always',
      requiresStudyBuff: comp.condition === 'study',
      hitCount: hits,
      probability,
      coefficient: coef * energy,
      energyMultiplier: energy,
      componentMultiplier: ctx.talentMultiplier * talentMult * pveMult * rankMult,
      skillBasePart: skillBase * count,
      attackPart: attack * count,
      baseDamage: baseTotal * count,
      preFloor: preFloor * count,
      damage,
      share: 0,
    });
  });

  for (const seg of segments) seg.share = totalDamage > 0 ? seg.damage / totalDamage : 0;

  return {
    totalDamage,
    skillBaseValue,
    skillBasePart,
    attackPart,
    attackCoefficient,
    panelSkillDamage,
    panelSkillDisplayDamage: Math.round(panelSkillDamage),
    hitCount,
    segments,
  };
}

function fmt(value, digits = 2) {
  const n = num(value, 0);
  const sign = n < 0 ? '-' : '';
  const fixed = Math.abs(n).toFixed(digits);
  const [intPart, frac] = fixed.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return sign + grouped + (frac !== undefined ? `.${frac}` : '');
}

function buildBreakdown(ctx, evalResult) {
  const events = ctx;
  return [
    { key: 'attack', label: '攻击随机取值', value: ctx.attack, display: fmt(ctx.attack, 2), unit: '点', note: '区间中点 / 下限 / 上限' },
    { key: 'breakDiff', label: '破甲差', value: ctx.breakDiff, display: (ctx.breakDiff >= 0 ? '+' : '') + fmt(ctx.breakDiff, 2), unit: '点', note: '分段函数：(破甲 - 护甲) ÷ 3 等' },
    { key: 'specialDiff', label: echoSpecialLabel(ctx.mode), value: ctx.specialDiff, display: fmt(ctx.specialDiff, 2), unit: '点', note: 'max(我方专攻 - 目标专防, 0)' },
    { key: 'effectiveDefense', label: '有效防御', value: ctx.effectiveDefense, display: fmt(ctx.effectiveDefense, 2), unit: '点', note: '(防御 - 破防固定值) × (1 - 破防%)' },
    { key: 'defenseMultiplier', label: '减伤率 / 防御倍率', value: ctx.defenseMultiplier, display: `${fmt(ctx.defenseRate * 100, 2)}% / ${fmt(ctx.defenseMultiplier, 4)}`, unit: '', note: '0.85D ÷ (D + 战斗等级 × 31.68)' },
    { key: 'enhanceMultiplier', label: '技能增强倍率', value: ctx.enhanceMultiplier, display: fmt(ctx.enhanceMultiplier, 4), unit: '倍', note: '1 + 0.025 × (技能增强 - 技能抵挡) ÷ 战斗等级' },
    { key: 'skillBasePart', label: '技能基础部分', value: evalResult.skillBasePart, display: fmt(evalResult.skillBasePart, 2), unit: '点', note: '技能基础伤害 × 技能增强（含天赋/能量倍率）' },
    { key: 'attackCoefficient', label: '攻击力系数', value: evalResult.attackCoefficient, display: fmt(evalResult.attackCoefficient, 4), unit: '', note: '实战攻击部分使用的系数' },
    { key: 'attackPart', label: '攻击部分', value: evalResult.attackPart, display: fmt(evalResult.attackPart, 2), unit: '点', note: '系数 × max(0, 攻击 + 破甲差 + 专攻差) × 防御倍率' },
    { key: 'baseTotal', label: '基础伤害合计', value: evalResult.skillBasePart + evalResult.attackPart, display: fmt(evalResult.skillBasePart + evalResult.attackPart, 2), unit: '点', note: '技能基础部分 + 攻击部分' },
    { key: 'multipliers', label: '压制 / 增伤 / 加深', value: ctx.suppressionMultiplier, display: `${fmt(ctx.suppressionMultiplier, 4)} / ${fmt(ctx.increaseMultiplier, 4)} / ${fmt(ctx.deepenMultiplier, 4)}`, unit: '', note: '三个百分比乘区' },
    { key: 'expectedMultiplier', label: '事件期望倍率', value: ctx.expectedMultiplier, display: fmt(ctx.expectedMultiplier, 4), unit: '', note: '被格挡、暴击、普通命中的概率加权' },
    { key: 'finalFlat', label: '最终固定项', value: ctx.finalFlat, display: (ctx.finalFlat >= 0 ? '+' : '') + fmt(ctx.finalFlat, 2), unit: '点', note: '最终伤害增强 - 目标最终伤害抵挡' },
    { key: 'globalMultiplier', label: '全局乘区', value: ctx.globalMultiplier, display: fmt(ctx.globalMultiplier, 4), unit: '倍', note: '压制 × 增伤 × 加深 × 事件期望 × 跨类 × 弱点 × 目标数 × 修正 × 封印物' },
  ];
}

function echoSpecialLabel(mode) {
  return mode === 'pvp' ? '途径专攻差' : '怪物专攻差';
}

function assembleResult(ctx, evalResult, segmentsOverride) {
  const segments = segmentsOverride || evalResult.segments;
  const totalDamage = evalResult.totalDamage;
  const cooldownSeconds = ctx.skill.cooldownSeconds;
  const shared = {
    mode: ctx.mode,
    valid: true,
    skillId: ctx.skill.id,
    skillName: ctx.skill.name || ctx.skill.id,
    skillLevel: ctx.skill.level,
    cooldownSeconds,
    targetPreset: ctx.target.preset,
    targetLevel: ctx.target.level,
    targetCombatType: ctx.target.combatType,
    totalDamage,
    averageSegmentDamage: segments.length ? totalDamage / segments.length : 0,
    segmentCount: segments.length,
    hitCount: evalResult.hitCount,
    dps: cooldownSeconds > 0 ? totalDamage / cooldownSeconds : 0,
    battleLevel: ctx.battleLevel,
    playerBattleLevel: ctx.playerBattleLevel,
    targetBattleLevel: ctx.targetBattleLevel,
    combatLevelTier: playerCombatLevel(ctx.player.level),
    attack: ctx.attack,
    attackMin: ctx.attackMin,
    attackMax: ctx.attackMax,
    attackMode: ctx.attackMode,
    breakDiff: ctx.breakDiff,
    specialDiff: ctx.specialDiff,
    effectiveDefense: ctx.effectiveDefense,
    defenseRate: ctx.defenseRate,
    defenseMultiplier: ctx.defenseMultiplier,
    enhanceMultiplier: ctx.enhanceMultiplier,
    skillIncreaseRate: ctx.enhanceMultiplier - 1,
    skillIncreasePercent: (ctx.enhanceMultiplier - 1) * 100,
    rawSkillIncreaseRate: ctx.rawSkillIncreaseRate,
    critRate: ctx.critRate,
    critRatePercent: ctx.critRate * 100,
    critMultiplier: ctx.critMultiplier,
    critDiff: ctx.critDiff,
    antiCrit: ctx.target.antiCrit,
    critProbability: ctx.critProbability,
    penetrationRate: ctx.penetrationRate,
    penetrationRatePercent: ctx.penetrationRate * 100,
    penetrationDiff: ctx.penetrationDiff,
    block: ctx.target.block,
    blockRate: ctx.blockRate,
    blockProbability: ctx.blockProbability,
    normalProbability: ctx.normalProbability,
    expectedMultiplier: ctx.expectedMultiplier,
    critDamageShare: ctx.critDamageShare,
    blockDamageShare: ctx.blockDamageShare,
    normalDamageShare: ctx.normalDamageShare,
    suppressionMultiplier: ctx.suppressionMultiplier,
    increaseMultiplier: ctx.increaseMultiplier,
    deepenMultiplier: ctx.deepenMultiplier,
    crossMultiplier: ctx.crossMultiplier,
    weakpointMultiplier: ctx.weakpointMultiplier,
    targetCoefficient: ctx.targetCoefficient,
    monsterCorrection: ctx.monsterCorrection,
    attackCorrection: num(ctx.player.attackCorrection, 1),
    defenseCorrection: num(ctx.target.defenseCorrection, 1),
    finalFlat: ctx.finalFlat,
    sealMultiplier: ctx.sealMultiplier,
    globalMultiplier: ctx.globalMultiplier,
    skillBaseValue: evalResult.skillBaseValue,
    skillBasePart: evalResult.skillBasePart,
    attackPart: evalResult.attackPart,
    attackCoefficient: evalResult.attackCoefficient,
    totalCoefficient: evalResult.attackCoefficient,
    baseTotal: evalResult.skillBasePart + evalResult.attackPart,
    panelSkillDamage: evalResult.panelSkillDamage,
    panelSkillDisplayDamage: evalResult.panelSkillDisplayDamage,
    energyMultiplier: ctx.energyMultiplier,
    starEnergy: num(ctx.player.starEnergy, 0),
    defense: {
      effectiveDefense: ctx.effectiveDefense,
      defenseRate: ctx.defenseRate,
      defenseMultiplier: ctx.defenseMultiplier,
      targetDefenseRate: ctx.targetDefenseRate,
      ownBreakDefenseRate: ctx.ownBreakDefenseRate,
    },
    events: {
      battleLevel: ctx.battleLevel,
      coefficient: ctx.coefficient,
      critDiff: ctx.critDiff,
      critRate: ctx.critRate,
      penetrationDiff: ctx.penetrationDiff,
      penetrationRate: ctx.penetrationRate,
      blockRate: ctx.blockRate,
      critMultiplier: ctx.critMultiplier,
      critProbability: ctx.critProbability,
      blockProbability: ctx.blockProbability,
      normalProbability: ctx.normalProbability,
      expectedMultiplier: ctx.expectedMultiplier,
    },
    multipliers: {
      suppression: ctx.suppressionMultiplier,
      increase: ctx.increaseMultiplier,
      deepen: ctx.deepenMultiplier,
      cross: ctx.crossMultiplier,
      weakpoint: ctx.weakpointMultiplier,
      targetCoefficient: ctx.targetCoefficient,
      monsterCorrection: ctx.monsterCorrection,
      finalFlat: ctx.finalFlat,
      seal: ctx.sealMultiplier,
      global: ctx.globalMultiplier,
    },
    energy: {
      starEnergy: num(ctx.player.starEnergy, 0),
      cap: ctx.energyCap,
      multiplier: ctx.energyMultiplier,
    },
    segments,
  };
  shared.breakdown = buildBreakdown(ctx, evalResult);
  shared.segmentResults = segments; // 原站字段名别名
  return shared;
}

function calculateCore(state, mode, skillArg) {
  const skill = skillArg || state.skill;
  const ctx = computeContext(state, mode, skill);

  // 投影技能（record：等概率投影到 nebula_aria / trick_play / exile）
  if (Array.isArray(skill.projectionPool) && skill.projectionPool.length) {
    const pool = skill.projectionPool;
    const results = pool.map(id => {
      const baseSkill = getSkill(id);
      const projected = Object.assign(baseSkill, {
        level: num(skill.level, baseSkill.level),
        studyBuff: Boolean(skill.studyBuff),
        footprintBuff: Boolean(skill.footprintBuff),
        hitTargets: skill.hitTargets,
        fullTargets: skill.fullTargets,
        factionBase: skill.factionBase,
        comboBonus: skill.comboBonus,
      });
      return calculateCore(state, mode, normalizeSkill(projected));
    });
    const count = results.length || 1;
    const avg = key => results.reduce((sum, r) => sum + num(r[key], 0), 0) / count;
    const first = results[0];
    const segments = results.map((r, index) => ({
      index: index + 1,
      id: 'projection',
      name: `投影：${pool[index]}`,
      condition: 'always',
      requiresStudyBuff: true,
      coefficient: r.totalCoefficient,
      energyMultiplier: r.energyMultiplier,
      componentMultiplier: 1,
      skillBasePart: r.skillBasePart,
      attackPart: r.attackPart,
      baseDamage: r.baseTotal,
      preFloor: r.baseTotal * ctx.globalMultiplier + ctx.finalFlat,
      damage: r.totalDamage,
      hitCount: 1,
      probability: 1 / count,
      share: 0,
    }));
    // 原站：totalDamage = 各投影 totalDamage 的平均；segmentResults 每条 damage 仍是该投影的完整总伤害
    // （因此 3 条投影明细之和 = 3 × totalDamage，这是目标站既有的展示口径）。
    const segmentSum = segments.reduce((sum, s) => sum + num(s.damage, 0), 0);
    for (const s of segments) s.share = segmentSum > 0 ? s.damage / segmentSum : 0;
    const projectionTotal = avg('totalDamage');
    const evalAvg = {
      totalDamage: projectionTotal,
      skillBaseValue: avg('skillBaseValue'),
      skillBasePart: avg('skillBasePart'),
      attackPart: avg('attackPart'),
      attackCoefficient: avg('attackCoefficient'),
      panelSkillDamage: avg('panelSkillDamage'),
      panelSkillDisplayDamage: Math.round(avg('panelSkillDisplayDamage')),
      hitCount: segments.reduce((sum, s) => sum + s.hitCount * s.probability, 0),
      segments,
    };
    const result = assembleResult(ctx, evalAvg, segments);
    result.segments = segments;
    result.segmentResults = segments;
    result.averageSegmentDamage = segments.length ? projectionTotal / segments.length : 0;
    result.segmentCount = segments.length;
    result.hitCount = evalAvg.hitCount;
    result.projections = results.map((r, index) => ({
      id: pool[index],
      name: (r.skillName || pool[index]),
      weight: 1 / count,
      totalDamage: r.totalDamage,
      result: r,
    }));
    result.attackCoefficient = avg('attackCoefficient');
    result.totalCoefficient = avg('totalCoefficient');
    result.skillBaseValue = avg('skillBaseValue');
    result.skillBasePart = avg('skillBasePart');
    result.attackPart = avg('attackPart');
    result.baseTotal = result.skillBasePart + result.attackPart;
    result.panelSkillDamage = avg('panelSkillDamage');
    result.panelSkillDisplayDamage = Math.round(result.panelSkillDamage);
    result.energyMultiplier = avg('energyMultiplier');
    result.defense = first.defense;
    result.events = first.events;
    result.multipliers = first.multipliers;
    result.energy = first.energy;
    result.segments = segments;
    result.segmentResults = segments;
    result.breakdown = buildBreakdown(ctx, evalAvg);
    return result;
  }

  const evalResult = evaluateComponents(ctx);
  return assembleResult(ctx, evalResult);
}

/**
 * 计算单个技能的期望伤害与完整拆解。
 * @param {object} state createDamageState() 产出的状态（或等价结构）
 * @param {'pve'|'pvp'} [mode] 省略时取 state.mode
 * @returns {object} 见 docs/damage-engine-api.md
 */
function calculateDamageState(state, mode) {
  if (!isPlainObject(state)) throw new TypeError('[damage-engine] calculateDamageState(state) 需要状态对象');
  const resolvedMode = mode === undefined || mode === null ? resolveMode(state.mode === undefined ? (state.target && state.target.combatType) : state.mode) : resolveMode(mode);
  const normalized = normalizeStateInternal(state, resolvedMode);
  return calculateCore(normalized, resolvedMode, normalized.skill);
}

// ---------------------------------------------------------------------------
// 连招模拟（三星云一键连招）
// ---------------------------------------------------------------------------

function buildSealDamageSkill(state, sealId) {
  const seal = getSeal(sealId);
  if (!seal || !seal.formulaEstimate) return null;
  return {
    id: `seal_${seal.id}`,
    name: '粉碎灵魂',
    category: '封印物',
    level: 1,
    studyBuff: false,
    footprintBuff: false,
    cooldownSeconds: 20,
    damageType: '魔法',
    targetShape: '目标及周围5名怪物',
    tags: ['封印物', '群体'],
    hitTargets: 1,
    fullTargets: 1,
    factionBase: 1,
    comboBonus: 0,
    components: [{
      id: 'crush',
      name: '粉碎灵魂',
      baseDamage: num(seal.formulaEstimate.baseDamage, 0),
      attackCoefficient: num(seal.formulaEstimate.attackCoefficient, 0),
      condition: 'always',
      hitCount: 1,
      probability: 1,
    }],
    specialEffects: (seal.effects || []).map(e => e && e.label).filter(Boolean),
  };
}

/**
 * 连招模拟：默认 240 秒「三星云一键连招」（three_nebula）。
 * PVE dps = 29001.3、PVP dps = 8657.9（与目标站默认一致）。
 * @param {object} state
 * @param {'pve'|'pvp'} [mode]
 * @param {object} [options] { comboId, combo, durationSeconds, includeSealDamage }
 */
function calculateComboSimulation(state, mode, options = {}) {
  if (!isPlainObject(state)) throw new TypeError('[damage-engine] calculateComboSimulation(state) 需要状态对象');
  const resolvedMode = mode === undefined || mode === null ? resolveMode(state.mode === undefined ? (state.target && state.target.combatType) : state.mode) : resolveMode(mode);
  const base = normalizeStateInternal(state, resolvedMode);
  const opts = isPlainObject(options) ? options : {};

  const comboList = Array.isArray(COMBO_PRESETS) ? COMBO_PRESETS : [];
  let combo = null;
  if (isPlainObject(opts.combo)) combo = opts.combo;
  else {
    const id = opts.comboId || DEFAULT_COMBO_ID;
    combo = comboList.find(c => c && c.id === id) || comboList[0];
  }
  if (!combo || !Array.isArray(combo.entries)) {
    return {
      mode: resolvedMode, comboId: opts.comboId || DEFAULT_COMBO_ID, comboName: '', durationSeconds: 0,
      totalDamage: 0, dps: 0, expectedDps: 0, rows: [], totalSkills: 0, studyCoverage: 0,
    };
  }
  const duration = Math.max(1, num(opts.durationSeconds, num(combo.durationSeconds, 240)));

  // 仅保留带 skillId 的条目（原站 tt 的过滤规则）。
  const rows = combo.entries
    .filter(e => isPlainObject(e) && e.skillId)
    .map(e => {
      const row = cloneValue(e);
      row.count = Math.max(0, num(row.count, 0));
      row.observedAverage = num(row.averageDamage, 0);
      row.averageDamage = row.observedAverage;
      return row;
    });

  // 选择带粉碎灵魂的攻击封印物时，追加/替换封印物伤害行（原站 Ze）。
  const attackSeal = getSeal(base.seals.attack);
  const crushEffect = attackSeal ? effectOf(attackSeal, 'soulCrushDamage') : null;
  const wantSealRow = Boolean(crushEffect && attackSeal.formulaEstimate);
  const existingSealIndex = rows.findIndex(r => r.isSealDamage);
  if (wantSealRow) {
    const cooldown = Math.max(1, num(crushEffect.cooldownSeconds, 20));
    const sealRow = {
      name: '粉碎灵魂',
      count: Math.floor(duration / cooldown),
      skillId: '__seal_damage__',
      sealDamageId: attackSeal.id,
      isSealDamage: true,
    };
    if (existingSealIndex >= 0) rows[existingSealIndex] = sealRow;
    else rows.push(sealRow);
  } else if (existingSealIndex >= 0 && !opts.includeSealDamage) {
    rows.splice(existingSealIndex, 1);
  }

  const trickPlayContactRow = rows.find(r => r.skillId === 'trick_play_contact');
  const spaceCageRow = rows.find(r => r.skillId === 'space_cage');

  function rowDamage(row, study) {
    const rowState = {
      version: base.version,
      mode: base.mode,
      attackMode: base.attackMode,
      player: cloneValue(base.player),
      target: cloneValue(base.target),
      targetPreset: base.targetPreset,
      talents: cloneValue(base.talents),
      seals: cloneValue(base.seals),
      materialSkillLevelBonus: base.materialSkillLevelBonus,
    };

    // PVE：「戏法表演」带来 +290 怪物专攻（按 20 秒/持续时间折算，原站 Ye）。
    if (base.target.combatType === 'pve') {
      let bonus = 0;
      if (row.skillId === 'trick_play_contact') bonus = 290;
      else if (trickPlayContactRow) {
        bonus = 290 * clamp(20 * num(trickPlayContactRow.count, 0) / Math.max(1, duration), 0, 1);
      }
      rowState.player.monsterSpecialAttack = num(rowState.player.monsterSpecialAttack, 0) + bonus;
    }

    let skill;
    if (row.sealDamageId) {
      skill = buildSealDamageSkill(rowState, row.sealDamageId);
      if (!skill) return null;
    } else {
      skill = getSkill(row.skillId);
      if (isPlainObject(row.overrides)) {
        for (const [k, v] of Object.entries(row.overrides)) skill[k] = cloneValue(v);
      }
    }
    if (row.studyCastsPerWindow) skill.studyBuff = Boolean(study);
    if (row.skillId === 'stack_door') {
      const starEnergy = num(row.overrides && row.overrides.starEnergy, 5);
      rowState.player.starEnergy = starEnergy;
      skill.starEnergy = starEnergy;
    }
    if (row.skillId === 'record_exile') {
      const current = base.skill && base.skill.id === 'record_exile' ? base.skill.rank : skill.rank;
      skill.rank = num(row.overrides && row.overrides.rank, num(current, 2));
    }
    // 物质技能等级加成（原站 materialSkillLevelBonus）。
    const levelBonus = num(base.materialSkillLevelBonus, 0);
    if (levelBonus && Array.isArray(skill.components)) {
      skill.level = num(skill.level, 1) + levelBonus;
      for (const comp of skill.components) {
        if (comp && comp.baseDamageByLevel && comp.baseDamageByLevel[skill.level] !== undefined) {
          comp.baseDamage = comp.baseDamageByLevel[skill.level];
        }
      }
    }
    rowState.skill = skill;
    try {
      return calculateDamageState(rowState, resolvedMode).totalDamage;
    } catch (err) {
      return null;
    }
  }

  function rowAverage(row) {
    if (!row.skillId) return row.observedAverage;
    if (row.isSealDamage) {
      const v = rowDamage(row, false);
      return v || row.observedAverage || 0;
    }
    const n = row.count / Math.max(1, num(row.countsPerCast, 1));
    let studyCasts = n * clamp(num(row.studyFraction, 0), 0, 1);
    if (row.studyCastsPerWindow) {
      const cageCount = Math.max(0, num(spaceCageRow && spaceCageRow.count, 0));
      studyCasts = Math.min(n, cageCount * num(row.studyCastsPerWindow, 2.5));
    }
    if (!row.studyCastsPerWindow && !row.studyFraction) {
      const v = rowDamage(row, false) || num(row.observedAverage, row.averageDamage);
      return v;
    }
    const nonStudy = Math.max(0, n - studyCasts);
    const nonStudyDamage = rowDamage(row, false) || num(row.observedAverage);
    const studyDamage = rowDamage(row, true) || nonStudyDamage;
    const total = nonStudyDamage * nonStudy + studyDamage * studyCasts;
    return row.count > 0 ? total / row.count : 0;
  }

  const computedRows = rows.map(row => {
    const average = rowAverage(row);
    const total = row.count * average;
    let studyCasts = 0;
    let nonStudyCasts = 0;
    if (row.skillId && (row.studyCastsPerWindow || row.studyFraction)) {
      const n = row.count / Math.max(1, num(row.countsPerCast, 1));
      if (row.studyCastsPerWindow) {
        studyCasts = Math.min(n, Math.max(0, num(spaceCageRow && spaceCageRow.count, 0)) * num(row.studyCastsPerWindow, 2.5));
      } else {
        studyCasts = n * clamp(num(row.studyFraction, 0), 0, 1);
      }
      nonStudyCasts = Math.max(0, n - studyCasts);
    }
    return {
      name: row.name || row.skillId,
      skillId: row.skillId,
      count: row.count,
      countsPerCast: num(row.countsPerCast, 1),
      averageDamage: average,
      totalDamage: total,
      share: 0,
      studyCasts,
      nonStudyCasts,
      isSealDamage: Boolean(row.isSealDamage),
      sealDamageId: row.sealDamageId || null,
      overrides: row.overrides ? cloneValue(row.overrides) : null,
    };
  });
  const totalDamage = computedRows.reduce((sum, r) => sum + r.totalDamage, 0);
  for (const r of computedRows) r.share = totalDamage > 0 ? r.totalDamage / totalDamage : 0;
  const dps = totalDamage / duration;
  const totalSkills = computedRows.filter(r => !r.isSealDamage).reduce((sum, r) => sum + r.count, 0);
  const studyCoverage = clamp(6 * Math.max(0, num(spaceCageRow && spaceCageRow.count, 0)) / duration, 0, 1);

  return {
    mode: resolvedMode,
    comboId: combo.id || opts.comboId || DEFAULT_COMBO_ID,
    comboName: combo.name || '',
    durationSeconds: duration,
    totalDamage,
    dps,
    expectedDps: dps,
    expectedTotalDamage: totalDamage,
    rows: computedRows,
    totalSkills,
    studyCoverage,
    studyCoveragePercent: studyCoverage * 100,
  };
}

/** 别名：连招期望秒伤。 */
const calculateComboDps = (state, mode, options) => calculateComboSimulation(state, mode, options).dps;

// ---------------------------------------------------------------------------
// 边际收益（便利函数，可扩展）
// ---------------------------------------------------------------------------

function playerKeyForStep(stepKey, mode) {
  switch (stepKey) {
    case 'specialAttack': return mode === 'pvp' ? 'pathSpecialAttack' : 'monsterSpecialAttack';
    case 'suppression': return mode === 'pvp' ? 'pathSuppression' : 'monsterSuppression';
    default: return stepKey;
  }
}

function applyStepToState(state, step) {
  const next = cloneValue(state);
  const key = step.key;
  const amount = num(step.amount, 0);
  if (key === 'attack') {
    next.player.attackMin = num(next.player.attackMin, 0) + amount;
    next.player.attackMax = num(next.player.attackMax, 0) + amount;
  } else {
    const field = playerKeyForStep(key, next.mode === 'pvp' ? 'pvp' : 'pve');
    if (Object.prototype.hasOwnProperty.call(PLAYER_DEFAULTS, field) || field === 'pathSpecialAttack' || field === 'pathSuppression') {
      next.player[field] = num(next.player[field], 0) + amount;
    } else if (key === 'attackCorrection') {
      next.player.attackCorrection = num(next.player.attackCorrection, 1) + amount;
    }
  }
  return next;
}

/**
 * 边际收益：对给定步长逐项加到面板后重新计算单技能总伤害。
 * @param {object} state
 * @param {'pve'|'pvp'} [mode]
 * @param {object} [options] { steps?: [...{key,label,amount,unit}], includeCombo?: boolean }
 */
function calculateMarginalGains(state, mode, options = {}) {
  if (!isPlainObject(state)) throw new TypeError('[damage-engine] calculateMarginalGains(state) 需要状态对象');
  const resolvedMode = mode === undefined || mode === null ? resolveMode(state.mode) : resolveMode(mode);
  const opts = isPlainObject(options) ? options : {};
  const steps = Array.isArray(opts.steps) && opts.steps.length ? opts.steps : [...NORMALIZED_STEPS, ...EXTENDED_STEPS];
  const normalized = normalizeStateInternal(state, resolvedMode);
  const before = calculateCore(normalized, resolvedMode, normalized.skill).totalDamage;
  const comboBefore = opts.includeCombo ? calculateComboSimulation(normalized, resolvedMode).dps : undefined;

  const rows = steps.map(step => {
    if (!isPlainObject(step) || !step.key) return null;
    const changed = applyStepToState(normalized, step);
    const normalizedChanged = normalizeStateInternal(changed, resolvedMode);
    const after = calculateCore(normalizedChanged, resolvedMode, normalizedChanged.skill).totalDamage;
    const delta = after - before;
    const row = {
      key: step.key,
      label: step.label || step.key,
      amount: num(step.amount, 0),
      unit: step.unit || '',
      before,
      after,
      delta,
      gainPercent: before > 0 ? delta / before * 100 : 0,
    };
    if (opts.includeCombo) {
      const comboAfter = calculateComboSimulation(changed, resolvedMode).dps;
      row.comboBefore = comboBefore;
      row.comboAfter = comboAfter;
      row.comboDelta = comboAfter - comboBefore;
      row.comboGainPercent = comboBefore > 0 ? (comboAfter - comboBefore) / comboBefore * 100 : 0;
    }
    return row;
  }).filter(Boolean);
  return rows;
}

module.exports = { PLAYER_DEFAULTS, DEFAULT_TALENTS, DEFAULT_SEALS, MAX_SKILL_LEVEL, TARGET_LABELS, DEFAULT_TARGET_LEVELS, TARGET_PRESETS, TARGET_TABLES, PVP_TARGET_TEMPLATES, PVE_TARGET_TEMPLATES, TALENT_TREES, COMBO_PRESETS, SEAL_SLOTS, SEALS, SKILLS, NORMALIZED_STEPS, EXTENDED_STEPS, ENGINE_VERSION, MODES, DEFAULT_SKILL_ID, DEFAULT_SKILL_LEVEL, DEFAULT_TARGET_ID, DEFAULT_PVP_TARGET_ID, DEFAULT_ATTACK_MODE, DEFAULT_COMBO_ID, TARGET_MAX_LEVEL, battleLevel, playerCombatLevel, getSkill, listSkills, getSeal, listTalentIds, createTarget, applyTargetPreset, normalizeState, createDamageState, calculateDamageState, calculateComboSimulation, calculateComboDps, calculateMarginalGains };
