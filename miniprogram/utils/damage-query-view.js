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
    intro: '按职业与技能类型浏览学徒 / 魔女技能，展开查看伤害分段、效果文字、投影说明与品阶资料。',
    searchPlaceholder: '搜索技能名、标签或效果',
    emptyText: '没有匹配的技能，试试调整关键词或筛选条件',
    unit: '条技能',
  },
  puppets: {
    title: '秘偶技能',
    intro: '查看秘偶的定位、技能机制、伤害分段、升星效果与属性成长，全部资料来自主项目。',
    searchPlaceholder: '搜索秘偶、技能、定位或效果',
    emptyText: '没有匹配的秘偶，试试调整关键词或筛选条件',
    unit: '个秘偶',
  },
  seals: {
    title: '封印物查询',
    intro: '按槽位、赛季、稀有度与品质浏览封印物，展开查看效果、负面效果与资料中的伤害估算口径。',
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
  if (key === 'seals') return { slot: 'all', season: 'all', rarity: 'all', quality: 'all' };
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
  for (const item of list) {
    if (item.slot && slots.indexOf(item.slot) < 0) slots.push(item.slot);
    if (item.season && seasons.indexOf(item.season) < 0) seasons.push(item.season);
    if (item.rarity && rarities.indexOf(item.rarity) < 0) rarities.push(item.rarity);
    if (item.quality && qualities.indexOf(item.quality) < 0) qualities.push(item.quality);
  }
  next.slot = input.slot && slots.indexOf(input.slot) >= 0 ? input.slot : 'all';
  next.season = input.season && seasons.indexOf(input.season) >= 0 ? input.season : 'all';
  next.rarity = input.rarity && rarities.indexOf(input.rarity) >= 0 ? input.rarity : 'all';
  next.quality = input.quality && qualities.indexOf(input.quality) >= 0 ? input.quality : 'all';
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
  for (const item of list) {
    if (item.slot && slots.indexOf(item.slot) < 0) slots.push(item.slot);
    if (item.season && seasons.indexOf(item.season) < 0) seasons.push(item.season);
    if (item.rarity && rarities.indexOf(item.rarity) < 0) rarities.push(item.rarity);
    if (item.quality && qualities.indexOf(item.quality) < 0) qualities.push(item.quality);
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
  return [
    { key: 'slot', label: '槽位', value: active.slot, options: slotOptions },
    { key: 'season', label: '赛季', value: active.season, options: seasonOptions },
    { key: 'rarity', label: '稀有度', value: active.rarity, options: rarityOptions },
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
  const samples = Array.isArray(item.panelSamples) ? item.panelSamples : [];
  if (samples.length) {
    sections.push({
      key: 'panels',
      type: 'cards',
      title: '面板样本',
      countText: samples.length + ' 组',
      items: samples.map((sample, index) => ({
        key: 'panel-' + index,
        title: (sample.level !== undefined && sample.level !== null ? sample.level + ' 级' : '样本')
          + (sample.attack !== undefined && sample.attack !== null ? ' · 攻击 ' + sample.attack : ''),
        badges: [],
        rows: [],
        text: sample.damage !== undefined && sample.damage !== null ? '伤害 ' + sample.damage : '',
        note: '',
      })),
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

function buildPuppetDetail(item, data) {
  const source = data || DATA;
  const attrDefs = (source.puppets && source.puppets.attrDefs) || {};
  const skill = item.skill || {};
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
    return factsRow(def && def.label ? def.label : attrKey, attrGrowthText(def));
  });
  if (attrRows.length) {
    sections.push({
      key: 'attributes',
      type: 'facts',
      title: '属性成长（1★ → 50★）',
      rows: attrRows,
      countText: attrRows.length + ' 项',
    });
    sections.push({
      key: 'attributes-note',
      type: 'text',
      title: '成长说明',
      text: '按主项目 attrDefs 公式换算 1★ 与 50★ 的参考值；标为「待补充」的静态属性资料未给出数值。',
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
        badges: star.skillStar !== undefined && star.skillStar !== null ? [{ label: '技能 ' + star.skillStar + ' 星', tone: '' }] : [],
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

function buildDetail(kind, item, data) {
  if (!item) return null;
  const key = normalizeKind(kind);
  const source = data || DATA;
  if (key === 'puppets') return buildPuppetDetail(item, source);
  if (key === 'seals') return buildSealDetail(item, source);
  return buildSkillDetail(item, source);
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
  findItem,
  evalAttr,
  fmt,
};
