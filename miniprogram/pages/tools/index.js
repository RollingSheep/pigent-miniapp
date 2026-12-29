const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

const TOOLS = [
  {
    id: 'damage',
    title: '伤害计算',
    desc: '计算输出与伤害收益',
    icon: '/assets/Swords-mint.png',
    color: 'aqua',
    url: '/pages/damage/index'
  },
  {
    id: 'growth',
    title: '成本计算',
    desc: '估算养成成本与资源投入',
    icon: '/assets/Settings2-blue.png',
    color: 'ice',
    url: '/pages/growth/index'
  },
  {
    id: 'guides',
    title: '攻略 / 推荐配置',
    desc: '查看职业攻略与推荐配置',
    icon: '/assets/Route-mint.png',
    color: 'aqua',
    url: '/pages/guides/index'
  },
  {
    id: 'battles',
    title: '战斗记录',
    desc: '查看历史战斗与战绩',
    icon: '/assets/ClipboardCheck-blue.png',
    color: 'ice',
    url: '/pages/battles/index'
  },
  {
    id: 'stand',
    title: '替身面板',
    desc: '查看替身资料与面板',
    icon: '/assets/UserRound-gray.png',
    color: 'lav',
    url: '/pages/stand/index'
  }
];

// 只读查询 / 资料入口：全部按当前账号的 session.pages 过滤，无权限则不展示。
const LOOKUP_TOOLS = [
  {
    id: 'dragon',
    title: '分线查询',
    desc: '查看旧猎龙只读分线信息',
    icon: '/assets/Compass-gray.png',
    color: 'ice',
    url: '/pages/dragon/index'
  },
  {
    id: 'rank',
    title: '俱乐部总榜',
    desc: '查看竞技榜单与俱乐部排名',
    icon: '/assets/Trophy-mint.png',
    color: 'aqua',
    url: '/pages/rank/index'
  },
  {
    id: 'members',
    title: '成员名录',
    desc: '浏览俱乐部成员名单',
    icon: '/assets/Users-mint.png',
    color: 'aqua',
    url: '/pages/members/index'
  },
  {
    id: 'audit',
    title: '出勤核对',
    desc: '核对活动出勤与签到记录',
    icon: '/assets/ClipboardCheck-blue.png',
    color: 'ice',
    url: '/pages/audit/index'
  },
  {
    id: 'allies',
    title: '盟友名录',
    desc: '查看盟友俱乐部与联系人',
    icon: '/assets/Handshake-lilac.png',
    color: 'lav',
    url: '/pages/allies/index'
  },
  {
    id: 'activities',
    title: '活动报名 / 签到',
    desc: '报名活动并完成签到',
    icon: '/assets/CalendarDays-blue.png',
    color: 'ice',
    url: '/pages/activities/index'
  },
  {
    id: 'announcements',
    title: '俱乐部公告',
    desc: '查看俱乐部最新公告',
    icon: '/assets/Bell-mint.png',
    color: 'aqua',
    url: '/pages/announcements/index'
  },
  {
    id: 'results',
    title: '活动结果名单',
    desc: '查看活动结果与获奖名单',
    icon: '/assets/Trophy-orange.png',
    color: 'peach',
    url: '/pages/results/index'
  }
];

function visibleTools(session) {
  const pages = session && Array.isArray(session.pages) ? session.pages : [];
  return TOOLS.filter((item) => item.id !== 'guides' || pages.indexOf('guides') >= 0);
}

function visibleLookupTools(session) {
  const pages = session && Array.isArray(session.pages) ? session.pages : [];
  return LOOKUP_TOOLS.filter((item) => pages.indexOf(item.id) >= 0);
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    entries: [],
    lookupEntries: []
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
          entries: visibleTools(session),
          lookupEntries: visibleLookupTools(session)
        });
        return session;
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '工具列表加载失败',
          entries: [],
          lookupEntries: []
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
