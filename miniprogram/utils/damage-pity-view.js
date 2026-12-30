/**
 * 保底记录的纯逻辑：状态归一化、保底计算、愚者 4+4 折算、恩赐参考与视图构建。
 * 不依赖 wx / localStorage，可在 Node 中直接测试；页面负责主题、存储与提示。
 *
 * 数据来源：miniprogram/utils/damage-pity-data.js（与主项目同源）。
 * 语义沿用主项目 public/damage-ui-pity.js：累计失败达到「保底手数 - 1」后，下一手必出。
 * 单次概率为公示概率，各手独立，不随失败次数变化；触发保底的那一手必出。
 */
const DATA = require('./damage-pity-data.js');

const { PITY_GROUPS, BLESSINGS, FOOL_FIELDS, FOOL_LIMIT, FOOL_RATE } = DATA;
// 与网页端 pigent.damage.pity.v1、旧计算器 pigent_damage_calculator_v1 均区分。
const STORAGE_KEY = 'pigent_damage_pity_v1';

const ROWS = PITY_GROUPS.reduce((all, group) => all.concat(group.rows), []);
const ROW_BY_ID = new Map(ROWS.map((row) => [row.id, row]));
const FOOL_BY_ID = new Map(FOOL_FIELDS.map((field) => [field.id, field]));
const BLESSING_SLOTS = Object.keys(BLESSINGS);

// 与 Web 一致的分区说明：装备区 / 非凡物质区。
const SECTIONS = {
  equip: {
    kicker: '01 / EQUIPMENT',
    title: '装备保底',
    note: '装备重塑、神话武器与恩赐效果。记录失败次数，达到保底阈值后下一手必出。',
  },
  material: {
    kicker: '02 / MATERIAL',
    title: '非凡物质保底',
    note: '合成词条记录与愚者 4+4 等效进度；重新打开小程序会自动恢复。',
  },
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function emptyState() {
  const fails = {};
  for (const row of ROWS) {
    if (row.pity) fails[row.id] = 0;
  }
  const fool = {};
  for (const field of FOOL_FIELDS) fool[field.id] = 0;
  return { fails, fool };
}

/** 接受对象或 JSON 字符串；非法值一律回退全部为 0。 */
function normalizeState(raw) {
  let source = raw;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch (error) {
      source = null;
    }
  }
  const state = emptyState();
  if (!source || typeof source !== 'object') return state;

  const fails = source.fails && typeof source.fails === 'object' ? source.fails : {};
  for (const row of ROWS) {
    if (!row.pity) continue;
    const value = Math.floor(Number(fails[row.id]));
    state.fails[row.id] = Number.isFinite(value) ? clamp(value, 0, row.pity - 1) : 0;
  }
  const fool = source.fool && typeof source.fool === 'object' ? source.fool : {};
  for (const field of FOOL_FIELDS) {
    const value = Math.floor(Number(fool[field.id]));
    state.fool[field.id] = Number.isFinite(value) ? clamp(value, 0, FOOL_LIMIT) : 0;
  }
  return state;
}

/** 持久化载荷：只写入大于 0 的项，读取时由 normalizeState 补齐默认值。 */
function serializeState(state) {
  const safe = normalizeState(state);
  const fails = {};
  for (const row of ROWS) {
    if (row.pity && (safe.fails[row.id] || 0) > 0) fails[row.id] = safe.fails[row.id];
  }
  const fool = {};
  for (const field of FOOL_FIELDS) {
    if ((safe.fool[field.id] || 0) > 0) fool[field.id] = safe.fool[field.id];
  }
  return { version: 1, fails, fool };
}

function foolProgress(fool) {
  let total = 0;
  for (const field of FOOL_FIELDS) {
    const count = Math.max(0, Math.floor(Number((fool && fool[field.id]) || 0)));
    total += count * field.weight;
  }
  return total;
}

function foolRemaining(progress) {
  return Math.max(0, Math.ceil(FOOL_LIMIT - progress - 1e-9));
}

function activeCount(state) {
  let total = 0;
  for (const row of ROWS) {
    if (row.pity && (state.fails[row.id] || 0) > 0) total += 1;
  }
  if (FOOL_FIELDS.some((field) => (state.fool[field.id] || 0) > 0)) total += 1;
  return total;
}

function activeText(count) {
  return count > 0 ? '在途 ' + count + ' 项 · 本机保存' : '尚无在途记录 · 本机保存';
}

function rowView(row, state) {
  if (!row.pity) {
    return {
      id: row.id,
      label: row.label,
      rate: row.rate,
      hasPity: false,
      pityText: '无保底',
      fails: 0,
      limit: 0,
      failsText: '—',
      remaining: null,
      remainingText: '—',
      ready: false,
      percent: 0,
      canFail: false,
      status: '该档位没有保底，不计失败次数，仅作概率参考。',
    };
  }
  const fails = state.fails[row.id] || 0;
  const limit = row.pity - 1;
  const remaining = Math.max(0, limit - fails);
  const ready = remaining === 0;
  const percent = limit > 0 ? Math.min(100, (fails / limit) * 100) : 0;
  return {
    id: row.id,
    label: row.label,
    rate: row.rate,
    hasPity: true,
    pityText: row.pity + ' 手',
    fails,
    limit,
    failsText: fails + ' / ' + limit,
    remaining,
    remainingText: remaining + ' 手',
    ready,
    percent: Number(percent.toFixed(2)),
    canFail: !ready,
    status: ready ? '已到保底 · 下一手必出' : '再失败 ' + remaining + ' 手必出',
  };
}

function buildFoolView(state) {
  const fool = state.fool;
  const progress = foolProgress(fool);
  const remaining = foolRemaining(progress);
  const ready = remaining === 0;
  const percent = Math.min(100, (progress / FOOL_LIMIT) * 100);
  const fields = FOOL_FIELDS.map((field) => {
    const count = fool[field.id] || 0;
    return {
      id: field.id,
      label: field.label,
      weight: field.weight,
      weightText: field.weightText,
      count,
      canDec: count > 0,
      canInc: count < FOOL_LIMIT,
    };
  });
  return {
    rate: FOOL_RATE,
    limit: FOOL_LIMIT,
    limitText: FOOL_LIMIT + ' 手',
    progress,
    progressText: progress.toFixed(2),
    remaining,
    remainingText: ready ? '下一手' : remaining + ' 手',
    ready,
    percent: Number(percent.toFixed(2)),
    hasAny: FOOL_FIELDS.some((field) => (fool[field.id] || 0) > 0),
    canFail44: (fool['fool-44'] || 0) < FOOL_LIMIT,
    hint: ready
      ? '已达到愚者保底，下一手可出愚者。'
      : '还需要 ' + remaining + ' 手 4+4 可以达到愚者保底。',
    fields,
  };
}

function buildBlessingView(activeSlot) {
  const slot = BLESSING_SLOTS.indexOf(activeSlot) >= 0 ? activeSlot : BLESSING_SLOTS[0];
  const rows = BLESSINGS[slot] || [];
  return {
    activeSlot: slot,
    activeSlotLabel: slot,
    blessingTabs: BLESSING_SLOTS.map((name) => ({
      name,
      count: BLESSINGS[name].length,
      active: name === slot,
    })),
    blessingRows: rows.map((row, index) => ({
      key: slot + '-' + index,
      count: row.count,
      effect: row.effect,
      rate: row.rate,
    })),
  };
}

function buildView(state, options) {
  const safe = normalizeState(state);
  const groups = [];
  const flatRows = [];
  for (let groupIndex = 0; groupIndex < PITY_GROUPS.length; groupIndex += 1) {
    const group = PITY_GROUPS[groupIndex];
    const rows = group.rows.map((row) => {
      const view = rowView(row, safe);
      flatRows.push(view);
      return view;
    });
    const pityRows = group.rows.filter((row) => row.pity).length;
    const section = SECTIONS[group.category] || SECTIONS.equip;
    const previous = groupIndex > 0 ? PITY_GROUPS[groupIndex - 1] : null;
    const next = groupIndex < PITY_GROUPS.length - 1 ? PITY_GROUPS[groupIndex + 1] : null;
    groups.push({
      id: group.id,
      category: group.category,
      title: group.title,
      note: group.note,
      badge: pityRows + ' 档保底',
      rows,
      section: group.category,
      sectionStart: !previous || previous.category !== group.category,
      sectionKicker: section.kicker,
      sectionTitle: section.title,
      sectionNote: section.note,
      // 恩赐参考表属于装备区，紧跟在最后一个装备分组之后（同 Web 顺序）。
      blessingAfter: group.category === 'equip' && (!next || next.category !== 'equip'),
    });
  }

  const fool = buildFoolView(safe);
  const count = activeCount(safe);

  let readyCount = 0;
  let minRemaining = null;
  for (const row of flatRows) {
    if (!row.hasPity || row.fails <= 0) continue;
    if (row.ready) readyCount += 1;
    else if (minRemaining === null || row.remaining < minRemaining) minRemaining = row.remaining;
  }
  if (fool.hasAny) {
    if (fool.ready) readyCount += 1;
    else if (minRemaining === null || fool.remaining < minRemaining) minRemaining = fool.remaining;
  }
  let overviewText = '记录失败次数后，这里会提示最接近保底的项目。';
  if (readyCount > 0) {
    overviewText = '有 ' + readyCount + ' 项下一手必出，别记错手数。';
  } else if (minRemaining !== null) {
    overviewText = '最接近保底的一项还差 ' + minRemaining + ' 手。';
  }

  const blessing = buildBlessingView(options && options.activeSlot);
  return {
    groups,
    sections: SECTIONS,
    activeCount: count,
    activeText: activeText(count),
    overviewText,
    fool,
    blessingTabs: blessing.blessingTabs,
    activeSlot: blessing.activeSlot,
    activeSlotLabel: blessing.activeSlotLabel,
    blessingRows: blessing.blessingRows,
    slotsCount: BLESSING_SLOTS.length,
  };
}

function failOnce(state, rowId) {
  const base = normalizeState(state);
  const row = ROW_BY_ID.get(rowId);
  if (!row || !row.pity) {
    return { state: base, changed: false, ready: false, message: '该档位没有保底，不累计失败次数' };
  }
  const limit = row.pity - 1;
  const current = base.fails[rowId] || 0;
  if (current >= limit) {
    return { state: base, changed: false, ready: true, message: '「' + row.label + '」已到保底，下一手必出，无需再记失败' };
  }
  const fails = Math.min(limit, current + 1);
  base.fails[rowId] = fails;
  const remaining = Math.max(0, limit - fails);
  return {
    state: base,
    changed: true,
    ready: remaining === 0,
    remaining,
    message:
      remaining === 0
        ? '「' + row.label + '」累计失败 ' + fails + ' 次，下一手必出'
        : '「' + row.label + '」失败 +1，再失败 ' + remaining + ' 手必出',
  };
}

function resetRow(state, rowId) {
  const base = normalizeState(state);
  const row = ROW_BY_ID.get(rowId);
  if (!row || !row.pity) {
    return { state: base, changed: false, message: '该档位没有保底，无需清零' };
  }
  const current = base.fails[rowId] || 0;
  base.fails[rowId] = 0;
  return {
    state: base,
    changed: current > 0,
    message: current > 0 ? '「' + row.label + '」已清零，重新记录' : '「' + row.label + '」已是清零状态',
  };
}

function setFoolCount(state, fieldId, rawValue) {
  const base = normalizeState(state);
  if (!FOOL_BY_ID.has(fieldId)) {
    return { state: base, changed: false, value: 0, progress: foolProgress(base.fool), remaining: foolRemaining(foolProgress(base.fool)), ready: false, message: '' };
  }
  let number = Number(rawValue);
  if (!Number.isFinite(number)) number = 0;
  const value = clamp(Math.floor(number), 0, FOOL_LIMIT);
  const current = base.fool[fieldId] || 0;
  base.fool[fieldId] = value;
  const progress = foolProgress(base.fool);
  const remaining = foolRemaining(progress);
  let message = '';
  if (remaining === 0) message = '愚者等效进度已达 ' + FOOL_LIMIT + ' 手，下一手可出愚者';
  else if (value !== current && value >= FOOL_LIMIT) message = '「' + FOOL_BY_ID.get(fieldId).label + '」已记满 ' + FOOL_LIMIT + ' 次';
  return {
    state: base,
    changed: value !== current,
    value,
    progress,
    remaining,
    ready: remaining === 0,
    message,
  };
}

function stepFool(state, fieldId, delta) {
  const base = normalizeState(state);
  const field = FOOL_BY_ID.get(fieldId);
  if (!field) {
    return { state: base, changed: false, value: 0, progress: foolProgress(base.fool), remaining: foolRemaining(foolProgress(base.fool)), ready: false, message: '' };
  }
  const current = base.fool[fieldId] || 0;
  const step = Number(delta) >= 0 ? 1 : -1;
  const next = clamp(current + step, 0, FOOL_LIMIT);
  base.fool[fieldId] = next;
  const progress = foolProgress(base.fool);
  const remaining = foolRemaining(progress);
  let message = '';
  if (next === current) {
    message = step > 0 ? '已达单字段上限 ' + FOOL_LIMIT : '已经是 0';
  } else if (remaining === 0) {
    message = '愚者等效进度已达 ' + FOOL_LIMIT + ' 手，下一手可出愚者';
  } else if (step > 0 && next >= FOOL_LIMIT) {
    message = '「' + field.label + '」已记满 ' + FOOL_LIMIT + ' 次';
  }
  return {
    state: base,
    changed: next !== current,
    value: next,
    progress,
    remaining,
    ready: remaining === 0,
    message,
  };
}

function incrementFool44(state) {
  const base = normalizeState(state);
  const current = base.fool['fool-44'] || 0;
  if (current >= FOOL_LIMIT) {
    return {
      state: base,
      changed: false,
      ready: true,
      message: '愚者等效进度已达 ' + FOOL_LIMIT + ' 手，下一手可出愚者',
    };
  }
  base.fool['fool-44'] = current + 1;
  const progress = foolProgress(base.fool);
  const remaining = foolRemaining(progress);
  return {
    state: base,
    changed: true,
    progress,
    remaining,
    ready: remaining === 0,
    message:
      remaining === 0
        ? '愚者等效进度已达 ' + FOOL_LIMIT + ' 手，下一手可出愚者'
        : '愚者 4+4 +1：当前等效 ' + progress.toFixed(2) + ' 手，还需要 ' + remaining + ' 手 4+4 达保底',
  };
}

function resetFool(state) {
  const base = normalizeState(state);
  const had = FOOL_FIELDS.some((field) => (base.fool[field.id] || 0) > 0);
  for (const field of FOOL_FIELDS) base.fool[field.id] = 0;
  return {
    state: base,
    changed: had,
    message: had ? '愚者进度已清零，重新记录' : '愚者进度已是 0',
  };
}

module.exports = {
  STORAGE_KEY,
  PITY_GROUPS,
  BLESSINGS,
  FOOL_FIELDS,
  FOOL_LIMIT,
  FOOL_RATE,
  ROWS,
  BLESSING_SLOTS,
  clamp,
  emptyState,
  normalizeState,
  serializeState,
  foolProgress,
  foolRemaining,
  activeCount,
  activeText,
  rowView,
  buildFoolView,
  buildBlessingView,
  buildView,
  failOnce,
  resetRow,
  setFoolCount,
  stepFool,
  incrementFool44,
  resetFool,
};
