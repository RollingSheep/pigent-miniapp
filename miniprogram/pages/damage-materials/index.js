const themeUtil = require('../../utils/theme.js');
const logic = require('../../utils/damage-materials-logic.js');
const view = require('../../utils/damage-materials-view.js');

// 与网页端分离存储（Web 使用 pigent.damage.materials.v1 / pigent.damage.synthesis.v1）。
const COMPARE_STORAGE_KEY = 'pigent_damage_materials_v1';
const SYNTHESIS_STORAGE_KEY = 'pigent_damage_synthesis_v1';
const STORAGE_KEY_MAP = {};
STORAGE_KEY_MAP[logic.MATERIAL_COMPARE_STORAGE_KEY] = COMPARE_STORAGE_KEY;
STORAGE_KEY_MAP[logic.SYNTHESIS_STORAGE_KEY] = SYNTHESIS_STORAGE_KEY;

const TABS = {
  compare: '物质对比',
  synthesis: '物质合成',
};

function toast(title) {
  if (typeof wx !== 'undefined' && wx && typeof wx.showToast === 'function') {
    wx.showToast({ title: String(title || ''), icon: 'none', duration: 1800 });
  }
}

function createStorageAdapter() {
  if (typeof wx === 'undefined' || !wx) return null;
  return {
    getItem: function (key) {
      try {
        const value = wx.getStorageSync(STORAGE_KEY_MAP[key] || key);
        return value === undefined || value === null ? '' : value;
      } catch (error) {
        return '';
      }
    },
    setItem: function (key, value) {
      try {
        wx.setStorageSync(STORAGE_KEY_MAP[key] || key, value);
      } catch (error) {
        // 存储失败不影响本次会话内的计算与展示。
      }
    },
  };
}

Page({
  data: {
    theme: '',
    tab: 'compare',
    compare: null,
    synthesis: null,
  },

  onLoad(options) {
    const tab = options && options.tab === 'synthesis' ? 'synthesis' : 'compare';
    this.storage = createStorageAdapter();
    this.compareState = null;
    this.compareTargetMode = 'pve';
    this.compareRawValues = {};
    this.synthState = null;
    this.synthRawInventory = {};
    this.setData({ tab: tab });
    this.updateNavTitle(tab);
    this.syncTheme();
    this.initCompare();
    this.initSynthesis();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  updateNavTitle(tab) {
    const title = TABS[tab] || TABS.compare;
    if (typeof wx !== 'undefined' && wx && typeof wx.setNavigationBarTitle === 'function') {
      wx.setNavigationBarTitle({ title: title });
    }
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab !== 'compare' && tab !== 'synthesis') return;
    if (tab === this.data.tab) return;
    this.setData({ tab: tab });
    this.updateNavTitle(tab);
    if (typeof wx !== 'undefined' && wx && typeof wx.pageScrollTo === 'function') {
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    }
  },

  /* ============================== 物质对比 ============================== */

  initCompare() {
    this.compareState = logic.loadCompareState(this.storage);
    this.compareRawValues = {};
    this.rebuildCompare();
  },

  saveCompare() {
    logic.saveCompareState(this.compareState, this.storage);
  },

  rebuildCompare() {
    const data = view.buildCompareView(this.compareState, {
      targetMode: this.compareTargetMode,
      rawValues: this.compareRawValues,
    });
    this.setData({ compare: data });
  },

  onCompareModeTab(e) {
    const mode = e.currentTarget.dataset.mode;
    if (mode !== 'pve' && mode !== 'pvp') return;
    if (mode === this.compareTargetMode) return;
    this.compareTargetMode = mode;
    this.rebuildCompare();
  },

  onCompareTargetChange(e) {
    this.applyCompareTarget(this.compareTargetMode, e.detail.value);
  },

  onCompareTargetPick(e) {
    const mode = e.currentTarget.dataset.mode;
    if (mode !== 'pve' && mode !== 'pvp') return;
    this.applyCompareTarget(mode, e.detail.value);
  },

  applyCompareTarget(mode, rawIndex) {
    const options = logic.TARGET_OPTIONS[mode];
    if (!options) return;
    const picked = options[Number(rawIndex)];
    if (!picked) return;
    this.compareState = logic.setCompareTarget(this.compareState, mode, picked.key);
    // 切换目标后把该口径置顶，便于立即核对变化；另一口径的结果不受影响。
    this.compareTargetMode = mode;
    this.saveCompare();
    this.rebuildCompare();
    toast('已切换 ' + logic.MODE_LABELS[mode] + ' 目标：' + picked.label);
  },

  onCompareSideType(e) {
    const side = e.currentTarget.dataset.side;
    const type = e.currentTarget.dataset.type;
    if (side !== 'left' && side !== 'right') return;
    if (type !== 'normal' && type !== 'mutated') return;
    this.compareState = logic.setSideType(this.compareState, side, type);
    this.compareRawValues = {};
    this.saveCompare();
    this.rebuildCompare();
  },

  onCompareStatChange(e) {
    const side = e.currentTarget.dataset.side;
    const index = Number(e.currentTarget.dataset.index);
    const stat = logic.MATERIAL_STATS[Number(e.detail.value)];
    if (!stat || !Number.isFinite(index)) return;
    this.compareState = logic.setCompareEntry(this.compareState, side, index, { stat: stat.id });
    this.saveCompare();
    this.rebuildCompare();
  },

  onCompareValueInput(e) {
    const side = e.currentTarget.dataset.side;
    const index = Number(e.currentTarget.dataset.index);
    if (!Number.isFinite(index)) return;
    const raw = e.detail.value;
    this.compareRawValues[side + ':' + index] = raw;
    const num = raw === '' ? 0 : Number(raw);
    this.compareState = logic.setCompareEntry(this.compareState, side, index, {
      value: Number.isFinite(num) ? num : 0,
    });
    this.saveCompare();
    this.rebuildCompare();
  },

  onCompareValueBlur(e) {
    const side = e.currentTarget.dataset.side;
    const index = Number(e.currentTarget.dataset.index);
    delete this.compareRawValues[side + ':' + index];
    this.rebuildCompare();
  },

  onCompareSpecialChange(e) {
    const side = e.currentTarget.dataset.side;
    const special = logic.MUTATED_SPECIALS[Number(e.detail.value)];
    if (!special) return;
    this.compareState = logic.setCompareSpecial(this.compareState, side, special.id);
    this.saveCompare();
    this.rebuildCompare();
  },

  onCompareAdd(e) {
    const side = e.currentTarget.dataset.side;
    if (side !== 'left' && side !== 'right') return;
    const current = this.compareState[side];
    if (current.entries.length >= logic.MAX_ENTRIES[current.type]) {
      toast('最多 ' + logic.MAX_ENTRIES[current.type] + ' 条词条');
      return;
    }
    this.compareState = logic.addCompareEntry(this.compareState, side);
    this.saveCompare();
    this.rebuildCompare();
  },

  onCompareRemove(e) {
    const side = e.currentTarget.dataset.side;
    const index = Number(e.currentTarget.dataset.index);
    if (!Number.isFinite(index)) return;
    this.compareState = logic.removeCompareEntry(this.compareState, side, index);
    this.compareRawValues = {};
    this.saveCompare();
    this.rebuildCompare();
  },

  onCompareSync() {
    this.compareState = logic.syncCompareSides(this.compareState);
    this.compareRawValues = {};
    this.saveCompare();
    this.rebuildCompare();
    toast('已把方案 A 同步到方案 B');
  },

  onCompareSwap() {
    this.compareState = logic.swapCompareSides(this.compareState);
    this.compareRawValues = {};
    this.saveCompare();
    this.rebuildCompare();
    toast('已互换左右方案');
  },

  onCompareClear() {
    this.compareState = logic.clearCompareEntries(this.compareState);
    this.compareRawValues = {};
    this.saveCompare();
    this.rebuildCompare();
    toast('已清空双方词条（类型与目标保留）');
  },

  onCompareReset() {
    this.compareState = logic.resetCompareState();
    this.compareTargetMode = 'pve';
    this.compareRawValues = {};
    this.saveCompare();
    this.rebuildCompare();
    toast('已恢复示例方案与默认目标');
  },

  /* ============================== 物质合成 ============================== */

  initSynthesis() {
    this.synthState = logic.loadSynthesisState(this.storage);
    this.synthRawInventory = {};
    this.rebuildSynthesis();
  },

  saveSynthesis() {
    logic.saveSynthesisState(this.synthState, this.storage);
  },

  rebuildSynthesis() {
    const data = view.buildSynthesisView(this.synthState, {
      rawInventory: this.synthRawInventory,
    });
    this.setData({ synthesis: data });
  },

  onSynthTier(e) {
    const tierId = e.currentTarget.dataset.tier;
    if (!logic.SYNTH_TIER_MAP[tierId]) return;
    this.synthState = logic.setSynthTier(this.synthState, tierId);
    this.synthRawInventory = {};
    this.saveSynthesis();
    this.rebuildSynthesis();
  },

  onSynthFaction(e) {
    const factionId = e.currentTarget.dataset.faction;
    if (!logic.SYNTH_FACTION_MAP[factionId]) return;
    this.synthState = logic.setSynthFaction(this.synthState, factionId);
    this.saveSynthesis();
    this.rebuildSynthesis();
  },

  onSynthFail() {
    const result = logic.recordSynthFailure(this.synthState, this.synthState.tier, this.synthState.faction);
    if (!result.ok) {
      toast(result.message);
      this.rebuildSynthesis();
      return;
    }
    this.synthState = result.state;
    this.synthRawInventory = {};
    this.saveSynthesis();
    this.rebuildSynthesis();
    toast(result.message);
  },

  onSynthSuccess() {
    const result = logic.recordSynthSuccess(this.synthState, this.synthState.tier, this.synthState.faction);
    if (!result.ok) {
      toast(result.message);
      this.rebuildSynthesis();
      return;
    }
    this.synthState = result.state;
    this.synthRawInventory = {};
    this.saveSynthesis();
    this.rebuildSynthesis();
    toast(result.wasGuaranteed ? '保底手成功！已产出下一星级并清零保底' : result.message);
  },

  onSynthResetPity() {
    this.synthState = logic.resetSynthPity(this.synthState, this.synthState.tier, this.synthState.faction);
    this.saveSynthesis();
    this.rebuildSynthesis();
    toast('本档保底已清零');
  },

  onSynthResetAll() {
    const self = this;
    const run = function () {
      self.synthState = logic.resetSynthAll();
      self.synthRawInventory = {};
      self.saveSynthesis();
      self.rebuildSynthesis();
      toast('已恢复默认库存并清空保底统计');
    };
    if (typeof wx !== 'undefined' && wx && typeof wx.showModal === 'function') {
      wx.showModal({
        title: '重置全部',
        content: '将恢复默认库存（1★ 12 / 2★ 6 / 3★ 4 / 4★ 3 / 5★ 2），并清空全部档位的保底计数、累计统计与当前档位。',
        confirmText: '重置',
        confirmColor: '#c0452c',
        success: function (res) {
          if (res && res.confirm) run();
        },
      });
      return;
    }
    run();
  },

  onSynthInventoryInput(e) {
    const star = Number(e.currentTarget.dataset.star);
    if (!Number.isFinite(star)) return;
    const raw = e.detail.value;
    this.synthRawInventory[star] = raw;
    const num = raw === '' ? 0 : Number(raw);
    this.synthState = logic.setSynthInventory(this.synthState, star, Number.isFinite(num) ? num : 0);
    this.saveSynthesis();
    this.rebuildSynthesis();
  },

  onSynthInventoryBlur(e) {
    const star = Number(e.currentTarget.dataset.star);
    delete this.synthRawInventory[star];
    this.rebuildSynthesis();
  },

  onSynthInventoryStep(e) {
    const star = Number(e.currentTarget.dataset.star);
    const delta = Number(e.currentTarget.dataset.delta);
    if (!Number.isFinite(star) || !Number.isFinite(delta)) return;
    const current = Number(this.synthState.inventory[star]) || 0;
    const next = Math.max(0, Math.min(99999, current + delta));
    this.synthState = logic.setSynthInventory(this.synthState, star, next);
    delete this.synthRawInventory[star];
    this.saveSynthesis();
    this.rebuildSynthesis();
  },
});
