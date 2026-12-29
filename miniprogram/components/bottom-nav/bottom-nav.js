const META = {
  activities: {
    label: '活动',
    icon: '/assets/CalendarDays-blue.png',
    activeIcon: '/assets/CalendarDays-mint.png',
    path: '/pages/activities/index'
  },
  announcements: {
    label: '公告',
    icon: '/assets/tab-announcements.png',
    activeIcon: '/assets/tab-announcements-active.png',
    path: '/pages/announcements/index'
  },
  results: {
    label: '名单',
    icon: '/assets/tab-results.png',
    activeIcon: '/assets/tab-results-active.png',
    path: '/pages/results/index'
  },
  home: {
    label: '首页',
    icon: '/assets/House-gray.png',
    activeIcon: '/assets/House-mint.png',
    darkActiveIcon: '/assets/House-glow.png',
    path: '/pages/home/index'
  },
  team: {
    label: '队伍',
    icon: '/assets/Users-gray.png',
    activeIcon: '/assets/Users-mint.png',
    darkActiveIcon: '/assets/Users-glow.png',
    path: '/pages/team/index'
  },
  dragon: {
    label: '小工具',
    icon: '/assets/Settings2-gray.png',
    activeIcon: '/assets/Settings2-mint.png',
    darkActiveIcon: '/assets/Settings2-mint.png',
    path: '/pages/tools/index'
  },
  profile: {
    label: '我的',
    icon: '/assets/UserRound-gray.png',
    activeIcon: '/assets/UserRound-mint.png',
    darkActiveIcon: '/assets/UserRound-glow.png',
    path: '/pages/profile/index'
  }
};

const LAST_TAB_KEY = 'pigent_last_tab';
const MAIN_TABS = ['home', 'team', 'dragon', 'profile'];
const ROUTE_TABS = {
  'pages/home/index': 'home',
  'pages/team/index': 'team',
  'pages/tools/index': 'dragon',
  'pages/dragon/index': 'dragon',
  'pages/profile/index': 'profile',
  'pages/activities/index': 'activities',
  'pages/announcements/index': 'announcements',
  'pages/results/index': 'results'
};

function readLastTab() {
  try {
    const value = wx.getStorageSync(LAST_TAB_KEY);
    return MAIN_TABS.indexOf(value) >= 0 ? value : '';
  } catch (error) {
    return '';
  }
}

function writeLastTab(id) {
  if (MAIN_TABS.indexOf(id) < 0) return;
  try {
    wx.setStorageSync(LAST_TAB_KEY, id);
  } catch (error) {
    // 存储失败时不影响底栏切换。
  }
}

function routeTab() {
  try {
    const pages = getCurrentPages();
    const current = pages && pages.length ? pages[pages.length - 1] : null;
    return (current && ROUTE_TABS[current.route]) || '';
  } catch (error) {
    return '';
  }
}

Component({
  options: {
    styleIsolation: 'isolated'
  },
  properties: {
    current: {
      type: String,
      value: ''
    },
    tabs: {
      type: Array,
      value: []
    },
    pages: {
      type: Array,
      value: []
    },
    dark: {
      type: Boolean,
      value: false
    }
  },
  data: {
    items: []
  },
  observers: {
    'current, tabs, pages, dark': function onTabsChange(current, tabs, pages, dark) {
      this.refresh(current, tabs, pages, dark);
    }
  },
  lifetimes: {
    attached() {
      this.refresh();
    }
  },
  pageLifetimes: {
    show() {
      this.refresh();
    }
  },
  methods: {
    resolveActive(current, tabs, pages) {
      const source = Array.isArray(tabs) && tabs.length ? tabs : pages;
      const ids = (Array.isArray(source) ? source : []).filter((id) => id && META[id]);
      if (!ids.length) return '';
      const explicit = typeof current === 'string' ? current : '';
      if (explicit) return explicit;
      const own = routeTab();
      if (own && ids.indexOf(own) >= 0) return own;
      const last = readLastTab();
      if (last && ids.indexOf(last) >= 0) return last;
      return ids[0];
    },
    refresh(current, tabs, pages, dark) {
      const data = this.data || {};
      const currentValue = current === undefined ? data.current : current;
      const tabsValue = tabs === undefined ? data.tabs : tabs;
      const pagesValue = pages === undefined ? data.pages : pages;
      const darkValue = dark === undefined ? data.dark : dark;
      const source = Array.isArray(tabsValue) && tabsValue.length ? tabsValue : pagesValue;
      const activeId = this.resolveActive(currentValue, tabsValue, pagesValue);
      if (MAIN_TABS.indexOf(activeId) >= 0) writeLastTab(activeId);
      const list = (Array.isArray(source) ? source : [])
        .filter((id) => id && META[id])
        .map((id) => {
          const active = id === activeId;
          const meta = META[id];
          const activeIcon = darkValue === true && meta.darkActiveIcon
            ? meta.darkActiveIcon
            : meta.activeIcon;
          return {
            id,
            label: meta.label,
            icon: active ? activeIcon : meta.icon,
            active
          };
        });
      this.setData({ items: list });
    },
    onTap(event) {
      const id = event.currentTarget.dataset.id;
      if (!id || !META[id] || id === this.data.current) return;
      const active = (this.data.items || []).some((item) => item.id === id && item.active);
      if (active) return;
      writeLastTab(id);
      wx.reLaunch({ url: META[id].path });
    }
  }
});
