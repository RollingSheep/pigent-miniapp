const themeUtil = require('../../utils/theme.js');
const queryView = require('../../utils/damage-query-view.js');

const DATA = queryView.getData();
const MAX_SKILL_LEVEL = (DATA.skills && DATA.skills.maxLevel) || 100;
const STORAGE_PREFIX = 'pigent_damage_query_v1:';

function toNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function readStoredState(kind) {
  try {
    if (typeof wx === 'undefined' || !wx || typeof wx.getStorageSync !== 'function') return null;
    let raw = wx.getStorageSync(STORAGE_PREFIX + kind);
    if (typeof raw === 'string' && raw) {
      try {
        raw = JSON.parse(raw);
      } catch (error) {
        return null;
      }
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    return raw;
  } catch (error) {
    return null;
  }
}

function restoreEstimate(kind, saved) {
  const raw = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  if (kind === 'skills') {
    const levels = {};
    if (raw.levels && typeof raw.levels === 'object' && !Array.isArray(raw.levels)) {
      for (const id of Object.keys(raw.levels)) {
        const value = Number(raw.levels[id]);
        if (Number.isFinite(value)) levels[id] = clamp(Math.round(value), 1, MAX_SKILL_LEVEL);
      }
    }
    const state = queryView.normalizeSkillInputs({
      attack: raw.attack,
      energy: raw.energy,
      study: raw.study,
      footprint: raw.footprint,
      talent: raw.talent,
      mode: raw.mode,
      levels,
    });
    state.attackText = String(state.attack);
    state.levels = levels;
    state.levelDraft = null;
    return state;
  }
  if (kind === 'puppets') {
    const state = queryView.normalizePuppetInputs({ attack: raw.attack, level: raw.level, star: raw.star });
    state.attackText = String(state.attack);
    state.levelText = String(state.level);
    state.starText = String(state.star);
    return state;
  }
  const state = queryView.normalizeSealInputs({ attack: raw.attack });
  state.attackText = String(state.attack);
  return state;
}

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
    talentOpen: false,
  },

  onLoad(options) {
    this.syncTheme();
    const kind = queryView.normalizeKind(options && options.kind);
    this.kind = kind;
    const saved = readStoredState(kind);
    this.filters = queryView.normalizeFilters(
      kind,
      DATA,
      (saved && saved.filters) || queryView.defaultFilters(kind)
    );
    this.q = saved && typeof saved.q === 'string' ? saved.q : '';
    this.est = {
      skills: queryView.defaultSkillInputs(),
      puppets: queryView.defaultPuppetInputs(),
      seals: queryView.defaultSealInputs(),
    };
    this.est[kind] = restoreEstimate(kind, saved && saved.est);
    const selectedId = saved && typeof saved.selectedId === 'string' ? saved.selectedId : '';
    const meta = queryView.buildMeta(kind);
    if (typeof wx !== 'undefined' && typeof wx.setNavigationBarTitle === 'function') {
      wx.setNavigationBarTitle({ title: meta.title });
    }
    this.setData({ kind, navTitle: meta.title, meta, q: this.q, selectedId, detail: null, talentOpen: false });
    this.applyFilters();
    if (this.data.selectedId) {
      const item = this.selectedItem();
      if (item) {
        this.setData({ detail: queryView.buildDetail(kind, item, DATA, this.est[kind]) });
      }
    }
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
    this.saveState();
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
      this.setData({ selectedId: '', detail: null, talentOpen: false });
      this.saveState();
      return;
    }
    const kind = this.kind || 'skills';
    const item = queryView.findItem(kind, DATA, id);
    if (!item) return;
    this.setData({
      selectedId: id,
      detail: queryView.buildDetail(kind, item, DATA, this.est[kind]),
      talentOpen: false,
    });
    this.saveState();
  },

  selectedItem() {
    return queryView.findItem(this.kind || 'skills', DATA, this.data.selectedId || '');
  },

  refreshEstimate(rebuildDetail) {
    const kind = this.kind || 'skills';
    const item = this.selectedItem();
    if (!item) return;
    if (rebuildDetail) {
      this.setData({ detail: queryView.buildDetail(kind, item, DATA, this.est[kind]) });
      this.saveState();
      return;
    }
    // 普通输入变化只更新当前展开项的估算视图，避免重建整个列表与详情。
    this.setData({ 'detail.estimate': queryView.buildEstimate(kind, item, DATA, this.est[kind]) });
    this.saveState();
  },

  saveState() {
    const kind = this.kind || 'skills';
    if (!this.est) return;
    let est;
    if (kind === 'skills') {
      const state = queryView.normalizeSkillInputs(this.est.skills);
      est = {
        attack: state.attack,
        energy: state.energy,
        study: state.study,
        footprint: state.footprint,
        talent: state.talent,
        mode: state.mode,
        levels: state.levels,
      };
    } else if (kind === 'puppets') {
      const state = queryView.normalizePuppetInputs(this.est.puppets);
      est = { attack: state.attack, level: state.level, star: state.star };
    } else {
      const state = queryView.normalizeSealInputs(this.est.seals);
      est = { attack: state.attack };
    }
    const payload = {
      filters: this.filters || queryView.defaultFilters(kind),
      q: this.q || '',
      selectedId: this.data.selectedId || '',
      est,
    };
    try {
      if (typeof wx !== 'undefined' && wx && typeof wx.setStorageSync === 'function') {
        wx.setStorageSync(STORAGE_PREFIX + kind, JSON.stringify(payload));
      }
    } catch (error) {
      // 本地存储不可用时忽略，当前会话内的估算和筛选仍可用。
    }
  },

  onEstimateInput(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const key = dataset.key;
    const value = event && event.detail ? event.detail.value : '';
    const kind = this.kind || 'skills';
    const state = this.est[kind];
    if (!state || !key) return;
    if (key === 'attack') {
      state.attackText = value;
      state.attack = clamp(toNumber(value, 0), 0, 100000000);
      this.refreshEstimate(false);
      return;
    }
    if (kind === 'skills' && key === 'level') {
      const item = this.selectedItem();
      if (!item) return;
      state.levelDraft = { id: item.id, text: String(value == null ? '' : value) };
      state.levels[item.id] = clamp(Math.round(toNumber(value, item.level)), 1, MAX_SKILL_LEVEL);
      this.refreshEstimate(false);
      return;
    }
    if (kind === 'puppets' && key === 'level') {
      state.levelText = value;
      state.level = clamp(Math.round(toNumber(value, 1)), 1, 50);
      this.refreshEstimate(true);
      return;
    }
    if (kind === 'puppets' && key === 'star') {
      state.starText = value;
      state.star = clamp(Math.round(toNumber(value, 1)), 1, 50);
      this.refreshEstimate(true);
    }
  },

  onEstimateBlur(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const key = dataset.key;
    const kind = this.kind || 'skills';
    const state = this.est[kind];
    if (!state || !key) return;
    if (key === 'attack') {
      state.attackText = String(state.attack);
      this.refreshEstimate(false);
      return;
    }
    if (kind === 'skills' && key === 'level') {
      const item = this.selectedItem();
      if (!item) return;
      state.levelDraft = null;
      this.refreshEstimate(false);
      return;
    }
    if (kind === 'puppets' && key === 'level') {
      state.levelText = String(state.level);
      this.refreshEstimate(true);
      return;
    }
    if (kind === 'puppets' && key === 'star') {
      state.starText = String(state.star);
      this.refreshEstimate(true);
    }
  },

  onEstimateTap(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const key = dataset.key;
    const value = dataset.value;
    const kind = this.kind || 'skills';
    const state = this.est[kind];
    if (!state || !key) return;
    if (kind === 'skills' && key === 'mode') {
      state.mode = value === 'pvp' ? 'pvp' : 'pve';
      this.refreshEstimate(false);
      return;
    }
    if (kind === 'skills' && key === 'energy') {
      state.energy = clamp(Math.round(toNumber(value, 3)), 3, 10);
      this.refreshEstimate(false);
    }
  },

  onEstimateToggle(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const key = dataset.key;
    const kind = this.kind || 'skills';
    const state = this.est[kind];
    if (!state || !key) return;
    if (kind !== 'skills') return;
    if (key === 'talent') {
      const item = this.selectedItem();
      if (!item) return;
      const estimate = queryView.buildSkillEstimate(item, DATA, state);
      if (estimate.flags.talentDisabled) return;
    }
    state[key] = !state[key];
    this.refreshEstimate(false);
  },

  onPuppetMax() {
    const state = this.est && this.est.puppets;
    if (!state) return;
    state.level = 50;
    state.levelText = '50';
    state.star = 50;
    state.starText = '50';
    this.refreshEstimate(true);
  },

  onResetEstimate() {
    const kind = this.kind || 'skills';
    if (kind === 'skills') this.est.skills = queryView.defaultSkillInputs();
    else if (kind === 'puppets') this.est.puppets = queryView.defaultPuppetInputs();
    else this.est.seals = queryView.defaultSealInputs();
    this.refreshEstimate(true);
  },

  onToggleTalent() {
    if (!this.data.detail || !this.data.detail.talent) return;
    this.setData({ talentOpen: !this.data.talentOpen });
  },

  onEstimateNoop() {},
});
