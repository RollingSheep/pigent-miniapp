const themeUtil = require('../../utils/theme.js');
const pityView = require('../../utils/damage-pity-view.js');

const STORAGE_KEY = pityView.STORAGE_KEY;

Page({
  data: {
    theme: '',
    groups: [],
    activeCount: 0,
    activeText: '',
    overviewText: '',
    fool: {
      rate: '',
      limit: 0,
      limitText: '',
      progress: 0,
      progressText: '0.00',
      remaining: 0,
      remainingText: '',
      ready: false,
      percent: 0,
      hasAny: false,
      canFail44: false,
      hint: '',
      fields: [],
    },
    blessingTabs: [],
    activeSlot: '',
    activeSlotLabel: '',
    blessingRows: [],
    rulesOpen: false,
  },

  onLoad() {
    this.activeSlot = '';
    this.state = this.readState();
    this.syncTheme();
    this.applyView();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  readState() {
    try {
      if (typeof wx.getStorageSync !== 'function') return pityView.emptyState();
      return pityView.normalizeState(wx.getStorageSync(STORAGE_KEY));
    } catch (error) {
      return pityView.emptyState();
    }
  },

  persist() {
    try {
      if (typeof wx.setStorageSync === 'function') {
        wx.setStorageSync(STORAGE_KEY, pityView.serializeState(this.state));
      }
    } catch (error) {
      // 存储不可用时仍允许本次操作，只是不持久化。
    }
  },

  applyView() {
    const view = pityView.buildView(this.state, { activeSlot: this.activeSlot });
    this.activeSlot = view.activeSlot;
    this.setData({
      groups: view.groups,
      activeCount: view.activeCount,
      activeText: view.activeText,
      overviewText: view.overviewText,
      fool: view.fool,
      blessingTabs: view.blessingTabs,
      activeSlot: view.activeSlot,
      activeSlotLabel: view.activeSlotLabel,
      blessingRows: view.blessingRows,
    });
  },

  notify(message) {
    if (!message) return;
    wx.showToast({ title: message, icon: 'none', duration: 1800 });
  },

  onFail(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const result = pityView.failOnce(this.state, dataset.id);
    if (result.changed) {
      this.state = result.state;
      this.persist();
      this.applyView();
    }
    this.notify(result.message);
  },

  onResetRow(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const result = pityView.resetRow(this.state, dataset.id);
    if (result.changed) {
      this.state = result.state;
      this.persist();
      this.applyView();
    }
    this.notify(result.message);
  },

  onFoolStep(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const result = pityView.stepFool(this.state, dataset.id, Number(dataset.delta));
    if (result.changed) {
      this.state = result.state;
      this.persist();
      this.applyView();
    }
    this.notify(result.message);
  },

  onFoolInput(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const raw = event && event.detail && event.detail.value !== undefined ? event.detail.value : '';
    const result = pityView.setFoolCount(this.state, dataset.id, raw);
    if (result.changed) {
      this.state = result.state;
      this.persist();
      this.applyView();
    }
  },

  onFoolBlur(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const raw = event && event.detail && event.detail.value !== undefined ? event.detail.value : '';
    const result = pityView.setFoolCount(this.state, dataset.id, raw);
    this.state = result.state;
    this.persist();
    // 失焦时强制回写规范化后的数字（空值 / 越界值会回到 0 或上限）。
    this.applyView();
    this.notify(result.message);
  },

  onFoolFail() {
    const result = pityView.incrementFool44(this.state);
    if (result.changed) {
      this.state = result.state;
      this.persist();
      this.applyView();
    }
    this.notify(result.message);
  },

  onResetFool() {
    const result = pityView.resetFool(this.state);
    if (result.changed) {
      this.state = result.state;
      this.persist();
      this.applyView();
    }
    this.notify(result.message);
  },

  onPickSlot(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const slot = String(dataset.slot || '');
    if (!slot || slot === this.activeSlot) return;
    this.activeSlot = slot;
    this.applyView();
  },

  toggleRules() {
    this.setData({ rulesOpen: !this.data.rulesOpen });
  },

  onClearAll() {
    try {
      if (typeof wx.hideKeyboard === 'function') wx.hideKeyboard();
    } catch (error) {
      // 忽略键盘收起失败。
    }
    const finish = () => {
      this.state = pityView.emptyState();
      this.persist();
      this.applyView();
      wx.showToast({ title: '已清空全部记录', icon: 'success' });
    };
    try {
      wx.showModal({
        title: '清空全部记录',
        content: '将清空所有失败次数与愚者进度，恩赐效果参考表会保留。此操作不可撤销。',
        confirmText: '清空',
        confirmColor: '#a5463e',
        cancelText: '取消',
        success: (res) => {
          if (res && res.confirm) finish();
        },
      });
    } catch (error) {
      // 弹窗不可用时不做破坏性清空。
    }
  },
});
