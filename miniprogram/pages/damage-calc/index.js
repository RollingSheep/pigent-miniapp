const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');
const engine = require('../../utils/damage-engine.js');
const panelClient = require('../../utils/damage-panel-client.js');
const view = require('../../utils/damage-calc-view.js');

// v3 扩展了 metric / target 全量字段 / talents / seals / skillFlags；旧 v2 仍可读取。
const STORAGE_STATE = 'pigent_damage_calc_v3_state';
const STORAGE_STATE_LEGACY = 'pigent_damage_calc_v2_state';
const STORAGE_PANEL_PREFIX = 'pigent_damage_calc_v2_panel_';
const OCR_MAX_IMAGES = 3;
// 与后端 damage-tools.ts 的上限对齐：单张 data URL ≤ 8,000,000 字符、合计 ≤ 18,000,000 字符。
const MAX_IMAGE_DATA_URL = 8000000;
const MAX_TOTAL_DATA_URL = 18000000;

const INITIAL_UI = view.defaultUi('pve');
const INITIAL_UI_DATA = view.buildUiData('pve', INITIAL_UI);

function readStore(key) {
  try {
    let saved = wx.getStorageSync(key);
    if (typeof saved === 'string' && saved) {
      try {
        saved = JSON.parse(saved);
      } catch (error) {
        saved = null;
      }
    }
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : null;
  } catch (error) {
    return null;
  }
}

function writeStore(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch (error) {
    // 本地缓存失败不影响实时计算。
  }
}

function clampSkillLevel(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(engine.MAX_SKILL_LEVEL || 100, Math.max(1, Math.round(value)));
}

function clampTargetLevel(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(engine.TARGET_MAX_LEVEL || 500, Math.max(1, Math.round(value)));
}

function clampRank(raw, fallback) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(4, Math.max(1, Math.round(value)));
}

function emptyBreakdown() {
  return { title: '结算拆解', desc: '', skillName: '', comboRows: [], items: [], hasCombo: false, emptyText: '当前没有可展示的拆解项。' };
}

function emptySegmentsCard() {
  return {
    useCombo: false, kicker: 'SEGMENTS', title: '分段明细', desc: '', tag: '0 段',
    comboRows: [], segmentRows: [], skillLabel: '', comboEmpty: '连招表为空。', segmentEmpty: '该技能没有直接伤害组件（或当前条件未启用）。',
  };
}

function emptyRecommendations() {
  return { available: false, rows: [], note: '暂无建议。' };
}

function emptyTargetMeta() {
  return { tags: [], changed: false, manualText: '' };
}

Page({
  data: Object.assign({
    theme: '',
    mode: 'pve',
    isPve: true,
    pageTitle: '桩子测试',
    classOptions: view.CLASS_OPTIONS,
    attackModeOptions: view.ATTACK_MODE_OPTIONS,
    talentPathOptions: view.TALENT_PATH_OPTIONS,
    metricOptions: view.metricOptions('pve', 'apprentice'),
    metric: 'combo',
    metricLabel: '连招秒伤',
    heroLabel: '连招期望秒伤',
    heroValue: '—',
    heroUnit: '',
    heroSub: '',
    heroTag: '',
    miniStats: [],
    singleStrip: null,
    rates: [],
    resultFootnote: '',
    breakdown: emptyBreakdown(),
    segmentsCard: emptySegmentsCard(),
    recommendations: emptyRecommendations(),
    targetMeta: emptyTargetMeta(),
    talentSeqInput: '8',
    talentStarInput: '3',
    skillAdvancedOpen: false,
    targetExtraOpen: false,
    advancedOpen: false,
    segmentDetailOpen: false,
    panelOpen: true,
    panelSections: [],
    panelValues: {},
    panelFieldCount: 0,
    panelSummary: '',
    panelLoading: false,
    panelNote: '',
    syncState: '',
    syncText: '',
    targetText: '',
    hasCombo: false,
    comboName: '三星云一键连招',
    comboDurationText: '—',
    comboTotalText: '—',
    comboDpsText: '—',
    studyCoverageText: '—',
    statusText: '',
    statusWarn: false,
    engineVersion: '',
    images: [],
    uploading: false,
    ocrError: '',
    ocrNotice: '',
  }, INITIAL_UI_DATA, {}),

  onLoad(options) {
    const query = options || {};
    this.mode = query.mode === 'pvp' ? 'pvp' : 'pve';
    this.isPve = this.mode === 'pve';
    this.pageTitle = this.isPve ? '桩子测试' : 'PVP属性分析';
    this._panelTimer = null;
    this.saveInFlight = null;
    this._saveSeq = 0;
    this.panelDirty = false;
    this.panelLoading = false;
    this.lastPanelLoad = 0;
    this.imageSeq = 0;
    this.ready = false;
    this.lastComputed = null;
    this.profileClass = '';
    this._uiTouched = false;

    this.syncTheme();
    try {
      wx.setNavigationBarTitle({ title: this.pageTitle });
    } catch (error) {
      // 个别环境不支持时忽略，顶部栏已展示标题。
    }

    this.panelSections = panelClient.panelSections(this.mode);
    this.panelFieldCount = this.panelSections.reduce((total, section) => total + section.fields.length, 0);
    this.panelKeys = panelClient.fieldDefs(this.mode).map((def) => def.key);
    this.panels = {
      pve: this.readPanelCache('pve'),
      pvp: this.readPanelCache('pvp'),
    };
    this.controls = this.readControls();
    this.controls.player = this.panels[this.mode];

    this.setData({
      theme: themeUtil.read(),
      mode: this.mode,
      isPve: this.isPve,
      pageTitle: this.pageTitle,
      panelSections: this.panelSections,
      panelFieldCount: this.panelFieldCount,
      metricOptions: view.metricOptions(this.mode, this.controls.classId),
    });
    this.applyControlsToData({}, () => {
      this.ready = true;
      this.loadProfileClass();
      this.loadRemotePanel();
    });
  },

  onShow() {
    this.syncTheme();
    // 首次 onLoad 的读取仍在进行时跳过；从后台 / 其他页面回来且没有未保存修改时重读成员档案。
    if (this.ready && !this.panelLoading && !this.panelDirty && !this._panelTimer && !this.saveInFlight) {
      this.loadRemotePanel();
    }
  },

  onHide() {
    this.flushPendingSave();
  },

  onUnload() {
    this.flushPendingSave();
    if (this._panelTimer) {
      clearTimeout(this._panelTimer);
      this._panelTimer = null;
    }
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  /* ------------------------------ 缓存与恢复 ------------------------------ */

  readPanelCache(mode) {
    let saved = null;
    try {
      saved = wx.getStorageSync(STORAGE_PANEL_PREFIX + mode);
      if (typeof saved === 'string' && saved) {
        try {
          saved = JSON.parse(saved);
        } catch (error) {
          saved = null;
        }
      }
    } catch (error) {
      saved = null;
    }
    return panelClient.mergePanel(panelClient.defaultPanel(mode), saved, mode);
  },

  readControls() {
    let stored = null;
    const v3 = readStore(STORAGE_STATE);
    if (v3 && v3[this.mode]) stored = v3[this.mode];
    if (!stored) {
      const legacy = readStore(STORAGE_STATE_LEGACY);
      if (legacy && legacy[this.mode]) stored = legacy[this.mode];
    }
    return view.loadControls(this.mode, stored);
  },

  persistControls(fromProfile) {
    if (fromProfile !== true) this._uiTouched = true;
    try {
      const all = readStore(STORAGE_STATE) || {};
      all.v = view.STORAGE_VERSION;
      all[this.mode] = view.serializeControls(this.mode, this.controls);
      writeStore(STORAGE_STATE, all);
    } catch (error) {
      // 本地缓存失败不影响实时计算。
    }
  },

  /** 读取成员档案职业作为默认职业；失败或无法识别时保留本地/默认结果。 */
  loadProfileClass() {
    if (!api.getProfile) return;
    let request;
    try {
      request = api.getProfile();
    } catch (error) {
      return;
    }
    Promise.resolve(request).then((profile) => {
      const member = profile && profile.member ? profile.member : null;
      if (!member) return;
      const mapped = view.classFromPath(member.path || member.cls || '');
      if (!mapped) return;
      this.profileClass = mapped;
      this.applyProfileDefault();
    }).catch(() => {
      // 读取成员档案失败：保留本地已保存职业或默认职业。
    });
  },

  /**
   * 未显式选过职业且用户尚未操作时，按成员档案职业重置默认技能 / flags / 指标。
   * 仅在职业变化时套用新职业默认值；本地其它条件（目标 / 天赋 / 面板等）保持不变。
   */
  applyProfileDefault() {
    if (this._uiTouched || !this.profileClass || !this.controls) return;
    if (this.controls.classTouched === true) return;
    const classId = this.profileClass;
    let changed = false;
    if (this.controls.classId !== classId) {
      const skill = view.defaultSkillForClass(classId);
      if (!skill) return;
      this.controls.classId = classId;
      this.controls.skillId = skill.id;
      this.controls.skillFlags = view.defaultSkillFlags(skill);
      this.controls.metric = view.defaultMetric(this.mode, classId);
      changed = true;
    } else {
      const metric = view.normalizeMetric(this.mode, classId, this.controls.metric);
      if (metric !== this.controls.metric) {
        this.controls.metric = metric;
        changed = true;
      }
    }
    this.controls.classTouched = false;
    if (changed) this.applyControlsToData();
    this.persistControls(true);
  },

  cachePanel(mode) {
    try {
      wx.setStorageSync(STORAGE_PANEL_PREFIX + mode, panelClient.snapshotPanel(this.panels[mode], mode));
    } catch (error) {
      // 忽略本地缓存失败；当前会话仍可计算。
    }
  },

  /* ------------------------------ 视图同步 ------------------------------ */

  applyControlsToData(extra, callback) {
    const controls = this.controls;
    const classId = controls.classId === 'witch' ? 'witch' : 'apprentice';
    controls.classId = classId;
    controls.metric = view.normalizeMetric(this.mode, classId, controls.metric);
    const uiData = view.buildUiData(this.mode, controls);
    const patch = Object.assign({
      mode: this.mode,
      isPve: this.isPve,
      pageTitle: this.pageTitle,
      metric: controls.metric,
      metricOptions: view.metricOptions(this.mode, classId),
      metricLabel: view.metricLabelFor(this.mode, classId, controls.metric),
      panelValues: panelClient.toInputValues(controls.player, this.mode),
      panelSections: this.panelSections,
      panelFieldCount: this.panelFieldCount,
      panelSummary: panelClient.panelSummary(controls.player, this.mode),
    }, uiData, extra || {});
    this.setData(patch, () => {
      this.recalc();
      if (typeof callback === 'function') callback();
    });
  },

  buildState() {
    return view.buildState(this.mode, this.controls, this.controls.player);
  },

  recalc() {
    let outputs;
    try {
      const computed = view.computeAll(this.mode, this.controls, this.controls.player);
      this.lastComputed = computed;
      outputs = view.buildOutputs(this.mode, computed);
    } catch (error) {
      this.lastComputed = null;
      const message = (error && error.message) || '计算失败，请检查输入';
      const classId = this.controls.classId === 'witch' ? 'witch' : 'apprentice';
      const metric = view.normalizeMetric(this.mode, classId, this.controls.metric);
      const comboAllowed = view.comboAvailable(this.mode, classId);
      outputs = {
        metric,
        metricLabel: view.metricLabelFor(this.mode, classId, metric),
        metricOptions: view.metricOptions(this.mode, classId),
        comboAvailable: comboAllowed,
        heroLabel: '计算失败',
        heroValue: '—',
        heroUnit: message,
        heroSub: message,
        heroTag: this.isPve ? 'PVE · 桩子测试' : 'PVP · 属性分析',
        heroKind: 'skill',
        useCombo: false,
        miniStats: [],
        singleStrip: null,
        rates: [],
        resultFootnote: comboAllowed
          ? '当前为单技能完整期望，连招请切换到「连招秒伤」口径。'
          : '当前为单技能完整期望；连招模拟仅适用于学徒 PVE 桩子测试，PVP 与魔女不套用。',
        breakdown: emptyBreakdown(),
        segmentsCard: emptySegmentsCard(),
        recommendations: emptyRecommendations(),
        targetMeta: view.buildTargetMeta(this.mode, this.controls, null),
        targetText: '',
        hasCombo: false,
        comboName: '',
        comboDurationText: '—',
        comboTotalText: '—',
        comboDpsText: '—',
        studyCoverageText: '—',
        statusText: message,
        statusWarn: true,
        engineVersion: engine.ENGINE_VERSION || '',
        rawSingle: null,
        rawComboDps: null,
        rawComboTotal: null,
      };
    }
    this.setData(outputs);
  },

  /* ------------------------------ 技能与计算条件 ------------------------------ */

  onMetricTap(event) {
    const id = event.currentTarget.dataset.id;
    const options = view.metricOptions(this.mode, this.controls.classId);
    if (!options.some((item) => item.id === id)) return;
    if (this.controls.metric === id) return;
    this.controls.metric = id;
    this.recalc();
    this.persistControls();
  },

  onClassTap(event) {
    const id = event.currentTarget.dataset.id;
    if (id !== 'apprentice' && id !== 'witch') return;
    const skill = view.defaultSkillForClass(id);
    if (!skill) return;
    this._uiTouched = true;
    this.controls.classId = id;
    this.controls.classTouched = true;
    this.controls.skillId = skill.id;
    // 切换职业后 flags 取该技能自身默认；即使点击当前职业也视为显式选择并走职业默认指标。
    this.controls.skillFlags = view.defaultSkillFlags(skill);
    this.controls.metric = view.defaultMetric(this.mode, id);
    this.applyControlsToData();
    this.persistControls();
  },

  onSkillChange(event) {
    const index = Number(event.detail && event.detail.value);
    const pool = view.skillsFor(this.controls.classId);
    const skill = pool[index];
    if (!skill) return;
    this.controls.skillId = skill.id;
    this.controls.skillFlags = view.defaultSkillFlags(skill);
    this.controls.metric = 'skill';
    this.applyControlsToData();
    this.persistControls();
  },

  onSkillLevelInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.skillFlags.level = clampSkillLevel(raw, this.controls.skillFlags.level);
    this.setData({ skillLevel: raw, skillLevelDisplay: String(this.controls.skillFlags.level) });
    this.recalc();
    this.persistControls();
  },

  onSkillLevelBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.skillFlags.level = clampSkillLevel(raw, this.controls.skillFlags.level);
    this.setData({
      skillLevel: String(this.controls.skillFlags.level),
      skillLevelDisplay: String(this.controls.skillFlags.level),
    });
    this.recalc();
    this.persistControls();
  },

  onToggleFlag(event) {
    const key = event.currentTarget.dataset.key;
    if (!view.FLAG_DEFS.some((item) => item.key === key)) return;
    this.controls.skillFlags[key] = !this.controls.skillFlags[key];
    const flags = (this.data.flags || []).map((item) => (
      item.key === key ? Object.assign({}, item, { on: this.controls.skillFlags[key] }) : item
    ));
    this.setData({ flags });
    this.recalc();
    this.persistControls();
  },

  onRankInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.skillFlags.rank = clampRank(raw, this.controls.skillFlags.rank);
    this.setData({ rank: raw });
    this.recalc();
    this.persistControls();
  },

  onRankBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.skillFlags.rank = clampRank(raw, this.controls.skillFlags.rank);
    this.setData({ rank: String(this.controls.skillFlags.rank) });
    this.recalc();
    this.persistControls();
  },

  onSkillFlagInput(event) {
    const key = event.currentTarget.dataset.key;
    if (!view.SKILL_EXTRA_DEFS.some((item) => item.key === key)) return;
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const fallback = this.controls.skillFlags[key];
    this.controls.skillFlags[key] = view.parseSkillFlag(key, raw, fallback);
    const patch = {};
    patch['skillFlagValues.' + key] = raw;
    this.setData(patch);
    this.recalc();
    this.persistControls();
  },

  onSkillFlagBlur(event) {
    const key = event.currentTarget.dataset.key;
    if (!view.SKILL_EXTRA_DEFS.some((item) => item.key === key)) return;
    const patch = {};
    patch['skillFlagValues.' + key] = String(this.controls.skillFlags[key]);
    this.setData(patch);
    this.recalc();
    this.persistControls();
  },

  onAttackModeTap(event) {
    const id = event.currentTarget.dataset.id;
    if (['mid', 'min', 'max'].indexOf(id) < 0 || id === this.controls.attackMode) return;
    this.controls.attackMode = id;
    this.setData({ attackMode: id });
    this.recalc();
    this.persistControls();
  },

  toggleSkillAdvanced() {
    this.setData({ skillAdvancedOpen: !this.data.skillAdvancedOpen });
  },

  /* ------------------------------ 目标 ------------------------------ */

  onTargetChange(event) {
    const index = Number(event.detail && event.detail.value);
    const target = view.targetsFor(this.mode)[index];
    if (!target) return;
    // 与 Web 一致：切换预设按 createTarget 重新生成目标，清除手动调整；custom 保留当前字段。
    view.applyTargetPreset(this.mode, this.controls, target.id);
    this.applyControlsToData();
    this.persistControls();
  },

  onTargetLevelInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.target.level = clampTargetLevel(raw, this.controls.target.level);
    this.setData({ targetLevel: raw });
    this.recalc();
    this.persistControls();
  },

  onTargetLevelBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const level = clampTargetLevel(raw, this.controls.target.level);
    // Web：非 custom 预设等级变化会按预设重新生成目标（表驱动预设回显最近表项）；custom 只改等级。
    view.applyTargetLevel(this.mode, this.controls, level);
    this.applyControlsToData();
    this.persistControls();
  },

  onTargetFieldInput(event) {
    const key = event.currentTarget.dataset.key;
    if (!view.TARGET_NUMERIC_KEYS.some((item) => item === key)) return;
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const fallback = this.controls.target[key] === undefined ? (key === 'defenseCorrection' ? 1 : 0) : this.controls.target[key];
    this.controls.target[key] = view.parseTargetField(raw, fallback);
    this.controls.targetManual = true;
    const patch = {};
    patch['targetValues.' + key] = raw;
    this.setData(patch);
    this.recalc();
    this.persistControls();
  },

  onTargetFieldBlur(event) {
    const key = event.currentTarget.dataset.key;
    if (!view.TARGET_NUMERIC_KEYS.some((item) => item === key)) return;
    const value = this.controls.target[key];
    const patch = {};
    patch['targetValues.' + key] = String(value === undefined ? (key === 'defenseCorrection' ? 1 : 0) : value);
    this.setData(patch);
    this.recalc();
    this.persistControls();
  },

  toggleTargetExtra() {
    this.setData({ targetExtraOpen: !this.data.targetExtraOpen });
  },

  /* ------------------------------ 天赋 / 封印物 / 高级配置 ------------------------------ */

  toggleAdvanced() {
    this.setData({ advancedOpen: !this.data.advancedOpen });
  },

  toggleSegmentDetails() {
    this.setData({ segmentDetailOpen: !this.data.segmentDetailOpen });
  },

  onTalentPathChange(event) {
    const index = Number(event.detail && event.detail.value);
    const option = view.TALENT_PATH_OPTIONS[index];
    if (!option) return;
    this.controls.talents.path = option.id;
    if (!this.controls.talents.selections) this.controls.talents.selections = { flash: {}, patrol: {} };
    this.applyControlsToData();
    this.persistControls();
  },

  onTalentSeqInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const fallback = this.controls.talents.sequenceLevel;
    const value = clampSkillLevel(raw, fallback);
    this.controls.talents.sequenceLevel = Math.min(10, Math.max(1, value));
    this.setData({ talentSeqInput: raw, talents: view.buildTalentView(this.controls.talents) });
    this.recalc();
    this.persistControls();
  },

  onTalentSeqBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const value = Math.min(10, Math.max(1, clampSkillLevel(raw, this.controls.talents.sequenceLevel)));
    this.controls.talents.sequenceLevel = value;
    this.setData({ talentSeqInput: String(value), talents: view.buildTalentView(this.controls.talents) });
    this.recalc();
    this.persistControls();
  },

  onTalentStarInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const fallback = this.controls.talents.starEnergy;
    let value = fallback;
    if (raw !== '' && Number.isFinite(Number(raw))) value = Math.min(10, Math.max(0, Math.round(Number(raw))));
    this.controls.talents.starEnergy = value;
    this.setData({ talentStarInput: raw, talents: view.buildTalentView(this.controls.talents) });
    this.recalc();
    this.persistControls();
  },

  onTalentStarBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const fallback = this.controls.talents.starEnergy;
    let value = fallback;
    if (raw !== '' && Number.isFinite(Number(raw))) value = Math.min(10, Math.max(0, Math.round(Number(raw))));
    this.controls.talents.starEnergy = value;
    this.setData({ talentStarInput: String(value), talents: view.buildTalentView(this.controls.talents) });
    this.recalc();
    this.persistControls();
  },

  onTalentTap(event) {
    const level = Number(event.currentTarget.dataset.level);
    const id = event.currentTarget.dataset.id;
    if (!Number.isFinite(level) || !id) return;
    const seq = Number(this.controls.talents.sequenceLevel) || 8;
    if (level < seq) return; // 低于生效序列层禁用
    const path = this.controls.talents.path === 'patrol' ? 'patrol' : 'flash';
    if (!this.controls.talents.selections) this.controls.talents.selections = { flash: {}, patrol: {} };
    if (!this.controls.talents.selections[path]) this.controls.talents.selections[path] = {};
    const bag = this.controls.talents.selections[path];
    const key = String(level);
    const arr = Array.isArray(bag[key]) ? bag[key].slice() : [];
    const at = arr.indexOf(id);
    if (at >= 0) arr.splice(at, 1);
    else arr.push(id);
    if (arr.length) bag[key] = arr;
    else delete bag[key];
    this.controls.talents.userAdjusted = true;
    this.setData({ talents: view.buildTalentView(this.controls.talents) });
    this.recalc();
    this.persistControls();
  },

  onSealChange(event) {
    const slot = event.currentTarget.dataset.slot;
    if (!view.SEAL_SLOTS.some((item) => item.slot === slot)) return;
    const index = Number(event.detail && event.detail.value);
    const options = engine.SEALS.filter((seal) => seal.slot === slot);
    const seal = index > 0 ? options[index - 1] : null;
    this.controls.seals[slot] = seal ? seal.id : '';
    this.setData({ seals: view.buildSealsView(this.controls.seals) });
    this.recalc();
    this.persistControls();
  },

  onReset() {
    if (this.data.uploading) return;
    this._uiTouched = true;
    if (this._panelTimer) {
      clearTimeout(this._panelTimer);
      this._panelTimer = null;
    }
    const fresh = view.defaultUi(this.mode, this.profileClass || '');
    // 参考 Web reset：当前 mode 的 UI（含面板）恢复引擎默认；不自动保存到成员档案。
    fresh.player = panelClient.defaultPanel(this.mode);
    this.panels[this.mode] = fresh.player;
    this.controls = fresh;
    this.panelDirty = false;
    this.cachePanel(this.mode);
    try {
      [STORAGE_STATE, STORAGE_STATE_LEGACY].forEach((key) => {
        const all = readStore(key);
        if (all && Object.prototype.hasOwnProperty.call(all, this.mode)) {
          delete all[this.mode];
          writeStore(key, all);
        }
      });
    } catch (error) {
      // 忽略缓存清理失败，当前页仍恢复默认条件。
    }
    this.applyControlsToData({
      targetExtraOpen: false,
      skillAdvancedOpen: false,
      advancedOpen: false,
      segmentDetailOpen: false,
      syncState: '',
      syncText: '',
      panelNote: '已恢复默认条件；面板未自动保存，可点击「保存面板」写入成员档案，否则刷新 / 重进后会重新读取成员档案。',
    }, () => {
      wx.showToast({ title: '已恢复默认计算条件', icon: 'none' });
    });
  },

  /* ------------------------------ 自身属性面板 ------------------------------ */

  togglePanel() {
    this.setData({ panelOpen: !this.data.panelOpen });
  },

  onPanelInput(event) {
    if (this.data.uploading) return;
    const key = event.currentTarget.dataset.key;
    if (!this.panelKeys || this.panelKeys.indexOf(key) < 0) return;
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const patch = { panelSummary: '' };
    patch['panelValues.' + key] = raw;
    this.setData(patch);
    this.controls.player[key] = panelClient.parseInputValue(key, raw);
    this.panelDirty = true;
    this.cachePanel(this.mode);
    this.setData({ panelSummary: panelClient.panelSummary(this.controls.player, this.mode) });
    this.recalc();
    this.scheduleSave();
  },

  onPanelBlur(event) {
    if (this.data.uploading) return;
    const key = event.currentTarget.dataset.key;
    if (!this.panelKeys || this.panelKeys.indexOf(key) < 0) return;
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    const value = panelClient.parseInputValue(key, raw);
    this.controls.player[key] = value;
    const patch = { panelSummary: panelClient.panelSummary(this.controls.player, this.mode) };
    patch['panelValues.' + key] = String(value);
    this.setData(patch);
    this.panelDirty = true;
    this.cachePanel(this.mode);
    this.recalc();
    this.scheduleSave();
  },

  scheduleSave() {
    if (this._panelTimer) clearTimeout(this._panelTimer);
    if (this.data.syncState === 'synced') this.setData({ syncState: 'pending', syncText: '' });
    this._panelTimer = setTimeout(() => {
      this._panelTimer = null;
      this.savePanel(false);
    }, 800);
  },

  flushPendingSave() {
    if (this._panelTimer) {
      clearTimeout(this._panelTimer);
      this._panelTimer = null;
      this.savePanel(false);
    }
  },

  savePanel(manual) {
    const self = this;
    if (this._panelTimer) {
      clearTimeout(this._panelTimer);
      this._panelTimer = null;
    }
    const mode = this.mode;
    const panel = panelClient.snapshotPanel(this.panels[mode], mode);
    this.panelDirty = false;
    this._saveSeq = (this._saveSeq || 0) + 1;
    const seq = this._saveSeq;
    if (manual) this.setData({ syncState: 'saving', syncText: '正在保存…' });

    const previous = this.saveInFlight || Promise.resolve();
    const next = previous.catch(() => undefined).then(() => api.saveDamagePanel(mode, panel)).then(() => {
      if (seq === self._saveSeq) {
        self.setData({ syncState: 'synced', syncText: '已同步到成员档案' });
      }
      return true;
    }).catch((error) => {
      if (seq === self._saveSeq) {
        self.panelDirty = true;
        const message = (error && error.message) || '保存面板失败';
        self.setData({
          syncState: 'error',
          syncText: manual ? ('保存失败：' + message) : '',
        });
        if (manual) wx.showToast({ title: message, icon: 'none' });
      }
      return false;
    });

    this.saveInFlight = next;
    next.then(() => {
      if (self.saveInFlight === next) self.saveInFlight = null;
    });
    return next;
  },

  onSavePanelTap() {
    if (this.data.uploading) {
      wx.showToast({ title: '正在识别截图，请稍候', icon: 'none' });
      return;
    }
    this.savePanel(true).then((ok) => {
      if (ok) wx.showToast({ title: '已保存到成员档案', icon: 'none' });
    });
  },

  onReloadPanel() {
    if (this.panelLoading || this.data.uploading) return;
    if (this._panelTimer) {
      clearTimeout(this._panelTimer);
      this._panelTimer = null;
    }
    const pending = this.panelDirty ? this.savePanel(false) : (this.saveInFlight || Promise.resolve());
    Promise.resolve(pending).catch(() => undefined).then(() => {
      this.loadRemotePanel({ manual: true, force: true });
    });
  },

  loadRemotePanel(options) {
    const opts = options || {};
    if (this.panelLoading) {
      if (opts.manual) wx.showToast({ title: '正在读取成员档案', icon: 'none' });
      return;
    }
    if (!opts.force && (this.panelDirty || this._panelTimer || this.saveInFlight)) {
      if (!opts.manual) return;
    }
    if (!api.getToken || !api.getToken()) {
      if (opts.manual) this.setData({ panelNote: '尚未登录，当前使用本地缓存或默认面板' });
      return;
    }
    this.panelLoading = true;
    if (opts.manual) this.setData({ panelLoading: true, panelNote: '正在读取成员档案…' });

    api.getDamagePanel().then((data) => {
      this.panelLoading = false;
      const payload = data && data.panel && typeof data.panel === 'object' ? data.panel : (data || {});
      const pveRaw = plainPanel(payload.pve);
      const pvpRaw = plainPanel(payload.pvp);
      if (!pveRaw && !pvpRaw) {
        if (opts.manual) {
          this.setData({
            panelLoading: false,
            panelNote: '成员档案暂无可读面板，当前使用本地缓存或默认面板',
          });
        }
        return;
      }
      // 请求期间用户又改了面板：不覆盖正在编辑的内容（手动读取除外）。
      if (!opts.force && (this.panelDirty || this._panelTimer || this.saveInFlight)) {
        if (opts.manual) {
          this.setData({
            panelLoading: false,
            panelNote: '面板刚有改动，已保留当前输入；稍后可再次读取成员档案',
          });
        }
        return;
      }
      if (pveRaw) this.panels.pve = panelClient.mergePanel(this.panels.pve, pveRaw, 'pve');
      if (pvpRaw) this.panels.pvp = panelClient.mergePanel(this.panels.pvp, pvpRaw, 'pvp');
      this.lastPanelLoad = Date.now();
      this.cachePanel('pve');
      this.cachePanel('pvp');
      this.controls.player = this.panels[this.mode];
      const count = panelClient.countValidFields(pveRaw, pvpRaw);
      const extra = {
        panelLoading: false,
        syncState: 'synced',
        syncText: '已同步到成员档案',
      };
      if (opts.manual) extra.panelNote = '已读取成员档案面板（' + count + ' 项有效字段），改动会自动保存';
      this.applyControlsToData(extra);
    }).catch((error) => {
      this.panelLoading = false;
      if (opts.manual) {
        const message = (error && error.message) || '读取成员档案失败';
        this.setData({
          panelLoading: false,
          panelNote: '读取成员档案失败：' + message + '；当前使用本地缓存或默认面板',
        });
      }
    });
  },

  /* ------------------------------ 截图识别 ------------------------------ */

  onChooseImages() {
    if (this.data.uploading) return;
    const remaining = OCR_MAX_IMAGES - this.data.images.length;
    if (remaining <= 0) {
      wx.showToast({ title: '最多选择 3 张属性截图', icon: 'none' });
      return;
    }
    wx.chooseMedia({
      count: remaining,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const files = (res && res.tempFiles) || [];
        if (!files.length) return;
        const images = this.data.images.slice();
        files.forEach((file) => {
          if (images.length >= OCR_MAX_IMAGES) return;
          const path = file.tempFilePath || file.path || '';
          if (!path) return;
          this.imageSeq += 1;
          const name = file.name || panelClient.fileNameFromPath(path) || ('截图 ' + this.imageSeq);
          images.push({ id: 'img-' + this.imageSeq, path, name, size: Number(file.size) || 0 });
        });
        this.setData({ images: images.slice(0, OCR_MAX_IMAGES), ocrError: '', ocrNotice: '' });
      },
      fail: (error) => {
        const message = (error && error.errMsg) || '';
        if (message.indexOf('cancel') >= 0) return;
        wx.showToast({ title: '选择图片失败，请重试', icon: 'none' });
      },
    });
  },

  onRemoveImage(event) {
    if (this.data.uploading) return;
    const index = Number(event.currentTarget.dataset.index);
    if (!Number.isFinite(index)) return;
    const images = this.data.images.slice();
    images.splice(index, 1);
    this.setData({ images, ocrError: '', ocrNotice: '' });
  },

  buildDataUrl(path, base64) {
    return 'data:' + panelClient.mimeForPath(path) + ';base64,' + base64;
  },

  readBase64(path) {
    return new Promise((resolve, reject) => {
      try {
        wx.getFileSystemManager().readFile({
          filePath: path,
          encoding: 'base64',
          success: (res) => resolve(res && res.data ? String(res.data) : ''),
          fail: () => reject(new Error('图片读取失败，请重新选择')),
        });
      } catch (error) {
        reject(new Error('当前环境不支持读取图片'));
      }
    });
  },

  compressImage(src) {
    return new Promise((resolve, reject) => {
      if (typeof wx.compressImage !== 'function') {
        reject(new Error('图片超过 8MB 且当前环境不支持压缩，请重新截图后再试'));
        return;
      }
      wx.compressImage({
        src,
        quality: 60,
        success: (res) => resolve((res && res.tempFilePath) || src),
        fail: () => reject(new Error('图片压缩失败，请重新截图后再试')),
      });
    });
  },

  readImageDataUrl(path, index) {
    const label = '第 ' + (index + 1) + ' 张图片';
    return this.readBase64(path).then((base64) => {
      if (!base64) throw new Error(label + '读取失败，请重新选择');
      const dataUrl = this.buildDataUrl(path, base64);
      if (dataUrl.length <= MAX_IMAGE_DATA_URL) return dataUrl;
      return this.compressImage(path).then((nextPath) => this.readBase64(nextPath)).then((nextBase64) => {
        if (!nextBase64) throw new Error(label + '压缩后读取失败，请重新选择');
        const compressed = this.buildDataUrl(nextPath, nextBase64);
        if (compressed.length > MAX_IMAGE_DATA_URL) {
          throw new Error(label + '超过 8MB，请压缩或重新截图后再试');
        }
        return compressed;
      });
    });
  },

  waitForPendingPanelSave() {
    if (this._panelTimer) {
      clearTimeout(this._panelTimer);
      this._panelTimer = null;
      return this.savePanel(false).then(() => undefined, () => undefined);
    }
    if (this.saveInFlight) return this.saveInFlight.then(() => undefined, () => undefined);
    return Promise.resolve();
  },

  onRecognize() {
    if (this.data.uploading) return;
    if (!this.data.images.length) {
      wx.showToast({ title: '请先添加属性截图', icon: 'none' });
      return;
    }
    const images = this.data.images.slice();
    this.setData({ uploading: true, ocrError: '', ocrNotice: '' });

    // 先让在途手改保存落地，避免旧 PUT 在 OCR 入库后覆盖识别结果。
    this.waitForPendingPanelSave().then(() => {
      const urls = [];
      let chain = Promise.resolve();
      images.forEach((image, index) => {
        chain = chain.then(() => this.readImageDataUrl(image.path, index)).then((url) => {
          urls.push(url);
          const total = urls.reduce((sum, item) => sum + item.length, 0);
          if (total > MAX_TOTAL_DATA_URL) {
            throw new Error('截图总大小超过 18MB，请压缩或减少张数后重试');
          }
        });
      });
      return chain.then(() => api.recognizeDamagePanel(urls));
    }).then((data) => {
      this.applyOcrResult(data);
    }).catch((error) => {
      const message = (error && error.message) || '截图识别失败，请重试或手动填写面板';
      this.setData({ uploading: false, ocrError: message });
    });
  },

  applyOcrResult(data) {
    const payload = data && typeof data === 'object' ? data : {};
    const panel = plainPanel(payload.panel) || {};
    const pveRaw = plainPanel(payload.pve) || plainPanel(panel.pve);
    const pvpRaw = plainPanel(payload.pvp) || plainPanel(panel.pvp);
    const recognized = plainPanel(payload.recognized);
    const recognizedCount = recognized ? Object.keys(recognized).length : 0;
    const mergedCount = panelClient.countValidFields(pveRaw, pvpRaw);
    const count = recognizedCount || mergedCount;
    if (!count) {
      throw new Error('未识别到面板属性，请换个角度重新截图或手动填写');
    }
    if (pveRaw) this.panels.pve = panelClient.mergePanel(this.panels.pve, pveRaw, 'pve');
    if (pvpRaw) this.panels.pvp = panelClient.mergePanel(this.panels.pvp, pvpRaw, 'pvp');
    this.cachePanel('pve');
    this.cachePanel('pvp');
    this.controls.player = this.panels[this.mode];

    if (this._panelTimer) {
      clearTimeout(this._panelTimer);
      this._panelTimer = null;
    }
    this._saveSeq = (this._saveSeq || 0) + 1;
    this.panelDirty = false;

    const message = '已识别 ' + count + ' 项并保存到成员档案；数字有误可直接修改输入框，改动会自动保存';
    this.applyControlsToData({
      uploading: false,
      images: [],
      ocrError: '',
      ocrNotice: message,
      panelNote: '',
      syncState: 'synced',
      syncText: '已同步到成员档案',
    });
  },
});

function plainPanel(source) {
  return source && typeof source === 'object' && !Array.isArray(source) ? source : null;
}
