const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const SEATS_PER_SQUAD = 6;

// 用中午时间解析日期，避免时区把日期/星期算偏。
function dateLabel(date) {
  const text = String(date || '').trim();
  if (!text) return '';
  const parsed = new Date(text + 'T12:00:00');
  if (Number.isNaN(parsed.getTime())) return text;
  return (parsed.getMonth() + 1) + '月' + parsed.getDate() + '日 · ' + WEEKDAYS[parsed.getDay()];
}

// 发布时间格式化为 YYYY-MM-DD HH:MM；无法识别时原样展示。
function publishedLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(text);
  if (match) return match[1] + ' ' + match[2];
  return text;
}

function seatNumber(value, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const seat = Math.floor(number);
  if (seat < 1 || (max && seat > max)) return 0;
  return seat;
}

function text(value) {
  return String(value === null || value === undefined ? '' : value).trim();
}

// 列表页可能传入“时间待定”占位文案；真正读取接口后以接口 startTime 为准，占位不当作开始时间展示。
function cleanStartTime(value) {
  const label = text(value);
  return label === '时间待定' ? '' : label;
}

/**
 * 将后端 rows 按团/队聚合，并补全每队 1..6 号位。
 * 同一席位出现多行时优先保留有成员的行；没有对应行的席位自动补空位。
 */
function buildGroups(rows, ownMemberId) {
  const raidBuckets = {};
  const list = Array.isArray(rows) ? rows : [];

  list.forEach((raw) => {
    const row = raw || {};
    const raid = seatNumber(row.raid);
    const squad = seatNumber(row.squad);
    const seat = seatNumber(row.seat, SEATS_PER_SQUAD);
    if (!raid || !squad || !seat) return;
    const raidKey = String(raid);
    const squadKey = String(squad);
    if (!raidBuckets[raidKey]) raidBuckets[raidKey] = { raid, squads: {} };
    const raidBucket = raidBuckets[raidKey];
    if (!raidBucket.squads[squadKey]) {
      raidBucket.squads[squadKey] = { squad, seats: [null, null, null, null, null, null] };
    }
    const slots = raidBucket.squads[squadKey].seats;
    const current = slots[seat - 1];
    const incomingHasMember = Boolean(text(row.member));
    const currentHasMember = Boolean(current && text(current.member));
    if (!current || (!currentHasMember && incomingHasMember)) {
      slots[seat - 1] = row;
    }
  });

  return Object.keys(raidBuckets)
    .map((raidKey) => {
      const raidBucket = raidBuckets[raidKey];
      const squads = Object.keys(raidBucket.squads)
        .map((squadKey) => {
          const squadBucket = raidBucket.squads[squadKey];
          let filled = 0;
          const seats = [];
          for (let index = 0; index < SEATS_PER_SQUAD; index += 1) {
            const seatNumberValue = index + 1;
            const source = squadBucket.seats[index] || {};
            const member = text(source.member);
            const hasMember = Boolean(member);
            const isMe = hasMember && Boolean(ownMemberId) && member === ownMemberId;
            if (hasMember) filled += 1;
            seats.push({
              key: raidKey + '-' + squadKey + '-' + seatNumberValue,
              seat: seatNumberValue,
              empty: !hasMember,
              isMe,
              member,
              memberName: text(source.memberName) || (hasMember ? '未命名成员' : '空位'),
              role: text(source.role),
              contact: text(source.contact),
              puppet: text(source.puppet),
              presetContact: text(source.presetContact),
              presetPuppet: text(source.presetPuppet)
            });
          }
          return {
            key: raidKey + '-' + squadKey,
            squad: squadBucket.squad,
            label: '第 ' + squadBucket.squad + ' 队',
            filled,
            seats
          };
        })
        .sort((left, right) => left.squad - right.squad);
      const filled = squads.reduce((total, squad) => total + squad.filled, 0);
      return {
        key: raidKey,
        raid: raidBucket.raid,
        label: '第 ' + raidBucket.raid + ' 团',
        filled,
        squads
      };
    })
    .sort((left, right) => left.raid - right.raid);
}

function findOwnSeat(groups, ownMemberId) {
  if (!ownMemberId) return null;
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    const group = groups[groupIndex];
    for (let squadIndex = 0; squadIndex < group.squads.length; squadIndex += 1) {
      const squad = group.squads[squadIndex];
      for (let seatIndex = 0; seatIndex < squad.seats.length; seatIndex += 1) {
        const seat = squad.seats[seatIndex];
        if (seat.isMe) {
          return Object.assign({}, seat, {
            locationText: group.label + ' · ' + squad.label + ' · ' + seat.seat + ' 号位'
          });
        }
      }
    }
  }
  return null;
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    missingId: false,
    navTabs: [],
    meta: {
      id: '',
      activity: '',
      date: '',
      startTime: '',
      dateLabel: '',
      startTimeLabel: ''
    },
    groups: [],
    groupCount: 0,
    squadCount: 0,
    seatedCount: 0,
    ownMemberId: '',
    ownSeat: null,
    ownSeatFound: false,
    publishedLabel: ''
  },

  onLoad(options) {
    this.syncTheme();
    const query = options || {};
    const sessionId = text(query.id);
    this.sessionId = sessionId;
    const meta = {
      id: sessionId,
      activity: text(query.activity),
      date: text(query.date),
      startTime: cleanStartTime(query.startTime),
      dateLabel: dateLabel(query.date),
      startTimeLabel: cleanStartTime(query.startTime)
    };
    if (!sessionId) {
      this.setData({
        meta,
        loading: false,
        error: '缺少活动编号',
        missingId: true
      });
      return;
    }
    this.setData({ meta, loading: true, error: '', missingId: false });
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
    if (!this.session || !this.sessionId) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadGroup(true);
  },

  init() {
    if (!this.sessionId) return;
    this.setData({ loading: true, error: '' });
    return api.requirePage('dragon').then((session) => {
      if (!session) {
        this.setData({
          loading: false,
          error: '暂无权查看活动编组，请返回后重试'
        });
        return;
      }
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      return this.loadGroup();
    });
  },

  onRetry() {
    if (this.data.missingId) return;
    if (!this.session) {
      this.init();
      return;
    }
    this.loadGroup();
  },

  loadGroup(fromPullDown) {
    const hasGroups = this.data.groups.length > 0;
    if (!hasGroups) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }
    return api.getActivityGroup(this.sessionId)
      .then((group) => {
        this.applyGroup(group);
      })
      .catch((error) => {
        if (this.data.groups.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '活动编组加载失败'
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  applyGroup(group) {
    const payload = group || {};
    const ownMemberId = text(payload.ownMemberId);
    const groups = buildGroups(payload.rows, ownMemberId);
    const ownSeat = findOwnSeat(groups, ownMemberId);
    const current = this.data.meta || {};
    const activity = text(payload.activity) || text(current.activity);
    const date = text(payload.date) || text(current.date);
    const startTime = text(payload.startTime) || cleanStartTime(current.startTime);
    const groupCount = groups.length;
    const squadCount = groups.reduce((total, item) => total + item.squads.length, 0);
    const seatedCount = groups.reduce((total, item) => total + item.filled, 0);
    this.setData({
      loading: false,
      error: '',
      groups,
      groupCount,
      squadCount,
      seatedCount,
      ownMemberId,
      ownSeat,
      ownSeatFound: Boolean(ownSeat),
      publishedLabel: publishedLabel(payload.publishedAt),
      meta: {
        id: this.sessionId,
        activity: activity || '活动编组',
        date,
        startTime,
        dateLabel: dateLabel(date),
        startTimeLabel: startTime
      }
    });
  }
});
