// 物质对比 / 物质合成 · 小程序视图适配（纯函数，不依赖 wx / DOM）
// 只把 damage-materials-logic.js 的状态与计算结果转换成 WXML 可直接渲染的视图数据。
const logic = require('./damage-materials-logic.js');

const MAT = logic;

function toNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function formatNumber(value, digits) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const d = typeof digits === 'number' ? digits : 1;
  const fixed = n.toFixed(d);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

function formatDelta(value, digits) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const body = formatNumber(Math.abs(n), typeof digits === 'number' ? digits : 1);
  if (n > 0) return '+' + body;
  if (n < 0) return '-' + body;
  return body;
}

function formatPercent(rate, digits) {
  const n = Number(rate);
  if (!Number.isFinite(n)) return '—';
  return (n * 100).toFixed(typeof digits === 'number' ? digits : 2) + '%';
}

function formatSignedPercent(value, digits) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const body = Math.abs(n).toFixed(typeof digits === 'number' ? digits : 1) + '%';
  if (n > 0) return '+' + body;
  if (n < 0) return '-' + body;
  return body;
}

function sideTitle(sideKey) {
  return sideKey === 'left' ? '方案 A' : '方案 B';
}

function buildCompareSide(sideKey, state, result, rawValues) {
  const side = state[sideKey];
  const computed = result[sideKey];
  const maxEntries = MAT.MAX_ENTRIES[side.type];
  const statLabels = MAT.MATERIAL_STATS.map(function (stat) { return stat.label; });
  const specialLabels = MAT.MUTATED_SPECIALS.map(function (special) { return special.label; });
  const entries = side.entries.map(function (entry, index) {
    const statIndex = Math.max(0, MAT.MATERIAL_STATS.findIndex(function (stat) {
      return stat.id === entry.stat;
    }));
    const rawKey = sideKey + ':' + index;
    const raw = rawValues && Object.prototype.hasOwnProperty.call(rawValues, rawKey)
      ? rawValues[rawKey]
      : undefined;
    const gain = computed.entryGains[index] || { pve: 0, pvp: 0 };
    const statMeta = entry.stat ? MAT.MATERIAL_STAT_MAP[entry.stat] : null;
    return {
      index: index,
      stat: entry.stat,
      statIndex: statIndex,
      statLabel: statMeta ? statMeta.label : '未选择词条',
      grade: statMeta ? statMeta.grade : '',
      valueText: raw !== undefined ? String(raw) : String(entry.value),
      canDelete: side.entries.length > 1,
      gainText: statMeta
        ? '单条收益 PVE ' + formatDelta(gain.pve, 1) + ' · PVP ' + formatDelta(gain.pvp, 1)
        : '',
    };
  });
  let specialIndex = 0;
  MAT.MUTATED_SPECIALS.forEach(function (special, index) {
    if (special.id === side.special) specialIndex = index;
  });
  const specialMeta = side.special ? MAT.MUTATED_SPECIAL_MAP[side.special] : null;
  let specialGainText = '';
  if (computed.specialGain) {
    specialGainText = '异变词条单独收益 PVE ' + formatDelta(computed.specialGain.pve, 1)
      + ' · PVP ' + formatDelta(computed.specialGain.pvp, 1);
  }
  return {
    key: sideKey,
    title: sideTitle(sideKey),
    role: sideKey === 'left' ? '左侧' : '右侧',
    type: side.type,
    typeLabel: computed.typeLabel,
    isNormal: side.type === 'normal',
    isMutated: side.type === 'mutated',
    entries: entries,
    entryCount: entries.length,
    maxEntries: maxEntries,
    canAdd: entries.length < maxEntries,
    statLabels: statLabels,
    specialLabels: specialLabels,
    specialIndex: specialIndex,
    specialLabel: specialMeta ? specialMeta.label : '未选择异变词条',
    specialGainText: specialGainText,
    pveDpsText: formatNumber(computed.pve.dps, 0),
    pveDeltaText: formatDelta(computed.pve.delta, 1),
    pvePctText: formatSignedPercent(computed.pve.pct, 1),
    pvpDpsText: formatNumber(computed.pvp.dps, 0),
    pvpDeltaText: formatDelta(computed.pvp.delta, 1),
    pvpPctText: formatSignedPercent(computed.pvp.pct, 1),
  };
}

function buildCompareModes(result, targetMode) {
  const cards = ['pve', 'pvp'].map(function (mode) {
    const info = result.modes[mode];
    const tied = info.better === 'tie';
    return {
      key: mode,
      label: info.label,
      targetLabel: info.targetLabel,
      active: mode === targetMode,
      baseText: formatNumber(info.base, 0),
      leftDpsText: formatNumber(info.left.dps, 0),
      leftDeltaText: formatDelta(info.left.delta, 1),
      leftPctText: formatSignedPercent(info.left.pct, 1),
      rightDpsText: formatNumber(info.right.dps, 0),
      rightDeltaText: formatDelta(info.right.delta, 1),
      rightPctText: formatSignedPercent(info.right.pct, 1),
      leftWin: info.better === 'left',
      rightWin: info.better === 'right',
      tied: tied,
      verdict: tied ? '两方案等效秒伤持平' : info.winnerLabel + ' 领先',
      leadText: tied
        ? '等效秒伤相同'
        : '领先 ' + formatNumber(info.diff, 1) + ' 秒伤（' + formatSignedPercent(info.leadPct, 1) + '）',
    };
  });
  // 当前选中的目标模式排在最前，方便先看主口径。
  cards.sort(function (a, b) {
    if (a.active === b.active) return a.key === 'pve' ? -1 : 1;
    return a.active ? -1 : 1;
  });
  return cards;
}

/**
 * 构建物质对比视图。
 * @param {object} rawState compare 状态（createCompareState 结构）
 * @param {{targetMode?: 'pve'|'pvp', rawValues?: object, notice?: string}} [options]
 */
function buildCompareView(rawState, options) {
  const opt = options || {};
  const state = MAT.normalizeCompareState(rawState);
  const targetMode = opt.targetMode === 'pvp' ? 'pvp' : 'pve';
  const rawValues = opt.rawValues || {};
  const result = MAT.compareMaterials(state);
  const targetOptions = MAT.TARGET_OPTIONS[targetMode];
  let targetIndex = 0;
  targetOptions.forEach(function (item, index) {
    if (item.key === state.targets[targetMode]) targetIndex = index;
  });
  const target = MAT.TARGETS[targetMode][state.targets[targetMode]];
  const modeTabs = ['pve', 'pvp'].map(function (mode) {
    return { key: mode, label: MAT.MODE_LABELS[mode], chosen: mode === targetMode };
  });
  return {
    targetMode: targetMode,
    targetModeLabel: MAT.MODE_LABELS[targetMode],
    modeTabs: modeTabs,
    targetOptions: targetOptions,
    targetLabels: targetOptions.map(function (item) { return item.label; }),
    targetIndex: targetIndex,
    targetLabel: target ? target.label : '—',
    targetBaseText: target ? formatNumber(target.baseDps, 1) : '—',
    sides: [
      buildCompareSide('left', state, result, rawValues),
      buildCompareSide('right', state, result, rawValues),
    ],
    modes: buildCompareModes(result, targetMode),
    notice: opt.notice || '',
  };
}

function buildSynthStats(stats) {
  const attempts = stats.fails + stats.successes;
  return [
    { key: 'fails', label: '失败', value: String(stats.fails) },
    { key: 'successes', label: '成功', value: String(stats.successes) },
    { key: 'consumed', label: '消耗', value: stats.consumed + ' 份' },
    { key: 'produced', label: '产出', value: stats.produced + ' 份' },
    {
      key: 'rate',
      label: '实际成功率',
      value: attempts > 0 ? formatPercent(stats.successes / attempts, 1) : '—',
    },
  ];
}

function buildSynthPlan(plan, tier) {
  let statusText = '库存不足';
  let statusClass = 'danger';
  let text = '至少需要 2 份 ' + tier.from + '★ 才能开始一手合成；当前 ' + plan.stock + ' 份。';
  if (plan.status === 'guaranteed') {
    statusText = '库存可保底';
    statusClass = 'teal';
    text = '按最坏情况（再失败 ' + Math.max(0, plan.remainingHands - 1) + ' 手 + 保底手）需 '
      + plan.worstNeed + ' 份 ' + tier.from + '★，当前 ' + plan.stock + ' 份足够撑到必成。';
  } else if (plan.status === 'short') {
    statusText = '仅可尝试 ' + plan.attempts + ' 手';
    statusClass = 'warn';
    text = '最坏保底需 ' + plan.worstNeed + ' 份，当前 ' + plan.stock + ' 份，距离保底还差 '
      + plan.deficit + ' 份 ' + tier.from + '★；可补料后再推进。';
  }
  return {
    status: plan.status,
    statusText: statusText,
    statusClass: statusClass,
    text: text,
    stock: String(plan.stock),
    worstNeed: String(plan.worstNeed),
    avgNeedText: formatNumber(plan.avgNeed, 1),
    deficit: String(plan.deficit),
    attempts: String(plan.attempts),
    fromStar: plan.fromStar,
    toStar: plan.toStar,
    enoughForOne: plan.enoughForOne,
    canGuarantee: plan.canGuarantee,
  };
}

/**
 * 构建物质合成视图。
 * @param {object} rawState synthesis 状态（createSynthState 结构）
 * @param {{rawInventory?: object, notice?: string}} [options]
 */
function buildSynthesisView(rawState, options) {
  const opt = options || {};
  const state = MAT.normalizeSynthState(rawState);
  const rawInventory = opt.rawInventory || {};
  const tier = MAT.getSynthTier(state.tier);
  const faction = MAT.getSynthFaction(state.faction);
  const key = MAT.synthSlotKey(tier.id, faction.id);
  const rates = MAT.getSynthRates(tier.id);
  const summary = MAT.pitySummary(tier.id, state.pity[key] || 0);
  const plan = MAT.synthInventoryPlan(state, tier.id, faction.id);
  const stats = state.stats[key] || { fails: 0, successes: 0, consumed: 0, produced: 0 };
  const stock = state.inventory[tier.from];

  const tierTabs = MAT.SYNTH_TIERS.map(function (item) {
    return { id: item.id, label: item.label, short: item.short, chosen: item.id === tier.id };
  });
  const factionTabs = MAT.SYNTH_FACTIONS.map(function (item) {
    return { id: item.id, label: item.label, chosen: item.id === faction.id };
  });

  const progress = [];
  for (let i = 0; i < summary.pity - 1; i += 1) {
    progress.push({ key: String(i), on: i < summary.fails });
  }

  const distribution = summary.distribution.map(function (item) {
    return {
      key: String(item.step),
      hand: item.hand,
      step: item.step,
      next: item.step === 1,
      guaranteed: item.guaranteed,
      chanceText: item.guaranteed ? '必成' : formatPercent(item.chance, 2),
    };
  });

  const inventory = [];
  for (let star = 1; star <= MAT.SYNTH_MAX_STAR; star += 1) {
    const count = state.inventory[star];
    const raw = rawInventory && Object.prototype.hasOwnProperty.call(rawInventory, star)
      ? rawInventory[star]
      : undefined;
    inventory.push({
      key: String(star),
      star: star,
      starLabel: star + '★',
      count: count,
      valueText: raw !== undefined ? String(raw) : String(count),
      isFrom: star === tier.from,
      isTo: star === tier.to,
      canDec: count > 0,
      canInc: count < 99999,
    });
  }

  const statusText = summary.guaranteed
    ? '已达保底上限：下一手必成'
    : '再失败 ' + (summary.pity - 1 - summary.fails) + ' 手后，下一手必成';

  const metrics = [
    { key: 'effective', label: '综合成功率（含保底）', value: formatPercent(summary.effectiveRate, 2), strong: true },
    { key: 'base', label: '单次基础成功率', value: formatPercent(summary.baseRate, 2) },
    { key: 'pity', label: '硬保底手数', value: summary.pity + ' 手' },
    { key: 'next', label: '下一手成功率', value: summary.guaranteed ? '100% 必成' : formatPercent(summary.nextChance, 2) },
    { key: 'expected', label: '从零期望手数', value: formatNumber(summary.expectedHands, 2) + ' 手' },
    { key: 'expectedRemaining', label: '平均还需', value: formatNumber(summary.expectedRemaining, 2) + ' 手' },
    { key: 'worstRemaining', label: '最差还需', value: summary.worstRemaining + ' 手' },
    { key: 'remaining', label: '剩余必出手数', value: summary.remaining + ' 手' },
  ];

  return {
    tierId: tier.id,
    tierLabel: tier.label,
    tierNote: tier.note,
    factionId: faction.id,
    factionLabel: faction.label,
    tierTabs: tierTabs,
    factionTabs: factionTabs,
    metrics: metrics,
    ratesText: '含保底综合率 ' + formatPercent(rates.effectiveRate, 2) + ' · 硬保底 ' + rates.pity + ' 手',
    fails: summary.fails,
    maxFails: summary.pity - 1,
    progress: progress,
    statusText: statusText,
    guaranteed: summary.guaranteed,
    failsText: summary.fails + ' / ' + (summary.pity - 1),
    remainingText: summary.remaining + ' 手',
    distribution: distribution,
    inventory: inventory,
    plan: buildSynthPlan(plan, tier),
    stats: buildSynthStats(stats),
    fromStar: tier.from,
    toStar: tier.to,
    stock: stock,
    canFail: !summary.guaranteed && stock >= 2,
    canSuccess: stock >= 2,
    failHint: summary.guaranteed
      ? '已达保底：下一手必成'
      : stock < 2
        ? '库存不足 2 份 ' + tier.from + '★，无法记录失败'
        : '失败：消耗 1 份 ' + tier.from + '★（保留另一份），保底 +1',
    successHint: stock < 2
      ? '库存不足 2 份 ' + tier.from + '★，无法记录成功'
      : '成功：消耗 2 份 ' + tier.from + '★ → 产出 1 份 ' + tier.to + '★，保底清零',
    notice: opt.notice || '',
  };
}

module.exports = {
  formatNumber: formatNumber,
  formatDelta: formatDelta,
  formatPercent: formatPercent,
  formatSignedPercent: formatSignedPercent,
  buildCompareView: buildCompareView,
  buildSynthesisView: buildSynthesisView,
};
