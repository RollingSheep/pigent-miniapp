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

function isNoDamageStat(stat) {
  return MAT.NO_DAMAGE_STATS.indexOf(stat) !== -1;
}

function diffLeader(diff) {
  const n = Number(diff);
  if (!Number.isFinite(n) || Math.abs(n) < 0.05) return 'tie';
  return n > 0 ? 'left' : 'right';
}

function diffClass(diff) {
  const n = Number(diff);
  if (!Number.isFinite(n) || Math.abs(n) < 0.05) return 'dm-delta-zero';
  return n > 0 ? 'dm-delta-up' : 'dm-delta-down';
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
    let gainText = '';
    if (statMeta) {
      gainText = isNoDamageStat(entry.stat)
        ? '非伤害词条，不参与期望秒伤'
        : '单条收益 PVE ' + formatDelta(gain.pve, 1) + ' · PVP ' + formatDelta(gain.pvp, 1);
    }
    return {
      index: index,
      stat: entry.stat,
      statIndex: statIndex,
      statLabel: statMeta ? statMeta.label : '未选择词条',
      grade: statMeta ? statMeta.grade : '',
      valueText: raw !== undefined ? String(raw) : String(entry.value),
      canDelete: side.entries.length > 1,
      gainText: gainText,
      pveGain: gain.pve,
      pvpGain: gain.pvp,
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
    countText: side.type === 'mutated'
      ? '异变词条占 1 条，额外词条 ' + entries.length + '/' + maxEntries
      : '普通物质最多 ' + maxEntries + ' 条词条',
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

function targetPicker(mode, state, targetMode) {
  const options = MAT.TARGET_OPTIONS[mode];
  let targetIndex = 0;
  options.forEach(function (item, index) {
    if (item.key === state.targets[mode]) targetIndex = index;
  });
  const target = MAT.TARGETS[mode][state.targets[mode]];
  return {
    key: mode,
    targetMode: mode,
    label: MAT.MODE_LABELS[mode] + ' 目标',
    targetIndex: targetIndex,
    targetLabels: options.map(function (item) { return item.label; }),
    targetLabel: target ? target.label : '—',
    baseText: target ? formatNumber(target.baseDps, 1) : '—',
    active: mode === targetMode,
  };
}

function aggregateSideEntries(sideResult) {
  const byStat = {};
  sideResult.entries.forEach(function (entry, index) {
    if (!entry || !entry.stat) return;
    const gain = sideResult.entryGains[index] || { pve: 0, pvp: 0 };
    if (!byStat[entry.stat]) {
      byStat[entry.stat] = { stat: entry.stat, count: 0, valueSum: 0, pve: 0, pvp: 0 };
    }
    const bucket = byStat[entry.stat];
    bucket.count += 1;
    bucket.valueSum += Number(entry.value) || 0;
    bucket.pve += Number(gain.pve) || 0;
    bucket.pvp += Number(gain.pvp) || 0;
  });
  return byStat;
}

function leaderSummary(leaders, hasLeft, hasRight, noDamage) {
  if (noDamage) return '非伤害词条，不参与期望秒伤';
  if (!hasLeft || !hasRight) return hasLeft ? '仅方案 A 选用该词条' : '仅方案 B 选用该词条';
  const parts = [];
  if (leaders.pve === 'left') parts.push('PVE A 领先');
  if (leaders.pve === 'right') parts.push('PVE B 领先');
  if (leaders.pvp === 'left') parts.push('PVP A 领先');
  if (leaders.pvp === 'right') parts.push('PVP B 领先');
  if (!parts.length) return 'PVE / PVP 贡献均持平';
  return parts.join(' · ');
}

function buildStatRow(stat, leftBucket, rightBucket) {
  const meta = MAT.MATERIAL_STAT_MAP[stat] || { label: stat, grade: '' };
  const noDamage = isNoDamageStat(stat);
  const hasLeft = !!leftBucket;
  const hasRight = !!rightBucket;
  const leftPve = hasLeft ? leftBucket.pve : 0;
  const rightPve = hasRight ? rightBucket.pve : 0;
  const leftPvp = hasLeft ? leftBucket.pvp : 0;
  const rightPvp = hasRight ? rightBucket.pvp : 0;
  const pveDiff = leftPve - rightPve;
  const pvpDiff = leftPvp - rightPvp;
  const pveLeader = noDamage ? 'none' : diffLeader(pveDiff);
  const pvpLeader = noDamage ? 'none' : diffLeader(pvpDiff);
  const diffText = function (leftValue, rightValue) {
    if (noDamage) return '不计伤害';
    if (!hasLeft && !hasRight) return '—';
    if (!hasLeft || !hasRight) return formatDelta(leftValue - rightValue, 1) + '（仅一侧）';
    return formatDelta(leftValue - rightValue, 1);
  };
  return {
    key: stat,
    label: meta.label,
    grade: meta.grade,
    noDamage: noDamage,
    leftDetailText: hasLeft ? leftBucket.count + ' 条 · 数值合计 ' + formatNumber(leftBucket.valueSum, 1) : '未选用',
    rightDetailText: hasRight ? rightBucket.count + ' 条 · 数值合计 ' + formatNumber(rightBucket.valueSum, 1) : '未选用',
    leftPveText: noDamage ? '不计伤害' : (hasLeft ? formatDelta(leftPve, 1) : '未选用'),
    leftPvpText: noDamage ? '不计伤害' : (hasLeft ? formatDelta(leftPvp, 1) : '未选用'),
    rightPveText: noDamage ? '不计伤害' : (hasRight ? formatDelta(rightPve, 1) : '未选用'),
    rightPvpText: noDamage ? '不计伤害' : (hasRight ? formatDelta(rightPvp, 1) : '未选用'),
    pveDiffText: diffText(leftPve, rightPve),
    pvpDiffText: diffText(leftPvp, rightPvp),
    pveDiffClass: noDamage ? 'dm-delta-zero' : diffClass(pveDiff),
    pveLeader: pveLeader,
    pvpLeader: pvpLeader,
    leftWinClass: !noDamage && (pveLeader === 'left' || pvpLeader === 'left') ? 'dm-break-win' : '',
    rightWinClass: !noDamage && (pveLeader === 'right' || pvpLeader === 'right') ? 'dm-break-win' : '',
    verdictText: leaderSummary({ pve: pveLeader, pvp: pvpLeader }, hasLeft, hasRight, noDamage),
  };
}

function buildSpecialRow(state, result) {
  const leftGain = result.left.specialGain;
  const rightGain = result.right.specialGain;
  if (!leftGain && !rightGain) return null;
  const leftSide = state.left;
  const rightSide = state.right;
  const leftMeta = leftSide.type === 'mutated' && leftSide.special ? MAT.MUTATED_SPECIAL_MAP[leftSide.special] : null;
  const rightMeta = rightSide.type === 'mutated' && rightSide.special ? MAT.MUTATED_SPECIAL_MAP[rightSide.special] : null;
  const leftPve = leftGain ? leftGain.pve : 0;
  const rightPve = rightGain ? rightGain.pve : 0;
  const leftPvp = leftGain ? leftGain.pvp : 0;
  const rightPvp = rightGain ? rightGain.pvp : 0;
  const hasLeft = !!leftGain;
  const hasRight = !!rightGain;
  const pveLeader = diffLeader(leftPve - rightPve);
  const pvpLeader = diffLeader(leftPvp - rightPvp);
  const diffText = function (a, b) {
    if (!hasLeft || !hasRight) return formatDelta(a - b, 1) + '（仅一侧）';
    return formatDelta(a - b, 1);
  };
  return {
    key: 'special',
    label: '异变特殊词条',
    grade: '',
    noDamage: false,
    leftDetailText: leftMeta ? '异变 · ' + leftMeta.label : '未选用',
    rightDetailText: rightMeta ? '异变 · ' + rightMeta.label : '未选用',
    leftPveText: hasLeft ? formatDelta(leftPve, 1) : '未选用',
    leftPvpText: hasLeft ? formatDelta(leftPvp, 1) : '未选用',
    rightPveText: hasRight ? formatDelta(rightPve, 1) : '未选用',
    rightPvpText: hasRight ? formatDelta(rightPvp, 1) : '未选用',
    pveDiffText: diffText(leftPve, rightPve),
    pvpDiffText: diffText(leftPvp, rightPvp),
    pveDiffClass: diffClass(leftPve - rightPve),
    pveLeader: pveLeader,
    pvpLeader: pvpLeader,
    leftWinClass: pveLeader === 'left' || pvpLeader === 'left' ? 'dm-break-win' : '',
    rightWinClass: pveLeader === 'right' || pvpLeader === 'right' ? 'dm-break-win' : '',
    verdictText: leaderSummary({ pve: pveLeader, pvp: pvpLeader }, hasLeft, hasRight, false),
  };
}

function buildBreakdown(state, result) {
  const leftMap = aggregateSideEntries(result.left);
  const rightMap = aggregateSideEntries(result.right);
  const statIds = [];
  result.left.entries.forEach(function (entry) {
    if (entry.stat && statIds.indexOf(entry.stat) === -1) statIds.push(entry.stat);
  });
  result.right.entries.forEach(function (entry) {
    if (entry.stat && statIds.indexOf(entry.stat) === -1) statIds.push(entry.stat);
  });
  statIds.sort(function (a, b) {
    return MAT.MATERIAL_STATS.findIndex(function (s) { return s.id === a; })
      - MAT.MATERIAL_STATS.findIndex(function (s) { return s.id === b; });
  });
  const groups = statIds.map(function (stat) {
    return buildStatRow(stat, leftMap[stat] || null, rightMap[stat] || null);
  });
  const special = buildSpecialRow(state, result);
  const totals = ['pve', 'pvp'].map(function (mode) {
    const info = result.modes[mode];
    const abDelta = info.left.delta - info.right.delta;
    const leader = diffLeader(abDelta);
    return {
      key: mode,
      label: info.label,
      targetLabel: info.targetLabel,
      baseText: formatNumber(info.base, 1),
      leftDpsText: formatNumber(info.left.dps, 1),
      leftDeltaText: formatDelta(info.left.delta, 1),
      leftPctText: formatSignedPercent(info.left.pct, 1),
      rightDpsText: formatNumber(info.right.dps, 1),
      rightDeltaText: formatDelta(info.right.delta, 1),
      rightPctText: formatSignedPercent(info.right.pct, 1),
      abDiffText: 'A-B 收益差 ' + formatDelta(abDelta, 1) + ' 秒伤',
      abDiffClass: diffClass(abDelta),
      leader: leader,
      leftWin: leader === 'left',
      rightWin: leader === 'right',
      verdictText: leader === 'tie'
        ? '两方案合计持平'
        : info.winnerLabel + ' 合计领先 ' + formatNumber(info.diff, 1) + ' 秒伤（' + formatSignedPercent(info.leadPct, 1) + '）',
    };
  });
  return {
    groups: groups,
    special: special,
    totals: totals,
    empty: groups.length === 0 && !special,
    note: '逐项为同一词条按当前目标独立测算的边际贡献；单条相加与方案合计存在叠加校准差异，基准对比与胜者以合计为准。',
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
  const sideSummary = function (side) {
    return side.label + ' · ' + side.typeLabel + ' · ' + side.entries.length + ' 条'
      + (side.type === 'mutated' && side.special ? ' + 异变' : '');
  };
  const abPve = result.left.pve.delta - result.right.pve.delta;
  const abPvp = result.left.pvp.delta - result.right.pvp.delta;
  return {
    targetMode: targetMode,
    targetModeLabel: MAT.MODE_LABELS[targetMode],
    modeTabs: modeTabs,
    targetOptions: targetOptions,
    targetLabels: targetOptions.map(function (item) { return item.label; }),
    targetIndex: targetIndex,
    targetLabel: target ? target.label : '—',
    targetBaseText: target ? formatNumber(target.baseDps, 1) : '—',
    targetPickers: [targetPicker('pve', state, targetMode), targetPicker('pvp', state, targetMode)],
    sides: [
      buildCompareSide('left', state, result, rawValues),
      buildCompareSide('right', state, result, rawValues),
    ],
    modes: buildCompareModes(result, targetMode),
    breakdown: buildBreakdown(state, result),
    resultTargetsText: '基准：无词条 · PVE ' + result.targets.pve.label + ' / PVP ' + result.targets.pvp.label,
    resultBaseText: '无词条基准 PVE ' + formatNumber(result.baseline.pve, 1)
      + ' / PVP ' + formatNumber(result.baseline.pvp, 1) + ' 秒伤',
    leftSummary: sideSummary(result.left),
    rightSummary: sideSummary(result.right),
    abDiffText: '方案 A 相对方案 B：PVE ' + formatDelta(abPve, 1) + ' · PVP ' + formatDelta(abPvp, 1) + ' 秒伤',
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

function buildSynthOverview(state, currentTierId, currentFactionId) {
  return MAT.SYNTH_TIERS.map(function (tier) {
    const key = MAT.synthSlotKey(tier.id, currentFactionId);
    const summary = MAT.pitySummary(tier.id, state.pity[key] || 0);
    const stats = state.stats[key] || { fails: 0, successes: 0, consumed: 0, produced: 0 };
    const attempts = stats.fails + stats.successes;
    const progress = [];
    for (let i = 0; i < summary.pity - 1; i += 1) {
      progress.push({ key: String(i), on: i < summary.fails });
    }
    return {
      key: tier.id,
      label: tier.label,
      chosen: tier.id === currentTierId,
      guaranteed: summary.guaranteed,
      statusText: summary.guaranteed
        ? '下一手必成'
        : '再失败 ' + (summary.pity - 1 - summary.fails) + ' 手必成',
      pityText: '已失败 ' + summary.fails + ' / ' + (summary.pity - 1) + ' 手',
      statsText: '失败 ' + stats.fails + ' · 成功 ' + stats.successes
        + ' · 消耗 ' + stats.consumed + ' 份 · 产出 ' + stats.produced + ' 份',
      rateText: '实际成功率 ' + (attempts > 0 ? formatPercent(stats.successes / attempts, 1) : '—'),
      progress: progress,
    };
  });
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
    overview: buildSynthOverview(state, tier.id, faction.id),
    overviewTitle: '全档位保底与累计（当前阵营：' + faction.label + '）',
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
