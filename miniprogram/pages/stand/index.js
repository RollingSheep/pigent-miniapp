const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

/** 与 Web 替身面板 STAND_AXES 保持一致。 */
const STAND_AXES = [
  { key: 'destructive', label: '破坏力' },
  { key: 'speed', label: '速度' },
  { key: 'range', label: '射程' },
  { key: 'durability', label: '持久力' },
  { key: 'precision', label: '精密性' },
  { key: 'growth', label: '成长性' }
];

/** 没有分数时按等级回退：与 Web 面板 A–E 的基值（5/4/3/2/1）一致。 */
const GRADE_PERCENT = { A: 100, B: 80, C: 60, D: 40, E: 20 };

function pad(value) {
  return String(value).padStart(2, '0');
}

/** 统一显示为 YYYY-MM-DD HH:mm；无时区的后端时间串保持原值，带时区的换算为北京时间。 */
function timeLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const plain = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(text);
  if (plain && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    return plain[1] + '-' + plain[2] + '-' + plain[3] + ' ' + plain[4] + ':' + plain[5];
  }
  const ms = /^\d{10}$/.test(text)
    ? Number(text) * 1000
    : (/^\d{13}$/.test(text) ? Number(text) : Date.parse(text));
  if (!Number.isFinite(ms)) return text;
  return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
}

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function buildAxes(stand) {
  const scores = stand && stand.scores && typeof stand.scores === 'object' ? stand.scores : {};
  return STAND_AXES.map((axis) => {
    const rawGrade = stand ? stand[axis.key] : '';
    const grade = rawGrade === null || rawGrade === undefined ? '' : String(rawGrade).trim().toUpperCase();
    const knownGrade = Object.prototype.hasOwnProperty.call(GRADE_PERCENT, grade);
    const rawScore = scores[axis.key];
    const hasScore = rawScore !== null
      && rawScore !== undefined
      && rawScore !== ''
      && Number.isFinite(Number(rawScore));
    return {
      key: axis.key,
      label: axis.label,
      grade: grade || '—',
      hasScore,
      scoreText: hasScore ? String(Math.round(Number(rawScore))) : '',
      percent: hasScore ? clampPercent(rawScore) : (knownGrade ? GRADE_PERCENT[grade] : 0)
    };
  });
}

/** 对齐 Web paintStand 实际读取的字段：stand、quote、comment、battles、at、各轴等级与 scores。 */
function standView(payload) {
  const data = payload || {};
  const stand = data.stand && typeof data.stand === 'object' ? data.stand : null;
  return {
    memberId: data.memberId ? String(data.memberId) : '',
    name: String(data.name || ''),
    path: String(data.path || ''),
    hasStand: Boolean(stand),
    stand,
    standName: stand && stand.stand ? String(stand.stand) : '',
    quote: stand && stand.quote ? String(stand.quote) : '',
    comment: stand && stand.comment ? String(stand.comment) : '',
    battlesText: stand && stand.battles ? String(stand.battles) + ' 场战绩' : '',
    standTimeText: stand ? timeLabel(stand.at) : '',
    axes: stand ? buildAxes(stand) : []
  };
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    loaded: false,
    name: '',
    path: '',
    hasStand: false,
    stand: null,
    standName: '',
    quote: '',
    comment: '',
    battlesText: '',
    standTimeText: '',
    axes: [],
    refreshing: false,
    actionError: ''
  },

  onLoad() {
    this.init();
  },

  onShow() {
    this.syncTheme();
    if (this.session && !this.data.refreshing && !this.loadingStand) {
      // 已有缓存时静默刷新；首次加载/加载失败后仍走完整加载态。
      this.loadStand({ silent: this.data.loaded });
    }
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  onPullDownRefresh() {
    if (!this.session || this.data.refreshing) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadStand({ fromPullDown: true });
  },

  init() {
    api.requirePage('dragon').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadStand();
    });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadStand();
  },

  /** 读取缓存（不使用 AI）；返回 Promise 便于外部串联。 */
  loadStand(options) {
    const opts = options || {};
    if (this.loadingStand) {
      if (opts.fromPullDown) wx.stopPullDownRefresh();
      return Promise.resolve();
    }

    const token = (this.standToken || 0) + 1;
    this.standToken = token;
    this.loadingStand = true;

    if (this.data.loaded) {
      this.setData({ error: '' });
    } else {
      this.setData({ loading: true, error: '' });
    }

    return api.getMyStand()
      .then((data) => {
        if (this.standToken !== token) return;
        this.setData(Object.assign({
          loading: false,
          loaded: true,
          error: '',
          actionError: ''
        }, standView(data)));
      })
      .catch((error) => {
        if (this.standToken !== token) return;
        const message = (error && error.message) || '替身面板加载失败，请稍后重试';
        if (this.data.loaded) {
          this.setData({ loading: false });
          if (!opts.silent) wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({ loading: false, error: message });
        }
      })
      .then(() => {
        if (this.standToken === token) this.loadingStand = false;
        if (opts.fromPullDown) wx.stopPullDownRefresh();
      });
  },

  /** 生成/重新生成本人替身评估（会调用 AI）。 */
  onRefresh() {
    if (this.data.refreshing) return;
    if (!this.session) {
      this.init();
      return;
    }

    const hadStand = this.data.hasStand;
    const token = (this.standToken || 0) + 1;
    this.standToken = token;
    this.loadingStand = false;
    this.setData({ refreshing: true, actionError: '' });

    return api.refreshMyStand()
      .then((data) => {
        if (this.standToken !== token) return;
        const view = standView(data);
        if (!view.hasStand) {
          if (hadStand) {
            this.setData({ refreshing: false });
            wx.showModal({
              title: '重新生成失败',
              content: '未获取到新的替身评估，已保留原数据',
              showCancel: false,
              confirmText: '知道了'
            });
          } else {
            this.setData({ refreshing: false, actionError: '未获取到替身评估，请稍后重试' });
          }
          return;
        }
        this.setData(Object.assign({
          refreshing: false,
          loading: false,
          loaded: true,
          error: '',
          actionError: ''
        }, view));
        wx.showToast({ title: hadStand ? '已重新生成' : '替身评估已生成', icon: 'success' });
      })
      .catch((error) => {
        if (this.standToken !== token) return;
        const message = (error && error.message) || '替身评估生成失败，请稍后重试';
        if (hadStand) {
          this.setData({ refreshing: false });
          wx.showModal({
            title: '重新生成失败',
            content: message,
            showCancel: false,
            confirmText: '知道了'
          });
        } else {
          this.setData({ refreshing: false, actionError: message });
        }
      });
  }
});
