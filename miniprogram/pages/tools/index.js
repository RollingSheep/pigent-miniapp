const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

const TOOLS = [
  {
    id: 'damage',
    title: '伤害计算',
    desc: '学徒 / 魔女 9 模块 · 旧版占卜家',
    icon: '/assets/Swords-mint.png',
    color: 'aqua',
    url: '/pages/damage-tools/index'
  },
  {
    id: 'growth',
    title: '成本计算',
    desc: '养成成本与资源',
    icon: '/assets/Settings2-blue.png',
    color: 'ice',
    url: '/pages/growth/index'
  },
  {
    id: 'guides',
    title: '攻略 / 推荐配置',
    desc: '职业攻略与配置',
    icon: '/assets/Route-mint.png',
    color: 'aqua',
    url: '/pages/guides/index'
  },
  {
    id: 'battles',
    title: '战斗记录',
    desc: '历史战斗与战绩',
    icon: '/assets/ClipboardCheck-blue.png',
    color: 'ice',
    url: '/pages/battles/index'
  },
  {
    id: 'stand',
    title: '替身面板',
    desc: '六轴评分与资料',
    icon: '/assets/UserRound-gray.png',
    color: 'lav',
    url: '/pages/stand/index'
  },
  {
    id: 'dragon',
    title: '猎龙分线',
    desc: '查看分线安排',
    icon: '/assets/Compass-gray.png',
    color: 'ice',
    url: '/pages/dragon/index'
  }
];

function visibleTools(session) {
  const pages = session && Array.isArray(session.pages) ? session.pages : [];
  return TOOLS.filter((item) => item.id !== 'guides' || pages.indexOf('guides') >= 0);
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    entries: []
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

  onPullDownRefresh() {
    this.init(true);
  },

  init(fromPullDown) {
    this.setData({ loading: true, error: '' });
    return api.requirePage('dragon')
      .then((session) => {
        if (!session) return null;
        this.session = session;
        this.setData({
          loading: false,
          navTabs: api.sessionTabs(session),
          entries: visibleTools(session)
        });
        return session;
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '工具列表加载失败',
          entries: []
        });
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  onRetry() {
    this.init();
  },

  openTool(event) {
    const url = event.currentTarget.dataset.url;
    if (!url) return;
    wx.navigateTo({
      url,
      fail: () => {
        wx.showToast({ title: '无法打开该工具', icon: 'none' });
      }
    });
  }
});
