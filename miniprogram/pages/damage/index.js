const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');
const damageRules = require('../../utils/damage-rules.js');
const damageView = require('../../utils/damage-view.js');

// 与网页端分开存储：网页 key 为 pigent-damage-calculator-v1。
const STORAGE_KEY = 'pigent_damage_calculator_v1';

Page({
  data: {
    theme: '',
    loading: true,
    navTabs: [],
    meta: damageView.buildMeta(),
    coreFields: [],
    panelFields: [],
    enemyFields: [],
    attackRows: [],
    specialRows: [],
    attackTotal: '—',
    specialTotal: '—',
    resultCards: damageView.emptyResultCards(),
    priorityRows: [],
    paramRows: [],
    paramsOpen: false,
    rating: '—',
    ratingRules: damageView.buildRatingRules(),
    notice: '',
    noticeType: '',
  },

  onLoad() {
    this.syncTheme();
    this.init();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  init() {
    // 后端没有单独的 damage 页面权限，沿用 dragon（小工具）入口权限。
    api.requirePage('dragon').then((session) => {
      if (!session) {
        this.setData({ loading: false });
        return;
      }
      this.session = session;
      const pages = Array.isArray(session.pages) ? session.pages : [];
      const tabs = Array.isArray(session.tabs) && session.tabs.length
        ? session.tabs
        : ['home', 'team', 'dragon', 'profile'].filter((id) => pages.indexOf(id) >= 0);
      this.setData({ navTabs: tabs });
      this.loadCalculator();
    }).catch((error) => {
      this.setData({
        loading: false,
        notice: (error && error.message) || '伤害计算器加载失败，请稍后重试',
        noticeType: 'danger',
      });
    });
  },

  readSavedValues() {
    const values = damageView.defaultValues();
    try {
      let saved = wx.getStorageSync(STORAGE_KEY);
      if (typeof saved === 'string' && saved) {
        try {
          saved = JSON.parse(saved);
        } catch (error) {
          saved = null;
        }
      }
      if (saved && typeof saved === 'object') {
        damageRules.DAMAGE_INPUTS.forEach((key) => {
          if (Number.isFinite(saved[key])) values[key] = saved[key];
        });
      }
    } catch (error) {
      // 本地存储不可用时仍按默认值计算。
    }
    return values;
  },

  loadCalculator() {
    this.values = this.readSavedValues();
    const fields = damageView.buildFields(this.values);
    this.setData(Object.assign({ loading: false }, fields), () => {
      this.renderCalculation();
    });
  },

  persist() {
    if (!this.values) return;
    const payload = {};
    damageRules.DAMAGE_INPUTS.forEach((key) => {
      if (Number.isFinite(this.values[key])) payload[key] = this.values[key];
    });
    try {
      wx.setStorageSync(STORAGE_KEY, payload);
    } catch (error) {
      // 计算本身不依赖存储。
    }
  },

  onFieldInput(event) {
    if (!this.values) return;
    const dataset = event.currentTarget.dataset || {};
    const group = dataset.group;
    const key = dataset.key;
    const index = Number(dataset.index);
    if (!group || !key || !Number.isFinite(index)) return;
    const raw = event.detail && event.detail.value !== undefined ? event.detail.value : '';
    // 与网页一致：留空按 0 计算，其余交给 calculateDamage 校验并提示。
    this.values[key] = raw === '' ? 0 : Number(raw);
    const patch = {};
    patch[group + '[' + index + '].value'] = raw;
    this.setData(patch);
    this.persist();
    this.renderCalculation();
  },

  onToggle(event) {
    if (!this.values) return;
    const dataset = event.currentTarget.dataset || {};
    const group = dataset.group;
    const key = dataset.key;
    const index = Number(dataset.index);
    if (!group || !key || !Number.isFinite(index)) return;
    const value = Number(dataset.value) === 1 ? 1 : 0;
    this.values[key] = value;
    const patch = {};
    patch[group + '[' + index + '].value'] = value;
    this.setData(patch);
    this.persist();
    this.renderCalculation();
  },

  renderCalculation() {
    const patch = {};
    let result;
    try {
      result = damageRules.calculateDamage(this.values);
    } catch (error) {
      patch.resultCards = damageView.emptyResultCards();
      ['attackRows', 'specialRows'].forEach((group) => {
        (this.data[group] || []).forEach((row, index) => {
          patch[group + '[' + index + '].benefit'] = '—';
        });
      });
      patch.enemyFields = (this.data.enemyFields || []).map((field) => Object.assign({}, field, { value: '—' }));
      patch.attackTotal = '—';
      patch.specialTotal = '—';
      patch.priorityRows = [];
      patch.paramRows = [];
      patch.rating = '—';
      patch.notice = (error && error.message) || '计算失败，请检查输入';
      patch.noticeType = 'danger';
      this.setData(patch);
      return;
    }

    patch.resultCards = damageView.buildResultCards(result);
    ['attackRows', 'specialRows'].forEach((group) => {
      (this.data[group] || []).forEach((row, index) => {
        patch[group + '[' + index + '].benefit'] = damageView.formatPercent(result[row.resultKey]);
      });
    });
    patch.enemyFields = (this.data.enemyFields || []).map((field) => Object.assign({}, field, {
      value: damageView.formatNumber(result[field.key]),
    }));
    patch.attackTotal = damageView.formatPercent(result.L26);
    patch.specialTotal = damageView.formatPercent(result.P26);
    patch.priorityRows = damageView.buildPriorityRows(result);
    patch.paramRows = damageView.buildParamRows(result);
    patch.rating = damageView.formatCell(result.O43, 'text');

    let hasInvalid = false;
    Object.keys(result).forEach((key) => {
      if (typeof result[key] === 'number' && !isFinite(result[key])) hasInvalid = true;
    });
    patch.notice = hasInvalid ? '当前输入导致部分公式分母为零，对应结果显示为 —。' : '';
    patch.noticeType = hasInvalid ? 'warn' : '';
    this.setData(patch);
  },

  onReset() {
    this.values = damageView.defaultValues();
    const fields = damageView.buildFields(this.values);
    try {
      wx.removeStorageSync(STORAGE_KEY);
    } catch (error) {
      // 忽略存储清理失败，页面仍恢复默认。
    }
    this.setData(Object.assign({ notice: '', noticeType: '', paramsOpen: false }, fields), () => {
      this.renderCalculation();
    });
  },

  toggleParams() {
    this.setData({ paramsOpen: !this.data.paramsOpen });
  },
});
