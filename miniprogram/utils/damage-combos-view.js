/**
 * 一键连招的纯逻辑：数据清洗、筛选、搜索与详情视图。
 * 不依赖 wx，可在 Node 中直接测试；页面只负责主题、展开状态与复制交互。
 *
 * 数据来源：miniprogram/utils/damage-combos-data.js（与主项目同源）。
 * 标签、清洗与筛选维度沿用主项目 public/damage-ui-combos.js 的语义，未搬运任何 Web UI。
 */
const RAW_COMBOS = require('./damage-combos-data.js');

const EMPTY_LABEL = '未标注';
const NEUTRAL_CODE_NOTE = '复制连招码，在游戏内一键辅助界面右下角点击【导入】。';
const LOCKED_CODE_NOTE = '该方案暂未公开连招码，仅收录攻略说明。';

const CLASS_LABELS = Object.freeze({ apprentice: '学徒', witch: '魔女' });
const MODE_LABELS = Object.freeze({ pve: 'PVE', pvp: 'PVP' });
const TAB_LABELS = Object.freeze({ '3v3': '3V3', '6v6': '6V6', gvg: 'GVG', dungeon: '打本' });
const ARCH_LABELS = Object.freeze({ ranged: '远程', melee: '近战' });

const CLASS_OPTIONS = Object.freeze([
  { value: 'all', label: '全部' },
  { value: 'apprentice', label: '学徒' },
  { value: 'witch', label: '魔女' },
]);
const MODE_OPTIONS = Object.freeze([
  { value: 'all', label: '全部' },
  { value: 'pve', label: 'PVE' },
  { value: 'pvp', label: 'PVP' },
]);
const TAB_OPTIONS = Object.freeze([
  { value: 'all', label: '全部' },
  { value: '3v3', label: '3V3' },
  { value: '6v6', label: '6V6' },
  { value: 'gvg', label: 'GVG' },
  { value: 'dungeon', label: '打本' },
]);
const RECOMMEND_OPTIONS = Object.freeze([
  { value: false, label: '全部' },
  { value: true, label: '仅推荐' },
]);
const ACCESS_OPTIONS = Object.freeze([
  { value: 'all', label: '全部' },
  { value: 'copyable', label: '可复制' },
  { value: 'locked', label: '未公开' },
]);

// 与 Web 对齐的分面维度：人脉 / 秘偶 / 封印物 / 赛季 / 序列 / 流派。
// 每个档案在这些字段上可能是数组（多选配装）或单值；未标注统一折叠为“未标注”。
const FACETS = Object.freeze([
  { key: 'humanSkill', field: 'humanSkills', label: '人脉', allLabel: '全部人脉' },
  { key: 'puppetSkill', field: 'puppetSkills', label: '秘偶', allLabel: '全部秘偶' },
  { key: 'seal', field: 'seals', label: '封印物', allLabel: '全部封印物' },
  {
    key: 'season',
    field: 'season',
    label: '赛季',
    allLabel: '全部赛季',
    order: ['S2赛季', 'S1赛季', EMPTY_LABEL],
  },
  {
    key: 'seq',
    field: 'sequenceLevel',
    label: '序列',
    allLabel: '全部序列',
    order: ['7', '9', EMPTY_LABEL],
    optionLabel: (value) => (value === EMPTY_LABEL ? EMPTY_LABEL : '序列 ' + value),
  },
  {
    key: 'arch',
    field: 'archetype',
    label: '流派',
    allLabel: '全部流派',
    order: ['ranged', 'melee', EMPTY_LABEL],
    optionLabel: (value) => ARCH_LABELS[value] || value,
  },
]);
const FACET_BY_KEY = new Map(FACETS.map((facet) => [facet.key, facet]));
const FACET_KEYS = FACETS.map((facet) => facet.key);

// 运行时兜底清洗：即使上游数据混入品牌词或联系方式，也不渲染到页面（同 Web 规则）。
const BRAND_PATTERNS = Object.freeze([
  /爱潜水的小五/g,
  /帅气小五/g,
  /杨小五/g,
  /小五/g,
  /抖音/g,
  /微信号?/g,
  /公众号/g,
  /二维码/g,
  /扫码/g,
  /粉丝灯牌/g,
  /调号/g,
  /sgzxbs/gi,
  /想听个歌吗/g,
  /视频/g,
  /主页/g,
  /点赞/g,
  /关注/g,
  /原创/g,
  /授权/g,
  /飞书/g,
  /联系/g,
  /快手/g,
  /小红书/g,
  /bilibili/gi,
]);

function sanitizeText(value) {
  let text = String(value === null || value === undefined ? '' : value);
  for (const pattern of BRAND_PATTERNS) {
    pattern.lastIndex = 0;
    if (!pattern.test(text)) continue;
    pattern.lastIndex = 0;
    text = text.replace(pattern, ' ');
  }
  return text
    .trim()
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([，。；：、！？）】」])/g, '$1')
    .replace(/\n{3,}/g, '\n\n');
}

function cleanList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    const text = sanitizeText(item);
    if (text && !seen.has(text)) {
      seen.add(text);
      out.push(text);
    }
  }
  return out;
}

function formatDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return match ? match[1] + '-' + match[2] + '-' + match[3] : '';
}

function buildGuideLines(description) {
  const lines = String(description || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const hasLoadoutLead = lines.length > 1 && lines[0].indexOf('封印物') >= 0;
  return lines.map((text, index) => ({
    key: 'line-' + index,
    text,
    lead: index === 0 && hasLoadoutLead,
  }));
}

function buildLoadoutGroups(source) {
  return [
    { key: 'humanSkills', label: '人脉', items: source.humanSkills },
    { key: 'puppetSkills', label: '秘偶', items: source.puppetSkills },
    { key: 'seals', label: '封印物', items: source.seals },
    { key: 'skills', label: '技能', items: source.skills },
  ];
}

function normalizeRecord(raw, index) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const hasCode = source.locked !== true && typeof source.code === 'string' && source.code.trim().length > 0;
  const seq = source.sequenceLevel;
  const rawSeq = seq !== null && seq !== undefined && String(seq).trim() !== '' ? String(seq).trim() : '';
  const sequenceLevel = rawSeq === EMPTY_LABEL ? '' : rawSeq;
  const classId = source.classId === 'witch' ? 'witch' : 'apprentice';
  const mode = source.mode === 'pve' ? 'pve' : 'pvp';
  const tab = Object.prototype.hasOwnProperty.call(TAB_LABELS, source.tab) ? source.tab : 'dungeon';
  const archetype = source.archetype === 'ranged' || source.archetype === 'melee' ? source.archetype : '';
  const season = sanitizeText(source.season || '') || EMPTY_LABEL;
  const updatedAt = typeof source.updatedAt === 'string' ? source.updatedAt : '';
  const date = formatDate(updatedAt);
  const id = String(source.id || 'combo-' + (index + 1));
  const record = {
    id,
    index,
    displayNo: String(index + 1).padStart(2, '0'),
    classId,
    mode,
    tab,
    title: sanitizeText(source.title) || '未命名连招',
    description: sanitizeText(source.description || ''),
    highlights: cleanList(source.highlights),
    skills: cleanList(source.skills),
    humanSkills: cleanList(source.humanSkills),
    puppetSkills: cleanList(source.puppetSkills),
    seals: cleanList(source.seals),
    season,
    seasonLabel: season === EMPTY_LABEL ? '赛季未标注' : season,
    sequenceLevel,
    archetype,
    archLabel: ARCH_LABELS[archetype] || '',
    recommended: source.recommended === true,
    isNew: source.isNew === true,
    customTag: sanitizeText(source.customTag || ''),
    locked: !hasCode,
    code: hasCode ? source.code : '',
    codeNote: hasCode ? NEUTRAL_CODE_NOTE : LOCKED_CODE_NOTE,
    updatedAt,
    date,
    updatedText: date ? '更新 ' + date : '更新日期未标注',
    classLabel: CLASS_LABELS[classId],
    modeLabel: MODE_LABELS[mode],
    tabLabel: TAB_LABELS[tab],
  };
  record.codeLength = record.code.length;
  record.codeMeta = record.locked ? '暂未公开' : record.codeLength + ' 字符';
  record.guideLines = buildGuideLines(record.description);
  record.loadoutGroups = buildLoadoutGroups(record);

  const labelBits = [
    record.title,
    record.description,
    record.highlights.join(' '),
    record.skills.join(' '),
    record.humanSkills.join(' '),
    record.puppetSkills.join(' '),
    record.seals.join(' '),
    record.season,
    record.classLabel,
    record.modeLabel,
    record.tabLabel,
    record.archLabel,
    record.customTag,
    record.codeNote,
    record.code,
    sequenceLevel ? '序列' + sequenceLevel + ' 序列 ' + sequenceLevel : '',
  ];
  return { record, searchText: labelBits.join('\n').toLowerCase() };
}

const BUILT = RAW_COMBOS.map((raw, index) => normalizeRecord(raw, index));
const COMBO_DATA = Object.freeze(BUILT.map((entry) => entry.record));
const SEARCH_TEXT = new Map(BUILT.map((entry) => [entry.record.id, entry.searchText]));
const COMBO_BY_ID = new Map(COMBO_DATA.map((record) => [record.id, record]));

const COPYABLE_TOTAL = COMBO_DATA.filter((record) => !record.locked).length;
const LOCKED_TOTAL = COMBO_DATA.length - COPYABLE_TOTAL;
const LATEST_DATE = formatDate(
  COMBO_DATA.reduce((latest, record) => (record.updatedAt > latest ? record.updatedAt : latest), ''),
);

function facetValuesOf(record, field) {
  const raw = record[field];
  if (Array.isArray(raw)) return raw.length ? raw : [EMPTY_LABEL];
  return [raw || EMPTY_LABEL];
}

const FACET_VALUES = new Map();
for (const facet of FACETS) {
  const counts = new Map();
  for (const record of COMBO_DATA) {
    for (const value of facetValuesOf(record, facet.field)) {
      counts.set(value, (counts.get(value) || 0) + 1);
    }
  }
  const byCount = (a, b) =>
    (counts.get(b) || 0) - (counts.get(a) || 0) || a.localeCompare(b, 'zh-Hans-CN');
  let values;
  if (facet.order) {
    const ordered = facet.order.filter((value) => counts.has(value));
    const rest = Array.from(counts.keys())
      .filter((value) => facet.order.indexOf(value) < 0)
      .sort(byCount);
    values = ordered.concat(rest);
  } else {
    values = Array.from(counts.keys()).sort(byCount);
  }
  FACET_VALUES.set(facet.key, values);
}

function facetHas(record, field, value) {
  const raw = record[field];
  if (Array.isArray(raw)) {
    if (value === EMPTY_LABEL) return raw.length === 0;
    return raw.indexOf(value) >= 0;
  }
  if (value === EMPTY_LABEL) return raw === EMPTY_LABEL || raw === '' || raw === null || raw === undefined;
  return raw === value;
}

function emptyFilters() {
  const state = {
    classId: 'all',
    mode: 'all',
    tab: 'all',
    q: '',
    recommendedOnly: false,
    access: 'all',
  };
  for (const key of FACET_KEYS) state[key] = 'all';
  return state;
}

function normalizeFilters(filters) {
  const base = emptyFilters();
  const source = filters && typeof filters === 'object' ? filters : {};
  const classIds = CLASS_OPTIONS.map((option) => option.value);
  const modes = MODE_OPTIONS.map((option) => option.value);
  const tabs = TAB_OPTIONS.map((option) => option.value);
  base.classId = classIds.indexOf(source.classId) >= 0 ? source.classId : 'all';
  base.mode = modes.indexOf(source.mode) >= 0 ? source.mode : 'all';
  base.tab = tabs.indexOf(source.tab) >= 0 ? source.tab : 'all';
  base.q = source.q === null || source.q === undefined ? '' : String(source.q);
  base.recommendedOnly = source.recommendedOnly === true;
  base.access = source.access === 'copyable' || source.access === 'locked' ? source.access : 'all';
  for (const key of FACET_KEYS) {
    const values = FACET_VALUES.get(key) || [];
    base[key] = values.indexOf(source[key]) >= 0 ? source[key] : 'all';
  }
  return base;
}

function hasActiveFilters(filters) {
  const state = normalizeFilters(filters);
  return (
    state.classId !== 'all' ||
    state.mode !== 'all' ||
    state.tab !== 'all' ||
    state.recommendedOnly ||
    state.access !== 'all' ||
    FACET_KEYS.some((key) => state[key] !== 'all') ||
    state.q.trim() !== ''
  );
}

function tabAvailable(filters, value) {
  if (value === 'all') return true;
  const state = normalizeFilters(filters);
  return COMBO_DATA.some(
    (record) =>
      record.tab === value &&
      (state.classId === 'all' || record.classId === state.classId) &&
      (state.mode === 'all' || record.mode === state.mode),
  );
}

function recordMatches(record, filters, skip) {
  const state = filters;
  if (skip !== 'classId' && state.classId !== 'all' && record.classId !== state.classId) return false;
  if (skip !== 'mode' && state.mode !== 'all' && record.mode !== state.mode) return false;
  if (skip !== 'tab' && state.tab !== 'all' && record.tab !== state.tab) return false;
  if (skip !== 'recommendedOnly' && state.recommendedOnly && !record.recommended) return false;
  if (skip !== 'access' && state.access !== 'all') {
    const copyable = !record.locked;
    if (state.access === 'copyable' && !copyable) return false;
    if (state.access === 'locked' && copyable) return false;
  }
  if (skip !== 'q') {
    const query = String(state.q || '').trim().toLowerCase();
    if (query) {
      const searchText = SEARCH_TEXT.get(record.id) || '';
      const terms = query.split(/\s+/).filter(Boolean);
      if (terms.length && !terms.every((term) => searchText.indexOf(term) >= 0)) return false;
    }
  }
  for (const facet of FACETS) {
    if (skip === facet.key) continue;
    const value = state[facet.key];
    if (value === 'all') continue;
    if (!facetHas(record, facet.field, value)) return false;
  }
  return true;
}

function filteredRecords(filters) {
  const state = normalizeFilters(filters);
  return COMBO_DATA.filter((record) => recordMatches(record, state, null));
}

/**
 * 更新单个筛选条件并返回新状态。
 * 切换职业 / 模式后，如果当前场景在该组合下不存在，则把场景回退为“全部”（同 Web）。
 */
function setFilter(filters, key, value) {
  const state = normalizeFilters(filters);
  const previousTab = state.tab;
  if (key === 'classId') {
    const allowed = CLASS_OPTIONS.map((option) => option.value);
    state.classId = allowed.indexOf(value) >= 0 ? value : 'all';
  } else if (key === 'mode') {
    const allowed = MODE_OPTIONS.map((option) => option.value);
    state.mode = allowed.indexOf(value) >= 0 ? value : 'all';
  } else if (key === 'tab') {
    const allowed = TAB_OPTIONS.map((option) => option.value);
    state.tab = allowed.indexOf(value) >= 0 ? value : 'all';
    // 与 Web 一致：当前职业 / 模式下不存在的场景不可选（页面会置灰），点击后保持原场景。
    if (state.tab !== 'all' && !tabAvailable(state, state.tab)) state.tab = previousTab;
  } else if (key === 'recommendedOnly') {
    state.recommendedOnly = value === true || value === 'true' || value === 1 || value === '1';
  } else if (key === 'access') {
    state.access = value === 'copyable' || value === 'locked' ? value : 'all';
  } else if (FACET_BY_KEY.has(key)) {
    const values = FACET_VALUES.get(key) || [];
    state[key] = values.indexOf(value) >= 0 ? value : 'all';
  } else if (key === 'q') {
    state.q = value === null || value === undefined ? '' : String(value);
  }
  if ((key === 'classId' || key === 'mode') && state.tab !== 'all' && !tabAvailable(state, state.tab)) {
    state.tab = 'all';
  }
  return state;
}

/**
 * 统计某个选项在“其余条件保持不变、该维度取 value”时的命中数。
 * 与 Web 的分面计数语义一致。
 */
function countForOption(filters, key, value) {
  const probe = normalizeFilters(filters);
  if (
    key === 'classId' ||
    key === 'mode' ||
    key === 'tab' ||
    key === 'recommendedOnly' ||
    key === 'q' ||
    key === 'access' ||
    FACET_BY_KEY.has(key)
  ) {
    probe[key] = value;
  } else {
    return 0;
  }
  return COMBO_DATA.filter((record) => recordMatches(record, probe, null)).length;
}

function buildChips(filters, key, options) {
  return options.map((option) => ({
    value: option.value,
    label: option.label,
    count: countForOption(filters, key, option.value),
    active: filters[key] === option.value,
    disabled: key === 'tab' && option.value !== 'all' && !tabAvailable(filters, option.value),
  }));
}

/**
 * 生成高级分面的 picker 数据：全部选项 + 其它条件不变时的分面计数。
 * activeLabel 用于折叠状态下回显，避免改变筛选后看不到已选值。
 */
function buildFacetFilters(filters) {
  const state = normalizeFilters(filters);
  return FACETS.map((facet) => {
    const raw = [{ value: 'all', label: facet.allLabel }].concat(
      (FACET_VALUES.get(facet.key) || []).map((value) => ({
        value,
        label: facet.optionLabel ? facet.optionLabel(value) : value,
      })),
    );
    const options = raw.map((option) => {
      const count = countForOption(state, facet.key, option.value);
      return {
        value: option.value,
        label: option.label + '（' + count + '）',
        rawLabel: option.label,
        count,
        active: state[facet.key] === option.value,
      };
    });
    let activeIndex = options.findIndex((option) => option.active);
    if (activeIndex < 0) activeIndex = 0;
    return {
      key: facet.key,
      label: facet.label,
      allLabel: facet.allLabel,
      options,
      labels: options.map((option) => option.label),
      values: options.map((option) => option.value),
      activeIndex,
      activeLabel: options[activeIndex].label,
      active: state[facet.key] !== 'all',
    };
  });
}

/** 折叠高级筛选时展示的已选条件摘要。 */
function buildFacetSummary(filters) {
  const state = normalizeFilters(filters);
  const parts = [];
  for (const facet of FACETS) {
    const value = state[facet.key];
    if (value === 'all') continue;
    parts.push(facet.label + '：' + (facet.optionLabel ? facet.optionLabel(value) : value));
  }
  if (state.access !== 'all') {
    parts.push(state.access === 'copyable' ? '连招码：可复制' : '连招码：未公开');
  }
  return parts.join(' · ');
}

function getRecordById(id) {
  return COMBO_BY_ID.get(String(id || '')) || null;
}

function getComboData() {
  return COMBO_DATA;
}

/**
 * 生成页面视图。expandedId 指向的记录会附带连招码，其余记录不带，减少 setData 体积。
 */
function buildView(filters, expandedId) {
  const state = normalizeFilters(filters);
  const records = filteredRecords(state);
  const expanded = expandedId !== undefined && expandedId !== null ? String(expandedId) : '';
  const exists = expanded && records.some((record) => record.id === expanded);
  const visibleCopyable = records.filter((record) => !record.locked).length;
  const visibleLocked = records.length - visibleCopyable;

  const displayRecords = records.map((record) => {
    const item = {
      id: record.id,
      index: record.index,
      displayNo: record.displayNo,
      classId: record.classId,
      mode: record.mode,
      tab: record.tab,
      classLabel: record.classLabel,
      modeLabel: record.modeLabel,
      tabLabel: record.tabLabel,
      archLabel: record.archLabel,
      season: record.season,
      seasonLabel: record.seasonLabel,
      sequenceLevel: record.sequenceLevel,
      customTag: record.customTag,
      title: record.title,
      highlights: record.highlights,
      recommended: record.recommended,
      isNew: record.isNew,
      locked: record.locked,
      codeNote: record.codeNote,
      codeLength: record.codeLength,
      codeMeta: record.codeMeta,
      codeLong: record.codeLength > 140,
      updatedAt: record.updatedAt,
      updatedText: record.updatedText,
      guideLines: record.guideLines,
      loadoutGroups: record.loadoutGroups,
      expanded: Boolean(exists) && record.id === expanded,
      code: exists && record.id === expanded ? record.code : '',
    };
    return item;
  });

  return {
    filters: state,
    records: displayRecords,
    resultCount: displayRecords.length,
    totalCount: COMBO_DATA.length,
    expandedId: exists ? expanded : '',
    hasFilters: hasActiveFilters(state),
    classOptions: buildChips(state, 'classId', CLASS_OPTIONS),
    modeOptions: buildChips(state, 'mode', MODE_OPTIONS),
    tabOptions: buildChips(state, 'tab', TAB_OPTIONS),
    recommendOptions: buildChips(state, 'recommendedOnly', RECOMMEND_OPTIONS),
    accessOptions: buildChips(state, 'access', ACCESS_OPTIONS),
    facetFilters: buildFacetFilters(state),
    activeFacetText: buildFacetSummary(state),
    copyableTotal: COPYABLE_TOTAL,
    lockedTotal: LOCKED_TOTAL,
    latestDate: LATEST_DATE,
    visibleCopyable,
    visibleLocked,
    resultNote: records.length
      ? '可复制 ' + visibleCopyable + ' 套' + (visibleLocked ? ' · 暂未公开 ' + visibleLocked + ' 套' : '')
      : '',
  };
}

module.exports = {
  EMPTY_LABEL,
  NEUTRAL_CODE_NOTE,
  LOCKED_CODE_NOTE,
  CLASS_LABELS,
  MODE_LABELS,
  TAB_LABELS,
  ARCH_LABELS,
  CLASS_OPTIONS,
  MODE_OPTIONS,
  TAB_OPTIONS,
  RECOMMEND_OPTIONS,
  ACCESS_OPTIONS,
  FACETS,
  FACET_VALUES,
  COPYABLE_TOTAL,
  LOCKED_TOTAL,
  LATEST_DATE,
  BRAND_PATTERNS,
  sanitizeText,
  cleanList,
  formatDate,
  emptyFilters,
  normalizeFilters,
  hasActiveFilters,
  tabAvailable,
  setFilter,
  countForOption,
  buildFacetFilters,
  buildFacetSummary,
  filteredRecords,
  getRecordById,
  getComboData,
  buildView,
};
