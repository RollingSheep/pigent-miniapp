/**
 * 伤害查询页的纯逻辑：数据筛选、卡片摘要与详情视图模型。
 *
 * 数据来自主项目抽取的 damage-query-data.js，本文件不包含任何 Web UI / DOM 逻辑，
 * 也不依赖 wx，可直接在 Node 中做校验。
 */
const DATA = require('./damage-query-data.js');

const KIND_META = {
  skills: {
    title: '技能查询',
    intro: '按职业与技能类型浏览学徒 / 魔女技能，展开可做简化期望伤害估算，并查看伤害分段、效果文字、投影说明、品阶与学徒天赋资料。',
    searchPlaceholder: '搜索技能名、标签或效果',
    emptyText: '没有匹配的技能，试试调整关键词或筛选条件',
    unit: '条技能',
  },
  puppets: {
    title: '秘偶技能',
    intro: '查看秘偶的定位、技能机制、伤害分段、升星效果与属性成长，并按面板攻击力、等级与星级估算整套伤害。',
    searchPlaceholder: '搜索秘偶、技能、定位或效果',
    emptyText: '没有匹配的秘偶，试试调整关键词或筛选条件',
    unit: '个秘偶',
  },
  seals: {
    title: '封印物查询',
    intro: '按槽位、赛季、稀有度、等级与品质浏览封印物，展开查看效果、负面效果与伤害估算（有公式的条目可按面板攻击力试算）。',
    searchPlaceholder: '搜索名称、效果或负面效果',
    emptyText: '没有匹配的封印物，试试调整关键词或筛选条件',
    unit: '件封印物',
  },
};

const CLASS_LABELS = {
  apprentice: '学徒',
  witch: '魔女',
};

const SLOT_LABELS = {
  attack: '攻击',
  defense: '防御',
  special: '特殊',
};

const SLOT_ORDER = ['attack', 'defense', 'special'];
const TIER_ORDER = ['T0', 'T1', '上阵位', '红色'];
const TAG_ORDER = ['PVE', 'PVP', '输出', '坦克', '治疗', '辅助', '破盾', '重伤', '控制', '群体', '隐身', '位移'];
const RARITY_ORDER = ['竞技', '有一定危险', '危险', '通用', '副本', '待定'];
const QUALITY_ORDER = ['紫色', '金色'];

const COMPONENT_CONDITIONS = {
  always: '常驻',
  study: '研习状态',
  noStudy: '非研习状态',
  spaceCageTalent: '空间牢笼天赋',
  noFootprint: '无足迹',
  footprint: '有足迹',
  stackDoorTalent: '叠门天赋',
};

const PASSIVE_RULE_LABELS = {
  footprintOnSkill: '足迹获取',
  cooldownReduction: '冷却缩减',
  researchCasts: '研习施放',
  energyOnSkill: '能量获取',
  energyMax: '能量上限',
  stackDoorUnlock: '空间牢笼解锁',
  footprintConsume: '足迹消耗',
};

function normalizeKind(kind) {
  return Object.prototype.hasOwnProperty.call(KIND_META, kind) ? kind : 'skills';
}

function getData() {
  return DATA;
}

function getList(kind, data) {
  const source = data || DATA;
  if (kind === 'puppets') return (source.puppets && source.puppets.list) || [];
  if (kind === 'seals') return Array.isArray(source.seals) ? source.seals : [];
  return (source.skills && source.skills.list) || [];
}

function buildMeta(kind) {
  const key = normalizeKind(kind);
  const meta = KIND_META[key];
  const total = getList(key, DATA).length;
  return {
    kind: key,
    title: meta.title,
    intro: meta.intro,
    searchPlaceholder: meta.searchPlaceholder,
    emptyText: meta.emptyText,
    total,
    totalText: total + ' ' + meta.unit,
    footer: '静态资料查询 · 数据来自主项目（v' + DATA.version + '）· 仅作查询展示，不进行实时伤害计算',
  };
}

function defaultFilters(kind) {
  const key = normalizeKind(kind);
  if (key === 'puppets') return { tier: 'all', tag: 'all' };
  if (key === 'seals') return { slot: 'all', season: 'all', rarity: 'all', quality: 'all', grade: 'all' };
  return { classId: 'all', category: 'all' };
}

function tierValue(tier) {
  return tier || '__none__';
}

function normalizeFilters(kind, data, filters) {
  const key = normalizeKind(kind);
  const list = getList(key, data || DATA);
  const input = filters || {};
  const next = defaultFilters(key);
  if (key === 'skills') {
    const classId = input.classId;
    next.classId = classId === 'apprentice' || classId === 'witch' ? classId : 'all';
    const classList = next.classId === 'all' ? list : list.filter((item) => item.classId === next.classId);
    const categories = [];
    for (const item of classList) {
      if (item.category && categories.indexOf(item.category) < 0) categories.push(item.category);
    }
    next.category = input.category && categories.indexOf(input.category) >= 0 ? input.category : 'all';
    return next;
  }
  if (key === 'puppets') {
    const tiers = [];
    for (const item of list) {
      const value = tierValue(item.tier);
      if (tiers.indexOf(value) < 0) tiers.push(value);
    }
    next.tier = input.tier && tiers.indexOf(input.tier) >= 0 ? input.tier : 'all';
    const tags = [];
    for (const item of list) {
      for (const tag of item.tags || []) {
        if (tags.indexOf(tag) < 0) tags.push(tag);
      }
    }
    next.tag = input.tag && tags.indexOf(input.tag) >= 0 ? input.tag : 'all';
    return next;
  }
  const slots = [];
  const seasons = [];
  const rarities = [];
  const qualities = [];
  const grades = [];
  for (const item of list) {
    if (item.slot && slots.indexOf(item.slot) < 0) slots.push(item.slot);
    if (item.season && seasons.indexOf(item.season) < 0) seasons.push(item.season);
    if (item.rarity && rarities.indexOf(item.rarity) < 0) rarities.push(item.rarity);
    if (item.quality && qualities.indexOf(item.quality) < 0) qualities.push(item.quality);
    if (item.grade !== undefined && item.grade !== null && grades.indexOf(String(item.grade)) < 0) grades.push(String(item.grade));
  }
  next.slot = input.slot && slots.indexOf(input.slot) >= 0 ? input.slot : 'all';
  next.season = input.season && seasons.indexOf(input.season) >= 0 ? input.season : 'all';
  next.rarity = input.rarity && rarities.indexOf(input.rarity) >= 0 ? input.rarity : 'all';
  next.quality = input.quality && qualities.indexOf(input.quality) >= 0 ? input.quality : 'all';
  next.grade = input.grade !== undefined && input.grade !== null && grades.indexOf(String(input.grade)) >= 0 ? String(input.grade) : 'all';
  return next;
}

function sortByOrder(values, order) {
  return values.slice().sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
}

function option(value, label, count) {
  return { value, label, count };
}

function buildFilterRows(kind, data, filters) {
  const key = normalizeKind(kind);
  const list = getList(key, data || DATA);
  const active = normalizeFilters(key, data || DATA, filters);
  if (key === 'skills') {
    const classOptions = [option('all', '全部', list.length)];
    for (const classId of ['apprentice', 'witch']) {
      classOptions.push(option(classId, CLASS_LABELS[classId], list.filter((item) => item.classId === classId).length));
    }
    const classList = active.classId === 'all' ? list : list.filter((item) => item.classId === active.classId);
    const categories = [];
    for (const item of classList) {
      if (item.category && categories.indexOf(item.category) < 0) categories.push(item.category);
    }
    const categoryOptions = [option('all', '全部', classList.length)];
    for (const category of categories) {
      categoryOptions.push(option(category, category, classList.filter((item) => item.category === category).length));
    }
    return [
      { key: 'classId', label: '职业', value: active.classId, options: classOptions },
      { key: 'category', label: '类型', value: active.category, options: categoryOptions },
    ];
  }
  if (key === 'puppets') {
    const tiers = [];
    for (const item of list) {
      const value = tierValue(item.tier);
      if (tiers.indexOf(value) < 0) tiers.push(value);
    }
    const orderedTiers = sortByOrder(tiers, TIER_ORDER);
    const tierOptions = [option('all', '全部', list.length)];
    for (const tier of orderedTiers) {
      tierOptions.push(option(tier, tier === '__none__' ? '未标注' : tier, list.filter((item) => tierValue(item.tier) === tier).length));
    }
    const tags = [];
    for (const item of list) {
      for (const tag of item.tags || []) {
        if (tags.indexOf(tag) < 0) tags.push(tag);
      }
    }
    const orderedTags = sortByOrder(tags, TAG_ORDER);
    const tagOptions = [option('all', '全部', list.length)];
    for (const tag of orderedTags) {
      tagOptions.push(option(tag, tag, list.filter((item) => (item.tags || []).indexOf(tag) >= 0).length));
    }
    return [
      { key: 'tier', label: '梯度', value: active.tier, options: tierOptions },
      { key: 'tag', label: '定位', value: active.tag, options: tagOptions },
    ];
  }
  const slots = [];
  const seasons = [];
  const rarities = [];
  const qualities = [];
  const grades = [];
  for (const item of list) {
    if (item.slot && slots.indexOf(item.slot) < 0) slots.push(item.slot);
    if (item.season && seasons.indexOf(item.season) < 0) seasons.push(item.season);
    if (item.rarity && rarities.indexOf(item.rarity) < 0) rarities.push(item.rarity);
    if (item.quality && qualities.indexOf(item.quality) < 0) qualities.push(item.quality);
    if (item.grade !== undefined && item.grade !== null && grades.indexOf(String(item.grade)) < 0) grades.push(String(item.grade));
  }
  const slotOptions = [option('all', '全部', list.length)];
  for (const slot of sortByOrder(slots, SLOT_ORDER)) {
    const slotLabel = SLOT_LABELS[slot] || slot;
    slotOptions.push(option(slot, slotLabel, list.filter((item) => item.slot === slot).length));
  }
  const seasonOptions = [option('all', '全部', list.length)];
  for (const season of seasons) {
    seasonOptions.push(option(season, season, list.filter((item) => item.season === season).length));
  }
  const rarityOptions = [option('all', '全部', list.length)];
  for (const rarity of sortByOrder(rarities, RARITY_ORDER)) {
    rarityOptions.push(option(rarity, rarity, list.filter((item) => item.rarity === rarity).length));
  }
  const qualityOptions = [option('all', '全部', list.length)];
  for (const quality of sortByOrder(qualities, QUALITY_ORDER)) {
    qualityOptions.push(option(quality, quality, list.filter((item) => item.quality === quality).length));
  }
  const gradeOptions = [option('all', '全部', list.length)];
  const orderedGrades = grades.slice().sort((a, b) => Number(b) - Number(a));
  for (const grade of orderedGrades) {
    gradeOptions.push(option(grade, grade + ' 级', list.filter((item) => String(item.grade) === grade).length));
  }
  return [
    { key: 'slot', label: '槽位', value: active.slot, options: slotOptions },
    { key: 'season', label: '赛季', value: active.season, options: seasonOptions },
    { key: 'rarity', label: '稀有度', value: active.rarity, options: rarityOptions },
    { key: 'grade', label: '等级', value: active.grade, options: gradeOptions },
    { key: 'quality', label: '品质', value: active.quality, options: qualityOptions },
  ];
}

function matchesFilters(kind, item, filters) {
  const key = normalizeKind(kind);
  if (key === 'skills') {
    if (filters.classId !== 'all' && item.classId !== filters.classId) return false;
    if (filters.category !== 'all' && item.category !== filters.category) return false;
    return true;
  }
  if (key === 'puppets') {
    if (filters.tier !== 'all' && tierValue(item.tier) !== filters.tier) return false;
    if (filters.tag !== 'all' && (item.tags || []).indexOf(filters.tag) < 0) return false;
    return true;
  }
  if (filters.slot !== 'all' && item.slot !== filters.slot) return false;
  if (filters.season !== 'all' && item.season !== filters.season) return false;
  if (filters.rarity !== 'all' && item.rarity !== filters.rarity) return false;
  if (filters.quality !== 'all' && item.quality !== filters.quality) return false;
  if (filters.grade !== 'all' && String(item.grade) !== String(filters.grade)) return false;
  return true;
}

function attrLabelMap(data) {
  const defs = (data && data.puppets && data.puppets.attrDefs) || {};
  const map = {};
  for (const key of Object.keys(defs)) {
    map[key] = defs[key].label || key;
  }
  return map;
}

function buildHaystack(kind, item, data) {
  const key = normalizeKind(kind);
  const parts = [];
  if (key === 'skills') {
    const pool = Array.isArray(item.projectionPool) ? item.projectionPool : [];
    for (const id of pool) {
      const target = getList('skills', data).find((skill) => skill.id === id);
      parts.push(target ? target.name : id);
    }
    parts.push(
      item.name,
      item.category,
      CLASS_LABELS[item.classId] || item.classId,
      item.archetypeLabel,
      item.damageType,
      item.targetShape,
      (item.tags || []).join(' '),
      (item.specialEffects || []).join(' '),
      (item.components || []).map((comp) => comp.name).join(' ')
    );
  } else if (key === 'puppets') {
    const skill = item.skill || {};
    const labels = attrLabelMap(data);
    parts.push(
      item.name,
      item.tier,
      item.role,
      (item.tags || []).join(' '),
      item.summary,
      item.skillName,
      (item.recommendPaths || []).join(' '),
      (item.attributes || []).map((attr) => labels[attr] || attr).join(' '),
      (item.stars || []).map((star) => star.effect).join(' '),
      skill.name,
      skill.kind,
      skill.shape,
      skill.desc,
      (skill.effects || []).join(' ')
    );
  } else {
    parts.push(
      item.name,
      item.slotLabel,
      SLOT_LABELS[item.slot],
      item.season,
      item.rarity,
      item.quality,
      item.richName,
      item.description,
      (item.effects || []).join(' '),
      (item.negativeEffects || []).join(' ')
    );
  }
  return parts.filter((part) => part !== undefined && part !== null && part !== '').join(' ').toLowerCase();
}

function filterItems(kind, data, filters, q) {
  const key = normalizeKind(kind);
  const source = data || DATA;
  const active = normalizeFilters(key, source, filters);
  const keyword = String(q || '').trim().toLowerCase();
  return getList(key, source).filter((item) => {
    if (!matchesFilters(key, item, active)) return false;
    if (!keyword) return true;
    return buildHaystack(key, item, source).indexOf(keyword) >= 0;
  });
}

function hasActiveFilters(kind, filters, q) {
  const key = normalizeKind(kind);
  const defaults = defaultFilters(key);
  const active = filters || {};
  if (String(q || '').trim() !== '') return true;
  return Object.keys(defaults).some((name) => active[name] !== defaults[name]);
}

function fmt(value, digits) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  const precision = digits === undefined ? 2 : digits;
  const fixed = Number(num.toFixed(precision));
  return String(fixed);
}

function cooldownText(value) {
  if (value === null || value === undefined) return '—';
  return fmt(value, 1) + ' 秒';
}

function conditionText(condition) {
  if (!condition) return '—';
  return COMPONENT_CONDITIONS[condition] || condition;
}

function energyScalingText(scaling) {
  if (!scaling) return '—';
  const parts = [];
  if (scaling.minimum !== undefined && scaling.minimum !== null && scaling.maximum !== undefined && scaling.maximum !== null) {
    parts.push(scaling.minimum + ' ~ ' + scaling.maximum + ' 点');
  }
  if (scaling.bonusPerPoint !== undefined && scaling.bonusPerPoint !== null) {
    parts.push('每点 +' + fmt(scaling.bonusPerPoint, 1) + '%');
  }
  return parts.length ? parts.join('，') : '—';
}

/* ------------------------------------------------------------------ *
 * 简化期望估算（与 Web public/damage-ui-query.js 同款口径）
 * ------------------------------------------------------------------ */

const SKILL_DEFAULT_ATTACK = 3747;
const PUPPET_DEFAULT_ATTACK = 3747;
const PUPPET_DEFAULT_LEVEL = 30;
const PUPPET_DEFAULT_STAR = 50;
const SEAL_DEFAULT_ATTACK = 3747;
const TALENT_LABELS = { flash: '闪袭天赋', patrol: '巡星天赋' };
// 与 Web DQ_COND_LABEL 一致，用于估算分段的徽标与未生效原因。
const CONDITION_LABELS = {
  study: '研习状态',
  noStudy: '非研习',
  footprint: '足迹状态',
  noFootprint: '非足迹',
  stackDoorTalent: '星空之邀',
  spaceCageTalent: '群星囚笼',
};

function numOrDefault(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toMainNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function defaultSkillInputs() {
  return {
    attack: SKILL_DEFAULT_ATTACK,
    attackText: String(SKILL_DEFAULT_ATTACK),
    energy: 3,
    study: false,
    footprint: false,
    talent: false,
    mode: 'pve',
    levels: {},
    levelDraft: null,
  };
}

function normalizeSkillInputs(inputs) {
  const raw = inputs || {};
  const attack = clampNumber(toMainNumber(raw.attack, SKILL_DEFAULT_ATTACK), 0, 100000000);
  const levels = raw.levels && typeof raw.levels === 'object' && !Array.isArray(raw.levels)
    ? Object.assign({}, raw.levels)
    : {};
  let levelDraft = null;
  if (raw.levelDraft && typeof raw.levelDraft === 'object' && raw.levelDraft.id) {
    levelDraft = { id: String(raw.levelDraft.id), text: String(raw.levelDraft.text == null ? '' : raw.levelDraft.text) };
  }
  return {
    attack,
    attackText: typeof raw.attackText === 'string' ? raw.attackText : String(attack),
    energy: clampNumber(Math.round(toMainNumber(raw.energy, 3)), 3, 10),
    study: !!raw.study,
    footprint: !!raw.footprint,
    talent: !!raw.talent,
    mode: raw.mode === 'pvp' ? 'pvp' : 'pve',
    levels,
    levelDraft,
  };
}

function defaultPuppetInputs() {
  return {
    attack: PUPPET_DEFAULT_ATTACK,
    attackText: String(PUPPET_DEFAULT_ATTACK),
    level: PUPPET_DEFAULT_LEVEL,
    levelText: String(PUPPET_DEFAULT_LEVEL),
    star: PUPPET_DEFAULT_STAR,
    starText: String(PUPPET_DEFAULT_STAR),
  };
}

function normalizePuppetInputs(inputs) {
  const raw = inputs || {};
  const attack = clampNumber(toMainNumber(raw.attack, PUPPET_DEFAULT_ATTACK), 0, 100000000);
  const level = clampNumber(Math.round(toMainNumber(raw.level, PUPPET_DEFAULT_LEVEL)), 1, 50);
  const star = clampNumber(Math.round(toMainNumber(raw.star, PUPPET_DEFAULT_STAR)), 1, 50);
  return {
    attack,
    attackText: typeof raw.attackText === 'string' ? raw.attackText : String(attack),
    level,
    levelText: typeof raw.levelText === 'string' ? raw.levelText : String(level),
    star,
    starText: typeof raw.starText === 'string' ? raw.starText : String(star),
  };
}

function defaultSealInputs() {
  return { attack: SEAL_DEFAULT_ATTACK, attackText: String(SEAL_DEFAULT_ATTACK) };
}

function normalizeSealInputs(inputs) {
  const raw = inputs || {};
  const attack = clampNumber(toMainNumber(raw.attack, SEAL_DEFAULT_ATTACK), 0, 100000000);
  return { attack, attackText: typeof raw.attackText === 'string' ? raw.attackText : String(attack) };
}

/**
 * 技能等级插值。与 Web dqBaseAt 完全一致：
 * raw = base + (level - refLevel) * (next - base)，魔女（refLevel = 47）结果下限为 0。
 */
function dqBaseAt(skill, comp, level) {
  const raw = Number(comp.base || 0) + (level - Number(skill.refLevel || 0)) * (Number(comp.next || 0) - Number(comp.base || 0));
  return Number(skill.refLevel) === 47 ? Math.max(0, raw) : raw;
}

function dqCondOk(comp, opts) {
  const options = opts || {};
  switch (comp.condition) {
    case 'study': return !!options.study;
    case 'noStudy': return !options.study;
    case 'footprint': return !!options.footprint;
    case 'noFootprint': return !options.footprint;
    case 'stackDoorTalent': return !!options.talent && numOrDefault(options.energy, 0) >= numOrDefault(comp.minEnergy, 6);
    case 'spaceCageTalent': return !!options.talent;
    default: return true;
  }
}

function dqInactiveReason(comp, opts) {
  const options = opts || {};
  if (comp.condition === 'stackDoorTalent') {
    return numOrDefault(options.energy, 0) < numOrDefault(comp.minEnergy, 6)
      ? '需 ≥ ' + numOrDefault(comp.minEnergy, 6) + ' 层星空能量'
      : '未计入天赋';
  }
  if (comp.condition === 'spaceCageTalent') return '未计入天赋';
  const label = CONDITION_LABELS[comp.condition];
  return label ? '需' + label : '条件未满足';
}

/**
 * 与 Web dqSkillCompute 同款：单段 = 基础伤害（等级）+ 攻击系数 × 面板攻击力，
 * 再按段数、概率、研习/足迹/能量/天赋与 PVE 倍率汇总。
 */
function dqSkillCompute(skill, opts) {
  const options = opts || {};
  const attack = Math.max(0, numOrDefault(options.attack, 0));
  const level = clampNumber(Math.round(numOrDefault(options.level, skill.level)), 1, numOrDefault(options.maxLevel, 100));
  const energy = clampNumber(Math.round(numOrDefault(options.energy, 3)), 3, 10);
  const rows = (skill.components || []).map((comp) => {
    const active = dqCondOk(comp, Object.assign({}, options, { energy }));
    const base = dqBaseAt(skill, comp, level);
    const coef = numOrDefault(comp.coef, 0);
    const hit = Math.max(1, Math.round(numOrDefault(comp.hit, 1)));
    const prob = Math.max(0, numOrDefault(comp.prob, 1));
    const pve = options.mode === 'pve' && comp.pveMultiplier ? numOrDefault(comp.pveMultiplier, 1) : 1;
    let energyMult = 1;
    let scaling = null;
    if (skill.id === 'stack_door') {
      scaling = comp.energyScaling || skill.energyScaling || null;
      if (scaling) {
        const min = numOrDefault(scaling.minimum, 0);
        const max = numOrDefault(scaling.maximum, 10);
        const e = clampNumber(energy, min, max);
        energyMult = 1 + Math.max(0, e - min) * numOrDefault(scaling.bonusPerPoint, 0) / 100;
      }
    }
    const mult = prob * pve * energyMult;
    const unit = base + coef * attack;
    const basePart = base * hit * mult;
    const coefPart = coef * hit * mult;
    return {
      comp, active, base, coef, hit, prob, pve, energyMult, unit,
      total: unit * hit * mult, basePart, coefPart,
    };
  });
  let baseTotal = 0;
  let coefTotal = 0;
  let expected = 0;
  let hits = 0;
  for (const row of rows) {
    if (!row.active) continue;
    baseTotal += row.basePart;
    coefTotal += row.coefPart;
    expected += row.total;
    hits += row.hit * row.prob;
  }
  return { rows, baseTotal, coefTotal, expected, hits, level, attack, energy };
}

function dqSkillProjection(skill, opts, all) {
  const ids = Array.isArray(skill.projectionPool) ? skill.projectionPool : [];
  if (!ids.length) return null;
  const pool = ids.map((id) => (all || []).find((item) => item.id === id)).filter(Boolean);
  if (!pool.length) return null;
  const parts = pool.map((ps) => ({
    skill: ps,
    expected: dqSkillCompute(ps, Object.assign({}, opts, { footprint: false, energy: 3, talent: false })).expected,
  }));
  const sum = parts.reduce((acc, part) => acc + part.expected, 0);
  return { parts, average: sum / parts.length };
}

function skillEstimateFlags(item) {
  const comps = (item && item.components) || [];
  return {
    hasStudy: comps.some((comp) => comp.condition === 'study' || comp.condition === 'noStudy') || !!(item && item.projectionPool),
    hasFootprint: comps.some((comp) => comp.condition === 'footprint' || comp.condition === 'noFootprint'),
    hasStackTalent: comps.some((comp) => comp.condition === 'stackDoorTalent') || !!(item && item.energyScaling),
    hasSpaceTalent: comps.some((comp) => comp.condition === 'spaceCageTalent'),
  };
}

function buildSkillEstimate(item, data, inputs) {
  const source = data || DATA;
  const state = normalizeSkillInputs(inputs);
  const maxLevel = (source.skills && source.skills.maxLevel) || 100;
  const flags = skillEstimateFlags(item);
  const level = clampNumber(
    Math.round(numOrDefault(state.levels[item.id], item.level)),
    1,
    maxLevel
  );
  const draftActive = !!(state.levelDraft && state.levelDraft.id === item.id);
  const levelText = draftActive ? state.levelDraft.text : String(level);
  const opts = {
    attack: state.attack,
    level,
    maxLevel,
    study: state.study,
    footprint: state.footprint,
    energy: state.energy,
    talent: state.talent,
    mode: state.mode,
  };
  const result = dqSkillCompute(item, opts);
  const projection = dqSkillProjection(item, opts, getList('skills', source));
  const primary = projection ? projection.average : result.expected;
  const rows = result.rows.map((row, index) => {
    const comp = row.comp;
    const badges = [];
    if (CONDITION_LABELS[comp.condition]) badges.push({ label: CONDITION_LABELS[comp.condition], tone: '' });
    if (row.prob < 1) {
      badges.push({
        label: '触发 ' + fmt(row.prob * 100, 0) + '%' + (comp.randomGroup ? ' · 随机' : ''),
        tone: 'plan',
      });
    }
    if (!row.active) badges.push({ label: '未计入', tone: 'plan' });
    const bonuses = [];
    if (row.energyMult !== 1) bonuses.push('×' + fmt(row.energyMult, 2) + ' 能量');
    if (row.pve !== 1) bonuses.push('×' + fmt(row.pve, 2) + ' PVE');
    return {
      key: 'est-comp-' + index,
      name: comp.name || comp.id || '伤害段 ' + (index + 1),
      active: row.active,
      badges,
      facts: [
        { label: '单段伤害', value: fmt(row.unit, 1) },
        { label: '基础伤害', value: fmt(row.base, 2) },
        { label: '攻击系数', value: fmt(row.coef, 5) },
        { label: '段数 × 概率', value: row.hit + ' × ' + fmt(row.prob, 2) },
        { label: '加成', value: bonuses.length ? bonuses.join(' / ') : '—' },
        { label: row.active ? '计入合计' : '未计入', value: row.active ? fmt(row.total, 1) : '—' },
      ],
      note: row.active ? '' : dqInactiveReason(comp, Object.assign({}, opts, { energy: opts.energy })),
    };
  });
  let emptyText = '该技能没有直接伤害分段。';
  if (item.placeholder) emptyText = '该技能数据待补：原始资料尚未给出可拆分的伤害系数。';
  else if (item.projectionPool) emptyText = '该技能本身没有直接伤害；第二段会随机投影其他技能，见下方投影机制。';
  const stats = [
    {
      key: 'expected',
      label: projection ? '投影期望伤害' : '期望总伤害',
      value: fmt(primary, 1),
      sub: projection ? '等概率均值' : '简化期望',
      main: true,
    },
    { key: 'coef', label: '攻击系数合计', value: fmt(result.coefTotal, 5) },
    { key: 'base', label: '基础伤害合计', value: fmt(result.baseTotal, 1) },
    { key: 'cooldown', label: '冷却', value: item.cooldownSeconds ? fmt(item.cooldownSeconds, 1) + 's' : '—' },
    {
      key: 'dps',
      label: '期望秒伤',
      value: item.cooldownSeconds ? fmt(primary / item.cooldownSeconds, 0) : '—',
    },
    { key: 'self', label: '本体期望', value: fmt(result.expected, 1), sub: projection ? '不含投影' : '' },
  ];
  return {
    kind: 'skills',
    inputs: {
      attackText: state.attackText,
      attack: state.attack,
      levelText,
      level,
      energy: state.energy,
      study: state.study,
      footprint: state.footprint,
      talent: state.talent,
      mode: state.mode,
    },
    flags: Object.assign({}, flags, {
      talentDisabled: flags.hasStackTalent && !flags.hasSpaceTalent && state.energy < 6,
    }),
    maxLevel,
    energyOptions: [3, 4, 5, 6, 7, 8, 9, 10].map((value) => ({ value, label: value + ' 层' })),
    modeOptions: [{ value: 'pve', label: 'PVE' }, { value: 'pvp', label: 'PVP' }],
    stats,
    rows,
    emptyText,
    projection: projection ? {
      averageText: fmt(projection.average, 1),
      partsText: projection.parts.map((part) => part.skill.name).join(' / '),
      parts: projection.parts.map((part) => ({
        key: part.skill.id,
        name: part.skill.name,
        expectedText: fmt(part.expected, 1),
      })),
    } : null,
    note: '口径：单段 = 基础伤害（等级 ' + level + '）+ 攻击系数 × 面板攻击力；合计按段数、触发概率、研习/足迹/能量/天赋与 PVE 倍率汇总（随机组按等概率期望计）。不含防御、暴击、技能增强、品阶倍率等战斗结算。',
  };
}

function dqPuppetDamage(puppet, attack, star) {
  const comps = puppet && puppet.skill && Array.isArray(puppet.skill.damageComponents) ? puppet.skill.damageComponents : [];
  if (!comps.length) return null;
  const calc = (starValue) => {
    const rows = comps.map((comp) => {
      const baseHits = Math.max(1, Math.round(numOrDefault(comp.hitCount, 1)));
      const upHits = Math.max(baseHits, Math.round(numOrDefault(comp.upgradedHitCount, baseHits)));
      const at = numOrDefault(comp.upgradedAtStar, 0);
      const hits = at > 0 && starValue >= at ? upHits : baseHits;
      const full = starValue >= 50 ? numOrDefault(comp.fullStarMultiplier, 1) || 1 : 1;
      const bonus = numOrDefault(comp.attackBonus, 0);
      const coef = numOrDefault(comp.attackCoefficient, 0);
      const baseDamage = numOrDefault(comp.baseDamage, 0);
      const unit = (attack + bonus) * coef + baseDamage;
      const sum = unit * hits * full;
      return {
        comp, hits, baseHits, upHits, at, full, bonus, coef, baseDamage, unit, sum,
        coefPart: coef * hits * full,
        basePart: baseDamage * hits * full,
      };
    });
    let total = 0;
    let coef = 0;
    let base = 0;
    let hits = 0;
    for (const row of rows) {
      total += row.sum;
      coef += row.coefPart;
      base += row.basePart;
      hits += row.hits;
    }
    return { rows, total, coef, base, hits };
  };
  return { current: calc(star), full: calc(50) };
}

function buildPuppetEstimate(item, data, inputs) {
  const state = normalizePuppetInputs(inputs);
  const dm = dqPuppetDamage(item, state.attack, state.star);
  const inputsView = {
    attackText: state.attackText,
    attack: state.attack,
    levelText: state.levelText,
    level: state.level,
    starText: state.starText,
    star: state.star,
  };
  if (!dm) {
    let stageOne = null;
    if (item.stageOneDamage !== null && item.stageOneDamage !== undefined) {
      stageOne = {
        label: '一段伤害（原始资料）',
        value: fmt(item.stageOneDamage, 0),
        sub: '未提供攻击系数',
      };
    }
    return {
      kind: 'puppets',
      available: false,
      stageOne,
      inputs: inputsView,
      stats: stageOne ? [{
        key: 'stage-one',
        label: stageOne.label,
        value: stageOne.value,
        sub: stageOne.sub,
        main: true,
      }] : [],
      rows: [],
      emptyText: stageOne
        ? '该秘偶只提供了单段参考伤害，未给出可随面板攻击力换算的系数与基础伤害，因此不做换算。'
        : '该秘偶暂无伤害系数资料，以下为技能机制、升星效果与属性成长。',
      note: '',
    };
  }
  const rows = dm.current.rows.map((row, index) => {
    const fullRow = dm.full.rows[index];
    const comp = row.comp;
    const badges = [{ label: row.hits + ' 段' + (row.upHits > row.baseHits
      ? (row.hits === row.baseHits ? ' · ' + row.at + '★后 ' + row.upHits + ' 段' : ' · ' + row.at + '★起 ' + row.upHits + ' 段')
      : ''), tone: '' }];
    if (row.full !== 1) badges.push({ label: '满星 ×' + fmt(row.full, 2), tone: 'plan' });
    const formulaText = '(' + fmt(state.attack + row.bonus, 0)
      + (row.bonus ? ' 含攻击加成 ' + fmt(row.bonus, 0) : '')
      + ') × ' + fmt(row.coef, 6) + ' + ' + fmt(row.baseDamage, 2)
      + (row.hits > 1 ? ' ，× ' + row.hits + ' 段' : '')
      + (row.full !== 1 ? ' × ' + fmt(row.full, 2) + '（满星）' : '');
    return {
      key: 'est-puppet-comp-' + index,
      name: comp.name || '伤害段',
      badges,
      facts: [
        { label: '攻击系数', value: fmt(row.coef, 6) },
        { label: '基础伤害', value: fmt(row.baseDamage, 2) },
        { label: '攻击加成', value: row.bonus ? '+' + fmt(row.bonus, 0) : '—' },
        { label: '当前星级合计', value: fmt(row.sum, 0) },
        { label: '满星合计', value: fmt(fullRow.sum, 0) },
        { label: '每段伤害', value: fmt(row.unit, 1) },
      ],
      formulaText,
      note: comp.note || '',
    };
  });
  return {
    kind: 'puppets',
    available: true,
    inputs: inputsView,
    stats: [
      {
        key: 'current',
        label: '当前星级整套伤害',
        value: fmt(dm.current.total, 0),
        sub: state.star + '★ · 攻击 ' + fmt(state.attack, 0),
        main: true,
      },
      { key: 'full', label: '满星整套伤害', value: fmt(dm.full.total, 0), sub: '50★ · 计入满星倍率' },
      { key: 'coef', label: '当前攻击系数合计', value: fmt(dm.current.coef, 4) },
      { key: 'base', label: '当前基础伤害合计', value: fmt(dm.current.base, 1) },
      { key: 'hits', label: '段数', value: fmt(dm.current.hits, 0) },
    ],
    rows,
    emptyText: '',
    note: '口径：每段 =（面板攻击力 + 攻击加成）× 攻击系数 + 基础伤害；整套 = Σ 每段 × 段数 × 满星倍率。满星倍率仅 50★ 计入；升星提高段数按资料中的星级门槛生效。不含防御、暴击、技能增强、破盾等战斗结算。',
  };
}

function buildSealEstimate(item, inputs) {
  const state = normalizeSealInputs(inputs);
  const estimate = item && item.formulaEstimate;
  const baseDamage = estimate ? numOrDefault(estimate.baseDamage, NaN) : NaN;
  const coef = estimate ? numOrDefault(estimate.attackCoefficient, NaN) : NaN;
  const inputsView = { attackText: state.attackText, attack: state.attack };
  if (!estimate || !Number.isFinite(baseDamage) || !Number.isFinite(coef)) {
    return null;
  }
  const result = Math.floor(baseDamage + coef * state.attack);
  return {
    kind: 'seals',
    available: true,
    inputs: inputsView,
    formula: estimate.formula || '',
    baseDamageText: fmt(baseDamage, 2),
    attackCoefficientText: fmt(coef, 6),
    confidence: estimate.confidence || '',
    resultText: fmt(result, 0),
    result,
    stats: [
      { key: 'result', label: '按当前攻击力估算伤害', value: fmt(result, 0), sub: '攻击 ' + fmt(state.attack, 0), main: true },
      { key: 'base', label: '基础伤害', value: fmt(baseDamage, 2) },
      { key: 'coef', label: '攻击系数', value: fmt(coef, 6) },
    ],
    rows: [],
    emptyText: '',
    note: '按资料公式以当前面板攻击力试算；仅作参考，不含防御、暴击、技能增强等战斗结算。',
  };
}

function buildTalentView(data) {
  const source = data || DATA;
  const trees = (source.skills && source.skills.talentTrees) || {};
  const paths = Object.keys(trees).map((path) => {
    const levels = trees[path] || {};
    const rows = Object.keys(levels)
      .sort((a, b) => Number(a) - Number(b))
      .map((level) => ({
        key: path + '-lv-' + level,
        level,
        items: (levels[level] || []).map((talent, index) => ({
          key: path + '-' + level + '-' + index,
          name: talent.name,
          effects: Array.isArray(talent.effects) ? talent.effects.slice() : [],
        })),
      }));
    return { key: path, label: TALENT_LABELS[path] || path, rows };
  }).filter((path) => path.rows.length);
  if (!paths.length) return null;
  return {
    title: '学徒天赋资料（闪袭 / 巡星）',
    paths,
    note: '天赋树仅作资料展示，未计入上方简化期望。',
  };
}

function buildCard(kind, item, data) {
  const key = normalizeKind(kind);
  const badges = [];
  const meta = [];
  let tags = [];
  let preview = '';
  let footnote = '';
  if (key === 'skills') {
    badges.push({ label: CLASS_LABELS[item.classId] || item.classId || '未知职业', tone: 'ok' });
    if (item.category) badges.push({ label: item.category, tone: '' });
    if (item.placeholder) badges.push({ label: '占位资料', tone: 'plan' });
    else if (!item.calibrated) badges.push({ label: '未校准', tone: '' });
    meta.push(
      { label: '冷却', value: cooldownText(item.cooldownSeconds) },
      { label: '等级', value: item.level !== undefined && item.level !== null ? item.level + ' 级' : '—' },
      { label: '伤害类型', value: item.damageType || '—' }
    );
    preview = item.targetShape ? '范围 · ' + item.targetShape : '';
    tags = Array.isArray(item.tags) ? item.tags.slice() : [];
  } else if (key === 'puppets') {
    if (item.tier) {
      if (item.rarity === 'red' && item.tier === '红色') {
        badges.push({ label: '红色品质', tone: 'plan' });
      } else {
        badges.push({ label: item.tier, tone: 'ok' });
      }
    }
    if (item.rarity === 'red' && item.tier !== '红色') badges.push({ label: '红色品质', tone: 'plan' });
    if (!badges.length) badges.push({ label: '梯度未标注', tone: '' });
    const skill = item.skill || {};
    meta.push(
      { label: '技能', value: skill.name || item.skillName || '—' },
      { label: '技能类型', value: skill.kind || '—' },
      { label: '冷却', value: cooldownText(skill.cooldownSeconds) }
    );
    preview = item.summary || '';
    tags = Array.isArray(item.tags) ? item.tags.slice() : [];
  } else {
    const slotLabel = item.slotLabel || SLOT_LABELS[item.slot] || item.slot || '未标注';
    badges.push({ label: slotLabel, tone: 'ok' });
    if (item.quality) badges.push({ label: item.quality, tone: 'plan' });
    meta.push(
      { label: '赛季', value: item.season || '未标注' },
      { label: '稀有度', value: item.rarity || '未标注' },
      { label: '等级', value: item.grade !== undefined && item.grade !== null ? item.grade + ' 级' : '—' }
    );
    const effects = Array.isArray(item.effects) ? item.effects : [];
    const negatives = Array.isArray(item.negativeEffects) ? item.negativeEffects : [];
    preview = item.description || effects[0] || '';
    footnote = '效果 ' + effects.length + ' 条 · 负面效果 ' + negatives.length + ' 条';
    tags = Array.isArray(item.tags) ? item.tags.slice() : [];
  }
  return {
    id: item.id,
    name: item.name || '未命名',
    badges,
    meta,
    tags,
    preview,
    footnote,
  };
}

function toLines(items) {
  return (items || []).map((text, index) => ({ key: 'line-' + index, text: String(text) }));
}

function factsRow(label, value, wide) {
  return {
    label,
    value: value === null || value === undefined || value === '' ? '—' : String(value),
    wide: Boolean(wide),
  };
}

function evalAttr(def, level) {
  if (!def) return null;
  if (def.kind === 'mul') return Number(def.factor) * level;
  if (def.kind === 'div') return level / Number(def.div);
  if (def.kind === 'linear') return Number(def.base) + Number(def.span) * (level - 1) / Number(def.div);
  if (def.kind === 'static') return def.value === null || def.value === undefined ? null : Number(def.value);
  return null;
}

function attrGrowthText(def) {
  if (!def) return '待补充';
  const start = evalAttr(def, 1);
  const end = evalAttr(def, 50);
  if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end)) return '待补充';
  const precision = def.precision === null || def.precision === undefined ? 0 : def.precision;
  const unit = def.unit || '';
  return fmt(start, precision) + unit + ' → ' + fmt(end, precision) + unit;
}

function skillComponentCard(comp, index) {
  const badges = [];
  const rows = [];
  if (comp.hit !== undefined && comp.hit !== null) badges.push({ label: fmt(comp.hit, 1) + ' 段', tone: '' });
  if (comp.prob !== undefined && comp.prob !== null && comp.prob !== 1) {
    badges.push({ label: fmt(comp.prob * 100, 1) + '% 触发', tone: 'plan' });
  }
  if (comp.condition && comp.condition !== 'always') {
    badges.push({ label: conditionText(comp.condition), tone: '' });
  }
  if (comp.base !== undefined && comp.base !== null) rows.push(factsRow('基础伤害', fmt(comp.base, 2)));
  if (comp.next !== undefined && comp.next !== null) rows.push(factsRow('下一级基础', fmt(comp.next, 2)));
  if (comp.coef !== undefined && comp.coef !== null) rows.push(factsRow('攻击系数', fmt(comp.coef, 4)));
  if (comp.hit !== undefined && comp.hit !== null) rows.push(factsRow('段数', fmt(comp.hit, 1)));
  if (comp.prob !== undefined && comp.prob !== null) rows.push(factsRow('触发概率', fmt(comp.prob * 100, 1) + '%'));
  if (comp.condition) rows.push(factsRow('触发条件', conditionText(comp.condition)));
  if (comp.randomGroup) rows.push(factsRow('随机组', comp.randomGroup));
  if (comp.minEnergy !== undefined && comp.minEnergy !== null) rows.push(factsRow('能量下限', comp.minEnergy));
  if (comp.energyScaling) rows.push(factsRow('能量加成', energyScalingText(comp.energyScaling), true));
  if (comp.pveMultiplier !== undefined && comp.pveMultiplier !== null) {
    rows.push(factsRow('PVE 倍率', '×' + fmt(comp.pveMultiplier, 2)));
  }
  return {
    key: 'comp-' + index,
    title: comp.name || comp.id || '伤害段 ' + (index + 1),
    badges,
    rows,
    text: '',
    note: '',
  };
}

function buildSkillDetail(item, data) {
  const key = 'skills';
  const byId = {};
  for (const skill of getList(key, data)) byId[skill.id] = skill;
  const maxLevel = (data.skills && data.skills.maxLevel) || 100;
  const sections = [];
  const levelText = item.refLevel !== undefined && item.refLevel !== null && item.refLevel !== item.level
    ? item.level + ' 级（参考 ' + item.refLevel + ' 级 / 上限 ' + maxLevel + '）'
    : (item.level !== undefined && item.level !== null ? item.level + ' 级（上限 ' + maxLevel + '）' : '—');
  const studyText = item.studyBuff || (item.components || []).some((comp) => comp.condition === 'study')
    ? '支持研习分支'
    : '无';
  const roleText = (CLASS_LABELS[item.classId] || item.classId || '未知职业')
    + (item.archetypeLabel ? ' · ' + item.archetypeLabel : '');
  sections.push({
    key: 'facts',
    type: 'facts',
    title: '基础属性',
    rows: [
      factsRow('职业', roleText),
      factsRow('类别', item.category || '—'),
      factsRow('等级', levelText),
      factsRow('冷却', cooldownText(item.cooldownSeconds)),
      factsRow('伤害类型', item.damageType || '—'),
      factsRow('目标范围', item.targetShape || '—', true),
      factsRow('研习增益', studyText),
      factsRow('数据状态', item.placeholder ? '占位资料（待补充）' : (item.calibrated ? '已校准' : '未校准')),
    ],
  });
  const effects = Array.isArray(item.specialEffects) ? item.specialEffects : [];
  if (effects.length) {
    sections.push({ key: 'effects', type: 'lines', title: '特殊效果', items: toLines(effects) });
  }
  const components = Array.isArray(item.components) ? item.components : [];
  if (components.length) {
    sections.push({
      key: 'components',
      type: 'cards',
      title: '伤害分段',
      countText: components.length + ' 段',
      items: components.map(skillComponentCard),
    });
  }
  if (!effects.length && !components.length) {
    sections.push({ key: 'empty-effect', type: 'text', title: '效果说明', text: '该技能暂无伤害分段与特殊效果资料。' });
  }
  const tags = Array.isArray(item.tags) ? item.tags : [];
  if (tags.length) {
    sections.push({ key: 'tags', type: 'tags', title: '标签', items: tags.slice() });
  }
  const projectionPool = Array.isArray(item.projectionPool) ? item.projectionPool : [];
  if (projectionPool.length) {
    const names = projectionPool.map((id) => (byId[id] && byId[id].name) || id);
    const rows = [factsRow('投影池', names.join(' / '), true)];
    const rules = item.projectionRules || {};
    const ruleParts = [];
    if (rules.equalProbability) ruleParts.push('等概率随机释放');
    if (rules.inheritStudyBuff) ruleParts.push('继承研习增益');
    if (rules.skillLevelSource) {
      const source = byId[rules.skillLevelSource];
      ruleParts.push('技能等级取自「' + (source ? source.name : rules.skillLevelSource) + '」');
    }
    if (ruleParts.length) rows.push(factsRow('投影规则', ruleParts.join('；'), true));
    sections.push({ key: 'projection', type: 'facts', title: '投影说明', rows });
  }
  const passive = item.passiveRules;
  if (passive && typeof passive === 'object' && !Array.isArray(passive)) {
    const rows = Object.keys(passive).map((name) => {
      const value = passive[name];
      const text = Array.isArray(value) ? value.join(' / ') : (typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value));
      return factsRow(PASSIVE_RULE_LABELS[name] || name, text, true);
    });
    if (rows.length) sections.push({ key: 'passive', type: 'facts', title: '被动规则', rows });
  }
  const ranks = Array.isArray(item.rankEffects) ? item.rankEffects : [];
  if (ranks.length) {
    sections.push({
      key: 'ranks',
      type: 'cards',
      title: '品阶效果',
      countText: ranks.length + ' 阶',
      items: ranks.map((rank, index) => ({
        key: 'rank-' + index,
        title: rank.rank !== undefined && rank.rank !== null ? rank.rank + ' 阶' : '品阶',
        badges: [],
        rows: [],
        text: rank.label || '',
        note: '',
      })),
    });
  }
  const energyRows = [];
  if (item.energyScaling) {
    if (item.energyScaling.minimum !== undefined && item.energyScaling.maximum !== undefined) {
      energyRows.push(factsRow('能量区间', item.energyScaling.minimum + ' ~ ' + item.energyScaling.maximum + ' 点'));
    }
    if (item.energyScaling.bonusPerPoint !== undefined) {
      energyRows.push(factsRow('每点能量加成', '+' + fmt(item.energyScaling.bonusPerPoint, 1) + '%'));
    }
  }
  if (Array.isArray(item.energyPresets) && item.energyPresets.length) {
    energyRows.push(factsRow('预设能量', item.energyPresets.join(' / ')));
  }
  if (item.starEnergy !== undefined && item.starEnergy !== null) {
    energyRows.push(factsRow('星级能量', item.starEnergy));
  }
  if (energyRows.length) {
    sections.push({ key: 'energy', type: 'facts', title: '星空能量', rows: energyRows });
  }
  const rawSamples = Array.isArray(item.panelSamples) ? item.panelSamples : [];
  // 兼容不同技能的面板样本字段：damage（如人脉技）与 hitDamage/hitCount/finalDamage（如 record_exile）。
  const samples = rawSamples.filter((sample) => {
    if (!sample || typeof sample !== 'object' || Array.isArray(sample)) return false;
    return ['damage', 'hitDamage', 'finalDamage', 'hitCount'].some((key) => (
      sample[key] !== undefined && sample[key] !== null && Number.isFinite(Number(sample[key]))
    ));
  });
  if (samples.length) {
    sections.push({
      key: 'panels',
      type: 'cards',
      title: '面板样本',
      countText: samples.length + ' 组',
      items: samples.map((sample, index) => {
        const titleParts = [];
        if (sample.level !== undefined && sample.level !== null) titleParts.push(sample.level + ' 级');
        if (sample.attack !== undefined && sample.attack !== null) titleParts.push('攻击 ' + fmt(sample.attack, 0));
        const rows = [];
        if (sample.hitDamage !== undefined && sample.hitDamage !== null) {
          rows.push(factsRow('单段伤害', fmt(sample.hitDamage, 2)));
        }
        if (sample.hitCount !== undefined && sample.hitCount !== null) {
          rows.push(factsRow('段数', fmt(sample.hitCount, 0) + ' 段'));
        }
        if (sample.finalDamage !== undefined && sample.finalDamage !== null) {
          rows.push(factsRow('最终伤害', fmt(sample.finalDamage, 2)));
        }
        if (sample.damage !== undefined && sample.damage !== null) {
          rows.push(factsRow('伤害', fmt(sample.damage, 2)));
        }
        return {
          key: 'panel-' + index,
          title: titleParts.length ? titleParts.join(' · ') : '样本',
          badges: [],
          rows,
          text: '',
          note: '',
        };
      }),
    });
  }
  return { id: item.id, name: item.name, sections, footer: '' };
}

function puppetComponentCard(comp, index) {
  const badges = [];
  const rows = [];
  if (comp.hitCount !== undefined && comp.hitCount !== null) badges.push({ label: comp.hitCount + ' 段', tone: '' });
  if (comp.fullStarMultiplier !== undefined && comp.fullStarMultiplier !== null) {
    badges.push({ label: '满星 ×' + fmt(comp.fullStarMultiplier, 2), tone: 'plan' });
  }
  if (comp.baseDamage !== undefined && comp.baseDamage !== null) rows.push(factsRow('基础伤害', fmt(comp.baseDamage, 2)));
  if (comp.attackCoefficient !== undefined && comp.attackCoefficient !== null) {
    rows.push(factsRow('攻击系数', fmt(comp.attackCoefficient, 4)));
  }
  if (comp.hitCount !== undefined && comp.hitCount !== null) rows.push(factsRow('段数', comp.hitCount));
  if (comp.fullStarMultiplier !== undefined && comp.fullStarMultiplier !== null) {
    rows.push(factsRow('满星倍率', '×' + fmt(comp.fullStarMultiplier, 2)));
  }
  if (comp.attackBonus !== undefined && comp.attackBonus !== null) {
    rows.push(factsRow('攻击加成', '+' + fmt(comp.attackBonus, 0)));
  }
  if (comp.upgradedHitCount !== undefined && comp.upgradedHitCount !== null) {
    rows.push(factsRow('升星段数', (comp.upgradedAtStar !== undefined && comp.upgradedAtStar !== null ? comp.upgradedAtStar + '★ 起 ' : '') + comp.upgradedHitCount + ' 段'));
  }
  if (comp.singleHitCount !== undefined && comp.singleHitCount !== null) {
    rows.push(factsRow('单目标命中', comp.singleHitCount + ' 次'));
  }
  if (comp.teamHitCount !== undefined && comp.teamHitCount !== null) {
    rows.push(factsRow('团队命中', comp.teamHitCount + ' 次'));
  }
  if (comp.instantHitCount !== undefined && comp.instantHitCount !== null) {
    rows.push(factsRow('即时命中', comp.instantHitCount + ' 次'));
  }
  return {
    key: 'dmg-' + index,
    title: comp.name || '伤害段 ' + (index + 1),
    badges,
    rows,
    text: '',
    note: comp.note || '',
  };
}

function buildPuppetDetail(item, data, inputs) {
  const source = data || DATA;
  const attrDefs = (source.puppets && source.puppets.attrDefs) || {};
  const skill = item.skill || {};
  const state = normalizePuppetInputs(inputs);
  const level = state.level;
  const sections = [];
  const facts = [
    factsRow('类型', item.role || '秘偶'),
    factsRow('梯度', item.tier || '未标注'),
  ];
  if (item.rarity === 'red') facts.push(factsRow('品质', '红色'));
  else if (item.rarity) facts.push(factsRow('品质', item.rarity));
  facts.push(
    factsRow('推荐途径', item.recommendPaths && item.recommendPaths.length ? item.recommendPaths.join(' / ') : '—', true),
    factsRow('技能', skill.name || item.skillName || '—'),
    factsRow('技能类型', skill.kind || '—'),
    factsRow('冷却', cooldownText(skill.cooldownSeconds)),
    factsRow('作用范围', skill.shape || '—', true)
  );
  if (item.maxTargets !== undefined && item.maxTargets !== null) facts.push(factsRow('目标上限', item.maxTargets));
  if (item.stageOneDamage !== undefined && item.stageOneDamage !== null) facts.push(factsRow('一阶伤害', fmt(item.stageOneDamage, 0)));
  sections.push({ key: 'facts', type: 'facts', title: '基础属性', rows: facts });
  if (item.summary) sections.push({ key: 'summary', type: 'text', title: '定位简介', text: item.summary });
  const tags = Array.isArray(item.tags) ? item.tags : [];
  if (tags.length) sections.push({ key: 'tags', type: 'tags', title: '定位标签', items: tags.slice() });
  const attrRows = (item.attributes || []).map((attrKey) => {
    const def = attrDefs[attrKey];
    const precision = def && def.precision !== null && def.precision !== undefined ? def.precision : 0;
    const unit = (def && def.unit) || '';
    const current = evalAttr(def, level);
    const max = evalAttr(def, 50);
    const currentText = current === null || !Number.isFinite(Number(current)) ? '待补充' : fmt(current, precision) + unit;
    const maxText = max === null || !Number.isFinite(Number(max)) ? '—' : fmt(max, precision) + unit;
    return factsRow(def && def.label ? def.label : attrKey, 'Lv.' + level + '：' + currentText + ' · 50级 ' + maxText, true);
  });
  if (attrRows.length) {
    sections.push({
      key: 'attributes',
      type: 'facts',
      title: '属性成长（Lv.' + level + ' / 50级参考）',
      rows: attrRows,
      countText: attrRows.length + ' 项',
    });
    sections.push({
      key: 'attributes-note',
      type: 'text',
      title: '成长说明',
      text: '按主项目 attrDefs 公式换算当前秘偶等级与 50 级的参考值；标为「待补充」的静态属性资料未给出数值。',
    });
  }
  if (skill.desc) sections.push({ key: 'skill-desc', type: 'text', title: '技能机制', text: skill.desc });
  const skillEffects = Array.isArray(skill.effects) ? skill.effects : [];
  if (skillEffects.length) sections.push({ key: 'skill-effects', type: 'lines', title: '技能效果', items: toLines(skillEffects) });
  const comps = Array.isArray(skill.damageComponents) ? skill.damageComponents : [];
  if (comps.length) {
    sections.push({
      key: 'damage-components',
      type: 'cards',
      title: '伤害分段',
      countText: comps.length + ' 段',
      items: comps.map(puppetComponentCard),
    });
  }
  const stars = Array.isArray(item.stars) ? item.stars : [];
  if (stars.length) {
    sections.push({
      key: 'stars',
      type: 'cards',
      title: '升星效果',
      countText: stars.length + ' 档',
      items: stars.map((star, index) => ({
        key: 'star-' + (star.star !== undefined && star.star !== null ? star.star : index),
        title: star.star !== undefined && star.star !== null ? star.star + '★' : '升星',
        badges: (star.skillStar !== undefined && star.skillStar !== null ? [{ label: '技能 ' + star.skillStar + ' 星', tone: '' }] : [])
          .concat([{ label: state.star >= Number(star.star || 0) ? '已解锁' : '未解锁', tone: state.star >= Number(star.star || 0) ? 'ok' : 'plan' }]),
        rows: [],
        text: star.effect || '',
        note: '',
      })),
    });
  }
  return { id: item.id, name: item.name, sections, footer: '' };
}

function buildSealDetail(item, data) {
  const sections = [];
  const facts = [
    factsRow('槽位', item.slotLabel || SLOT_LABELS[item.slot] || item.slot || '—'),
    factsRow('赛季', item.season || '未标注'),
    factsRow('稀有度', item.rarity || '未标注'),
    factsRow('品质', item.quality || '未标注'),
    factsRow('等级', item.grade !== undefined && item.grade !== null ? item.grade + ' 级' : '—'),
  ];
  if (item.richName) facts.push(factsRow('资料名', item.richName, true));
  sections.push({ key: 'facts', type: 'facts', title: '基础属性', rows: facts });
  if (item.description) sections.push({ key: 'description', type: 'text', title: '描述', text: item.description });
  const effects = Array.isArray(item.effects) ? item.effects : [];
  if (effects.length) sections.push({ key: 'effects', type: 'lines', title: '效果', items: toLines(effects) });
  else sections.push({ key: 'effects-empty', type: 'text', title: '效果', text: '暂无效果记录。' });
  const negatives = Array.isArray(item.negativeEffects) ? item.negativeEffects : [];
  if (negatives.length) {
    sections.push({ key: 'negatives', type: 'lines', title: '负面效果', tone: 'danger', items: toLines(negatives) });
  } else {
    sections.push({ key: 'negatives-empty', type: 'text', title: '负面效果', text: '无负面效果记录。' });
  }
  const estimate = item.formulaEstimate;
  if (estimate) {
    const rows = [];
    if (estimate.formula) rows.push(factsRow('公式', estimate.formula, true));
    if (estimate.baseDamage !== undefined && estimate.baseDamage !== null) rows.push(factsRow('基础伤害', fmt(estimate.baseDamage, 2)));
    if (estimate.attackCoefficient !== undefined && estimate.attackCoefficient !== null) {
      rows.push(factsRow('攻击系数', fmt(estimate.attackCoefficient, 6)));
    }
    if (estimate.confidence) rows.push(factsRow('置信说明', estimate.confidence, true));
    if (rows.length) sections.push({ key: 'formula', type: 'facts', title: '伤害估算公式', rows });
  }
  const samples = Array.isArray(item.damageSamples) ? item.damageSamples : [];
  if (samples.length) {
    sections.push({
      key: 'samples',
      type: 'lines',
      title: '伤害样本',
      items: samples.map((sample, index) => ({
        key: 'sample-' + index,
        text: '攻击 ' + fmt(sample.attack, 0) + ' → 伤害 ' + fmt(sample.damage, 0),
      })),
    });
  }
  return { id: item.id, name: item.name, sections, footer: '' };
}

function buildDetail(kind, item, data, inputs) {
  if (!item) return null;
  const key = normalizeKind(kind);
  const source = data || DATA;
  if (key === 'puppets') {
    const detail = buildPuppetDetail(item, source, inputs);
    detail.estimate = buildPuppetEstimate(item, source, inputs);
    return detail;
  }
  if (key === 'seals') {
    const detail = buildSealDetail(item, source);
    detail.estimate = buildSealEstimate(item, inputs);
    return detail;
  }
  const detail = buildSkillDetail(item, source);
  detail.estimate = buildSkillEstimate(item, source, inputs);
  if (item.classId === 'apprentice') {
    const talent = buildTalentView(source);
    if (talent) detail.talent = talent;
  }
  return detail;
}

function buildEstimate(kind, item, data, inputs) {
  if (!item) return null;
  const key = normalizeKind(kind);
  const source = data || DATA;
  if (key === 'puppets') return buildPuppetEstimate(item, source, inputs);
  if (key === 'seals') return buildSealEstimate(item, inputs);
  return buildSkillEstimate(item, source, inputs);
}

function findItem(kind, data, id) {
  const key = normalizeKind(kind);
  return getList(key, data).find((item) => item.id === id) || null;
}

module.exports = {
  normalizeKind,
  getData,
  getList,
  buildMeta,
  defaultFilters,
  normalizeFilters,
  buildFilterRows,
  filterItems,
  hasActiveFilters,
  buildCard,
  buildDetail,
  buildEstimate,
  findItem,
  evalAttr,
  fmt,
  // 估算纯逻辑与输入默认值（与 Web 对齐，供页面与测试复用）
  defaultSkillInputs,
  normalizeSkillInputs,
  defaultPuppetInputs,
  normalizePuppetInputs,
  defaultSealInputs,
  normalizeSealInputs,
  dqBaseAt,
  dqCondOk,
  dqInactiveReason,
  dqSkillCompute,
  dqSkillProjection,
  dqPuppetDamage,
  buildSkillEstimate,
  buildPuppetEstimate,
  buildSealEstimate,
  buildTalentView,
};
