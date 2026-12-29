const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

const RESULT_META = {
  win: { label: '胜利', tone: 'win' },
  loss: { label: '失败', tone: 'loss' },
  draw: { label: '平局', tone: 'draw' },
  unknown: { label: '未记录', tone: 'unknown' }
};

function sortByDateDesc(rows) {
  return rows.slice().sort((left, right) =>
    String(right.date || '').localeCompare(String(left.date || ''))
  );
}

function decorateBattle(row) {
  const source = row || {};
  const key = String(source.result || '').trim().toLowerCase();
  const meta = RESULT_META[key] || RESULT_META.unknown;
  return Object.assign({}, source, {
    resultLabel: meta.label,
    resultTone: meta.tone,
    nameText: source.name || '未命名战斗',
    dateText: source.date || '未记录',
    typeText: source.type || '未记录',
    opponentText: source.opponent || '未记录'
  });
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    battles: []
  },

  onLoad() {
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

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadBattles(true);
  },

  init() {
    api.requirePage('dragon').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadBattles();
    });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadBattles();
  },

  loadBattles(fromPullDown) {
    if (this.data.battles.length) {
      this.setData({ error: '' });
    } else {
      this.setData({ loading: true, error: '' });
    }

    return api.getBattleRecords()
      .then((rows) => {
        const battles = sortByDateDesc(Array.isArray(rows) ? rows : []).map(decorateBattle);
        this.setData({ loading: false, error: '', battles });
      })
      .catch((error) => {
        if (this.data.battles.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '战斗记录加载失败，请稍后重试',
            battles: []
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  }
});
