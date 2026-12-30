const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');
const engine = require('../../utils/damage-engine.js');
const panelClient = require('../../utils/damage-panel-client.js');

// 原生伤害计算页使用独立存储 key，避免与旧版 WebView 计算器页的数据冲突。
const STORAGE_STATE = 'pigent_damage_calc_v2_state';
const STORAGE_PANEL_PREFIX = 'pigent_damage_calc_v2_panel_';
const OCR_MAX_IMAGES = 3;
// 与后端 damage-tools.ts 的上限对齐：单张 data URL ≤ 8,000,000 字符、合计 ≤ 18,000,000 字符。
const MAX_IMAGE_DATA_URL = 8000000;
const MAX_TOTAL_DATA_URL = 18000000;

const CLASS_OPTIONS = [
  { id: 'apprentice', label: '学徒' },
  { id: 'witch', label: '魔女' },
];

const ATTACK_MODE_OPTIONS = [
  { id: 'mid', label: '区间中点' },
  { id: 'min', label: '攻击下限' },
  { id: 'max', label: '攻击上限' },
];

const PVE_TARGET_IDS = ['hardEmperor', 'standardBoss', 'chaosFairyTale', 'redemptionTempleUpper', 'redemptionTempleLower', 'custom'];
const PVP_TARGET_IDS = ['standardPlayer', 's2MidPlayer', 's2HighPlayer', 'custom'];

const FLAG_DEFS = [
  { key: 'studyBuff', label: '研习 Buff', desc: '技能研习增益' },
  { key: 'footprintBuff', label: '足迹', desc: '足迹增益' },
  { key: 'starryInvite', label: '星空之邀', desc: '星空之邀增益' },
  { key: 'groupStarCage', label: '群星囚笼', desc: '群星囚笼增益' },
];

const TARGET_HINTS = {
  hardEmperor: '困难大帝木桩：等级参与战斗等级换算，属性取最近标准首领表项。',
  standardBoss: '标准首领模板：按输入等级取最近内置表项。',
  chaosFairyTale: '错乱童话（普通）：使用内置固定首领属性，等级仅作展示。',
  redemptionTempleUpper: '救赎圣殿上卷（普通）：使用内置固定首领属性，等级仅作展示。',
  redemptionTempleLower: '救赎圣殿下卷（普通）：使用内置固定首领属性，等级仅作展示。',
  standardPlayer: '标准玩家模板：按输入等级取最近内置玩家表项。',
  s2MidPlayer: 'S2 赛季中战玩家模板：使用内置固定属性。',
  s2HighPlayer: 'S2 赛季高战玩家模板：使用内置固定属性。',
  custom: '自定义目标：引擎按标准首领模板与输入等级换算数值（未提供逐项目标属性编辑）。',
};

function rankForSkill(skillId) {
  const skill = (engine.SKILLS || []).find((item) => item.id === skillId);
  const raw = Number(skill && skill.rank);
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  return Math.min(4, Math.max(1, Math.round(raw)));
}

function skillsFor(classId) {
  const wanted = classId === 'witch' ? 'witch' : 'apprentice';
  return (engine.SKILLS || [])
    .filter((skill) => (skill.classId || 'apprentice') === wanted && skill.id !== 'custom')
    .map((skill) => ({
      id: skill.id,
      name: skill.name,
      classId: skill.classId || 'apprentice',
      cooldownSeconds: Number(skill.cooldownSeconds) || 0,
      rank: Number(skill.rank) || 0,
    }));
}

function targetsFor(mode) {
  const ids = mode === 'pvp' ? PVP_TARGET_IDS : PVE_TARGET_IDS;
  return ids
    .filter((id) => Boolean(engine.TARGET_LABELS && engine.TARGET_LABELS[id]))
    .map((id) => ({ id, name: engine.TARGET_LABELS[id] }));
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

function defaultControls(mode) {
  const state = engine.createDamageState(mode, {});
  return {
    classId: state.skill.classId === 'witch' ? 'witch' : 'apprentice',
    skillId: state.skill.id,
    skillLevel: state.skill.level,
    studyBuff: false,
    footprintBuff: false,
    starryInvite: false,
    groupStarCage: false,
    rank: rankForSkill(state.skill.id),
    attackMode: state.attackMode || 'mid',
    targetPreset: state.target.preset,
    targetLevel: state.target.level,
  };
}

function plainPanel(source) {
  return source && typeof source === 'object' && !Array.isArray(source) ? source : null;
}

function formatPercent(value, digits) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return (n * 100).toFixed(digits === undefined ? 1 : digits) + '%';
}

Page({
  data: {
    theme: '',
    mode: 'pve',
    isPve: true,
    pageTitle: '桩子测试',
    classOptions: CLASS_OPTIONS,
    classId: 'apprentice',
    skillNames: [],
    skillIndex: 0,
    skillId: '',
    skillName: '',
    skillCooldownText: '0',
    skillLevel: '49',
    skillLevelDisplay: '49',
    flags: [],
    isRecordExile: false,
    rank: '1',
    attackModeOptions: ATTACK_MODE_OPTIONS,
    attackMode: 'mid',
    targetNames: [],
    targetIndex: 0,
    targetPreset: '',
    targetName: '',
    targetLevel: '100',
    targetMaxLevel: engine.TARGET_MAX_LEVEL || 500,
    targetHint: '',
    panelOpen: true,
    panelSections: [],
    panelValues: {},
    panelFieldCount: 0,
    panelSummary: '',
    panelLoading: false,
    panelNote: '',
    syncState: '',
    syncText: '',
    heroLabel: '连招期望秒伤',
    heroTag: '',
    heroValue: '—',
    heroSub: '',
    singleValue: '—',
    singleSub: '',
    comboName: '三星云一键连招',
    comboDurationText: '240',
    comboTotalText: '—',
    comboDpsText: '—',
    studyCoverageText: '—',
    targetText: '',
    statusText: '',
    statusWarn: false,
    engineVersion: '',
    images: [],
    uploading: false,
    ocrError: '',
    ocrNotice: '',
  },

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
    this.panelLoading = false;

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
    });
    this.applyControlsToData({}, () => {
      this.ready = true;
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
    const controls = defaultControls(this.mode);
    let saved = null;
    try {
      saved = wx.getStorageSync(STORAGE_STATE);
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
    const stored = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved[this.mode] : null;
    if (!stored || typeof stored !== 'object') return controls;

    const classId = stored.classId === 'witch' ? 'witch' : 'apprentice';
    const skills = skillsFor(classId);
    if (skills.length) {
      controls.classId = classId;
      const wanted = skills.find((skill) => skill.id === stored.skillId);
      controls.skillId = wanted ? wanted.id : skills[0].id;
    }
    controls.skillLevel = clampSkillLevel(stored.skillLevel, controls.skillLevel);
    controls.studyBuff = Boolean(stored.studyBuff);
    controls.footprintBuff = Boolean(stored.footprintBuff);
    controls.starryInvite = Boolean(stored.starryInvite);
    controls.groupStarCage = Boolean(stored.groupStarCage);
    controls.rank = clampRank(stored.rank, rankForSkill(controls.skillId));
    if (['mid', 'min', 'max'].indexOf(stored.attackMode) >= 0) controls.attackMode = stored.attackMode;
    const targets = targetsFor(this.mode);
    if (targets.some((item) => item.id === stored.targetPreset)) controls.targetPreset = stored.targetPreset;
    controls.targetLevel = clampTargetLevel(stored.targetLevel, controls.targetLevel);
    return controls;
  },

  persistControls() {
    const controls = this.controls;
    const record = {
      classId: controls.classId,
      skillId: controls.skillId,
      skillLevel: controls.skillLevel,
      studyBuff: controls.studyBuff,
      footprintBuff: controls.footprintBuff,
      starryInvite: controls.starryInvite,
      groupStarCage: controls.groupStarCage,
      rank: controls.rank,
      attackMode: controls.attackMode,
      targetPreset: controls.targetPreset,
      targetLevel: controls.targetLevel,
    };
    try {
      let saved = wx.getStorageSync(STORAGE_STATE);
      if (typeof saved === 'string' && saved) {
        try {
          saved = JSON.parse(saved);
        } catch (error) {
          saved = null;
        }
      }
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
      saved[this.mode] = record;
      wx.setStorageSync(STORAGE_STATE, saved);
    } catch (error) {
      // 本地缓存失败不影响实时计算。
    }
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
    const skills = skillsFor(controls.classId);
    let skillIndex = skills.findIndex((skill) => skill.id === controls.skillId);
    let skill = skills[skillIndex];
    if (!skill) {
      skillIndex = 0;
      skill = skills[0] || { id: controls.skillId, name: '', cooldownSeconds: 0, rank: 0 };
      controls.skillId = skill.id;
      controls.classId = skill.classId || 'apprentice';
    }
    const targets = targetsFor(this.mode);
    let targetIndex = targets.findIndex((item) => item.id === controls.targetPreset);
    if (targetIndex < 0) {
      targetIndex = 0;
      controls.targetPreset = targets[0] ? targets[0].id : controls.targetPreset;
    }
    const target = targets[targetIndex] || { id: controls.targetPreset, name: '' };
    const flags = FLAG_DEFS.map((item) => ({
      key: item.key,
      label: item.label,
      desc: item.desc,
      on: Boolean(controls[item.key]),
    }));

    const patch = Object.assign({
      mode: this.mode,
      isPve: this.isPve,
      pageTitle: this.pageTitle,
      classId: controls.classId,
      skillNames: skills.map((item) => item.name),
      skillIndex,
      skillId: controls.skillId,
      skillName: skill.name,
      skillCooldownText: String(Number(skill.cooldownSeconds) || 0),
      skillLevel: String(controls.skillLevel),
      skillLevelDisplay: String(controls.skillLevel),
      flags,
      isRecordExile: controls.skillId === 'record_exile',
      rank: String(controls.rank),
      attackMode: controls.attackMode,
      targetNames: targets.map((item) => item.name),
      targetIndex,
      targetPreset: controls.targetPreset,
      targetName: target.name,
      targetLevel: String(controls.targetLevel),
      targetMaxLevel: engine.TARGET_MAX_LEVEL || 500,
      targetHint: TARGET_HINTS[controls.targetPreset] || '按引擎内置目标模板换算。',
      panelValues: panelClient.toInputValues(controls.player, this.mode),
      panelSections: this.panelSections,
      panelFieldCount: this.panelFieldCount,
      panelSummary: panelClient.panelSummary(controls.player, this.mode),
      heroTag: this.isPve ? '默认突出 · 连招' : '默认突出 · 期望秒伤',
    }, extra || {});
    this.setData(patch, () => {
      this.recalc();
      if (typeof callback === 'function') callback();
    });
  },

  buildState() {
    const controls = this.controls;
    const skill = {
      id: controls.skillId,
      level: controls.skillLevel,
      studyBuff: Boolean(controls.studyBuff),
      footprintBuff: Boolean(controls.footprintBuff),
      starryInvite: Boolean(controls.starryInvite),
      groupStarCage: Boolean(controls.groupStarCage),
    };
    if (controls.skillId === 'record_exile') skill.rank = controls.rank;
    return engine.createDamageState(this.mode, {
      player: controls.player,
      skill,
      attackMode: controls.attackMode,
      targetPreset: controls.targetPreset,
      targetLevel: controls.targetLevel,
    });
  },

  recalc() {
    let patch;
    try {
      const state = this.buildState();
      const result = engine.calculateDamageState(state, this.mode);
      const combo = engine.calculateComboSimulation(state, this.mode);
      const skill = state.skill || {};
      const target = state.target || {};
      const singleValue = panelClient.formatNumber(result.totalDamage, 2);
      const comboDps = panelClient.formatNumber(combo.dps, 1);
      const comboTotal = panelClient.formatNumber(combo.totalDamage, 0);
      const comboDuration = panelClient.formatNumber(combo.durationSeconds, 0);
      const cooldown = Number(result.cooldownSeconds || skill.cooldownSeconds || 0);
      const valid = result.valid !== false;
      const targetLabel = (engine.TARGET_LABELS && engine.TARGET_LABELS[target.preset]) || target.preset || this.data.targetName;
      patch = {
        heroLabel: '连招期望秒伤',
        heroTag: this.isPve ? '默认突出 · 连招' : '默认突出 · 期望秒伤',
        heroValue: comboDps,
        heroSub: (combo.comboName || '三星云一键连招') + ' · ' + comboDuration + ' 秒 · 模拟总伤害 ' + comboTotal,
        singleValue,
        singleSub: (skill.name || this.data.skillName) + ' · ' + panelClient.formatNumber(skill.level, 0) + ' 级 · 冷却 '
          + panelClient.formatNumber(cooldown, 0) + ' 秒 · 单次完整结算',
        comboName: combo.comboName || '三星云一键连招',
        comboDurationText: comboDuration,
        comboTotalText: comboTotal,
        comboDpsText: comboDps,
        studyCoverageText: formatPercent(combo.studyCoverage, 1),
        skillLevelDisplay: String(skill.level),
        skillCooldownText: panelClient.formatNumber(cooldown, 0),
        targetText: (targetLabel || '目标') + ' · ' + panelClient.formatNumber(target.level, 0) + ' 级',
        statusText: valid ? '计算正常 · 结果随当前面板 / 技能 / 目标实时更新' : '当前输入无效，请检查技能等级或面板数值',
        statusWarn: !valid,
        engineVersion: engine.ENGINE_VERSION || '',
        rawSingle: result.totalDamage,
        rawComboDps: combo.dps,
        rawComboTotal: combo.totalDamage,
      };
    } catch (error) {
      patch = {
        heroLabel: '连招期望秒伤',
        heroValue: '—',
        heroSub: '计算失败，请检查输入',
        singleValue: '—',
        singleSub: '',
        comboTotalText: '—',
        comboDpsText: '—',
        comboDurationText: '—',
        studyCoverageText: '—',
        statusText: (error && error.message) || '计算失败，请检查输入',
        statusWarn: true,
        rawSingle: null,
        rawComboDps: null,
        rawComboTotal: null,
      };
    }
    this.setData(patch);
  },

  /* ------------------------------ 技能与目标 ------------------------------ */

  onClassTap(event) {
    const id = event.currentTarget.dataset.id;
    if (id !== 'apprentice' && id !== 'witch') return;
    if (id === this.controls.classId) return;
    const skills = skillsFor(id);
    if (!skills.length) return;
    this.controls.classId = id;
    this.controls.skillId = skills[0].id;
    this.controls.rank = rankForSkill(this.controls.skillId);
    this.applyControlsToData();
    this.persistControls();
  },

  onSkillChange(event) {
    const index = Number(event.detail && event.detail.value);
    const skills = skillsFor(this.controls.classId);
    const skill = skills[index];
    if (!skill) return;
    this.controls.skillId = skill.id;
    this.controls.rank = rankForSkill(skill.id);
    this.applyControlsToData();
    this.persistControls();
  },

  onSkillLevelInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.skillLevel = clampSkillLevel(raw, this.controls.skillLevel);
    this.setData({ skillLevel: raw, skillLevelDisplay: String(this.controls.skillLevel) });
    this.recalc();
    this.persistControls();
  },

  onSkillLevelBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.skillLevel = clampSkillLevel(raw, this.controls.skillLevel);
    this.setData({
      skillLevel: String(this.controls.skillLevel),
      skillLevelDisplay: String(this.controls.skillLevel),
    });
    this.recalc();
    this.persistControls();
  },

  onToggleFlag(event) {
    const key = event.currentTarget.dataset.key;
    if (!FLAG_DEFS.some((item) => item.key === key)) return;
    this.controls[key] = !this.controls[key];
    const flags = (this.data.flags || []).map((item) => (
      item.key === key ? Object.assign({}, item, { on: this.controls[key] }) : item
    ));
    const patch = { flags };
    patch[key] = this.controls[key];
    this.setData(patch);
    this.recalc();
    this.persistControls();
  },

  onRankInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.rank = clampRank(raw, this.controls.rank);
    this.setData({ rank: raw });
    this.recalc();
    this.persistControls();
  },

  onRankBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.rank = clampRank(raw, this.controls.rank);
    this.setData({ rank: String(this.controls.rank) });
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

  onTargetChange(event) {
    const index = Number(event.detail && event.detail.value);
    const targets = targetsFor(this.mode);
    const target = targets[index];
    if (!target) return;
    this.controls.targetPreset = target.id;
    // 与 Web 一致：切到非自定义预设时回到该预设的默认等级；自定义保留当前等级。
    const presetLevels = engine.DEFAULT_TARGET_LEVELS || {};
    if (target.id !== 'custom' && presetLevels[target.id] !== undefined) {
      this.controls.targetLevel = clampTargetLevel(presetLevels[target.id], this.controls.targetLevel);
    }
    this.applyControlsToData();
    this.persistControls();
  },

  onTargetLevelInput(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.targetLevel = clampTargetLevel(raw, this.controls.targetLevel);
    this.setData({ targetLevel: raw });
    this.recalc();
    this.persistControls();
  },

  onTargetLevelBlur(event) {
    const raw = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.controls.targetLevel = clampTargetLevel(raw, this.controls.targetLevel);
    // 表驱动预设按最近可用表项取值（如 standardBoss 输入 120 → 引擎实际取 100）；失焦后回显实际等级。
    try {
      const state = this.buildState();
      const actual = Number(state.target && state.target.level);
      if (Number.isFinite(actual) && actual >= 1) this.controls.targetLevel = actual;
    } catch (error) {
      // 计算失败时保留用户输入，结果区会展示错误。
    }
    this.setData({ targetLevel: String(this.controls.targetLevel) });
    this.recalc();
    this.persistControls();
  },

  onReset() {
    if (this.data.uploading) return;
    const fresh = defaultControls(this.mode);
    fresh.player = this.controls.player;
    this.controls = fresh;
    try {
      let saved = wx.getStorageSync(STORAGE_STATE);
      if (typeof saved === 'string' && saved) {
        try {
          saved = JSON.parse(saved);
        } catch (error) {
          saved = null;
        }
      }
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        delete saved[this.mode];
        wx.setStorageSync(STORAGE_STATE, saved);
      }
    } catch (error) {
      // 忽略缓存清理失败，当前页仍恢复默认条件。
    }
    this.applyControlsToData({}, () => {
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
