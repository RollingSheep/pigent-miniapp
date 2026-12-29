const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');

Page({
  data: {
    loading: true,
    error: '',
    navTabs: [],
    team: null,
    group: null,
    ownSeat: null,
    expandedSeat: 0,
  },

  onLoad() {
    this.init();
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadData(true);
  },

  init() {
    api.requirePage('team').then((session) => {
      if (!session) return;
      this.session = session;
      const pages = Array.isArray(session.pages) ? session.pages : [];
      const tabs = Array.isArray(session.tabs) && session.tabs.length
        ? session.tabs
        : ['home', 'team', 'dragon', 'profile'].filter((id) => pages.indexOf(id) >= 0);
      this.setData({ navTabs: tabs });
      this.loadData();
    });
  },

  loadData(fromPullDown) {
    this.setData({ loading: true, error: '' });
    return api.getDataSection('team')
      .then((raw) => {
        const team = dataView.teamView(raw);
        let group = null;
        if (team.ownTeam) {
          group = team.groups.find((item) =>
            item.raid === team.ownTeam.raid && item.squad === team.ownTeam.squad) || null;
        }
        if (!group) group = team.groups[0] || null;
        const ownSeat = group && team.ownTeam
          ? group.seats.find((seat) => !seat.empty && seat.isMe) || null
          : null;
        this.setData({
          loading: false,
          team,
          group,
          ownSeat,
          expandedSeat: ownSeat ? ownSeat.seat : 0,
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '队伍安排加载失败',
          team: null,
          group: null,
          ownSeat: null,
        });
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadData();
  },

  toggleSeat(event) {
    const seat = Number(event.currentTarget.dataset.seat || 0);
    if (!seat) return;
    this.setData({ expandedSeat: this.data.expandedSeat === seat ? 0 : seat });
  },
});
