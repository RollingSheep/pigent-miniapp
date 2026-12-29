/**
 * 秘偶培养成本计算 — 从主项目 public/growth-puppet.js 移植的纯逻辑。
 * CommonJS，无 DOM / localStorage / window 依赖。
 *
 * 分段消耗模板：仅 4 → 5 与 40 → 50 有玩家实测记录，其余为估算，可按游戏内消耗修改。
 */
const PUPPET_BANDS = [
  [1, 10, 15],
  [10, 20, 15],
  [20, 30, 20],
  [30, 40, 30],
  [40, 50, 40],
].map(function (item) {
  return { from: item[0], to: item[1], pieces: item[2], key: 'puppetTo' + item[1] };
});

// [label, min, max, step]；step === 'any' 表示允许小数。
const PUPPET_FIELDS = {
  puppetLevel: ['当前等级', 1, 50],
  puppetGoal: ['目标等级', 1, 50],
  puppetOwned: ['持有碎片（片）', 0, 1000000000],
  puppetWeekly: ['每周可攒（片）', 0, 1000000000],
  puppetPrice: ['每片单价（苏勒）', 0, 1000000000],
  puppetSupply: ['在售数量（片）', 0, 1000000000],
  cash: ['普通苏勒余额', 0, 9007199254740991],
  rate: ['每元可换苏勒', 0, 1000000000, 'any'],
};
PUPPET_BANDS.forEach(function (band) {
  PUPPET_FIELDS[band.key] = [band.from + ' 到 ' + band.to + ' 级每级碎片数', 1, 100000];
});

function puppetDefaults() {
  const data = {
    puppetLevel: 1,
    puppetGoal: 50,
    puppetOwned: 0,
    puppetWeekly: 0,
    puppetPrice: 0,
    puppetSupply: 0,
  };
  PUPPET_BANDS.forEach(function (band) {
    data[band.key] = band.pieces;
  });
  return data;
}

function calculatePuppet(input) {
  const d = Object.assign({ cash: 0, rate: 0 }, puppetDefaults(), input || {});
  const keys = Object.keys(PUPPET_FIELDS);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const meta = PUPPET_FIELDS[key];
    const label = meta[0];
    const min = meta[1];
    const max = meta[2];
    const step = meta[3];
    const n = d[key];
    if (!Number.isFinite(n) || n < min || n > max || (!step && !Number.isInteger(n))) {
      return { error: label + '请填 ' + min + ' 至 ' + max + ' 之间的' + (step ? '数字' : '整数') + '。' };
    }
  }

  const start = d.puppetLevel;
  const goal = d.puppetGoal;
  const owned = d.puppetOwned;
  const weekly = d.puppetWeekly;
  const price = d.puppetPrice;
  const supply = d.puppetSupply;
  const cash = d.cash;
  const rate = d.rate;
  if (goal < start) return { error: '目标等级不能低于当前等级。' };

  let total = 0;
  const rows = PUPPET_BANDS.map(function (band) {
    const levels = Math.max(0, Math.min(goal, band.to) - Math.max(start, band.from));
    const required = levels * d[band.key];
    const purchase = Math.max(0, required - Math.max(0, owned - total));
    total += required;
    return {
      from: band.from,
      to: band.to,
      key: band.key,
      levels: levels,
      required: required,
      purchase: purchase,
    };
  });
  const missing = Math.max(0, total - owned);
  const cost = !price && missing ? null : missing * price;
  const gap = cost == null ? null : Math.max(0, cost - cash);
  const yuan = gap != null && rate && Number.isFinite(gap / rate) ? gap / rate : null;
  const weeks = !missing ? 0 : weekly ? Math.ceil(missing / weekly) : null;
  const buyNow = price ? Math.min(missing, supply || missing, Math.floor(cash / price)) : 0;
  let remaining = owned + buyNow;
  let reachable = start;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const count = Math.min(row.levels, Math.floor(remaining / d[row.key]));
    reachable += count;
    remaining -= count * d[row.key];
    if (count < row.levels) break;
  }
  return {
    rows: rows,
    total: total,
    missing: missing,
    cost: cost,
    gap: gap,
    yuan: yuan,
    weeks: weeks,
    buyNow: buyNow,
    reachable: reachable,
    unavailable: supply ? Math.max(0, missing - supply) : 0,
  };
}

module.exports = {
  PUPPET_BANDS: PUPPET_BANDS,
  PUPPET_FIELDS: PUPPET_FIELDS,
  puppetDefaults: puppetDefaults,
  calculatePuppet: calculatePuppet,
};
