const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'yes', label: '已确认' },
  { key: 'pending', label: '待定' },
  { key: 'noReply', label: '未回' },
  { key: 'no', label: '不参加' },
  { key: 'present', label: '到场' },
  { key: 'absent', label: '缺席' },
  { key: 'unchecked', label: '待核' },
];

// data-view 的 regularLabel 是 regular 字段的展示值；仅在 raw 未带 regular 时回退。
const REGULAR_BY_LABEL = { '参加': 'yes', '不参加': 'no', '待定': 'pending' };

function hasOwn(target, key) {
  return Boolean(target) && Object.prototype.hasOwnProperty.call(target, key);
}

function clampPercent(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

// 回复状态沿用原型口径：本周已回复看回复；本周未回复时按常规安排（预计/请假/待定）。
function replyStatus(choice, regular) {
  if (choice === 'yes') return { label: '确认参加', tone: 'ok' };
  if (choice === 'no') return { label: '本周请假', tone: 'off' };
  if (choice === 'pending') return { label: '待定', tone: 'idle' };
  if (!choice) {
    if (regular === 'yes') return { label: '预计参加', tone: 'plan' };
    if (regular === 'no') return { label: '常规不参加', tone: 'off' };
    if (regular === 'pending') return { label: '待定', tone: 'idle' };
    return { label: '未回复', tone: 'idle' };
  }
  return { label: '已回复', tone: 'idle' };
}

// 实到只有三种来源：已记录且到场/已记录且未到场/尚未记录；未记录不能算缺席。
function attendanceTag(actual) {
  if (actual === true) return { label: '到场', tone: 'ok' };
  if (actual === false) return { label: '缺席', tone: 'off' };
  return { label: '未记录', tone: 'idle' };
}

function buildMember(member, rawMember, index, ownId) {
  const id = String((member && member.id) || (rawMember && rawMember.id) || '');
  const name = String((member && member.name) || (rawMember && rawMember.name) || '');
  const path = String((member && member.path) || (rawMember && rawMember.path) || '');
  const choiceValue = rawMember && hasOwn(rawMember, 'choice')
    ? rawMember.choice
    : (member ? member.choice : null);
  const choice = choiceValue == null ? '' : String(choiceValue);
  let regularValue;
  if (rawMember && hasOwn(rawMember, 'regular')) regularValue = rawMember.regular;
  else if (member && hasOwn(member, 'regular')) regularValue = member.regular;
  else regularValue = REGULAR_BY_LABEL[member && member.regularLabel] || '';
  const regular = regularValue == null ? '' : String(regularValue);
  const actual = rawMember && hasOwn(rawMember, 'actual')
    ? rawMember.actual
    : (member ? member.actual : null);
  const status = replyStatus(choice, regular);
  const attendance = attendanceTag(actual);
  return {
    rowKey: id ? 'm-' + id : 'row-' + index,
    id,
    name,
    path,
    choice,
    regular,
    actual,
    statusLabel: status.label,
    statusTone: status.tone,
    actualLabel: attendance.label,
    actualTone: attendance.tone,
    // 只用 id 精确匹配本人；档案里没有 id 时宁可不多显示“（我）”。
    isMe: Boolean(ownId) && Boolean(id) && id === ownId,
    searchText: (name + ' ' + path).toLowerCase(),
  };
}

function buildSession(session, rawSession, index, ownId) {
  const rawMembers = Array.isArray(rawSession && rawSession.members) ? rawSession.members : [];
  const rawById = {};
  rawMembers.forEach((row) => {
    if (row && row.id != null) rawById[String(row.id)] = row;
  });
  const viewMembers = Array.isArray(session && session.members) ? session.members : [];
  const members = viewMembers.map((member, memberIndex) => {
    const id = member && member.id != null ? String(member.id) : '';
    // 优先按成员 id 与 raw 对齐，避免依赖展示顺序；没有 id 时才按同序回退。
    const rawMember = (id && rawById[id]) || rawMembers[memberIndex] || null;
    return buildMember(member, rawMember, memberIndex, ownId);
  });

  const source = (session && session.counts) || {};
  const counts = {
    yes: Number(source.yes || 0),
    no: Number(source.no || 0),
    pending: Number(source.pending || 0),
    noReply: Number(source.noReply || 0),
    actual: Number(source.actual || 0),
    recorded: Boolean(source.recorded),
  };
  const total = members.length;
  // 只有列表确实带 regular 字段时才派生“常规预计”，口径：本周未回复且常规安排参加。
  // 不把 data-view 的 regularLabel 当作字段存在的依据：即使 raw 缺字段它也会显示“未设置”。
  const hasRegular = rawMembers.some((row) => hasOwn(row, 'regular'))
    || viewMembers.some((row) => hasOwn(row, 'regular'));
  const expected = hasRegular
    ? members.filter((member) => !member.choice && member.regular === 'yes').length
    : 0;
  const showEstimate = hasRegular && total > 0;
  const barConfirmed = total > 0 ? clampPercent(100 * counts.yes / total) : 0;
  const rawExpectedBar = total > 0 ? clampPercent(100 * expected / total) : 0;
  const barExpected = showEstimate
    ? Math.max(0, Math.min(100 - barConfirmed, rawExpectedBar))
    : 0;
  const unchecked = members.filter((member) => member.actual !== true && member.actual !== false).length;
  const absent = members.filter((member) => member.actual === false).length;

  const key = session && session.key != null && session.key !== '' ? String(session.key) : String(index);
  const date = String((session && session.date) || (rawSession && rawSession.date) || '');
  const title = String((session && session.title) || (rawSession && rawSession.title) || '讨伐');
  const dateLabel = String((session && session.dateLabel) || '');
  const weekday = String((session && session.weekday) || '');
  const timeLabel = String((session && session.timeLabel) || '');
  const difficulty = String((session && session.difficulty) || '');
  const closed = Boolean(session && session.closed);
  const statusLabel = String((session && session.statusLabel) || (closed ? '已截止' : '本周安排'));
  const actualRecordedAt = String(
    (session && session.actualRecordedAt) || (rawSession && rawSession.actualRecordedAt) || '',
  );
  const tabLabel = weekday && title.indexOf(weekday) !== 0 ? weekday + ' ' + title : title;

  return {
    key,
    date,
    tabLabel,
    dateLabel,
    total,
    summary: {
      key,
      title,
      date,
      dateLabel,
      weekday,
      timeLabel,
      difficulty,
      closed,
      statusLabel,
      actualRecordedAt,
      counts,
      total,
      expected,
      estimatedTotal: counts.yes + expected,
      showEstimate,
      barConfirmed,
      barExpected,
      unchecked,
      absent,
    },
    members,
  };
}

function matchFilter(member, filter) {
  switch (filter) {
    case 'yes': return member.choice === 'yes';
    case 'pending': return member.choice === 'pending';
    case 'noReply': return !member.choice;
    case 'no': return member.choice === 'no';
    case 'present': return member.actual === true;
    case 'absent': return member.actual === false;
    case 'unchecked': return member.actual !== true && member.actual !== false;
    default: return true;
  }
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    tabs: [],
    current: null,
    members: [],
    total: 0,
    visibleCount: 0,
    hasFilters: false,
    query: '',
    filter: 'all',
    filters: FILTERS,
  },

  onLoad(options) {
    const query = options || {};
    this.selection = {
      date: query.date == null ? '' : String(query.date),
      slot: query.slot == null ? '' : String(query.slot),
    };
    this.sessions = [];
    this.selectedIndex = -1;
    this.selectedKey = '';
    this.ownId = '';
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
    this.loadData(true);
  },

  init() {
    api.requirePage('audit').then((session) => {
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
    // 成员 id 只用于“（我）”标识；档案请求失败不影响只读名单。
    const profileTask = api.getProfile().catch(() => null);
    return Promise.all([api.getDataSection('audit'), profileTask])
      .then((results) => {
        const raw = results[0];
        const profile = results[1];
        const member = profile && profile.member;
        const profileOwnId = member && member.id != null ? String(member.id) : '';
        const rawOwnId = raw && raw.ownId != null ? String(raw.ownId) : '';
        this.ownId = profileOwnId || rawOwnId || this.ownId || '';
        const audit = dataView.auditView(raw);
        const rawSessions = Array.isArray(raw && raw.sessions) ? raw.sessions : [];
        const sessions = audit.sessions.map((session, index) => (
          buildSession(session, rawSessions[index], index, this.ownId)
        ));
        this.sessions = sessions;
        const selectedIndex = this.resolveSelection(sessions);
        const tabs = sessions.map((session, tabIndex) => ({
          key: session.key,
          label: session.tabLabel,
          dateLabel: session.dateLabel,
          active: tabIndex === selectedIndex,
        }));
        if (selectedIndex >= 0) {
          this.selectedIndex = selectedIndex;
          this.selectedKey = sessions[selectedIndex].key;
        } else {
          this.selectedIndex = -1;
          this.selectedKey = '';
        }
        this.setData({ loading: false, error: '', tabs });
        this.showSession(selectedIndex);
      })
      .catch((error) => {
        this.sessions = [];
        this.selectedIndex = -1;
        this.setData({
          loading: false,
          error: (error && error.message) || '出勤核对加载失败',
          tabs: [],
          current: null,
          members: [],
          visibleCount: 0,
          total: 0,
          hasFilters: false,
        });
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  // 刷新后保留用户已选场次；首次进入按 query：先匹配 date，再按 slot 索引，否则第一场。
  resolveSelection(sessions) {
    if (!sessions.length) return -1;
    if (this.selectedKey) {
      const kept = sessions.findIndex((session) => session.key === this.selectedKey);
      if (kept >= 0) return kept;
    }
    const selection = this.selection || {};
    if (selection.date) {
      const matched = sessions.findIndex((session) => session.date && session.date === selection.date);
      if (matched >= 0) return matched;
    }
    if (selection.slot !== '' && selection.slot != null) {
      const slot = Number(selection.slot);
      if (Number.isInteger(slot) && slot >= 0 && slot < sessions.length) return slot;
    }
    return 0;
  },

  showSession(index) {
    const sessions = this.sessions || [];
    const session = sessions[index];
    if (!session) {
      this.selectedIndex = -1;
      this.setData({ current: null, members: [], visibleCount: 0, total: 0, hasFilters: false });
      return;
    }
    this.selectedIndex = index;
    this.selectedKey = session.key;
    this.setData({ current: session.summary, total: session.total });
    this.applyFilters();
  },

  applyFilters() {
    const session = (this.sessions || [])[this.selectedIndex];
    const all = session ? session.members : [];
    const query = String(this.data.query || '').trim().toLowerCase();
    const filter = this.data.filter || 'all';
    const members = all.filter((member) => {
      if (query && member.searchText.indexOf(query) < 0) return false;
      return matchFilter(member, filter);
    });
    const hasFilters = Boolean(query) || filter !== 'all';
    this.setData({
      members,
      visibleCount: members.length,
      total: all.length,
      hasFilters,
    });
  },

  onSelectSession(event) {
    const key = String(event.currentTarget.dataset.key || '');
    const sessions = this.sessions || [];
    const index = sessions.findIndex((session) => session.key === key);
    if (index < 0 || index === this.selectedIndex) return;
    const tabs = sessions.map((session, tabIndex) => ({
      key: session.key,
      label: session.tabLabel,
      dateLabel: session.dateLabel,
      active: tabIndex === index,
    }));
    this.selectedIndex = index;
    this.selectedKey = key;
    // 切换场次时清空搜索与筛选，避免把上一场的筛选带过来造成“空名单”误解。
    this.setData({ tabs, query: '', filter: 'all' });
    this.showSession(index);
  },

  onSearchInput(event) {
    const value = event && event.detail && event.detail.value != null ? String(event.detail.value) : '';
    if (value === this.data.query) return;
    this.setData({ query: value });
    this.applyFilters();
  },

  onClearSearch() {
    if (!this.data.query) return;
    this.setData({ query: '' });
    this.applyFilters();
  },

  onFilterTap(event) {
    const key = String(event.currentTarget.dataset.key || 'all');
    if (key === this.data.filter) return;
    if (!FILTERS.some((item) => item.key === key)) return;
    this.setData({ filter: key });
    this.applyFilters();
  },

  onClearFilters() {
    this.setData({ query: '', filter: 'all' });
    this.applyFilters();
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadData();
  },
});
