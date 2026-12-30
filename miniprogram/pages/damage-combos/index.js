const themeUtil = require('../../utils/theme.js');
const combosView = require('../../utils/damage-combos-view.js');

Page({
  data: {
    theme: '',
    q: '',
    records: [],
    resultCount: 0,
    totalCount: 0,
    hasFilters: false,
    expandedId: '',
    classOptions: [],
    modeOptions: [],
    tabOptions: [],
    recommendOptions: [],
  },

  onLoad() {
    this.filters = combosView.emptyFilters();
    this.expandedId = '';
    this.syncTheme();
    this.applyFilters();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  applyFilters() {
    const view = combosView.buildView(this.filters, this.expandedId);
    this.filters = view.filters;
    this.expandedId = view.expandedId;
    this.setData({
      q: view.filters.q,
      records: view.records,
      resultCount: view.resultCount,
      totalCount: view.totalCount,
      hasFilters: view.hasFilters,
      expandedId: view.expandedId,
      classOptions: view.classOptions,
      modeOptions: view.modeOptions,
      tabOptions: view.tabOptions,
      recommendOptions: view.recommendOptions,
    });
  },

  onSearchInput(event) {
    const q = event && event.detail ? event.detail.value : '';
    this.filters = combosView.setFilter(this.filters, 'q', q);
    this.applyFilters();
  },

  onClearSearch() {
    this.filters = combosView.setFilter(this.filters, 'q', '');
    this.applyFilters();
  },

  onPickFilter(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const key = dataset.key;
    const rawValue = dataset.value;
    if (!key) return;
    let value = rawValue;
    if (key === 'recommendedOnly') {
      value = rawValue === true || rawValue === 'true' || rawValue === 1 || rawValue === '1';
    } else {
      value = String(rawValue === undefined || rawValue === null ? '' : rawValue);
    }
    this.filters = combosView.setFilter(this.filters, key, value);
    this.applyFilters();
  },

  onResetFilters() {
    this.filters = combosView.emptyFilters();
    this.expandedId = '';
    this.applyFilters();
  },

  onToggleExpand(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const id = String(dataset.id || '');
    if (!id) return;
    this.expandedId = this.expandedId === id ? '' : id;
    this.applyFilters();
  },

  onCopyCode(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const record = combosView.getRecordById(dataset.id);
    if (!record || record.locked || !record.code) {
      wx.showToast({ title: '该连招码暂未公开', icon: 'none' });
      return;
    }
    wx.setClipboardData({
      data: record.code,
      success: () => {
        wx.showToast({ title: '已复制连招码', icon: 'success' });
      },
      fail: () => {
        wx.showToast({ title: '复制失败，请重试', icon: 'none' });
      },
    });
  },
});
