/**
 * 物质合成成本计算 — 从主项目 public/growth-rules.js 移植的纯逻辑。
 * CommonJS，无 DOM / localStorage / window 依赖。
 *
 * 概率为含保底的综合概率，prompt 不再做二次截断分布。
 * 来源：https://lom.sparknexa.com/article/541 与 https://yunwanjia.online/data/fusion-rules/
 */
const upgrades = [null,
  { percent: 25.72, cap: 10, factors: 6 },
  { percent: 24.72, cap: 10, factors: 12 },
  { percent: 23.91, cap: 8, factors: 30 },
  { percent: 22.88, cap: 8, factors: 120 },
  { percent: 21.92, cap: 8, factors: 240 },
];
const recipes = {
  '44': { factors: 120, percent: 1.12, cap: 105 },
  '53': { factors: 120 },
  '62': { factors: 120 },
  '55': { factors: 240 },
  '33': { factors: 30, percent: 1.95, cap: 73 },
  '42': { factors: 30 },
  '51': { factors: 30 },
};
const families = {
  fool: ['44', '53', '62', '55'],
  rare: ['33', '42', '51'],
  craft: ['craft'],
};

function budgetDefaults() {
  return {
    goal: 'fool', recipe: '44', method: 'cap', base: 'one', stockMode: 'average',
    tier: 4, quantity: 1, source: 'auto', priority: 'cost',
    used44: 0, used33: 0, tries44: 105, tries33: 73,
    tries53: 0, tries62: 0, tries55: 0, tries42: 0, tries51: 0,
    cash: 0, bound: 0, factors: 0, weekCash: 0, weekBound: 0, weekFactors: 0,
    week1: 0, week2: 0, own1: 0, own2: 0, own3: 0, own4: 0, own5: 0, own6: 0,
    price1: 10000, price2: 50000, priceF: 1200, fee: 1000, rate: 9473.4,
    pay: 'boundFirst', factorMode: 'buy',
  };
}

// 页面输入范围与校验元数据（从 Web 的导入校验与表单范围整理而来）。
// [label, min, max, allowDecimal]
const BUDGET_FIELDS = {
  tier: ['成品词条', 2, 6],
  quantity: ['成品件数', 1, 1000],
  used44: ['44 已累计次数', 0, 104],
  used33: ['33 已累计次数', 0, 72],
  tries44: ['44 + 44 计划再合次数', 1, 10000],
  tries33: ['33 + 33 计划再合次数', 1, 10000],
  tries53: ['53 + 53 计划再合次数', 0, 10000],
  tries62: ['62 + 62 计划再合次数', 0, 10000],
  tries55: ['55 + 55 计划再合次数', 0, 10000],
  tries42: ['42 + 42 计划再合次数', 0, 10000],
  tries51: ['51 + 51 计划再合次数', 0, 10000],
  cash: ['普通苏勒余额', 0, 10000000000000],
  bound: ['绑定苏勒余额', 0, 10000000000000],
  factors: ['聚合因子（水滴）', 0, 1000000000],
  weekCash: ['每周普通苏勒', 0, 1000000000],
  weekBound: ['每周绑定苏勒', 0, 1000000000],
  weekFactors: ['每周免费因子', 0, 1000000000],
  week1: ['每周同向一条材料', 0, 1000000000],
  week2: ['每周同向两条材料', 0, 1000000000],
  own1: ['1 词条物质库存', 0, 1000000000],
  own2: ['2 词条物质库存', 0, 1000000000],
  own3: ['3 词条物质库存', 0, 1000000000],
  own4: ['4 词条物质库存', 0, 1000000000],
  own5: ['5 词条物质库存', 0, 1000000000],
  own6: ['6 词条物质库存', 0, 1000000000],
  price1: ['一条单价（苏勒）', 0, 1000000000],
  price2: ['两条单价（苏勒）', 0, 1000000000],
  priceF: ['每个因子（苏勒）', 0, 1000000000],
  fee: ['每因子手续费（苏勒）', 0, 1000000000],
  rate: ['每元可换苏勒', 0, 1000000000, true],
};

const BUDGET_CHOICES = {
  goal: ['fool', 'rare', 'craft'],
  method: ['cap', 'average', 'custom'],
  base: ['one', 'ready', 'all'],
  stockMode: ['average', 'cap'],
  source: ['auto', 'one', 'two'],
  priority: ['cost', 'weeks'],
  pay: ['boundFirst', 'only', 'cash'],
  factorMode: ['buy', 'free'],
};
const CHOICE_LABELS = {
  goal: '培养目标',
  method: '目标次数',
  base: '前置条件',
  stockMode: '制料方式',
  source: '从哪档买入',
  priority: '选择依据',
  pay: '手续费支付',
  factorMode: '因子来源',
};

/** 校验页面输入；通过返回空字符串，否则返回中文提示。 */
function validateBudget(d) {
  const keys = Object.keys(BUDGET_FIELDS);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const meta = BUDGET_FIELDS[key];
    const n = d[key];
    if (!Number.isFinite(n) || n < meta[1] || n > meta[2] || (!meta[3] && !Number.isInteger(n))) {
      return meta[0] + '请填 ' + meta[1] + ' 至 ' + meta[2] + ' 之间的' + (meta[3] ? '数字' : '整数') + '。';
    }
  }
  const choiceKeys = Object.keys(BUDGET_CHOICES);
  for (let i = 0; i < choiceKeys.length; i++) {
    const key = choiceKeys[i];
    if (BUDGET_CHOICES[key].indexOf(d[key]) < 0) return '请选择有效的' + CHOICE_LABELS[key] + '。';
  }
  if (!families[d.goal] || families[d.goal].indexOf(d.recipe) < 0) {
    return '请选择当前培养目标对应的配方。';
  }
  return '';
}

function remaining(d, code) {
  const r = recipes[code];
  if (!r || !r.cap || d.method === 'custom') return d['tries' + code];
  if (d.method === 'average') return 100 / r.percent;
  return Math.max(0, r.cap - d['used' + code]);
}
const max0 = function (x) { return Math.max(0, x); };
const roundUp = function (n) { return Math.ceil(n - 1e-8) || 0; };

// Work down from the target tier. A failed operation retains one input.
// Quantities are fractional expectations until the final shopping list.
function make(d, top, count, source, stock) {
  let needed = count;
  let factors = 0;
  const steps = [];
  for (let tier = top; tier >= 1 && needed > 0; tier--) {
    const used = Math.min(needed, stock[tier]);
    stock[tier] -= used;
    const missing = needed - used;
    let buy = 0;
    let attempts = 0;
    let lower = 0;
    let cost = 0;
    if (tier === 1 || (tier === 2 && source === 'two')) {
      buy = missing;
    } else {
      const rule = upgrades[tier - 1];
      const n = d.stockMode === 'cap' ? rule.cap : 100 / rule.percent;
      attempts = (missing - buy) * n;
      lower = missing - buy + attempts;
      cost = attempts * rule.factors;
      factors += cost;
    }
    steps.push({
      tier: tier, needed: needed, used: used, buy: buy, attempts: attempts, cost: cost,
    });
    needed = lower;
  }
  return { steps: steps, factors: factors };
}

function budget(d, code, source, week) {
  week = week || 0;
  const stock = Array.from({ length: 7 }, function (_, i) {
    return (d['own' + i] || 0) + week * (d['week' + i] || 0);
  });
  const crafting = code === 'craft';
  const tries = crafting ? 0 : remaining(d, code);
  const main = crafting ? d.tier : Number(code[0]);
  const feed = crafting ? 0 : Number(code[1]);
  const all = !crafting && d.base === 'all' && main >= 4;
  const count = crafting ? d.quantity : all ? 2 : d.base === 'ready' ? 0 : 1;
  const core = make(d, main, count, source, stock);
  const supplement = make(d, feed, tries, source, stock);
  // Opposite side prerequisites cannot consume this side's inventory.
  const opposite = make(d, main, all ? 2 : 0, source, Array(7).fill(0));
  const groups = [
    Object.assign({ label: crafting ? '成品' : '循环底材' }, core),
    Object.assign({ label: '同向补料' }, supplement),
    Object.assign({ label: '另一方向前置' }, opposite),
  ].filter(function (g) { return g.steps.length; });
  // Pool fractional shopping quantities on the same side before rounding up.
  const buys = function (tier) {
    return roundUp([core, supplement].reduce(function (a, g) {
      return a + g.steps.reduce(function (b, s) {
        return b + (s.tier === tier ? s.buy : 0);
      }, 0);
    }, 0)) + roundUp((opposite.steps.find(function (s) { return s.tier === tier; }) || {}).buy || 0);
  };
  const single = buys(1);
  const double = buys(2);
  const direct = ((recipes[code] && recipes[code].factors) || 0) * tries;
  const factors = roundUp(core.factors + supplement.factors + opposite.factors + direct);
  const held = d.factors + week * d.weekFactors;
  const needF = max0(factors - held);
  const operations = factors * d.fee;
  const bound = d.bound + week * d.weekBound;
  const useBound = d.pay === 'cash' ? 0 : Math.min(bound, operations);
  const needBound = operations - useBound;
  const material = single * d.price1 + double * d.price2;
  const extraF = d.factorMode === 'buy' ? needF * d.priceF : 0;
  const extraFee = d.pay === 'only' ? 0 : needBound;
  const total = material + extraF + extraFee;
  const cash = d.cash + week * d.weekCash;
  const gap = max0(total - cash);
  const blocks = [];
  if (single && !d.price1) blocks.push('一条材料');
  if (double && !d.price2) blocks.push('两条材料');
  if (needF && (d.factorMode === 'free' || !d.priceF)) blocks.push('聚合因子');
  if (needBound && d.pay === 'only') blocks.push('绑定苏勒');
  if (gap) blocks.push('普通苏勒');
  return {
    code: code, source: source, main: main, feed: feed, count: count, all: all, tries: tries,
    direct: direct, groups: groups, single: single, double: double, factors: factors,
    held: held, needF: needF, operations: operations, useBound: useBound, needBound: needBound,
    material: material, extraF: extraF, extraFee: extraFee, total: total, cash: cash, gap: gap,
    blocks: blocks,
    // Market-equivalent shortfall includes resources that the chosen policy won't let us buy.
    equivalent: gap + (d.factorMode === 'free' ? needF * d.priceF : 0) + (d.pay === 'only' ? needBound : 0),
  };
}

const MAX_WEEKS = 5200;
function forecast(d, code, source) {
  const at = function (w) { return budget(d, code, source, w); };
  const now = at(0);
  if (!now.blocks.length) {
    return Object.assign({}, now, { weeks: 0, then: now, bottleneck: [] });
  }
  // For a fixed purchase tier, inventory can only lower each shortfall.
  let lo = 0;
  let hi = MAX_WEEKS;
  const last = at(hi);
  if (last.blocks.length) {
    return Object.assign({}, now, { weeks: null, bottleneck: last.blocks });
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (at(mid).blocks.length) lo = mid;
    else hi = mid;
  }
  return Object.assign({}, now, { weeks: hi, then: at(hi), bottleneck: at(lo).blocks });
}

function compareBudgets(d) {
  const list = [];
  const codes = families[d.goal] || [];
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    if (code !== 'craft' && !remaining(d, code)) continue;
    const sources = d.source === 'auto' ? ['one', 'two'] : [d.source];
    for (let j = 0; j < sources.length; j++) {
      const source = sources[j];
      if (source === 'two' && code === '51' && d.base === 'ready' && d.source === 'auto') continue;
      list.push(forecast(d, code, source));
    }
  }
  const time = function (x) { return x.weeks == null ? Infinity : x.weeks; };
  const cost = function (x) {
    return ((x.single && !d.price1) || (x.double && !d.price2) || (x.needF && !d.priceF))
      ? Infinity : x.equivalent;
  };
  const byCost = function (a, b) {
    return cost(a) - cost(b) || a.total - b.total || a.factors - b.factors;
  };
  const byWeek = function (a, b) { return time(a) - time(b) || byCost(a, b); };
  list.sort(d.priority === 'weeks' ? byWeek : byCost);
  const selected = list.find(function (x) { return x.code === d.recipe; });
  return { list: list, selected: selected, best: list[0] };
}

module.exports = {
  upgrades: upgrades,
  recipes: recipes,
  families: families,
  BUDGET_FIELDS: BUDGET_FIELDS,
  BUDGET_CHOICES: BUDGET_CHOICES,
  budgetDefaults: budgetDefaults,
  validateBudget: validateBudget,
  remaining: remaining,
  budget: budget,
  forecast: forecast,
  compareBudgets: compareBudgets,
};
