const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');
const puppetUtil = require('../../utils/growth-puppet.js');
const rules = require('../../utils/growth-rules.js');

const fmt = function (n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const rounded = Math.round(Number(n) * 100) / 100;
  const parts = String(rounded).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
};

/* ------------------------------ 通用文案 ------------------------------ */

const PLAN_SELECT_OPTIONS = {
  goal: [['fool', '愚者'], ['rare', '任意稀有'], ['craft', '普通升条']],
  method: [['cap', '按保底剩余次数'], ['average', '按长期平均次数'], ['custom', '自己填次数']],
  base: [['one', '需做 1 件循环底材'], ['ready', '已经有循环底材'], ['all', '从零做攻防前置']],
  stockMode: [['average', '制料按长期平均'], ['cap', '制料每档都到保底']],
  source: [['auto', '一条和两条都比较'], ['one', '买一条起步'], ['two', '买两条起步']],
  priority: [['cost', '优先省苏勒'], ['weeks', '优先少等几周']],
  pay: [['boundFirst', '先绑苏，缺口用普通'], ['only', '只用绑定苏勒'], ['cash', '只用普通苏勒']],
  factorMode: [['buy', '不足时用普通苏勒补'], ['free', '只攒免费因子']],
  tier: [[2, '2 词条'], [3, '3 词条'], [4, '4 词条'], [5, '5 词条'], [6, '6 词条']],
};

const PLAN_SELECT_LABELS = {
  goal: '培养目标',
  recipe: '当前配方',
  method: '目标次数',
  base: '前置条件',
  stockMode: '制料方式',
  source: '从哪档买入',
  priority: '选择依据',
  pay: '手续费支付',
  factorMode: '因子来源',
  tier: '成品词条',
};

function route(code) {
  return code === 'craft' ? '普通升条' : String(code).split('').join(' + ');
}
function sourceName(x) {
  return x.source === 'one' ? '一条' : '两条';
}
function routeTitle(data, x) {
  return x.code === 'craft' ? data.tier + ' 词条 × ' + data.quantity : route(x.code);
}
function waitText(x) {
  if (x.weeks === null) return '待补资源';
  if (x.weeks === 0) return '已备齐';
  return fmt(x.weeks) + ' 周';
}
function showCash(data, x) {
  if ((x.single && !data.price1) || (x.double && !data.price2) || (x.needF && !data.priceF)) {
    return '缺单价';
  }
  return fmt(x.equivalent);
}
function finishDate(weeks) {
  const end = new Date();
  end.setDate(end.getDate() + 7 * weeks);
  return [end.getFullYear(), end.getMonth() + 1, end.getDate()].join('/');
}

/* ------------------------------ 秘偶培养 ------------------------------ */

const PUPPET_KEYS = Object.keys(puppetUtil.PUPPET_FIELDS);
const PUPPET_SECTION_SPEC = [
  {
    key: 'grow',
    title: '秘偶培养',
    note: '持有碎片填培养界面斜线左侧的数字。每周可攒填 0 时不估算周数。',
    fields: ['puppetLevel', 'puppetGoal', 'puppetOwned', 'puppetWeekly'],
  },
  {
    key: 'trade',
    title: '交易所预算',
    note: '单价填 0 表示未知；在售数量填 0 表示不限；余额和汇率与资源计划共用，汇率填 0 不折算人民币。',
    fields: ['puppetPrice', 'puppetSupply', 'cash', 'rate'],
  },
  {
    key: 'bands',
    title: '分段消耗',
    note: '仅 4 → 5 与 40 → 50 有玩家实测记录（15 片、40 片），其余为模板估算，可按游戏内消耗修改。',
    fields: puppetUtil.PUPPET_BANDS.map(function (band) { return band.key; }),
  },
];

function buildPuppetSections(raw) {
  return PUPPET_SECTION_SPEC.map(function (section) {
    return {
      key: section.key,
      title: section.title,
      note: section.note,
      fields: section.fields.map(function (key) {
        const meta = puppetUtil.PUPPET_FIELDS[key];
        return {
          key: key,
          label: meta[0],
          value: raw[key],
          type: meta[3] === 'any' ? 'digit' : 'number',
        };
      }),
    };
  });
}

function puppetBase() {
  return Object.assign({ cash: 0, rate: 0 }, puppetUtil.puppetDefaults());
}

/* ------------------------------ 物质合成 ------------------------------ */

function buildUpgradeRows() {
  const rows = [];
  for (let i = 1; i < rules.upgrades.length; i++) {
    const u = rules.upgrades[i];
    rows.push({
      key: String(i),
      title: i + ' + ' + i + ' → ' + (i + 1),
      percent: u.percent + '%',
      cap: u.cap + ' 次',
      factors: String(u.factors),
    });
  }
  return rows;
}

Page({
  data: {
    theme: '',
    navTabs: [],
    tab: 'puppet',

    puppetSections: [],
    puppetMetrics: [],
    puppetRows: [],
    puppetError: '',
    puppetNote: '',
    puppetWarn: '',

    planSections: [],
    planMetrics: [],
    planRoutes: [],
    planPaid: [],
    planLedger: [],
    planSteps: [],
    planUpgrades: [],
    planError: '',
    planWarn: '',
    planMissing: '',
    planNote: '',
    planBestLabel: '',
    planBestValue: '',
    planTag: '',
  },

  onLoad() {
    this.resetPuppet();
    this.resetPlan();
    this.setData({ planUpgrades: buildUpgradeRows() });
    this.loadSession();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  loadSession() {
    api.requirePage('dragon').then((session) => {
      if (!session) return;
      this.session = session;
      const pages = Array.isArray(session.pages) ? session.pages : [];
      const tabs = Array.isArray(session.tabs) && session.tabs.length
        ? session.tabs
        : ['home', 'team', 'dragon', 'profile'].filter(function (id) {
          return pages.indexOf(id) >= 0;
        });
      this.setData({ navTabs: tabs });
    }).catch(function () {
      // requirePage 已处理登录/权限跳转，这里只保留底栏为空的状态。
    });
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab !== 'puppet' && tab !== 'plan') return;
    if (tab === this.data.tab) return;
    this.setData({ tab: tab });
  },

  onReset() {
    if (this.data.tab === 'puppet') this.resetPuppet();
    else this.resetPlan();
    if (typeof wx !== 'undefined' && wx.showToast) {
      wx.showToast({ title: '已恢复默认', icon: 'none' });
    }
  },

  /* ---------------------------- 秘偶逻辑 ---------------------------- */

  resetPuppet() {
    const base = puppetBase();
    this.puppetRaw = {};
    PUPPET_KEYS.forEach((key) => {
      this.puppetRaw[key] = String(base[key] == null ? 0 : base[key]);
    });
    this.setData({ puppetSections: buildPuppetSections(this.puppetRaw) });
    this.recalcPuppet();
  },

  onPuppetInput(e) {
    const key = e.currentTarget.dataset.key;
    if (!Object.prototype.hasOwnProperty.call(this.puppetRaw, key)) return;
    this.puppetRaw[key] = e.detail.value;
    this.recalcPuppet();
  },

  recalcPuppet() {
    const data = {};
    PUPPET_KEYS.forEach((key) => {
      const text = String(this.puppetRaw[key] == null ? '' : this.puppetRaw[key]).trim();
      data[key] = text === '' ? NaN : Number(text);
    });
    const r = puppetUtil.calculatePuppet(data);
    if (r.error) {
      this.setData({
        puppetError: r.error,
        puppetMetrics: [],
        puppetRows: [],
        puppetNote: '',
        puppetWarn: '',
      });
      return;
    }

    const metrics = [
      { key: 'missing', label: '需补碎片', value: fmt(r.missing) + ' 片', strong: true },
      { key: 'cost', label: '补齐估价（苏勒）', value: r.cost == null ? '待填单价' : fmt(r.cost) },
      { key: 'gap', label: '苏勒缺口', value: r.gap == null ? '—' : fmt(r.gap) },
      { key: 'yuan', label: '缺口折合（元）', value: r.yuan == null ? '—' : '约 ' + fmt(r.yuan) },
      {
        key: 'weeks',
        label: '不购买需攒',
        value: !r.missing ? '已足够' : (r.weeks == null ? '待填每周可攒' : fmt(r.weeks) + ' 周'),
      },
      { key: 'reachable', label: '现在可升至', value: r.reachable + ' 级' },
      { key: 'total', label: '共需碎片', value: fmt(r.total) + ' 片' },
      { key: 'buyNow', label: '按余额与在售可补', value: fmt(r.buyNow) + ' 片' },
    ];

    const rows = puppetUtil.PUPPET_BANDS.map(function (band, i) {
      const row = r.rows[i];
      return {
        key: band.key,
        from: band.from,
        to: band.to,
        piecesText: fmt(data[band.key]),
        levelsText: fmt(row.levels),
        requiredText: fmt(row.required),
        purchaseText: fmt(row.purchase),
      };
    });

    const parts = [];
    parts.push('共需 ' + fmt(r.total) + ' 片，需补 ' + fmt(r.missing) + ' 片。');
    if (r.buyNow) parts.push('按余额和在售量当前可补 ' + fmt(r.buyNow) + ' 片。');
    parts.push('现有碎片可升至 ' + r.reachable + ' 级。');
    if (r.weeks) parts.push('不购买约需再攒 ' + fmt(r.weeks) + ' 周。');
    if (r.cost == null && r.missing) parts.push('填写每片单价后可估算补齐成本。');
    else parts.push('补齐估价假设后续也能按该单价购入。');

    const warn = r.unavailable
      ? '在售量不足，全部买下仍缺 ' + fmt(r.unavailable) + ' 片。'
      : '';

    this.setData({
      puppetError: '',
      puppetMetrics: metrics,
      puppetRows: rows,
      puppetNote: parts.join(''),
      puppetWarn: warn,
    });
  },

  /* ---------------------------- 合成逻辑 ---------------------------- */

  resetPlan() {
    const defaults = rules.budgetDefaults();
    this.planRaw = {};
    Object.keys(rules.BUDGET_FIELDS).forEach((key) => {
      this.planRaw[key] = String(defaults[key]);
    });
    this.planChoices = {
      goal: defaults.goal,
      recipe: defaults.recipe,
      method: defaults.method,
      base: defaults.base,
      stockMode: defaults.stockMode,
      source: defaults.source,
      priority: defaults.priority,
      pay: defaults.pay,
      factorMode: defaults.factorMode,
      tier: defaults.tier,
    };
    this.rebuildPlan();
  },

  buildPlanSections() {
    const raw = this.planRaw;
    const sel = this.planChoices;
    const goal = sel.goal;
    const craft = goal === 'craft';
    const family = rules.families[goal] || [];
    const canonical = family[0];
    const selectOptions = {};
    const self = this;

    const numberField = function (key, label) {
      const meta = rules.BUDGET_FIELDS[key];
      return {
        key: key,
        label: label || meta[0],
        value: raw[key],
        type: meta[3] ? 'digit' : 'number',
      };
    };
    const selectField = function (key, label, options) {
      if (!options) options = PLAN_SELECT_OPTIONS[key];
      const values = options.map(function (item) { return item[0]; });
      const labels = options.map(function (item) { return item[1]; });
      let index = 0;
      for (let i = 0; i < values.length; i++) {
        if (String(values[i]) === String(sel[key])) { index = i; break; }
      }
      selectOptions[key] = { values: values };
      return {
        key: key,
        label: label || PLAN_SELECT_LABELS[key],
        options: labels,
        index: index,
        valueLabel: labels[index],
      };
    };

    const sections = [];

    // 合成目标
    const goalSelects = [selectField('goal')];
    const goalFields = [];
    let goalNote = '';
    if (craft) {
      goalSelects.push(selectField('tier'));
      goalFields.push(numberField('quantity'));
      goalSelects.push(selectField('stockMode'));
      goalNote = '先抵扣同向库存，再逐档算出还要升几件。每次失败保留一件原材料。';
    } else {
      const recipeOptions = family.map(function (code) {
        return [code, route(code) + (code === canonical ? ' · 公示' : ' · 试算')];
      });
      goalSelects.push(selectField('recipe', '当前配方', recipeOptions));
      goalSelects.push(selectField('base'));
      goalSelects.push(selectField('stockMode'));
      if (sel.recipe === canonical) {
        goalSelects.push(selectField('method'));
        if (sel.method === 'cap') goalFields.push(numberField('used' + canonical));
        if (sel.method === 'custom') goalFields.push(numberField('tries' + canonical));
      }
      goalNote = (sel.base === 'all' && sel.recipe !== '33'
        ? '按攻防各两件前置计算，另一侧单独购料。'
        : '假定已满足攻防门槛，已有循环底材请勿重复填入库存。');
      if (sel.recipe === canonical) {
        goalNote += sel.method === 'average'
          ? '长期平均包含保底，无法推断个人剩余次数。'
          : sel.method === 'cap'
            ? '公示的保底只针对目标异变，不保证条数或指定属性。'
            : '';
      } else {
        goalNote += '该配方使用下方自填次数。';
      }
    }
    sections.push({
      key: 'goal', title: '合成目标', selects: goalSelects, fields: goalFields, note: goalNote,
    });

    // 材料与单价
    sections.push({
      key: 'materials',
      title: '材料与单价',
      selects: [selectField('source'), selectField('priority')],
      fields: ['price1', 'price2', 'priceF', 'fee'].map(function (key) { return numberField(key); }),
      note: '初始为参考价，可按交易行修改。材料或因子单价填 0 表示不买；两条起步时保留一条库存，5 + 1 的补料仍需一条。',
    });

    // 现有资源
    sections.push({
      key: 'resources',
      title: '现有资源与支付方式',
      selects: [selectField('pay'), selectField('factorMode')],
      fields: ['cash', 'bound', 'factors', 'rate'].map(function (key) { return numberField(key); }),
      note: '水滴按等量因子输入。汇率仅用于折算缺口，填 0 关闭。',
    });

    // 每周可攒
    sections.push({
      key: 'weekly',
      title: '每周可攒',
      selects: [],
      fields: ['weekCash', 'weekBound', 'weekFactors', 'week1', 'week2'].map(function (key) {
        return numberField(key);
      }),
      note: '按每 7 天到账一次，逐周抵扣库存并重新计算制料费。各培养目标分别试算，不共扣余额。',
    });

    // 库存
    sections.push({
      key: 'inventory',
      title: '同一方向的可用库存',
      selects: [],
      fields: ['own1', 'own2', 'own3', 'own4', 'own5', 'own6'].map(function (key) {
        return numberField(key, key.slice(3) + ' 词条物质库存');
      }),
      note: '只填这次能消耗的材料。攻防分开核算，已保留的装备不填。',
    });

    // 其他配方试算
    if (!craft) {
      const others = family.slice(1);
      sections.push({
        key: 'alternate',
        title: '其他配方试算',
        selects: [],
        fields: others.map(function (code) {
          return numberField('tries' + code, route(code) + ' · 计划再合次数');
        }),
        note: '其他配方的愚者或稀有保底折算未明确，填 0 跳过。请填计划尝试次数，按各自预算比较。'
          + (goal === 'fool' ? '5 + 5 的 8 次对应升六条。' : ''),
      });
    }

    self.planSelectOptions = selectOptions;
    return sections;
  },

  rebuildPlan() {
    this.setData({ planSections: this.buildPlanSections() });
    this.recalcPlan();
  },

  buildPlanData() {
    const data = Object.assign({}, rules.budgetDefaults(), this.planChoices);
    Object.keys(rules.BUDGET_FIELDS).forEach((key) => {
      if (key === 'tier') return;
      const text = String(this.planRaw[key] == null ? '' : this.planRaw[key]).trim();
      data[key] = text === '' ? NaN : Number(text);
    });
    return data;
  },

  onPlanInput(e) {
    const key = e.currentTarget.dataset.key;
    if (!Object.prototype.hasOwnProperty.call(this.planRaw, key)) return;
    this.planRaw[key] = e.detail.value;
    this.recalcPlan();
  },

  onPlanSelect(e) {
    const key = e.currentTarget.dataset.key;
    const info = this.planSelectOptions && this.planSelectOptions[key];
    if (!info) return;
    const index = Number(e.detail.value);
    if (!Number.isFinite(index) || index < 0 || index >= info.values.length) return;
    this.planChoices[key] = info.values[index];
    if (key === 'goal') {
      const family = rules.families[this.planChoices.goal] || ['44'];
      this.planChoices.recipe = family[0];
    }
    this.rebuildPlan();
  },

  selectRoute(e) {
    const code = e.currentTarget.dataset.code;
    const source = e.currentTarget.dataset.source;
    if (!code || !source) return;
    this.planChoices.recipe = code;
    this.planChoices.source = source;
    this.rebuildPlan();
  },

  recalcPlan() {
    const data = this.buildPlanData();
    const error = rules.validateBudget(data);
    if (error) {
      this.setData({
        planError: error,
        planMetrics: [],
        planRoutes: [],
        planPaid: [],
        planLedger: [],
        planSteps: [],
        planWarn: '',
        planMissing: '',
        planNote: '',
        planBestLabel: '',
        planBestValue: '',
        planTag: '',
      });
      return;
    }

    const comparison = rules.compareBudgets(data);
    const list = comparison.list || [];
    const selected = comparison.selected;
    const idle = !(data.week1 || data.week2 || data.weekCash || data.weekBound || data.weekFactors);

    const routes = list.map(function (x) {
      return {
        key: x.code + ':' + x.source,
        code: x.code,
        source: x.source,
        title: routeTitle(data, x) + ' · ' + sourceName(x),
        triesText: x.code === 'craft' ? '—' : fmt(x.tries),
        factorsText: fmt(x.factors),
        operationsText: fmt(x.operations),
        cashText: showCash(data, x),
        weeksText: waitText(x),
        active: !!selected && x.code === selected.code && x.source === selected.source,
      };
    });

    let bestLabel = '';
    let bestValue = '';
    if (list.length) {
      const best = comparison.best;
      const bestCash = showCash(data, best);
      const helpful = data.priority === 'weeks' ? best.weeks !== null : bestCash !== '缺单价';
      if (helpful) {
        bestLabel = (data.priority === 'weeks' ? '备齐最快' : '折算缺口最低')
          + ' · ' + routeTitle(data, best) + ' · ' + sourceName(best) + '起步';
        bestValue = data.priority === 'weeks' ? waitText(best) : fmt(best.equivalent) + ' 苏勒';
      }
    }

    const planTag = data.priority === 'weeks' ? '按周数排序' : '按成本排序';

    if (!list.length) {
      this.setData({
        planError: '',
        planMetrics: [],
        planRoutes: [],
        planPaid: [],
        planLedger: [],
        planSteps: [],
        planWarn: '',
        planMissing: '当前没有可试算的路线：请填写至少一个配方的计划次数。',
        planNote: '',
        planBestLabel: '',
        planBestValue: '',
        planTag: planTag,
      });
      return;
    }

    if (!selected) {
      this.setData({
        planError: '',
        planMetrics: [],
        planRoutes: routes,
        planPaid: [],
        planLedger: [],
        planSteps: [],
        planWarn: '',
        planMissing: '请填写这条路线还要尝试的次数。未填的路线不会参与推荐。',
        planNote: '',
        planBestLabel: bestLabel,
        planBestValue: bestValue,
        planTag: planTag,
      });
      return;
    }

    const x = selected;
    const metrics = [
      {
        key: 'total',
        label: routeTitle(data, x) + ' · 需普通苏勒',
        value: fmt(x.total),
        strong: true,
      },
      { key: 'factors', label: '需聚合因子', value: fmt(x.factors) },
      { key: 'gap', label: '普通苏勒缺口', value: fmt(x.gap) },
      {
        key: 'weeks',
        label: '预计备齐',
        value: x.weeks === null ? (idle ? '待填周收入' : '待补资源') : waitText(x),
      },
    ];

    const paid = [
      {
        key: 'one',
        label: '一条材料 × ' + fmt(x.single),
        value: fmt(x.material - x.double * data.price2) + ' 苏勒',
      },
      {
        key: 'two',
        label: '两条材料 × ' + fmt(x.double),
        value: fmt(x.double * data.price2) + ' 苏勒',
      },
      {
        key: 'factor',
        label: '补因子 × ' + fmt(x.needF),
        value: fmt(x.extraF) + ' 苏勒',
      },
      { key: 'fee', label: '普通苏勒付手续费', value: fmt(x.extraFee) + ' 苏勒' },
      { key: 'total', label: '总计', value: fmt(x.total) + ' 苏勒', total: true },
    ];

    const ledger = [
      { key: 'operations', label: '总手续费', value: fmt(x.operations) },
      { key: 'useBound', label: '用绑定苏勒', value: fmt(x.useBound) },
      { key: 'held', label: '抵扣已有因子', value: fmt(Math.min(x.held, x.factors)) },
      { key: 'needF', label: '需补因子', value: fmt(x.needF) },
      { key: 'cash', label: '用普通苏勒余额', value: fmt(Math.min(x.cash, x.total)) },
    ];

    const steps = [];
    x.groups.forEach(function (group) {
      group.steps.forEach(function (step) {
        steps.push({
          key: group.label + '-' + step.tier,
          title: group.label + ' · ' + step.tier + ' 条',
          line1: '需要 ' + fmt(step.needed) + ' · 用库存 ' + fmt(step.used) + ' · 采购 ' + fmt(step.buy),
          line2: '制料 ' + fmt(step.attempts) + ' 次 · 因子 ' + fmt(step.cost),
        });
      });
    });
    if (x.tries) {
      steps.push({
        key: 'target',
        title: route(x.code) + ' · 目标聚合',
        line1: '目标次数 ' + fmt(x.tries),
        line2: '直接因子 ' + fmt(x.direct),
      });
    }

    const extraBlocks = x.blocks.filter(function (item) { return item !== '普通苏勒'; });
    const warn = extraBlocks.length
      ? '当前还缺 ' + extraBlocks.join('、') + '，这部分未计入普通苏勒支出。'
      : '';

    const noteParts = [];
    if (x.code !== 'craft') noteParts.push('目标聚合 ' + fmt(x.tries) + ' 次');
    noteParts.push(sourceName(x) + '起步');
    if (data.rate) noteParts.push('普通苏勒缺口约合 ¥' + fmt(x.gap / data.rate));
    if (x.weeks === null) {
      noteParts.push(idle
        ? '填写每周收入，即可预测备齐日期。'
        : '按当前周收入暂时无法备齐，请检查 ' + x.bottleneck.join('、') + ' 的来源。');
    } else if (x.weeks) {
      noteParts.push('按周结算，预计 ' + finishDate(x.weeks) + ' 备齐，最后缺的是 '
        + x.bottleneck.join('、') + '。');
    } else {
      noteParts.push('现有资源可以覆盖本次预算。');
    }

    this.setData({
      planError: '',
      planMetrics: metrics,
      planRoutes: routes,
      planPaid: paid,
      planLedger: ledger,
      planSteps: steps,
      planWarn: warn,
      planMissing: '',
      planNote: noteParts.join(' · '),
      planBestLabel: bestLabel,
      planBestValue: bestValue,
      planTag: planTag,
    });
  },
});
