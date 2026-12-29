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
    path: '/pages/home/index'
  },
  team: {
    label: '队伍',
    icon: '/assets/Users-gray.png',
    activeIcon: '/assets/Users-mint.png',
    path: '/pages/team/index'
  },
  dragon: {
    label: '猎龙',
    icon: '/assets/Compass-gray.png',
    activeIcon: '/assets/Compass-mint.png',
    path: '/pages/dragon/index'
  },
  profile: {
    label: '我的',
    icon: '/assets/UserRound-gray.png',
    activeIcon: '/assets/UserRound-mint.png',
    path: '/pages/profile/index'
  }
};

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
    }
  },
  data: {
    items: []
  },
  observers: {
    'current, tabs, pages': function onTabsChange(current, tabs, pages) {
      const source = Array.isArray(tabs) && tabs.length ? tabs : pages;
      const list = (Array.isArray(source) ? source : [])
        .filter((id) => META[id])
        .map((id) => ({
          id,
          label: META[id].label,
          icon: id === current ? META[id].activeIcon : META[id].icon,
          active: id === current
        }));
      this.setData({ items: list });
    }
  },
  methods: {
    onTap(event) {
      const id = event.currentTarget.dataset.id;
      if (!id || id === this.data.current || !META[id]) return;
      wx.reLaunch({ url: META[id].path });
    }
  }
});
