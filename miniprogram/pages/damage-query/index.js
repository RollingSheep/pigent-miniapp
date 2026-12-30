const themeUtil = require('../../utils/theme.js');
const queryView = require('../../utils/damage-query-view.js');

const DATA = queryView.getData();

Page({
  data: {
    theme: '',
    kind: 'skills',
    navTitle: '技能查询',
    meta: queryView.buildMeta('skills'),
    q: '',
    filterRows: [],
    filtered: [],
    countText: '',
    selectedId: '',
    detail: null,
    hasActiveFilters: false,
  },

  onLoad(options) {
    this.syncTheme();
    const kind = queryView.normalizeKind(options && options.kind);
    this.kind = kind;
    this.filters = queryView.defaultFilters(kind);
    this.q = '';
    const meta = queryView.buildMeta(kind);
    if (typeof wx !== 'undefined' && typeof wx.setNavigationBarTitle === 'function') {
      wx.setNavigationBarTitle({ title: meta.title });
    }
    this.setData({ kind, navTitle: meta.title, meta });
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
    const kind = this.kind || 'skills';
    const meta = queryView.buildMeta(kind);
    const filters = queryView.normalizeFilters(kind, DATA, this.filters || {});
    this.filters = filters;
    const q = this.q || '';
    const rawList = queryView.filterItems(kind, DATA, filters, q);
    const filtered = rawList.map((item) => queryView.buildCard(kind, item, DATA));

    let selectedId = this.data.selectedId || '';
    let detail = this.data.detail || null;
    if (selectedId) {
      let stillVisible = false;
      for (let i = 0; i < rawList.length; i += 1) {
        if (rawList[i].id === selectedId) {
          stillVisible = true;
          break;
        }
      }
      if (!stillVisible) {
        selectedId = '';
        detail = null;
      }
    }

    const filterRows = queryView.buildFilterRows(kind, DATA, filters);
    const hasActiveFilters = queryView.hasActiveFilters(kind, filters, q);
    const countText = hasActiveFilters
      ? '筛选结果 ' + rawList.length + ' / ' + meta.total + ' 条'
      : '共 ' + meta.total + ' 条';

    this.setData({
      kind,
      meta,
      q,
      filterRows,
      filtered,
      countText,
      selectedId,
      detail,
      hasActiveFilters,
    });
  },

  onSearchInput(event) {
    this.q = (event && event.detail && event.detail.value) || '';
    this.applyFilters();
  },

  onClearSearch() {
    if (!this.q) return;
    this.q = '';
    this.applyFilters();
  },

  onFilterTap(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const key = dataset.key;
    const value = dataset.value;
    if (!key || value === undefined) return;
    const next = Object.assign({}, this.filters || {});
    next[key] = value;
    // 切换职业后，原类型可能已不在该职业的技能分类中，回到「全部」。
    if (this.kind === 'skills' && key === 'classId') next.category = 'all';
    this.filters = queryView.normalizeFilters(this.kind, DATA, next);
    this.applyFilters();
  },

  onResetFilters() {
    this.filters = queryView.defaultFilters(this.kind || 'skills');
    this.q = '';
    this.applyFilters();
  },

  onToggle(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const id = dataset.id;
    if (!id) return;
    if (this.data.selectedId === id) {
      this.setData({ selectedId: '', detail: null });
      return;
    }
    const item = queryView.findItem(this.kind || 'skills', DATA, id);
    if (!item) return;
    this.setData({
      selectedId: id,
      detail: queryView.buildDetail(this.kind || 'skills', item, DATA),
    });
  },
});
