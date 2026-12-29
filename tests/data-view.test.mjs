import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const view = require('../miniprogram/utils/data-view.js');

test('data-view labels: choice, regular, actual, membership and weekday branches', () => {
  assert.equal(view.choiceLabel('yes'), '参加');
  assert.equal(view.choiceLabel('no'), '不参加');
  assert.equal(view.choiceLabel('pending'), '待定');
  assert.equal(view.choiceLabel(null), '未回复');
  assert.equal(view.choiceLabel(undefined), '未回复');
  assert.equal(view.choiceLabel(''), '未回复');
  assert.equal(view.choiceLabel('other'), 'other');

  assert.equal(view.regularLabel('yes'), '参加');
  assert.equal(view.regularLabel('no'), '不参加');
  assert.equal(view.regularLabel('pending'), '待定');
  assert.equal(view.regularLabel(null), '未设置');
  assert.equal(view.regularLabel(undefined), '未设置');
  assert.equal(view.regularLabel(''), '未设置');

  assert.equal(view.actualLabel(true), '到场');
  assert.equal(view.actualLabel(false), '未到场');
  assert.equal(view.actualLabel(null), '未记录');
  assert.equal(view.actualLabel(undefined), '未记录');

  assert.equal(view.membershipLabel('official'), '正式');
  assert.equal(view.membershipLabel('reserve'), '候补');
  assert.equal(view.membershipLabel('trial'), '试用');
  assert.equal(view.membershipLabel('unknown'), '正式');
  assert.equal(view.membershipLabel(null), '正式');

  assert.equal(view.weekdayLabel('2026-12-29'), '周二');
  assert.equal(view.weekdayLabel('2026-12-30'), '周三');
  assert.equal(view.weekdayLabel('2027-01-01'), '周五');
  assert.equal(view.weekdayLabel(''), '');
  assert.equal(view.weekdayLabel('not-a-date'), '');
});

test('data-view comma: groups thousands, rounds, and hides non-finite values', () => {
  assert.equal(view.comma(0), '0');
  assert.equal(view.comma(1234567), '1,234,567');
  assert.equal(view.comma(12345.4), '12,345');
  assert.equal(view.comma('abc'), '—');
  assert.equal(view.comma(undefined), '—');
  assert.equal(view.comma(Infinity), '—');
});

const membersRaw = {
  ownId: 'm2',
  rows: [
    {
      id: 'm1',
      name: '秦东君',
      path: '战士',
      cls: '序列7',
      role: '输出',
      membership: 'official',
      level: 8,
      power: 12345.4,
      adventure_power: 4500,
      activity: 12,
      joined_days: 90,
      contact_skill: '人脉甲',
      puppet_skill: '秘偶甲',
      tags: ['核心', '', 'PvP'],
    },
    {
      id: 'm2',
      name: '林晚',
      path: '窥秘人',
      membership: 'reserve',
      level: null,
      power: null,
      adventure_power: null,
      tags: ['新人'],
    },
  ],
};

test('data-view membersView: maps fields, ownId/isMe and builds search text', () => {
  const result = view.membersView(membersRaw);
  assert.equal(result.ownId, 'm2');
  assert.equal(result.total, 2);
  assert.equal(result.rows.length, 2);

  const first = result.rows[0];
  assert.equal(first.id, 'm1');
  assert.equal(first.name, '秦东君');
  assert.equal(first.path, '战士');
  assert.equal(first.cls, '序列7');
  assert.equal(first.role, '输出');
  assert.equal(first.membership, 'official');
  assert.equal(first.membershipLabel, '正式');
  assert.equal(first.level, '8');
  assert.equal(first.power, 12345.4);
  assert.equal(first.powerText, '12,345');
  assert.equal(first.adventure, 4500);
  assert.equal(first.adventureText, '4,500');
  assert.equal(first.activity, 12);
  assert.equal(first.joinedDays, 90);
  assert.equal(first.contactSkill, '人脉甲');
  assert.equal(first.puppetSkill, '秘偶甲');
  assert.deepEqual(first.tags, ['核心', 'PvP']);
  assert.equal(first.isMe, false);
  assert.match(first.searchText, /秦东君/);
  assert.match(first.searchText, /战士/);
  assert.match(first.searchText, /pvp/);
  assert.match(first.searchText, /核心/);

  const second = result.rows[1];
  assert.equal(second.membership, 'reserve');
  assert.equal(second.membershipLabel, '候补');
  assert.equal(second.level, '—');
  assert.equal(second.power, 0);
  assert.equal(second.powerText, '0');
  assert.equal(second.adventure, null);
  assert.equal(second.adventureText, '—');
  assert.equal(second.activity, 0);
  assert.equal(second.joinedDays, 0);
  assert.equal(second.isMe, true);
  assert.deepEqual(second.tags, ['新人']);
  assert.match(second.searchText, /窥秘人/);

  const trial = view.membersView({
    rows: [{ id: 'm9', name: '试用者', membership: 'trial', power: '1500' }],
  });
  assert.equal(trial.rows[0].membershipLabel, '试用');
  assert.equal(trial.rows[0].power, 1500);
  assert.equal(trial.rows[0].powerText, '1,500');
  assert.equal(trial.ownId, null);
  assert.equal(trial.rows[0].isMe, false);
});

test('data-view membersView: an unbound viewer never becomes isMe through empty ids', () => {
  const withoutOwn = view.membersView({
    rows: [{ name: '无编号成员', membership: 'official' }],
  });
  assert.equal(withoutOwn.rows[0].id, '');
  assert.equal(withoutOwn.ownId, null);
  assert.equal(withoutOwn.rows[0].isMe, false);

  const emptyOwn = view.membersView({
    ownId: '',
    rows: [{ id: '', name: '空编号成员', membership: 'official' }],
  });
  assert.equal(emptyOwn.ownId, null);
  assert.equal(emptyOwn.rows[0].isMe, false);
});

test('data-view filterMemberRows: searches name, path and tags without mutating rows', () => {
  const { rows } = view.membersView(membersRaw);
  const byName = view.filterMemberRows(rows, '秦东君');
  assert.deepEqual(byName.map((row) => row.id), ['m1']);
  assert.deepEqual(view.filterMemberRows(rows, '窥秘人').map((row) => row.id), ['m2']);
  assert.deepEqual(view.filterMemberRows(rows, '核心').map((row) => row.id), ['m1']);
  assert.deepEqual(view.filterMemberRows(rows, '新人').map((row) => row.id), ['m2']);
  assert.deepEqual(view.filterMemberRows(rows, '  pvp  ').map((row) => row.id), ['m1']);
  assert.deepEqual(view.filterMemberRows(rows, '不存在的关键词'), []);

  const copied = view.filterMemberRows(rows, '');
  assert.notEqual(copied, rows);
  assert.deepEqual(copied.map((row) => row.id), ['m1', 'm2']);
});

const rankRaw = {
  region: '贝克兰德',
  own: { id: 'm2', rank: 2 },
  game: { rank: 7 },
  batch: {
    date: '2026-12-29',
    profiles: true,
    official: 2,
    reserve: 1,
    rows: [
      {
        id: 'm1',
        name: '秦东君',
        path: '战士',
        scope: 'official',
        rank: 1,
        competitive: 1234567,
        adventure: 5000,
        activity: 30,
        delta: 1200,
      },
      {
        id: 'm2',
        name: '林晚',
        path: '窥秘人',
        scope: 'official',
        rank: 2,
        competitive: 9800,
        adventure: null,
        activity: 10,
        delta: -50,
      },
      {
        id: 'm3',
        name: '周野',
        path: '歌颂者',
        scope: 'reserve',
        rank: 3,
        competitive: 0,
        adventure: 800,
        activity: 0,
        delta: null,
      },
    ],
    totals: { official: 1244367, reserve: 0, all: 1244367 },
  },
};

test('data-view rankView: maps ranks, scopes, deltas and summary totals', () => {
  const result = view.rankView(rankRaw);
  assert.equal(result.rows.length, 3);

  const first = result.rows[0];
  assert.equal(first.id, 'm1');
  assert.equal(first.name, '秦东君');
  assert.equal(first.path, '战士');
  assert.equal(first.scope, 'official');
  assert.equal(first.scopeLabel, '正式');
  assert.equal(first.rank, 1);
  assert.equal(first.competitive, 1234567);
  assert.equal(first.scoreText, '1,234,567');
  assert.equal(first.adventure, 5000);
  assert.equal(first.adventureText, '5,000');
  assert.equal(first.activity, 30);
  assert.equal(first.delta, 1200);
  assert.equal(first.deltaText, '+1,200');
  assert.equal(first.isMe, false);
  assert.match(first.searchText, /秦东君/);
  assert.match(first.searchText, /战士/);
  assert.match(first.searchText, /正式/);

  const second = result.rows[1];
  assert.equal(second.rank, 2);
  assert.equal(second.delta, -50);
  assert.equal(second.deltaText, '-50');
  assert.equal(second.adventure, null);
  assert.equal(second.adventureText, '—');
  assert.equal(second.isMe, true);
  assert.equal(second.scoreText, '9,800');

  const third = result.rows[2];
  assert.equal(third.scope, 'reserve');
  assert.equal(third.scopeLabel, '候补');
  assert.equal(third.delta, null);
  assert.equal(third.deltaText, '');
  assert.equal(third.competitive, 0);
  assert.equal(third.scoreText, '0');

  const { previousScore, ...summary } = result.summary;
  assert.equal(typeof previousScore, 'number');
  assert.deepEqual(summary, {
    date: '12月29日',
    region: '贝克兰德',
    total: 3,
    official: 2,
    reserve: 1,
    totalScore: '1,244,367',
    officialScore: '1,244,367',
    clubRank: 7,
    ownRank: 2,
    live: true,
  });
});

test('data-view rankView: derives scope counts and empty summary when batch fields are missing', () => {
  const result = view.rankView({
    batch: {
      rows: [
        { id: 'a', name: '甲', scope: 'official', rank: 1, competitive: 100, delta: 0 },
        { id: 'b', name: '乙', scope: 'reserve', rank: 2, competitive: 50, delta: null },
      ],
    },
  });
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].deltaText, '0');
  assert.equal(result.summary.date, '');
  assert.equal(result.summary.region, '');
  assert.equal(result.summary.total, 2);
  assert.equal(result.summary.official, 1);
  assert.equal(result.summary.reserve, 1);
  assert.equal(result.summary.totalScore, '0');
  assert.equal(result.summary.officialScore, '0');
  assert.equal(result.summary.clubRank, null);
  assert.equal(result.summary.ownRank, null);
  assert.equal(result.summary.live, false);
});

test('data-view rankView: an unbound viewer never becomes isMe through empty ids', () => {
  const result = view.rankView({
    batch: {
      rows: [{ name: '无编号成员', scope: 'official', rank: 1, competitive: 100 }],
    },
  });
  assert.equal(result.rows[0].id, '');
  assert.equal(result.rows[0].isMe, false);

  const malformedOwn = view.rankView({
    own: {},
    batch: {
      rows: [{ id: 'undefined', name: '假本人', scope: 'official', rank: 1, competitive: 100 }],
    },
  });
  assert.equal(malformedOwn.rows[0].isMe, false);
  assert.equal(malformedOwn.summary.ownRank, null);
});

test('data-view filterRankRows: filters by scope, onlyMine and keyword', () => {
  const { rows } = view.rankView(rankRaw);
  assert.deepEqual(view.filterRankRows(rows, '', 'all', false).map((row) => row.id), ['m1', 'm2', 'm3']);
  assert.deepEqual(view.filterRankRows(rows, '', '', false).map((row) => row.id), ['m1', 'm2', 'm3']);
  assert.deepEqual(view.filterRankRows(rows, '', 'official', false).map((row) => row.id), ['m1', 'm2']);
  assert.deepEqual(view.filterRankRows(rows, '', 'reserve', false).map((row) => row.id), ['m3']);
  assert.deepEqual(view.filterRankRows(rows, '', 'all', true).map((row) => row.id), ['m2']);
  assert.deepEqual(view.filterRankRows(rows, '窥秘', 'all', false).map((row) => row.id), ['m2']);
  assert.deepEqual(view.filterRankRows(rows, '  正式  ', 'official', true).map((row) => row.id), ['m2']);
  assert.deepEqual(view.filterRankRows(rows, '周野', 'official', false), []);
  assert.deepEqual(view.filterRankRows(rows, '不存在', 'all', false), []);
});

const teamRaw = {
  date: '2026-12-29',
  week: '2026-12-29',
  own: 'm3',
  selected: { version: 'v3', published: true },
  published: 'v3',
  roster: [
    { id: 'm1', name: '甲', path: '战士' },
    { id: 'm2', name: '乙', path: '窥秘人' },
    { id: 'm3', name: '丙', path: '歌颂者' },
    { id: 'm4', name: '丁', path: '战士' },
  ],
  rows: [
    {
      raid: 2,
      squad: 1,
      seat: 1,
      member: 'm4',
      role: '',
      contact: '',
      puppet: '',
      presetContact: '团二预设',
      presetPuppet: '团二秘偶',
      answers: {},
    },
    { raid: 1, squad: 2, seat: 1, member: 'm4', role: '坦克', answers: {} },
    {
      raid: 1,
      squad: 1,
      seat: 2,
      member: 'm1',
      role: '输出',
      contact: '人脉-甲',
      puppet: '秘偶-甲',
      presetContact: '预设2',
      presetPuppet: '预设秘偶2',
      answers: { m1: { choice: 'confirmed' } },
    },
    {
      raid: 1,
      squad: 1,
      seat: 3,
      member: 'm2',
      role: '近战',
      contact: '',
      puppet: '',
      presetContact: '预设3',
      presetPuppet: '预设秘偶3',
      answers: {},
    },
    {
      raid: 1,
      squad: 1,
      seat: 4,
      member: '',
      role: '',
      contact: '',
      puppet: '',
      presetContact: '空位预设4',
      presetPuppet: '空位秘偶4',
      answers: {},
    },
    {
      raid: 1,
      squad: 1,
      seat: 6,
      member: 'm3',
      role: '颂歌',
      contact: '人脉-丙',
      puppet: '',
      presetContact: '预设6',
      presetPuppet: '预设秘偶6',
      answers: { m3: { choice: 'unavailable' } },
    },
    { squad: 1, seat: 5, member: 'm1' },
  ],
};

test('data-view teamView: groups rows, pads six seats, maps seats and identifies ownTeam', () => {
  const result = view.teamView(teamRaw);
  assert.equal(result.date, '12月29日');
  assert.equal(result.week, '2026-12-29');
  assert.equal(result.rawDate, '2026-12-29');
  assert.equal(result.status, '已发布');
  assert.equal(result.published, true);
  assert.equal(result.version, 'v3');
  assert.equal(result.publishedVersion, 'v3');
  assert.equal(result.kind, 'teams');
  assert.equal(result.filledCount, 5);
  assert.deepEqual(result.ownTeam, { raid: 1, squad: 1, seat: 6 });
  assert.equal(result.ownName, '丙');

  assert.deepEqual(result.groups.map((group) => [group.raid, group.squad]), [[1, 1], [1, 2], [2, 1]]);
  assert.equal(result.groups[0].label, '第 1 团 · 第 1 队');
  for (const group of result.groups) {
    assert.equal(group.seats.length, 6);
    assert.deepEqual(group.seats.map((seat) => seat.seat), [1, 2, 3, 4, 5, 6]);
    assert.equal(group.filled, group.seats.filter((seat) => !seat.empty).length);
  }

  const firstGroup = result.groups[0];
  assert.equal(firstGroup.filled, 3);
  assert.deepEqual(firstGroup.seats[0], {
    seat: 1,
    rowIndex: null,
    empty: true,
    name: '空位',
    path: '',
    role: '',
    contact: '',
    puppet: '',
    isMe: false,
    choice: '',
    feedback: '',
  });

  const seat2 = firstGroup.seats[1];
  assert.equal(seat2.rowIndex, 2);
  assert.equal(seat2.empty, false);
  assert.equal(seat2.name, '甲');
  assert.equal(seat2.path, '战士');
  assert.equal(seat2.role, '输出');
  assert.equal(seat2.contact, '人脉-甲');
  assert.equal(seat2.puppet, '秘偶-甲');
  assert.equal(seat2.isMe, false);
  assert.equal(seat2.choice, 'confirmed');
  assert.equal(seat2.feedback, '已确认参加');

  const seat3 = firstGroup.seats[2];
  assert.equal(seat3.rowIndex, 3);
  assert.equal(seat3.name, '乙');
  assert.equal(seat3.empty, false);
  assert.equal(seat3.contact, '', 'a filled seat uses the member contact, not the empty-seat preset');
  assert.equal(seat3.puppet, '', 'a filled seat uses the member puppet, not the empty-seat preset');
  assert.equal(seat3.choice, '');
  assert.equal(seat3.feedback, '');

  const seat4 = firstGroup.seats[3];
  assert.equal(seat4.rowIndex, 4);
  assert.equal(seat4.empty, true);
  assert.equal(seat4.name, '空位');
  assert.equal(seat4.path, '');
  assert.equal(seat4.contact, '空位预设4');
  assert.equal(seat4.puppet, '空位秘偶4');
  assert.equal(seat4.isMe, false);

  assert.equal(firstGroup.seats[4].rowIndex, null);
  assert.equal(firstGroup.seats[4].choice, '');
  assert.equal(firstGroup.seats[4].empty, true);

  const seat6 = firstGroup.seats[5];
  assert.equal(seat6.rowIndex, 5, 'feedback writes use the original raw rows index, not the seat number');
  assert.equal(seat6.name, '丙');
  assert.equal(seat6.path, '歌颂者');
  assert.equal(seat6.role, '颂歌');
  assert.equal(seat6.contact, '人脉-丙');
  assert.equal(seat6.puppet, '');
  assert.equal(seat6.isMe, true);
  assert.equal(seat6.choice, 'unavailable');
  assert.equal(seat6.feedback, '无法参加');

  const secondGroup = result.groups[1];
  assert.equal(secondGroup.filled, 1);
  assert.equal(secondGroup.seats[0].rowIndex, 1);
  assert.equal(secondGroup.seats[0].name, '丁');
  assert.equal(secondGroup.seats[0].role, '坦克');
  assert.equal(secondGroup.seats[0].contact, '');
  assert.equal(secondGroup.seats[0].puppet, '');
  assert.equal(secondGroup.seats[1].empty, true);

  const thirdGroup = result.groups[2];
  assert.equal(thirdGroup.filled, 1);
  assert.equal(thirdGroup.seats[0].rowIndex, 0);
  assert.equal(thirdGroup.seats[0].name, '丁');
  assert.equal(thirdGroup.seats[0].contact, '');
  assert.equal(thirdGroup.seats[0].puppet, '');
});

test('data-view teamView: tolerates drafts, empty plans and roster-less members', () => {
  const draft = view.teamView({ selected: { published: false }, rows: [] });
  assert.equal(draft.status, '草稿版本');
  assert.equal(draft.published, false);
  assert.equal(draft.version, '');
  assert.equal(draft.publishedVersion, '');
  assert.equal(draft.rawDate, '');
  assert.deepEqual(draft.groups, []);
  assert.equal(draft.ownTeam, null);

  const empty = view.teamView({});
  assert.equal(empty.status, '暂无队伍安排');
  assert.equal(empty.published, false);
  assert.equal(empty.date, '');
  assert.equal(empty.week, '');
  assert.equal(empty.version, '');
  assert.equal(empty.publishedVersion, '');
  assert.equal(empty.ownTeam, null);
  assert.equal(empty.ownName, '');

  const ghost = view.teamView({
    rows: [{ raid: 1, squad: 1, seat: 1, member: 'ghost' }],
    roster: [],
    own: 'ghost',
  });
  assert.equal(ghost.groups[0].seats[0].name, 'ghost');
  assert.equal(ghost.groups[0].seats[0].path, '');
  assert.equal(ghost.groups[0].seats[0].isMe, true);
  assert.deepEqual(ghost.ownTeam, { raid: 1, squad: 1, seat: 1 });
  assert.equal(ghost.ownName, '');
});

const huntSessions = [
  {
    title: '周三例行讨伐',
    date: '2026-12-30',
    start: '21:30',
    end: '22:00',
    deadline: '21:30',
    difficulty: '困难',
    closed: true,
    version: 'v1',
  },
  {
    title: '周五特别讨伐',
    date: '2027-01-01',
    start: '21:00',
    end: '21:30',
    deadline: '21:00',
    difficulty: '普通',
    closed: false,
    version: 'v2',
  },
];

function huntRaw(ownRow, huntRows) {
  return {
    staff: true,
    date: '2026-12-29',
    week: '2026-12-29',
    own: ownRow ? ownRow.id : null,
    sessions: huntSessions,
    hunt: huntRows || (ownRow ? [ownRow] : []),
  };
}

test('data-view huntView: maps two sessions, own choices and staff aggregate counts', () => {
  const raw = huntRaw(
    { id: 'm1', name: '甲', regular: ['yes', 'pending'], choices: ['no', 'yes'] },
    [
      { id: 'm1', name: '甲', regular: ['yes', 'pending'], choices: ['no', 'yes'] },
      { id: 'm2', name: '乙', regular: ['no', null], choices: ['yes', 'pending'] },
      { id: 'm3', name: '丙', regular: [null, 'yes'], choices: [null, 'no'] },
      { id: 'm4', name: '丁', regular: ['pending', 'no'], choices: [null, null] },
    ],
  );
  const result = view.huntView(raw);
  assert.equal(result.staff, true);
  assert.equal(result.date, '2026-12-29');
  assert.equal(result.week, '2026-12-29');
  assert.equal(result.ownId, 'm1');
  assert.equal(result.ownName, '甲');
  assert.equal(result.ownExists, true);
  assert.equal(result.hasWeeklyReply, true);
  assert.deepEqual(result.regular, ['yes', 'pending']);
  assert.deepEqual(result.choices, ['no', 'yes']);
  assert.equal(result.sessions.length, 2);

  const first = result.sessions[0];
  assert.equal(first.index, 0);
  assert.equal(first.title, '周三例行讨伐');
  assert.equal(first.date, '2026-12-30');
  assert.equal(first.dateLabel, '12月30日');
  assert.equal(first.weekday, '周三');
  assert.equal(first.timeLabel, '21:30–22:00');
  assert.equal(first.difficulty, '困难');
  assert.equal(first.deadline, '21:30');
  assert.equal(first.closed, true);
  assert.equal(first.statusLabel, '已截止');
  assert.equal(first.tone, 'off');
  assert.equal(first.ownChoice, 'no');
  assert.equal(first.ownChoiceLabel, '不参加');
  assert.equal(first.ownRegular, 'yes');
  assert.equal(first.ownRegularLabel, '参加');
  assert.equal(first.replyStatusLabel, '本周请假');
  assert.equal(first.replyTone, 'off');
  assert.deepEqual(first.counts, { yes: 1, no: 1, pending: 0, noReply: 2 });
  assert.equal(first.version, 'v1');

  const second = result.sessions[1];
  assert.equal(second.index, 1);
  assert.equal(second.title, '周五特别讨伐');
  assert.equal(second.dateLabel, '1月1日');
  assert.equal(second.weekday, '周五');
  assert.equal(second.timeLabel, '21:00–21:30');
  assert.equal(second.difficulty, '普通');
  assert.equal(second.closed, false);
  assert.equal(second.statusLabel, '本周安排');
  assert.equal(second.tone, 'ok');
  assert.equal(second.ownChoice, 'yes');
  assert.equal(second.ownChoiceLabel, '参加');
  assert.equal(second.ownRegular, 'pending');
  assert.equal(second.ownRegularLabel, '待定');
  assert.equal(second.replyStatusLabel, '确认参加');
  assert.equal(second.replyTone, 'ok');
  assert.deepEqual(second.counts, { yes: 1, no: 1, pending: 1, noReply: 1 });
  assert.equal(second.version, 'v2');
});

test('data-view huntView: weekly choices override regular labels and cover every branch', () => {
  const mixed = view.huntView(huntRaw({
    id: 'm1',
    name: '甲',
    regular: ['yes', 'no'],
    choices: [null, 'pending'],
  }));
  const mixedFirst = mixed.sessions[0];
  assert.equal(mixedFirst.ownChoice, null);
  assert.equal(mixedFirst.ownChoiceLabel, '未回复');
  assert.equal(mixedFirst.ownRegular, 'yes');
  assert.equal(mixedFirst.ownRegularLabel, '参加');
  assert.equal(mixedFirst.replyStatusLabel, '常规参加');
  assert.equal(mixedFirst.replyTone, 'plan');
  const mixedSecond = mixed.sessions[1];
  assert.equal(mixedSecond.ownChoice, 'pending');
  assert.equal(mixedSecond.ownChoiceLabel, '待定');
  assert.equal(mixedSecond.ownRegular, 'no');
  assert.equal(mixedSecond.ownRegularLabel, '不参加');
  assert.equal(mixedSecond.replyStatusLabel, '待定');
  assert.equal(mixedSecond.replyTone, 'idle');
  assert.equal(mixed.hasWeeklyReply, true);

  const pendingRegular = view.huntView(huntRaw({
    id: 'm1',
    name: '甲',
    regular: ['pending', null],
    choices: [null, null],
  }));
  assert.equal(pendingRegular.sessions[0].ownRegular, 'pending');
  assert.equal(pendingRegular.sessions[0].ownRegularLabel, '待定');
  assert.equal(pendingRegular.sessions[0].replyStatusLabel, '常规待定');
  assert.equal(pendingRegular.sessions[0].replyTone, 'idle');
  assert.equal(pendingRegular.sessions[1].ownRegular, null);
  assert.equal(pendingRegular.sessions[1].ownRegularLabel, '未设置');
  assert.equal(pendingRegular.sessions[1].ownChoiceLabel, '未回复');
  assert.equal(pendingRegular.sessions[1].replyStatusLabel, '未回复');
  assert.equal(pendingRegular.sessions[1].replyTone, 'idle');
  assert.equal(pendingRegular.hasWeeklyReply, false);

  const noBranches = view.huntView(huntRaw({
    id: 'm1',
    name: '甲',
    regular: [null, 'no'],
    choices: ['no', null],
  }));
  assert.equal(noBranches.sessions[0].ownChoiceLabel, '不参加');
  assert.equal(noBranches.sessions[0].ownRegularLabel, '未设置');
  assert.equal(noBranches.sessions[0].replyStatusLabel, '本周请假');
  assert.equal(noBranches.sessions[0].replyTone, 'off');
  assert.equal(noBranches.sessions[1].ownChoiceLabel, '未回复');
  assert.equal(noBranches.sessions[1].ownRegularLabel, '不参加');
  assert.equal(noBranches.sessions[1].replyStatusLabel, '常规不参加');
  assert.equal(noBranches.sessions[1].replyTone, 'off');
});

test('data-view huntView: unbound viewers get the unbound label and no own data', () => {
  const rosterRows = [
    { id: 'm1', name: '甲', regular: ['yes', 'yes'], choices: ['yes', 'no'] },
  ];
  const unbound = view.huntView({
    staff: true,
    date: '2026-12-29',
    week: '2026-12-29',
    own: null,
    sessions: huntSessions,
    hunt: rosterRows,
  });
  assert.equal(unbound.ownId, null);
  assert.equal(unbound.ownName, '');
  assert.equal(unbound.ownExists, false);
  assert.equal(unbound.hasWeeklyReply, false);
  assert.deepEqual(unbound.regular, []);
  assert.deepEqual(unbound.choices, []);
  for (const session of unbound.sessions) {
    assert.equal(session.ownChoice, null);
    assert.equal(session.ownChoiceLabel, '未回复');
    assert.equal(session.ownRegular, null);
    assert.equal(session.ownRegularLabel, '未设置');
    assert.equal(session.replyStatusLabel, '未绑定成员');
    assert.equal(session.replyTone, 'off');
  }
  assert.deepEqual(unbound.sessions[0].counts, { yes: 1, no: 0, pending: 0, noReply: 0 });

  const emptyId = view.huntView({
    staff: true,
    sessions: huntSessions,
    hunt: [{ id: '', name: '空编号成员', regular: ['yes', 'yes'], choices: ['yes', 'yes'] }],
  });
  assert.equal(emptyId.ownId, null);
  assert.equal(emptyId.ownExists, false);
  assert.equal(emptyId.sessions[0].replyStatusLabel, '未绑定成员');
});

test('data-view huntView: missing session choices and regular entries normalize to null', () => {
  const result = view.huntView(huntRaw({ id: 'm1', name: '甲', regular: [], choices: [] }));
  assert.equal(result.ownExists, true);
  assert.equal(result.hasWeeklyReply, false);
  for (const session of result.sessions) {
    assert.equal(session.ownChoice, null);
    assert.equal(session.ownChoiceLabel, '未回复');
    assert.equal(session.ownRegular, null);
    assert.equal(session.ownRegularLabel, '未设置');
    assert.equal(session.replyStatusLabel, '未回复');
    assert.equal(session.replyTone, 'idle');
  }

  const missing = view.huntView(huntRaw({ id: 'm1', name: '甲' }));
  for (const session of missing.sessions) {
    assert.equal(session.ownChoice, null);
    assert.equal(session.ownRegular, null);
  }
});

test('data-view huntView: falls back to neutral session labels when session fields are absent', () => {
  const result = view.huntView({
    staff: false,
    sessions: [{}, { title: '', date: '', start: '', end: '', difficulty: '' }],
    hunt: [],
  });
  assert.equal(result.staff, false);
  assert.equal(result.ownId, null);
  assert.equal(result.sessions.length, 2);
  for (const session of result.sessions) {
    assert.equal(session.title, '讨伐');
    assert.equal(session.date, '');
    assert.equal(session.dateLabel, '日期待定');
    assert.equal(session.weekday, '');
    assert.equal(session.timeLabel, '时间待定');
    assert.equal(session.difficulty, '');
    assert.equal(session.closed, false);
    assert.equal(session.statusLabel, '本周安排');
    assert.equal(session.tone, 'ok');
    assert.equal(session.version, '');
    assert.deepEqual(session.counts, { yes: 0, no: 0, pending: 0, noReply: 0 });
    assert.equal(session.replyStatusLabel, '未绑定成员');
  }
});

test('data-view auctionView: sorts by date/time, maps members, feedback and unique keys', () => {
  const inputRows = [
    {
      date: '2026-12-31',
      time: '21:00',
      place: '大厅',
      members: ['m1', 'm2'],
      pending: '待定一人',
      support: '支援A',
      answers: { m2: { choice: 'confirmed' } },
    },
    {
      date: '2026-12-29',
      time: '20:00',
      place: '',
      members: [],
      answers: {},
    },
    {
      date: '2026-12-29',
      time: '09:00',
      place: '教堂',
      members: ['m3', 'ghost'],
      answers: { m3: { choice: 'unavailable' } },
    },
  ];
  const raw = {
    staff: false,
    date: '2026-12-29',
    selected: { published: true },
    published: 'v9',
    own: 'm2',
    roster: [
      { id: 'm1', name: '甲' },
      { id: 'm2', name: '乙' },
      { id: 'm3', name: '丙' },
    ],
    rows: inputRows,
  };
  const result = view.auctionView(raw);
  assert.equal(result.staff, false);
  assert.equal(result.date, '12月29日');
  assert.equal(result.rawDate, '2026-12-29');
  assert.equal(result.status, '已发布');
  assert.equal(result.published, true);
  assert.equal(result.version, 'v9');
  assert.equal(result.publishedVersion, 'v9');
  assert.equal(result.kind, 'auction');
  assert.equal(result.rows.length, 3);
  assert.deepEqual(result.rows.map((row) => row.time), ['09:00', '20:00', '21:00']);
  assert.deepEqual(result.rows.map((row) => row.key), ['0', '1', '2']);
  assert.deepEqual(result.rows.map((row) => row.rowIndex), [2, 1, 0]);
  assert.equal(new Set(result.rows.map((row) => row.key)).size, 3);
  assert.deepEqual(inputRows.map((row) => row.time), ['21:00', '20:00', '09:00'], 'input rows stay untouched');

  const first = result.rows[0];
  assert.equal(first.rowIndex, 2, 'display sorting must not change the raw rows index');
  assert.equal(first.kind, 'auction');
  assert.equal(first.version, 'v9');
  assert.equal(first.date, '2026-12-29');
  assert.equal(first.dateLabel, '12月29日');
  assert.equal(first.weekday, '周二');
  assert.equal(first.time, '09:00');
  assert.equal(first.place, '教堂');
  assert.deepEqual(first.members, ['m3', 'ghost']);
  assert.deepEqual(first.names, ['丙', 'ghost']);
  assert.equal(first.memberText, '丙、ghost');
  assert.equal(first.memberCount, 2);
  assert.equal(first.pending, '');
  assert.equal(first.support, '');
  assert.equal(first.choice, '');
  assert.equal(first.feedback, '未反馈');
  assert.equal(first.feedbackTone, 'idle');
  assert.equal(first.isMine, false);

  const second = result.rows[1];
  assert.equal(second.rowIndex, 1);
  assert.equal(second.dateLabel, '12月29日');
  assert.equal(second.weekday, '周二');
  assert.equal(second.place, '地点待定');
  assert.deepEqual(second.members, []);
  assert.deepEqual(second.names, []);
  assert.equal(second.memberText, '暂未指定成员');
  assert.equal(second.memberCount, 0);
  assert.equal(second.choice, '');
  assert.equal(second.feedback, '未反馈');
  assert.equal(second.feedbackTone, 'idle');
  assert.equal(second.isMine, false);

  const third = result.rows[2];
  assert.equal(third.rowIndex, 0);
  assert.equal(third.dateLabel, '12月31日');
  assert.equal(third.weekday, '周四');
  assert.equal(third.place, '大厅');
  assert.deepEqual(third.members, ['m1', 'm2']);
  assert.deepEqual(third.names, ['甲', '乙']);
  assert.equal(third.memberText, '甲、乙');
  assert.equal(third.memberCount, 2);
  assert.equal(third.pending, '待定一人');
  assert.equal(third.support, '支援A');
  assert.equal(third.choice, 'confirmed');
  assert.equal(third.feedback, '已确认');
  assert.equal(third.feedbackTone, 'ok');
  assert.equal(third.isMine, true);
});

test('data-view auctionView: maps own feedback variants and plan status', () => {
  const mine = view.auctionView({
    own: 'm1',
    roster: [{ id: 'm1', name: '甲' }],
    rows: [
      {
        date: '2026-12-29',
        time: '10:00',
        place: '甲地',
        members: ['m1'],
        answers: { m1: { choice: 'unavailable' } },
      },
      { date: '2026-12-29', time: '11:00', place: '乙地', members: ['m1'], answers: {} },
      { date: '2026-12-29', time: '12:00', place: '丙地', members: ['m1'] },
    ],
  });
  assert.deepEqual(mine.rows.map((row) => row.feedback), ['无法参加', '未反馈', '未反馈']);
  assert.deepEqual(mine.rows.map((row) => row.feedbackTone), ['off', 'idle', 'idle']);
  assert.deepEqual(mine.rows.map((row) => row.choice), ['unavailable', '', '']);
  assert.deepEqual(mine.rows.map((row) => row.rowIndex), [0, 1, 2]);
  assert.deepEqual(mine.rows.map((row) => row.version), ['', '', '']);
  assert.deepEqual(mine.rows.map((row) => row.isMine), [true, true, true]);
  assert.equal(mine.status, '暂无拍卖安排');
  assert.equal(mine.published, false);
  assert.equal(mine.version, '');
  assert.equal(mine.publishedVersion, '');
  assert.equal(mine.staff, false);
  assert.equal(mine.date, '');

  const draft = view.auctionView({
    date: '2026-12-29',
    selected: { published: false },
    staff: true,
    rows: [],
  });
  assert.equal(draft.status, '草稿版本');
  assert.equal(draft.published, false);
  assert.equal(draft.version, '');
  assert.equal(draft.staff, true);
  assert.equal(draft.date, '12月29日');
  assert.deepEqual(draft.rows, []);

  const published = view.auctionView({ selected: { published: true } });
  assert.equal(published.status, '已发布');
  assert.equal(published.published, true);
  assert.equal(published.version, '', 'selected.version must not be used as the feedback version');
});

test('data-view teamView/auctionView: feedback version only comes from top-level published', () => {
  const team = view.teamView({
    date: '2026-12-29',
    selected: { version: 'draft-2', published: false },
    published: 'pub-1',
    rows: [],
  });
  assert.equal(team.version, 'pub-1');
  assert.equal(team.publishedVersion, 'pub-1');
  assert.equal(team.published, false, 'a staff-selected draft is not reported as published');

  const draftOnly = view.teamView({
    selected: { version: 'draft-1', published: true },
    rows: [],
  });
  assert.equal(draftOnly.version, '');
  assert.equal(draftOnly.publishedVersion, '');

  const auction = view.auctionView({
    date: '2026-12-29',
    selected: { version: 'draft-1', published: true },
    published: 7,
    rows: [{ date: '2026-12-29', time: '10:00', members: [] }],
  });
  assert.equal(auction.version, 7);
  assert.equal(auction.publishedVersion, 7);
  assert.equal(auction.rows[0].version, 7);

  const auctionDraft = view.auctionView({ selected: { version: 'draft-1', published: true } });
  assert.equal(auctionDraft.version, '');
  assert.equal(auctionDraft.publishedVersion, '');
});

test('data-view alliesView: separates local and cross and filters inactive entries', () => {
  const result = view.alliesView({
    rows: [
      {
        name: '本服甲',
        scope: 'local',
        region: '本服',
        alias: 'A',
        chief: '会长甲',
        note: '备注甲',
        active: true,
      },
      {
        name: '跨服乙',
        scope: 'cross',
        region: '跨服',
        alias: 'B',
        chief: '会长乙',
        note: '备注乙',
        active: false,
      },
      { name: '跨服丙', scope: 'cross', active: true },
      { name: '未知丁', scope: 'other', active: true },
      null,
      { name: '本服戊', scope: 'local', active: undefined },
    ],
  });
  assert.deepEqual(result.rows, [
    {
      key: '0',
      name: '本服甲',
      scope: 'local',
      scopeLabel: '本服',
      region: '本服',
      alias: 'A',
      chief: '会长甲',
      note: '备注甲',
    },
    {
      key: '1',
      name: '跨服丙',
      scope: 'cross',
      scopeLabel: '跨服',
      region: '',
      alias: '',
      chief: '',
      note: '',
    },
    {
      key: '2',
      name: '未知丁',
      scope: 'cross',
      scopeLabel: '跨服',
      region: '',
      alias: '',
      chief: '',
      note: '',
    },
    {
      key: '3',
      name: '本服戊',
      scope: 'local',
      scopeLabel: '本服',
      region: '',
      alias: '',
      chief: '',
      note: '',
    },
  ]);
  assert.deepEqual(result.local.map((row) => row.name), ['本服甲', '本服戊']);
  assert.deepEqual(result.cross.map((row) => row.name), ['跨服丙', '未知丁']);
  assert.equal(result.rows.some((row) => row.name === '跨服乙'), false);
});

test('data-view dragonView: groups by line, sums known headcounts and maps allies/transfers', () => {
  const result = view.dragonView({
    scope: 'cross',
    phase: 'battle',
    lines: ['A线', 'B线', 'A线', ''],
    allies: [{ name: '盟友会', chief: '盟友会长' }],
    rows: [
      {
        line: 'A线',
        club: '甲会',
        chief: '会长甲',
        planned: 10,
        actual: 8,
        rank: 3,
        score: 12345,
        support: '支援甲',
        transfer: { state: 'planned', target: '乙会', count: 5 },
      },
      {
        line: 'A线',
        club: '盟友会',
        chief: '',
        planned: null,
        actual: null,
        rank: null,
        score: null,
        support: '',
        transfer: null,
      },
      {
        line: 'B线',
        club: '乙会',
        chief: '会长乙',
        planned: 0,
        actual: 3,
        transfer: { state: 'transit', target: '丙会', count: 2 },
      },
      {
        line: 'C线',
        club: '丙会',
        chief: '会长丙',
        planned: 4,
        actual: 5,
        transfer: { state: 'arrived', target: '丁会', count: 1 },
      },
      { line: 'C线', club: '丁会', planned: 6, actual: null },
      { line: '', club: '无线会', planned: 7, actual: 7 },
    ],
  });
  assert.equal(result.scope, 'cross');
  assert.equal(result.scopeLabel, '跨服');
  assert.equal(result.phase, 'battle');
  assert.equal(result.phaseLabel, '开战');
  assert.deepEqual(result.allies, ['盟友会']);
  assert.deepEqual(result.groups.map((group) => group.line), ['A线', 'B线', 'C线']);

  const lineA = result.groups[0];
  assert.equal(lineA.clubs.length, 2);
  assert.equal(lineA.plannedTotal, 10);
  assert.equal(lineA.actualTotal, 8);
  assert.equal(lineA.unknownPlanned, 1);
  const clubA = lineA.clubs[0];
  assert.equal(clubA.club, '甲会');
  assert.equal(clubA.chief, '会长甲');
  assert.equal(clubA.planned, 10);
  assert.equal(clubA.plannedText, '10');
  assert.equal(clubA.actual, 8);
  assert.equal(clubA.actualText, '8');
  assert.equal(clubA.rank, '3');
  assert.equal(clubA.score, '12,345');
  assert.equal(clubA.support, '支援甲');
  assert.deepEqual(clubA.transfer, { target: '乙会', count: 5, stateLabel: '计划' });
  assert.equal(clubA.isAlly, false);
  const ally = lineA.clubs[1];
  assert.equal(ally.club, '盟友会');
  assert.equal(ally.chief, '会长待补');
  assert.equal(ally.planned, null);
  assert.equal(ally.plannedText, '待定');
  assert.equal(ally.actual, null);
  assert.equal(ally.actualText, '待定');
  assert.equal(ally.rank, '');
  assert.equal(ally.score, '');
  assert.equal(ally.transfer, null);
  assert.equal(ally.isAlly, true);

  const lineB = result.groups[1];
  assert.equal(lineB.clubs.length, 1);
  assert.equal(lineB.plannedTotal, 0);
  assert.equal(lineB.actualTotal, 3);
  assert.equal(lineB.unknownPlanned, 0);
  assert.equal(lineB.clubs[0].planned, 0);
  assert.equal(lineB.clubs[0].plannedText, '0');
  assert.equal(lineB.clubs[0].actual, 3);
  assert.equal(lineB.clubs[0].actualText, '3');
  assert.equal(lineB.clubs[0].rank, '');
  assert.deepEqual(lineB.clubs[0].transfer, { target: '丙会', count: 2, stateLabel: '途中' });

  const lineC = result.groups[2];
  assert.equal(lineC.clubs.length, 2);
  assert.equal(lineC.plannedTotal, 10);
  assert.equal(lineC.actualTotal, 5);
  assert.equal(lineC.unknownPlanned, 0);
  assert.equal(lineC.clubs[0].isAlly, false);
  assert.deepEqual(lineC.clubs[0].transfer, { target: '丁会', count: 1, stateLabel: '已到达' });
  assert.equal(lineC.clubs[1].chief, '会长待补');
  assert.equal(lineC.clubs[1].planned, 6);
  assert.equal(lineC.clubs[1].actual, null);
  assert.equal(lineC.clubs[1].actualText, '待定');
});

test('data-view dragonView: defaults and declared lines without clubs still render', () => {
  const empty = view.dragonView({});
  assert.equal(empty.scope, 'local');
  assert.equal(empty.scopeLabel, '本服');
  assert.equal(empty.phase, 'planning');
  assert.equal(empty.phaseLabel, '备战');
  assert.deepEqual(empty.groups, []);
  assert.deepEqual(empty.allies, []);

  const declared = view.dragonView({ lines: ['空线'], rows: [] });
  assert.deepEqual(declared.groups, [
    { line: '空线', clubs: [], plannedTotal: 0, actualTotal: 0, unknownPlanned: 0 },
  ]);
});

test('data-view auditView: maps counts, member labels and initial expanded state', () => {
  const result = view.auditView({
    week: '2026-12-29',
    date: '2026-12-29',
    sessions: [
      {
        title: '周三例行讨伐',
        date: '2026-12-30',
        start: '21:30',
        end: '22:00',
        difficulty: '困难',
        closed: true,
        actualRecordedAt: '2026-12-30 22:10',
        counts: { yes: 2, no: 1, pending: 1, noReply: 0, actual: 2, recorded: true },
        members: [
          { id: 'm1', name: '甲', path: '战士', regular: 'yes', choice: 'yes', actual: true },
          { id: 'm2', name: '乙', path: '', regular: 'no', choice: 'no', actual: false },
          { id: 'm3', name: '丙', regular: 'pending', choice: 'pending', actual: null },
          { id: 'm4', name: '丁', regular: null, choice: null, actual: undefined },
        ],
      },
      { title: '', date: '', closed: false },
    ],
  });
  assert.equal(result.week, '2026-12-29');
  assert.equal(result.date, '2026-12-29');
  assert.equal(result.sessions.length, 2);

  const first = result.sessions[0];
  assert.equal(first.key, '0');
  assert.equal(first.title, '周三例行讨伐');
  assert.equal(first.dateLabel, '12月30日');
  assert.equal(first.weekday, '周三');
  assert.equal(first.timeLabel, '21:30–22:00');
  assert.equal(first.difficulty, '困难');
  assert.equal(first.closed, true);
  assert.equal(first.statusLabel, '已截止');
  assert.equal(first.actualRecordedAt, '2026-12-30 22:10');
  assert.deepEqual(first.counts, {
    yes: 2,
    no: 1,
    pending: 1,
    noReply: 0,
    actual: 2,
    recorded: true,
  });
  assert.equal(first.expanded, false);
  assert.equal(first.members.length, 4);
  assert.deepEqual(first.members[0], {
    id: 'm1',
    name: '甲',
    path: '战士',
    choice: 'yes',
    choiceLabel: '参加',
    regularLabel: '参加',
    actual: true,
    actualLabel: '到场',
  });
  assert.equal(first.members[1].choiceLabel, '不参加');
  assert.equal(first.members[1].actualLabel, '未到场');
  assert.equal(first.members[1].choice, 'no');
  assert.equal(first.members[1].actual, false);
  assert.equal(first.members[2].choiceLabel, '待定');
  assert.equal(first.members[2].regularLabel, '待定');
  assert.equal(first.members[2].actualLabel, '未记录');
  assert.equal(first.members[2].actual, null);
  assert.equal(first.members[3].choiceLabel, '未回复');
  assert.equal(first.members[3].regularLabel, '未设置');
  assert.equal(first.members[3].actualLabel, '未记录');
  assert.equal(first.members[3].actual, undefined);

  const second = result.sessions[1];
  assert.equal(second.key, '1');
  assert.equal(second.title, '讨伐');
  assert.equal(second.dateLabel, '日期待定');
  assert.equal(second.weekday, '');
  assert.equal(second.timeLabel, '时间待定');
  assert.equal(second.difficulty, '');
  assert.equal(second.closed, false);
  assert.equal(second.statusLabel, '本周安排');
  assert.equal(second.actualRecordedAt, '');
  assert.deepEqual(second.counts, {
    yes: 0,
    no: 0,
    pending: 0,
    noReply: 0,
    actual: 0,
    recorded: false,
  });
  assert.deepEqual(second.members, []);
  assert.equal(second.expanded, false);
});

test('data-view: every view tolerates missing raw input', () => {
  for (const raw of [undefined, null, {}]) {
    const members = view.membersView(raw);
    assert.deepEqual(members, { rows: [], ownId: null, total: 0 });

    const rank = view.rankView(raw);
    assert.deepEqual(rank.rows, []);
    assert.equal(rank.summary.total, 0);
    assert.equal(rank.summary.live, false);

    const team = view.teamView(raw);
    assert.deepEqual(team.groups, []);
    assert.equal(team.filledCount, 0);
    assert.equal(team.ownTeam, null);
    assert.equal(team.status, '暂无队伍安排');
    assert.equal(team.version, '');
    assert.equal(team.publishedVersion, '');
    assert.equal(team.rawDate, '');

    const hunt = view.huntView(raw);
    assert.equal(hunt.staff, false);
    assert.equal(hunt.ownId, null);
    assert.equal(hunt.ownExists, false);
    assert.deepEqual(hunt.sessions, []);
    assert.deepEqual(hunt.regular, []);
    assert.deepEqual(hunt.choices, []);

    const auction = view.auctionView(raw);
    assert.deepEqual(auction.rows, []);
    assert.equal(auction.status, '暂无拍卖安排');
    assert.equal(auction.published, false);
    assert.equal(auction.version, '');
    assert.equal(auction.publishedVersion, '');
    assert.equal(auction.rawDate, '');

    const allies = view.alliesView(raw);
    assert.deepEqual(allies, { rows: [], local: [], cross: [] });

    const dragon = view.dragonView(raw);
    assert.deepEqual(dragon.groups, []);
    assert.deepEqual(dragon.allies, []);
    assert.equal(dragon.scope, 'local');
    assert.equal(dragon.phase, 'planning');

    const audit = view.auditView(raw);
    assert.deepEqual(audit, { week: '', date: '', sessions: [] });
  }
});
