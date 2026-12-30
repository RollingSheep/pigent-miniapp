const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const SEATS_PER_SQUAD = 6;
const RAID_NAMES = ['一团', '二团', '三团'];
// 团长默认配置（用户确认）：固定团长，职业默认战士；若该成员未在当前团编组中，仍显示团长姓名但不显示席位。
const RAID_LEADERS = {
  1: { name: '明镜魔方', path: '战士', title: '统战指挥' },
  2: { name: '银骑士·灵', path: '战士' },
  3: { name: '维克托·布莱恩', path: '战士' }
};

function raidLabel(value) {
  const raid = Number(value);
  return raid >= 1 && raid <= RAID_NAMES.length ? RAID_NAMES[raid - 1] : '第 ' + raid + ' 团';
}

function normalizeLeaderName(value) {
  return String(value || '').replace(/[·\s]/g, '');
}

// 优先匹配默认团长；未配置团长名或临时编组里找不到时，退回按团→队→席位首位成员。
function raidLeader(raid, squads) {
  const preset = RAID_LEADERS[raid] || null;
  if (preset) {
    for (let squadIndex = 0; squadIndex < squads.length; squadIndex += 1) {
      const squad = squads[squadIndex];
      for (let seatIndex = 0; seatIndex < squad.seats.length; seatIndex += 1) {
        const seat = squad.seats[seatIndex];
        if (!seat.empty && normalizeLeaderName(seat.memberName) === normalizeLeaderName(preset.name)) {
          return {
            name: preset.name,
            path: preset.path,
            title: preset.title || '',
            member: seat.member,
            squad: squad.squad,
            seat: seat.seat,
            seatLabel: '第 ' + squad.squad + ' 队 · ' + seat.seat + ' 号位'
          };
        }
      }
    }
    return {
      name: preset.name,
      path: preset.path,
      title: preset.title || '',
      member: '',
      squad: 0,
      seat: 0,
      seatLabel: ''
    };
  }
  for (let squadIndex = 0; squadIndex < squads.length; squadIndex += 1) {
    const squad = squads[squadIndex];
    for (let seatIndex = 0; seatIndex < squad.seats.length; seatIndex += 1) {
      const seat = squad.seats[seatIndex];
      if (!seat.empty) {
        return {
          name: seat.memberName,
          path: '',
          title: '',
          member: seat.member,
          squad: squad.squad,
          seat: seat.seat,
          seatLabel: '第 ' + squad.squad + ' 队 · ' + seat.seat + ' 号位'
        };
      }
    }
  }
  return null;
}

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

// 首页用 encodeURIComponent 拼接 activity/startTime 等参数；小程序 onLoad 拿到的是编码后的串。
function decodeQuery(value) {
  const raw = text(value);
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch (error) {
    return raw;
  }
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
              contactText: text(source.contact) || '自行搭配',
              puppetText: text(source.puppet) || '自行搭配',
              contactSelf: !text(source.contact),
              puppetSelf: !text(source.puppet),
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
        label: raidLabel(raidBucket.raid),
        filled,
        leader: raidLeader(raidBucket.raid, squads),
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
          const leader = group.leader || null;
          return Object.assign({}, seat, {
            locationText: group.label + ' · ' + squad.label + ' · ' + seat.seat + ' 号位',
            raidLabel: group.label,
            squadLabel: squad.label,
            leaderName: leader ? leader.name : '',
            leaderPath: leader ? leader.path : '',
            leaderTitle: leader ? (leader.title || '') : '',
            leaderSeatLabel: leader ? leader.seatLabel : '',
            leaderText: leader ? leader.name : '待定',
            roleText: seat.role || '未配置',
            contactText: seat.contact || '自行搭配',
            puppetText: seat.puppet || '自行搭配',
            pathText: '',
            selfPickNote: !seat.contact || !seat.puppet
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
    pendingGroup: false,
    fromSignup: false,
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
    const sessionId = decodeQuery(query.id);
    this.sessionId = sessionId;
    this.fromSignup = decodeQuery(query.from) === 'signup';
    const meta = {
      id: sessionId,
      activity: decodeQuery(query.activity),
      date: decodeQuery(query.date),
      startTime: cleanStartTime(decodeQuery(query.startTime)),
      dateLabel: dateLabel(decodeQuery(query.date)),
      startTimeLabel: cleanStartTime(decodeQuery(query.startTime))
    };
    if (!sessionId) {
      this.setData({
        meta,
        loading: false,
        error: '缺少活动编号',
        missingId: true,
        pendingGroup: false,
        fromSignup: this.fromSignup
      });
      return;
    }
    this.setData({
      meta,
      loading: true,
      error: '',
      missingId: false,
      pendingGroup: false,
      fromSignup: this.fromSignup
    });
    this.init();
  },

  onShow() {
    this.syncTheme();
    if (this.shownOnce && this.session && !this.data.loading) this.loadGroup();
    this.shownOnce = true;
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
    // 报名成功后会从首页直接跳到本页；只要账号可进首页（在会成员/staff）即可查看已发布分组。
    return api.requirePage('home').then((session) => {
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
      this.setData({ loading: true, error: '', pendingGroup: false });
    } else {
      this.setData({ error: '', pendingGroup: false });
    }
    return api.getActivityGroup(this.sessionId)
      .then((group) => {
        this.applyGroup(group);
      })
      .catch((error) => {
        const message = text(error && error.message);
        const status = Number(error && error.statusCode);
        const unpublished = status === 404 || message.indexOf('尚未发布') >= 0 || message.indexOf('活动不存在') >= 0;
        if (unpublished) {
          this.setData({
            loading: false,
            error: '',
            pendingGroup: true,
            groups: [],
            groupCount: 0,
            squadCount: 0,
            seatedCount: 0,
            ownSeat: null,
            ownSeatFound: false,
            publishedLabel: ''
          });
        } else if (this.data.groups.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            pendingGroup: false,
            error: message || '活动编组加载失败'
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
      pendingGroup: false,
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
    if (ownSeat) this.loadOwnPath();
  },

  // 个人卡片的「职业」取本人档案 path（如战士/歌颂者），只用于展示，不影响分组数据。
  loadOwnPath() {
    if (this.pathLoading) return;
    this.pathLoading = true;
    api.getProfile()
      .then((profile) => {
        const member = profile && profile.member ? profile.member : null;
        const path = text(member && (member.path || member.cls));
        if (path && this.data.ownSeat) this.setData({ 'ownSeat.pathText': path });
      })
      .catch(() => {})
      .then(() => {
        this.pathLoading = false;
      });
  }
});
