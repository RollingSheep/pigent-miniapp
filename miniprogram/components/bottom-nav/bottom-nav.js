const META = {
  activities: {
    label: '活动',
    icon: '/assets/tab-activities.png',
    activeIcon: '/assets/tab-activities-active.png',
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
  }
};

Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    current: {
      type: String,
      value: ''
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
    'current, pages': function onPagesChange(current, pages) {
      const list = (Array.isArray(pages) ? pages : [])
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
