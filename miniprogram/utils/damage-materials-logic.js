// Pigent · 物质对比 / 物质合成纯逻辑
// 只复用目标站公开的公式、词条换算、目标模板、合成概率与保底档位；
// 不依赖目标站运行时、不发起任何请求，可在 Node 与浏览器中直接运行。
//
// 物质对比的伤害口径：
//   以目标站默认循环「三星云一键连招」的 PVE / PVP 秒伤为锚点（29,001.3 / 8,657.9），
//   用目标站默认技能「星云咏叹」的期望伤害公式计算词条带来的面板变化，再按
//   目标站实测的每档基准与词条边际收益做校准。单条词条收益与目标站误差约 0–4%，
//   多条词条叠加大致在 ±5% 内，属于等效秒伤估算；切换目标会同时切换目标模板与基准。

const MATERIAL_COMPARE_STORAGE_KEY = 'pigent.damage.materials.v1';
const SYNTHESIS_STORAGE_KEY = 'pigent.damage.synthesis.v1';

// 目标站换算：132 智慧 = 240 破防 + 79 技能增强；239 敏捷 = 444 穿刺。
const WISDOM_BREAK_PER_POINT = 240 / 132;
const WISDOM_SKILL_PER_POINT = 79 / 132;
const AGILITY_PEN_PER_POINT = 444 / 239;

const MATERIAL_STATS = Object.freeze([
  Object.freeze({ id: '', label: '请选择词条', grade: '凡', kind: 'empty' }),
  Object.freeze({ id: 'controlHit', label: '控制命中', grade: '凡', kind: 'utility' }),
  Object.freeze({ id: 'monsterSpecialAttack', label: '怪物专攻', grade: '凡', kind: 'specialAttack' }),
  Object.freeze({ id: 'controlPower', label: '控制增强', grade: '凡', kind: 'utility' }),
  Object.freeze({ id: 'physicalPathSpecialAttack', label: '物理途径专攻', grade: '凡', kind: 'utility' }),
  Object.freeze({ id: 'magicPathSpecialAttack', label: '魔法途径专攻', grade: '凡', kind: 'magicAttack' }),
  Object.freeze({ id: 'attack', label: '攻击力', grade: '珍', kind: 'attack' }),
  Object.freeze({ id: 'maxAttack', label: '最大攻击力', grade: '珍', kind: 'maxAttack' }),
  Object.freeze({ id: 'penetration', label: '穿刺', grade: '珍', kind: 'penetration' }),
  Object.freeze({ id: 'breakDefenseFlat', label: '破防', grade: '珍', kind: 'breakDefenseFlat' }),
  Object.freeze({ id: 'skillBoost', label: '技能增强', grade: '珍', kind: 'skillBoost' }),
  Object.freeze({ id: 'crit', label: '暴击', grade: '珍', kind: 'crit' }),
  Object.freeze({ id: 'wisdom', label: '智慧', grade: '珍', kind: 'wisdom' }),
  Object.freeze({ id: 'agility', label: '敏捷', grade: '珍', kind: 'agility' }),
]);

const MATERIAL_STAT_MAP = Object.freeze(
  Object.fromEntries(MATERIAL_STATS.map((stat) => [stat.id, stat])),
);

const MUTATED_SPECIALS = Object.freeze([
  Object.freeze({ id: '', label: '请选择异变词条', effects: Object.freeze([]) }),
  Object.freeze({
    id: 'war_bishop', label: '战争主教：技能等级 +1、攻击 +954',
    effects: Object.freeze([{ stat: 'attack', value: 954 }, { skillLevel: 1 }]),
  }),
  Object.freeze({
    id: 'fear_bishop', label: '恐惧主教：技能等级 +1、技能增强 +204',
    effects: Object.freeze([{ stat: 'skillBoost', value: 204 }, { skillLevel: 1 }]),
  }),
  Object.freeze({
    id: 'hand_of_god', label: '神明之手：技能等级 +1、破防 +570',
    effects: Object.freeze([{ stat: 'breakDefenseFlat', value: 570 }, { skillLevel: 1 }]),
  }),
  Object.freeze({
    id: 'disaster_incarnation', label: '天灾化身：技能等级 +1、暴击 +657',
    effects: Object.freeze([{ stat: 'crit', value: 657 }, { skillLevel: 1 }]),
  }),
  Object.freeze({
    id: 'fool', label: '愚者：技能等级 +1、伤害加深 +5%',
    effects: Object.freeze([{ stat: 'deepenDamage', value: 5 }, { skillLevel: 1 }]),
  }),
  Object.freeze({
    id: 'harvester', label: '收割者：力量 / 智慧 +155（按智慧换算）',
    effects: Object.freeze([{ stat: 'strengthWisdom', value: 155 }]),
  }),
  Object.freeze({
    id: 'wind_blessed', label: '风眷者：敏捷 +155（自动换算穿刺）',
    effects: Object.freeze([{ stat: 'agility', value: 155 }]),
  }),
  Object.freeze({
    id: 'spirit_medium', label: '通灵者：穿刺 +576',
    effects: Object.freeze([{ stat: 'penetration', value: 576 }]),
  }),
]);

const MUTATED_SPECIAL_MAP = Object.freeze(
  Object.fromEntries(MUTATED_SPECIALS.map((special) => [special.id, special])),
);

const MAX_ENTRIES = Object.freeze({ normal: 6, mutated: 5 });
const NO_DAMAGE_STATS = Object.freeze(['controlHit', 'controlPower', 'physicalPathSpecialAttack']);
const NO_DAMAGE_SET = new Set(NO_DAMAGE_STATS);

const MODE_LABELS = Object.freeze({ pve: 'PVE', pvp: 'PVP' });

// 目标站默认面板（103 级学徒 / 星云咏叹 49 级）。只影响词条边际，不改变基准锚点。
const BASE_PLAYER = Object.freeze({
  level: 103,
  attackMin: 4696,
  attackMax: 4696,
  breakArmor: 695,
  breakDefenseFlat: 2378,
  breakDefensePercent: 6.8,
  monsterSpecialAttack: 3344,
  pathSpecialAttack: 0,
  monsterSuppression: 4.5,
  pathSuppression: 0,
  skillBoost: 781,
  increaseDamage: 7.5,
  deepenDamage: 5.99,
  crossDamage: 0,
  crit: 1481,
  critDamage: 157.4,
  penetration: 1467,
  finalDamageIncrease: 100,
  attackCorrection: 1,
});

// 目标模板：数值取自目标站 public/damage-tools/data-v146.min.js（困难大帝、错乱童话、圣殿上下卷、标准玩家、S2 中战 / 高战）。
// baseDps = 目标站默认「三星云一键连招」在 240 秒下的每手期望秒伤；
// scale = 目标站连招模拟 / 单技能期望伤害的换算；correction = 词条边际校准。
const TARGETS = Object.freeze({
  pve: Object.freeze({
    hardEmperor: Object.freeze({
      key: 'hardEmperor', mode: 'pve', label: '困难大帝木桩', short: '困难大帝', level: 100,
      defense: 4144, armor: 271, block: 956, antiCrit: 0, critDamageReduction: 0, skillResist: 0,
      specialDefense: 0, damageReduction: 0, damageAvoidance: 0, finalDamageResist: 0,
      baseDps: 29001.3, scale: 2.13414,
      correction: Object.freeze({ attack: 0.9678, penetration: 0.9872, breakDefenseFlat: 1.0775, skillBoost: 0.8744, crit: 0.9872, deepenDamage: 0.9879, monsterSpecialAttack: 0.9678, skillLevel: 0.9365 }),
    }),
    chaosFairyTale: Object.freeze({
      key: 'chaosFairyTale', mode: 'pve', label: '错乱童话（普通）', short: '错乱童话', level: 105,
      defense: 6087.79, armor: 489.24, block: 3200.53, antiCrit: 1856.42, critDamageReduction: 9.4, skillResist: 1241.75,
      specialDefense: 0, damageReduction: 0, damageAvoidance: 0, finalDamageResist: 0,
      baseDps: 13067.4, scale: 2.24992,
      correction: Object.freeze({ attack: 0.918, penetration: 0.9719, breakDefenseFlat: 1.0356, skillBoost: 0.8294, crit: 0.972, deepenDamage: 0.9739, monsterSpecialAttack: 0.918, skillLevel: 0.9243 }),
    }),
    redemptionTempleUpper: Object.freeze({
      key: 'redemptionTempleUpper', mode: 'pve', label: '救赎圣殿上卷（普通）', short: '圣殿上卷', level: 114,
      defense: 6423.99, armor: 520.63, block: 3440.53, antiCrit: 2073.77, critDamageReduction: 9.4, skillResist: 1278.05,
      specialDefense: 0, damageReduction: 0, damageAvoidance: 0, finalDamageResist: 0,
      baseDps: 12123.9, scale: 2.25704,
      correction: Object.freeze({ attack: 0.9151, penetration: 0.9697, breakDefenseFlat: 1.033, skillBoost: 0.8268, crit: 0.9698, deepenDamage: 0.9718, monsterSpecialAttack: 0.9151, skillLevel: 0.9235 }),
    }),
    redemptionTempleLower: Object.freeze({
      key: 'redemptionTempleLower', mode: 'pve', label: '救赎圣殿下卷（普通）', short: '圣殿下卷', level: 118,
      defense: 6779.84, armor: 537.53, block: 3559.74, antiCrit: 2108.55, critDamageReduction: 10.2, skillResist: 1310.95,
      specialDefense: 0, damageReduction: 0, damageAvoidance: 0, finalDamageResist: 0,
      baseDps: 11573.9, scale: 2.26238,
      correction: Object.freeze({ attack: 0.9129, penetration: 0.9683, breakDefenseFlat: 1.0311, skillBoost: 0.8249, crit: 0.9684, deepenDamage: 0.9705, monsterSpecialAttack: 0.9129, skillLevel: 0.9233 }),
    }),
  }),
  pvp: Object.freeze({
    standardPlayer: Object.freeze({
      key: 'standardPlayer', mode: 'pvp', label: '标准玩家模板', short: '标准玩家', level: 90,
      defense: 3549, armor: 222, block: 3010, antiCrit: 1092, critDamageReduction: 2.6, skillResist: 695,
      specialDefense: 2079, damageReduction: 36, damageAvoidance: 1.6, finalDamageResist: 167,
      baseDps: 8657.9, scale: 2.04901,
      correction: Object.freeze({ attack: 0.9539, penetration: 1.03, breakDefenseFlat: 1.0929, skillBoost: 0.8798, crit: 1.0296, deepenDamage: 1.0271, monsterSpecialAttack: 1, skillLevel: 0.959 }),
    }),
    s2MidPlayer: Object.freeze({
      key: 's2MidPlayer', mode: 'pvp', label: 'S2 赛季中战玩家', short: 'S2 中战', level: 100,
      defense: 6000, armor: 1169, block: 3000, antiCrit: 2200, critDamageReduction: 0, skillResist: 1200,
      specialDefense: 0, damageReduction: 60, damageAvoidance: 0, finalDamageResist: 167,
      baseDps: 3730.1, scale: 1.99324,
      correction: Object.freeze({ attack: 0.9805, penetration: 1.0678, breakDefenseFlat: 1.1543, skillBoost: 0.9044, crit: 1.0679, deepenDamage: 1.0627, monsterSpecialAttack: 1, skillLevel: 0.9929 }),
    }),
    s2HighPlayer: Object.freeze({
      key: 's2HighPlayer', mode: 'pvp', label: 'S2 赛季高战玩家', short: 'S2 高战', level: 100,
      defense: 7000, armor: 1800, block: 4000, antiCrit: 2800, critDamageReduction: 0, skillResist: 1700,
      specialDefense: 0, damageReduction: 60, damageAvoidance: 0, finalDamageResist: 167,
      baseDps: 2133.9, scale: 2.02004,
      correction: Object.freeze({ attack: 0.9675, penetration: 1.1163, breakDefenseFlat: 1.1623, skillBoost: 0.8924, crit: 1.0449, deepenDamage: 1.1059, monsterSpecialAttack: 1, skillLevel: 1.035 }),
    }),
  }),
});

const TARGET_OPTIONS = Object.freeze({
  pve: Object.freeze(Object.values(TARGETS.pve).map(({ key, label }) => Object.freeze({ key, label }))),
  pvp: Object.freeze(Object.values(TARGETS.pvp).map(({ key, label }) => Object.freeze({ key, label }))),
});

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toInt(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function storageOrNull(storage) {
  try {
    if (storage && typeof storage.getItem === 'function') return storage;
  } catch { /* ignore */ }
  try {
    return globalThis.localStorage && typeof globalThis.localStorage.getItem === 'function' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

function readJson(storage, key) {
  try {
    const raw = storageOrNull(storage)?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage, key, value) {
  try {
    const target = storageOrNull(storage);
    if (!target) return false;
    target.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 战斗面板模型（目标站 ve() 的轻量同构实现，只用于词条边际）
// ---------------------------------------------------------------------------

function combatLevel(level) {
  const t = Math.max(1, Math.floor(toNumber(level, 1)));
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
  if (t === 70) return 19;
  if (t <= 72) return 20;
  if (t === 73) return 21;
  if (t <= 75) return 22;
  if (t <= 77) return 23;
  if (t <= 79) return 24;
  if (t === 80) return 25;
  return t - 81 + 26;
}

function battleCoefficient(level) {
  return level > 45 ? 0.48 * (level - 45) + 50.4 : 1.12 * level;
}

function breakDifference(breakArmor, armor) {
  const a = toNumber(breakArmor);
  const n = Math.max(0, toNumber(armor));
  if (n <= a) return (a - n) / 3;
  if (a <= n / 4) return 2 * a - n;
  return (2 * (a - n)) / 3;
}

function defenseStats(player, target, level) {
  const effective = Math.max(0, toNumber(target.defense) - toNumber(player.breakDefenseFlat))
    * (1 - clamp(toNumber(player.breakDefensePercent) / 100, 0, 1));
  const reduction = clamp((0.85 * effective) / (effective + 31.68 * level), 0.25, 0.8);
  return { effectiveDefense: effective, reduction, multiplier: 1 - reduction };
}

function eventStats(player, target, level) {
  const coefficient = battleCoefficient(level);
  const critDiff = toNumber(player.crit) - toNumber(target.antiCrit);
  const critRate = clamp((2 * critDiff + 45 * coefficient) / (critDiff + 180 * coefficient), 0.05, 0.75);
  const penetrationDiff = toNumber(player.penetration) - toNumber(target.block);
  const penetrationRate = clamp((1.5 * penetrationDiff + 135 * coefficient) / (penetrationDiff + 180 * coefficient), 0.25, 1);
  const blockRate = 1 - penetrationRate;
  const critMultiplier = clamp(
    toNumber(player.critDamage) / 100 - toNumber(target.critDamageReduction) / 100,
    1.25,
    2.5,
  );
  const critProbability = (1 - blockRate) * critRate;
  const normalProbability = (1 - blockRate) * (1 - critRate);
  const expectedMultiplier = 0.3 * blockRate + critProbability * critMultiplier + normalProbability;
  return {
    coefficient, critDiff, critRate, penetrationDiff, penetrationRate, blockRate,
    critMultiplier, critProbability, normalProbability, expectedMultiplier,
  };
}

// 目标站星云咏叹（49 级、已校准）主伤害组件；默认天赋含残影，技能部分 ×1.05。
const BASE_SKILL = Object.freeze({
  baseDamage: 4567.645349,
  attackCoeff: 0.77713178,
  perLevel: 93,
  talentMultiplier: 1.05,
});

function singleSkillDamage(player, target, mode, skillLevelBonus = 0) {
  const level = Math.min(combatLevel(player.level), combatLevel(target.level));
  const attack = (toNumber(player.attackMin) + toNumber(player.attackMax)) / 2;
  const breakDiff = breakDifference(player.breakArmor, target.armor);
  const specialAttack = mode === 'pvp' ? player.pathSpecialAttack : player.monsterSpecialAttack;
  const specialDiff = Math.max(0, toNumber(specialAttack) - toNumber(target.specialDefense));
  const defense = defenseStats(player, target, level);
  const enhanceMultiplier = 1 + clamp(0.025 * (toNumber(player.skillBoost) - toNumber(target.skillResist)) / level, -0.95, 1.5);
  const events = eventStats(player, target, level);
  const suppression = mode === 'pvp' ? player.pathSuppression : player.monsterSuppression;
  const suppressionMultiplier = Math.max(0, 1 + toNumber(suppression) / 100 - toNumber(target.suppressionResistance) / 100);
  const increaseMultiplier = Math.max(0, 1 + (toNumber(player.increaseDamage) - toNumber(target.damageReduction)) / 100);
  const deepenMultiplier = Math.max(0, 1 + (toNumber(player.deepenDamage) - toNumber(target.damageAvoidance)) / 100);
  const finalFlat = toNumber(player.finalDamageIncrease) - toNumber(target.finalDamageResist);
  const common = suppressionMultiplier * increaseMultiplier * deepenMultiplier * events.expectedMultiplier
    * toNumber(player.attackCorrection, 1);
  const z = BASE_SKILL.talentMultiplier;
  const baseDamage = BASE_SKILL.baseDamage + BASE_SKILL.perLevel * skillLevelBonus;
  const skillPart = baseDamage * enhanceMultiplier * z;
  const attackPart = BASE_SKILL.attackCoeff * Math.max(0, attack + breakDiff + specialDiff) * defense.multiplier * z;
  const baseTotal = skillPart + attackPart;
  const preFloor = baseTotal * common + finalFlat;
  return Math.max(preFloor, 0.005 * baseTotal, 1);
}

function buildBasePlayer() {
  return { ...BASE_PLAYER };
}

function getTarget(mode, key) {
  const group = TARGETS[mode] || TARGETS.pve;
  return group[key] || Object.values(group)[0];
}

const singleBaseCache = new WeakMap();
function singleSkillBase(target, mode) {
  let cached = singleBaseCache.get(target);
  if (cached == null) {
    cached = singleSkillDamage(buildBasePlayer(), target, mode, 0);
    singleBaseCache.set(target, cached);
  }
  return cached;
}

// 将词条 + 异变词条施加到面板；返回值不修改 BASE_PLAYER。
function buildPanel(entries = [], type = 'normal', special = '') {
  const player = buildBasePlayer();
  let skillLevelBonus = 0;

  const applyEffect = (stat, rawValue) => {
    const value = toNumber(rawValue, 0);
    if (!value) return;
    switch (stat) {
      case 'attack':
        player.attackMin += value;
        player.attackMax += value;
        break;
      case 'maxAttack':
        player.attackMax += value;
        break;
      case 'penetration':
        player.penetration += value;
        break;
      case 'breakDefenseFlat':
        player.breakDefenseFlat += value;
        break;
      case 'skillBoost':
        player.skillBoost += value;
        break;
      case 'crit':
        player.crit += value;
        break;
      case 'monsterSpecialAttack':
        player.monsterSpecialAttack += value;
        break;
      case 'magicPathSpecialAttack':
        player.attackMin += value;
        player.attackMax += value;
        break;
      case 'wisdom':
      case 'strengthWisdom':
        player.breakDefenseFlat += value * WISDOM_BREAK_PER_POINT;
        player.skillBoost += value * WISDOM_SKILL_PER_POINT;
        break;
      case 'agility':
        player.penetration += value * AGILITY_PEN_PER_POINT;
        break;
      case 'deepenDamage':
        player.deepenDamage += value;
        break;
      case 'skillLevel':
        skillLevelBonus += value;
        break;
      default:
        // 空词条、控制命中 / 控制增强、物理途径专攻不改变期望伤害面板。
        break;
    }
  };

  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry !== 'object') continue;
    const stat = String(entry.stat || '');
    if (!stat || !MATERIAL_STAT_MAP[stat] || stat === '') continue;
    applyEffect(stat, entry.value);
  }

  if (type === 'mutated') {
    const specialDef = MUTATED_SPECIAL_MAP[special];
    if (specialDef) {
      for (const effect of specialDef.effects) {
        if (effect.skillLevel != null) skillLevelBonus += toNumber(effect.skillLevel, 0);
        else if (effect.stat) applyEffect(effect.stat, effect.value);
      }
    }
  }

  return { player, skillLevelBonus };
}

// 按目标档位校准后的等效秒伤。
function evaluateBuild(entries, type, special, mode, targetKey) {
  const target = getTarget(mode, targetKey);
  const { player, skillLevelBonus } = buildPanel(entries, type, special);
  const correction = target.correction;
  const calibrated = buildBasePlayer();
  const base = buildBasePlayer();

  const adjust = (prop, key) => {
    const value = toNumber(player[prop], base[prop]);
    calibrated[prop] = base[prop] + (value - base[prop]) * toNumber(correction[key], 1);
  };
  adjust('attackMin', 'attack');
  adjust('attackMax', 'attack');
  adjust('penetration', 'penetration');
  adjust('breakDefenseFlat', 'breakDefenseFlat');
  adjust('skillBoost', 'skillBoost');
  adjust('crit', 'crit');
  adjust('deepenDamage', 'deepenDamage');
  adjust('monsterSpecialAttack', 'monsterSpecialAttack');

  // 技能等级：目标站按 materialSkillLevelBonus 提升技能等级，已校准每级增益。
  const levelBonus = skillLevelBonus * toNumber(correction.skillLevel, 1);
  const single = singleSkillDamage(calibrated, target, mode, levelBonus);
  const baseSingle = singleSkillBase(target, mode);
  return target.baseDps + (single - baseSingle) * target.scale;
}

// ---------------------------------------------------------------------------
// 物质对比状态
// ---------------------------------------------------------------------------

function defaultLeftSide() {
  return {
    type: 'normal',
    special: '',
    entries: [
      { stat: 'attack', value: 600 },
      { stat: 'penetration', value: 480 },
      { stat: 'breakDefenseFlat', value: 420 },
    ],
  };
}

function defaultRightSide() {
  return {
    type: 'mutated',
    special: 'wind_blessed',
    entries: [
      { stat: 'crit', value: 500 },
      { stat: 'skillBoost', value: 160 },
      { stat: 'attack', value: 500 },
    ],
  };
}

const DEFAULT_COMPARE_TARGETS = Object.freeze({ pve: 'hardEmperor', pvp: 'standardPlayer' });

function blankEntry() {
  return { stat: '', value: 0 };
}

function createCompareState() {
  return {
    version: 1,
    targets: { ...DEFAULT_COMPARE_TARGETS },
    left: defaultLeftSide(),
    right: defaultRightSide(),
  };
}

function normalizeEntries(entries, fallbackEntries, maxEntries) {
  let list;
  if (Array.isArray(entries)) {
    list = entries.map((entry) => {
      const stat = entry && typeof entry.stat === 'string' && MATERIAL_STAT_MAP[entry.stat] ? entry.stat : '';
      const value = entry && Number.isFinite(Number(entry.value)) ? Number(entry.value) : 0;
      return { stat, value };
    });
  } else {
    list = fallbackEntries.map((entry) => ({ ...entry }));
  }
  if (list.length === 0) list = [blankEntry()];
  return list.slice(0, maxEntries);
}

function normalizeSide(raw, fallback, fallbackType) {
  const side = raw && typeof raw === 'object' ? raw : {};
  let type = side.type === 'normal' || side.type === 'mutated' ? side.type : fallbackType;
  if (type === 'mutated' && side.type !== 'mutated' && fallback && fallback.type) type = fallback.type;
  const maxEntries = MAX_ENTRIES[type];
  const entries = normalizeEntries(side.entries, fallback.entries, maxEntries);
  let special = type === 'mutated' && typeof side.special === 'string' && MUTATED_SPECIAL_MAP[side.special] ? side.special : '';
  if (type === 'mutated' && special === '' && side.special == null && fallback.type === 'mutated') {
    special = fallback.special || '';
  }
  return { type, special, entries };
}

function normalizeCompareState(raw) {
  const fallback = createCompareState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const targets = {
    pve: raw.targets && TARGETS.pve[raw.targets.pve] ? raw.targets.pve : fallback.targets.pve,
    pvp: raw.targets && TARGETS.pvp[raw.targets.pvp] ? raw.targets.pvp : fallback.targets.pvp,
  };
  return {
    version: 1,
    targets,
    left: normalizeSide(raw.left, fallback.left, 'normal'),
    right: normalizeSide(raw.right, fallback.right, 'mutated'),
  };
}

function loadCompareState(storage) {
  const raw = readJson(storage, MATERIAL_COMPARE_STORAGE_KEY);
  return raw ? normalizeCompareState(raw) : createCompareState();
}

function saveCompareState(state, storage) {
  return writeJson(storage, MATERIAL_COMPARE_STORAGE_KEY, normalizeCompareState(state));
}

function setCompareTarget(state, mode, key) {
  const next = clone(state);
  const group = TARGETS[mode];
  if (!group) return next;
  next.targets = next.targets || { ...DEFAULT_COMPARE_TARGETS };
  next.targets[mode] = group[key] ? key : Object.keys(group)[0];
  return next;
}

function setSideType(state, sideKey, type) {
  const next = clone(state);
  const side = next[sideKey];
  if (!side || (type !== 'normal' && type !== 'mutated')) return next;
  side.type = type;
  side.entries = (Array.isArray(side.entries) ? side.entries : []).slice(0, MAX_ENTRIES[type]);
  if (side.entries.length === 0) side.entries = [blankEntry()];
  side.special = type === 'mutated' && MUTATED_SPECIAL_MAP[side.special] ? side.special : '';
  return next;
}

function addCompareEntry(state, sideKey) {
  const next = clone(state);
  const side = next[sideKey];
  if (!side) return next;
  if (!Array.isArray(side.entries)) side.entries = [blankEntry()];
  if (side.entries.length < MAX_ENTRIES[side.type]) side.entries.push(blankEntry());
  return next;
}

function removeCompareEntry(state, sideKey, index) {
  const next = clone(state);
  const side = next[sideKey];
  const i = toInt(index, -1);
  if (!side || !Array.isArray(side.entries) || i < 0 || i >= side.entries.length) return next;
  if (side.entries.length <= 1) return next;
  side.entries.splice(i, 1);
  return next;
}

function setCompareEntry(state, sideKey, index, patch) {
  const next = clone(state);
  const side = next[sideKey];
  const i = toInt(index, -1);
  if (!side || !Array.isArray(side.entries) || i < 0 || i >= side.entries.length) return next;
  const entry = side.entries[i];
  if (patch && typeof patch === 'object') {
    if ('stat' in patch) {
      entry.stat = typeof patch.stat === 'string' && MATERIAL_STAT_MAP[patch.stat] ? patch.stat : '';
    }
    if ('value' in patch) entry.value = Number.isFinite(Number(patch.value)) ? Number(patch.value) : 0;
  }
  return next;
}

function setCompareSpecial(state, sideKey, special) {
  const next = clone(state);
  const side = next[sideKey];
  if (!side) return next;
  if (side.type === 'mutated') {
    side.special = typeof special === 'string' && MUTATED_SPECIAL_MAP[special] ? special : '';
  }
  return next;
}

function syncCompareSides(state) {
  const next = clone(state);
  next.right = clone(next.left);
  if (next.right.type === 'mutated' && !MUTATED_SPECIAL_MAP[next.right.special]) next.right.special = '';
  return normalizeCompareState({ ...next, targets: next.targets });
}

function swapCompareSides(state) {
  const next = clone(state);
  const left = next.left;
  next.left = next.right;
  next.right = left;
  return normalizeCompareState({ ...next, targets: next.targets });
}

function clearCompareEntries(state) {
  const next = clone(state);
  next.left.entries = [blankEntry()];
  next.left.special = '';
  next.right.entries = [blankEntry()];
  next.right.special = '';
  return next;
}

function resetCompareState() {
  return createCompareState();
}

function sideLabel(sideKey) {
  return sideKey === 'left' ? '方案 A（左）' : '方案 B（右）';
}

function typeLabel(type) {
  return type === 'mutated' ? '异变物质' : '普通物质';
}

function pct(delta, base) {
  return base > 0 ? (delta / base) * 100 : 0;
}

// 单条词条 / 异变词条相对无词条基准的独立收益。
function singleContribution(entry, sideType, mode, targetKey) {
  const target = getTarget(mode, targetKey);
  const entries = entry && entry.stat ? [{ stat: entry.stat, value: toNumber(entry.value, 0) }] : [];
  const value = evaluateBuild(entries, 'normal', '', mode, target.key);
  return value - target.baseDps;
}

function specialContribution(special, mode, targetKey) {
  const target = getTarget(mode, targetKey);
  const value = evaluateBuild([], 'mutated', special, mode, target.key);
  return value - target.baseDps;
}

function compareMaterials(state) {
  const s = normalizeCompareState(state);
  const pveTarget = getTarget('pve', s.targets.pve);
  const pvpTarget = getTarget('pvp', s.targets.pvp);
  const baseline = { pve: pveTarget.baseDps, pvp: pvpTarget.baseDps };

  const evaluateSide = (sideKey) => {
    const side = s[sideKey];
    const out = {
      key: sideKey,
      label: sideLabel(sideKey),
      type: side.type,
      typeLabel: typeLabel(side.type),
      special: side.special,
      entries: side.entries.map((entry) => ({ ...entry })),
      entryGains: side.entries.map((entry) => ({
        pve: singleContribution(entry, side.type, 'pve', pveTarget.key),
        pvp: singleContribution(entry, side.type, 'pvp', pvpTarget.key),
      })),
      specialGain: side.type === 'mutated' && side.special
        ? { pve: specialContribution(side.special, 'pve', pveTarget.key), pvp: specialContribution(side.special, 'pvp', pvpTarget.key) }
        : null,
      pve: {},
      pvp: {},
    };
    for (const mode of ['pve', 'pvp']) {
      const target = mode === 'pve' ? pveTarget : pvpTarget;
      const dps = evaluateBuild(side.entries, side.type, side.special, mode, target.key);
      const delta = dps - baseline[mode];
      out[mode] = { dps, delta, pct: pct(delta, baseline[mode]) };
    }
    return out;
  };

  const left = evaluateSide('left');
  const right = evaluateSide('right');

  const modes = {};
  for (const mode of ['pve', 'pvp']) {
    const target = mode === 'pve' ? pveTarget : pvpTarget;
    const l = left[mode];
    const r = right[mode];
    let better = 'tie';
    if (Math.abs(l.dps - r.dps) > 1e-9) better = l.dps > r.dps ? 'left' : 'right';
    const diff = Math.abs(l.dps - r.dps);
    const loser = better === 'left' ? r.dps : better === 'right' ? l.dps : l.dps;
    const winnerLabel = better === 'left' ? left.label : better === 'right' ? right.label : '持平';
    modes[mode] = {
      mode,
      label: MODE_LABELS[mode],
      targetKey: target.key,
      targetLabel: target.label,
      base: baseline[mode],
      left: l,
      right: r,
      better,
      winnerLabel,
      diff,
      leadPct: better !== 'tie' && loser > 0 ? (diff / loser) * 100 : 0,
    };
  }

  return {
    targets: {
      pve: { key: pveTarget.key, label: pveTarget.label },
      pvp: { key: pvpTarget.key, label: pvpTarget.label },
    },
    baseline,
    left,
    right,
    modes,
  };
}

// ---------------------------------------------------------------------------
// 物质合成：档位、概率与保底
// ---------------------------------------------------------------------------

// 目标站合成档位：含保底综合率（= 1 / 期望手数）、硬保底手数。
// p5（5+5 → 6 词条）的 21.92% / 8 手来自目标站保底记录页「非凡物质 · 合成词条数量」。
const SYNTH_TIERS = Object.freeze([
  Object.freeze({ id: 'p1', from: 1, to: 2, label: '1+1 → 2★', short: '1+1', rate: 0.2572, pity: 10, note: '1★ 材料 ×2 → 2★ 材料 ×1' }),
  Object.freeze({ id: 'p2', from: 2, to: 3, label: '2+2 → 3★', short: '2+2', rate: 0.2472, pity: 10, note: '2★ 材料 ×2 → 3★ 材料 ×1' }),
  Object.freeze({ id: 'p3', from: 3, to: 4, label: '3+3 → 4★', short: '3+3', rate: 0.2391, pity: 8, note: '3★ 材料 ×2 → 4★ 材料 ×1' }),
  Object.freeze({ id: 'p4', from: 4, to: 5, label: '4+4 → 5★', short: '4+4', rate: 0.2288, pity: 8, note: '4★ 材料 ×2 → 5★ 材料 ×1' }),
  Object.freeze({ id: 'p5', from: 5, to: 6, label: '5+5 → 6★', short: '5+5', rate: 0.2192, pity: 8, note: '5★ 材料 ×2 → 6★ 材料 ×1' }),
]);

const SYNTH_TIER_MAP = Object.freeze(
  Object.fromEntries(SYNTH_TIERS.map((tier) => [tier.id, tier])),
);

const SYNTH_FACTIONS = Object.freeze([
  Object.freeze({ id: 'atk', label: '攻击物质' }),
  Object.freeze({ id: 'def', label: '防御物质' }),
]);
const SYNTH_FACTION_MAP = Object.freeze(
  Object.fromEntries(SYNTH_FACTIONS.map((faction) => [faction.id, faction])),
);

const SYNTH_MAX_STAR = 6;
const DEFAULT_INVENTORY = Object.freeze({ 1: 12, 2: 6, 3: 4, 4: 3, 5: 2, 6: 0 });

function getSynthTier(tierId) {
  return SYNTH_TIER_MAP[tierId] || SYNTH_TIERS[0];
}

function getSynthFaction(factionId) {
  return SYNTH_FACTION_MAP[factionId] || SYNTH_FACTIONS[0];
}

function synthSlotKey(tierId, factionId) {
  return `${getSynthTier(tierId).id}:${getSynthFaction(factionId).id}`;
}

const SYNTH_SLOT_KEYS = Object.freeze(
  SYNTH_TIERS.flatMap((tier) => SYNTH_FACTIONS.map((faction) => `${tier.id}:${faction.id}`)),
);

// 由「含保底综合率 = 1 / 期望手数」反解单次成功率：
// 解 x / (1 - (1 - x)^pity) = effectiveRate。
function inversePityRate(effectiveRate, pity) {
  const e = toNumber(effectiveRate, 0);
  const t = Math.max(1, toInt(pity, 1));
  if (e <= 0) return 0;
  if (t <= 1) return clamp(e, 0, 1);
  let low = 1e-7;
  let high = 0.9999999;
  for (let i = 0; i < 90; i += 1) {
    const mid = (low + high) / 2;
    const value = mid / (1 - Math.pow(1 - mid, t));
    if (value < e) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

const tierRateCache = new Map();
function getSynthRates(tierId) {
  const tier = getSynthTier(tierId);
  if (!tierRateCache.has(tier.id)) {
    const baseRate = inversePityRate(tier.rate, tier.pity);
    tierRateCache.set(tier.id, {
      baseRate,
      effectiveRate: tier.rate,
      expectedHands: 1 / tier.rate,
      pity: tier.pity,
    });
  }
  return { ...tierRateCache.get(tier.id) };
}

// 当前失败次数下的保底与下一手概率。
function pitySummary(tierId, fails) {
  const tier = getSynthTier(tierId);
  const { baseRate, effectiveRate, expectedHands, pity } = getSynthRates(tier.id);
  const f = clamp(toInt(fails, 0), 0, pity - 1);
  const remaining = pity - f;
  const guaranteed = f >= pity - 1;
  const nextChance = guaranteed ? 1 : baseRate;
  const q = 1 - baseRate;
  const expectedRemaining = (1 - Math.pow(q, remaining)) / baseRate;
  const distribution = [];
  for (let step = 1; step <= remaining; step += 1) {
    const isLast = step === remaining;
    distribution.push({
      hand: f + step,
      step,
      chance: isLast ? Math.pow(q, step - 1) : baseRate * Math.pow(q, step - 1),
      guaranteed: isLast,
    });
  }
  return {
    tierId: tier.id,
    effectiveRate,
    baseRate,
    expectedHands,
    pity,
    fails: f,
    remaining,
    guaranteed,
    nextChance,
    failChance: guaranteed ? 0 : 1 - baseRate,
    expectedRemaining,
    worstRemaining: remaining,
    distribution,
  };
}

function createSynthState() {
  const pity = {};
  const stats = {};
  for (const key of SYNTH_SLOT_KEYS) {
    pity[key] = 0;
    stats[key] = { fails: 0, successes: 0, consumed: 0, produced: 0 };
  }
  return {
    version: 1,
    tier: 'p1',
    faction: 'atk',
    pity,
    stats,
    inventory: { ...DEFAULT_INVENTORY },
  };
}

function normalizeSynthState(raw) {
  const fallback = createSynthState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const tier = SYNTH_TIER_MAP[raw.tier] ? raw.tier : fallback.tier;
  const faction = SYNTH_FACTION_MAP[raw.faction] ? raw.faction : fallback.faction;
  const pity = {};
  const stats = {};
  for (const tierDef of SYNTH_TIERS) {
    for (const factionDef of SYNTH_FACTIONS) {
      const key = `${tierDef.id}:${factionDef.id}`;
      const rawPity = raw.pity && typeof raw.pity === 'object' ? raw.pity[key] : undefined;
      pity[key] = clamp(toInt(rawPity, 0), 0, tierDef.pity - 1);
      const rawStats = raw.stats && typeof raw.stats === 'object' && raw.stats[key] && typeof raw.stats[key] === 'object' ? raw.stats[key] : {};
      stats[key] = {
        fails: Math.max(0, toInt(rawStats.fails, 0)),
        successes: Math.max(0, toInt(rawStats.successes, 0)),
        consumed: Math.max(0, toInt(rawStats.consumed, 0)),
        produced: Math.max(0, toInt(rawStats.produced, 0)),
      };
    }
  }
  const inventory = {};
  for (let star = 1; star <= SYNTH_MAX_STAR; star += 1) {
    const rawValue = raw.inventory && typeof raw.inventory === 'object' ? raw.inventory[star] : undefined;
    inventory[star] = clamp(toInt(rawValue, fallback.inventory[star]), 0, 99999);
  }
  return { version: 1, tier, faction, pity, stats, inventory };
}

function loadSynthesisState(storage) {
  const raw = readJson(storage, SYNTHESIS_STORAGE_KEY);
  return raw ? normalizeSynthState(raw) : createSynthState();
}

function saveSynthesisState(state, storage) {
  return writeJson(storage, SYNTHESIS_STORAGE_KEY, normalizeSynthState(state));
}

function setSynthTier(state, tierId) {
  const next = clone(state);
  if (SYNTH_TIER_MAP[tierId]) next.tier = tierId;
  return next;
}

function setSynthFaction(state, factionId) {
  const next = clone(state);
  if (SYNTH_FACTION_MAP[factionId]) next.faction = factionId;
  return next;
}

function setSynthInventory(state, star, count) {
  const next = clone(state);
  const s = toInt(star, 0);
  if (s < 1 || s > SYNTH_MAX_STAR) return next;
  next.inventory = next.inventory && typeof next.inventory === 'object' ? next.inventory : { ...DEFAULT_INVENTORY };
  next.inventory[s] = clamp(toInt(count, 0), 0, 99999);
  return next;
}

function resetSynthPity(state, tierId, factionId) {
  const next = clone(state);
  const key = synthSlotKey(tierId, factionId);
  if (!next.pity || typeof next.pity !== 'object') next.pity = {};
  next.pity[key] = 0;
  return next;
}

function resetSynthAll() {
  return createSynthState();
}

// 记录一次失败：一手需要 2 份当前星级原料，失败消耗 1 份（保留另一份），保底 +1；到硬保底上限后不可再失败。
function recordSynthFailure(state, tierId, factionId) {
  const current = normalizeSynthState(state);
  const tier = getSynthTier(tierId);
  const faction = getSynthFaction(factionId);
  const key = `${tier.id}:${faction.id}`;
  const fails = current.pity[key];
  if (fails >= tier.pity - 1) {
    return {
      ok: false, reason: 'pity-limit', state: current, key,
      message: `已到 ${tier.pity} 手保底：下一手必成，不能再记失败`,
    };
  }
  const stock = current.inventory[tier.from];
  if (stock < 2) {
    return {
      ok: false, reason: 'insufficient', state: current, key, needed: 2, stock,
      message: `库存不足：合成一手至少需要 2 份 ${tier.from}★ 材料（失败消耗 1 份、保留 1 份），当前 ${stock} 份`,
    };
  }
  current.inventory[tier.from] = stock - 1;
  current.pity[key] = fails + 1;
  current.stats[key].fails += 1;
  current.stats[key].consumed += 1;
  return {
    ok: true, state: current, key, consumed: 1, produced: 0, hand: fails + 1,
    wasGuaranteed: false, fails: current.pity[key],
    message: `已记录失败：消耗 1 份 ${tier.from}★，保底 ${current.pity[key]}/${tier.pity - 1}`,
  };
}

// 记录一次成功：消耗 2 份当前星级原料，产出 1 份下一星级，保底清零。
function recordSynthSuccess(state, tierId, factionId) {
  const current = normalizeSynthState(state);
  const tier = getSynthTier(tierId);
  const faction = getSynthFaction(factionId);
  const key = `${tier.id}:${faction.id}`;
  const fails = current.pity[key];
  const stock = current.inventory[tier.from];
  if (stock < 2) {
    return {
      ok: false, reason: 'insufficient', state: current, key, needed: 2, stock,
      message: `库存不足：成功需要 2 份 ${tier.from}★ 材料，当前 ${stock} 份`,
    };
  }
  const wasGuaranteed = fails >= tier.pity - 1;
  current.inventory[tier.from] = stock - 2;
  current.inventory[tier.to] = Math.min(99999, current.inventory[tier.to] + 1);
  current.pity[key] = 0;
  current.stats[key].successes += 1;
  current.stats[key].consumed += 2;
  current.stats[key].produced += 1;
  return {
    ok: true, state: current, key, consumed: 2, produced: 1, hand: fails + 1,
    wasGuaranteed, fails: 0,
    message: `已记录成功：消耗 2 份 ${tier.from}★，产出 1 份 ${tier.to}★，保底清零`,
  };
}

// 库存方案：最坏保底消耗、平均消耗、当前库存最多可尝试手数。
function synthInventoryPlan(state, tierId, factionId) {
  const current = normalizeSynthState(state);
  const tier = getSynthTier(tierId);
  const key = `${tier.id}:${getSynthFaction(factionId).id}`;
  const summary = pitySummary(tier.id, current.pity[key]);
  const stock = current.inventory[tier.from];
  const worstNeed = summary.remaining + 1; // 最坏：remaining-1 次失败各消耗 1 + 成功消耗 2
  const avgNeed = summary.expectedRemaining + 1;
  const attempts = stock >= 2 ? stock - 1 : 0; // 每次失败消耗 1，最后一手成功消耗 2
  const enoughForOne = stock >= 2;
  const canGuarantee = stock >= worstNeed;
  return {
    key,
    tierId: tier.id,
    fromStar: tier.from,
    toStar: tier.to,
    stock,
    worstNeed,
    avgNeed,
    attempts,
    enoughForOne,
    canGuarantee,
    deficit: Math.max(0, worstNeed - stock),
    status: canGuarantee ? 'guaranteed' : enoughForOne ? 'short' : 'empty',
    remainingHands: summary.remaining,
    guaranteed: summary.guaranteed,
  };
}

module.exports = { MATERIAL_COMPARE_STORAGE_KEY, SYNTHESIS_STORAGE_KEY, WISDOM_BREAK_PER_POINT, WISDOM_SKILL_PER_POINT, AGILITY_PEN_PER_POINT, MATERIAL_STATS, MATERIAL_STAT_MAP, MUTATED_SPECIALS, MUTATED_SPECIAL_MAP, MAX_ENTRIES, NO_DAMAGE_STATS, MODE_LABELS, BASE_PLAYER, TARGETS, TARGET_OPTIONS, BASE_SKILL, singleSkillDamage, buildPanel, evaluateBuild, DEFAULT_COMPARE_TARGETS, blankEntry, createCompareState, normalizeCompareState, loadCompareState, saveCompareState, setCompareTarget, setSideType, addCompareEntry, removeCompareEntry, setCompareEntry, setCompareSpecial, syncCompareSides, swapCompareSides, clearCompareEntries, resetCompareState, singleContribution, specialContribution, compareMaterials, SYNTH_TIERS, SYNTH_TIER_MAP, SYNTH_FACTIONS, SYNTH_FACTION_MAP, SYNTH_MAX_STAR, DEFAULT_INVENTORY, getSynthTier, getSynthFaction, synthSlotKey, SYNTH_SLOT_KEYS, inversePityRate, getSynthRates, pitySummary, createSynthState, normalizeSynthState, loadSynthesisState, saveSynthesisState, setSynthTier, setSynthFaction, setSynthInventory, resetSynthPity, resetSynthAll, recordSynthFailure, recordSynthSuccess, synthInventoryPlan };
