import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const notice = require('../miniprogram/utils/raffle-notice.js');

const {
  TITLE_LIMIT,
  NOTE_LIMIT,
  WINNER_NAME_LIMIT,
  WINNER_PREVIEW_LIMIT,
  truncateText,
  toShanghaiDateKey,
  formatNoticeDate,
  normalizeWinners,
  formatWinnerText,
  canViewRaffleNotice,
  sortNotices,
  pickLatestNotice,
  pickLatestIssue,
  buildRaffleNotice
} = notice;

function row(overrides) {
  return Object.assign({
    id: 'r',
    title: '12/13',
    prize: '月卡',
    winners: ['空明禁心'],
    note: '',
    publishedAt: '2026-12-13T21:18:43+08:00'
  }, overrides || {});
}

test('raffle-notice: buildRaffleNotice hides when there is no usable notice', () => {
  const cases = [undefined, null, '', 'oops', 0, [], {}, [null, undefined, {}, 'x', 3]];
  for (const input of cases) {
    assert.deepEqual(buildRaffleNotice(input), {
      visible: false,
      notice: null,
      total: 0,
      totalText: ''
    });
  }
  assert.equal(buildRaffleNotice([], { total: 56 }).visible, false);
  assert.equal(pickLatestNotice([]), null);
  assert.equal(pickLatestIssue([null, {}]), null);
});

test('raffle-notice: sortNotices/pickLatestNotice order newest first, stay stable and do not mutate input', () => {
  const rows = [
    row({ id: 'old', title: '11/29', publishedAt: '2026-11-29T21:24:41+08:00' }),
    row({ id: 'new', publishedAt: '2026-12-13T21:18:43+08:00' }),
    null,
    row({ id: 'mid', publishedAt: '2026-12-13T21:18:16+08:00' }),
    {}
  ];
  const snapshot = JSON.stringify(rows);
  const sorted = sortNotices(rows);
  assert.deepEqual(sorted.map((item) => item.id), ['new', 'mid', 'old']);
  assert.equal(JSON.stringify(rows), snapshot);
  assert.equal(pickLatestNotice(rows).id, 'new');
  assert.equal(pickLatestNotice(rows[1]).id, 'new');

  const tied = sortNotices([
    row({ id: 'first', publishedAt: '2026-12-13T21:18:43+08:00' }),
    row({ id: 'second', publishedAt: '2026-12-13T21:18:43+08:00' })
  ]);
  assert.deepEqual(tied.map((item) => item.id), ['first', 'second']);
});

test('raffle-notice: single record degrades to one winner with fallbacks for missing fields', () => {
  const sparse = buildRaffleNotice({ id: 'single', title: '单条', prize: '', publishedAt: '2026-12-13' });
  assert.equal(sparse.visible, true);
  assert.equal(sparse.total, 1);
  assert.equal(sparse.totalText, '共 1 场');
  assert.equal(sparse.notice.title, '单条');
  assert.equal(sparse.notice.titleText, '单条');
  assert.equal(sparse.notice.dateLabel, '2026年12月13日');
  assert.equal(sparse.notice.prize, '');
  assert.equal(sparse.notice.prizeText, '—');
  assert.equal(sparse.notice.issueCount, 1);
  assert.equal(sparse.notice.winnerCount, 0);
  assert.deepEqual(sparse.notice.winners, []);
  assert.deepEqual(sparse.notice.winnerChips, []);
  assert.equal(sparse.notice.extraWinners, 0);
  assert.equal(sparse.notice.winnerText, '');
  assert.equal(sparse.notice.winnerSummary, '暂无中奖名单');
  assert.equal(sparse.notice.summaryText, '单条 · 暂无中奖名单');
  assert.equal(sparse.notice.hasNote, false);
  assert.equal(sparse.notice.noteText, '');

  const single = buildRaffleNotice(row({ id: 's', winners: ['空明禁心'] }));
  assert.equal(single.notice.issueCount, 1);
  assert.equal(single.notice.winnerCount, 1);
  assert.equal(single.notice.extraWinners, 0);
  assert.equal(single.notice.summaryText, '12/13 · 月卡 · 共 1 位中奖');
  assert.equal(single.notice.winnerText, '空明禁心');
  assert.deepEqual(single.notice.winnerChips, [
    { key: 'winner-0', name: '空明禁心', text: '空明禁心' }
  ]);
});

test('raffle-notice: latest issue aggregates same title + Shanghai publish date and dedupes winners', () => {
  const rows = [
    row({ id: 'a', winners: ['空明禁心'], publishedAt: '2026-12-13T21:18:43+08:00' }),
    row({ id: 'b', winners: ['喻星星', '空明禁心', '  '], publishedAt: '2026-12-13T21:18:16+08:00' }),
    row({ id: 'c', winners: [{ name: '恶霸叁' }, '空明禁心'], publishedAt: '2026-12-13T21:17:48+08:00' }),
    row({ id: 'old', title: '11/29', prize: '月卡x1', winners: ['喑清清'], publishedAt: '2026-11-29T21:24:41+08:00' })
  ];
  const issue = pickLatestIssue(rows);
  assert.equal(issue.title, '12/13');
  assert.equal(issue.dateKey, '2026-12-13');
  assert.deepEqual(issue.rows.map((item) => item.id), ['a', 'b', 'c']);

  const view = buildRaffleNotice(rows);
  assert.equal(view.visible, true);
  assert.equal(view.total, 4);
  assert.equal(view.totalText, '共 4 场');
  assert.equal(view.notice.id, 'a');
  assert.equal(view.notice.issueKey, '2026-12-13|12/13');
  assert.equal(view.notice.issueCount, 3);
  assert.equal(view.notice.title, '12/13');
  assert.equal(view.notice.dateLabel, '2026年12月13日');
  assert.equal(view.notice.prize, '月卡');
  assert.deepEqual(view.notice.prizeList, ['月卡']);
  assert.deepEqual(view.notice.winners, ['空明禁心', '喻星星', '恶霸叁']);
  assert.equal(view.notice.winnerCount, 3);
  assert.deepEqual(view.notice.winnerChips.map((chip) => chip.name), ['空明禁心', '喻星星', '恶霸叁']);
  assert.equal(view.notice.extraWinners, 0);
  assert.equal(view.notice.winnerText, '空明禁心、喻星星、恶霸叁');
  assert.equal(view.notice.winnerSummary, '空明禁心、喻星星、恶霸叁');
  assert.equal(view.notice.summaryText, '12/13 · 月卡 · 共 3 位中奖');
  assert.equal(view.notice.hasNote, false);
});

test('raffle-notice: rebuilding from an already-built notice keeps the aggregated issue', () => {
  const rows = [
    row({ id: 'a', winners: ['空明禁心'], publishedAt: '2026-12-13T21:18:43+08:00' }),
    row({ id: 'b', winners: ['喻星星'], publishedAt: '2026-12-13T21:18:16+08:00' }),
    row({ id: 'c', winners: ['恶霸叁'], publishedAt: '2026-12-13T21:17:48+08:00' }),
    row({ id: 'old', title: '11/29', winners: ['喑清清'], publishedAt: '2026-11-29T21:24:41+08:00' })
  ];
  const first = buildRaffleNotice(rows); // total 4, issueCount 3
  assert.equal(first.notice.issueCount, 3);
  const second = buildRaffleNotice(first.notice, { total: 56 });
  assert.equal(second.visible, true);
  assert.equal(second.total, 56);
  assert.equal(second.totalText, '共 56 场');
  assert.equal(second.notice.issueCount, 3);
  assert.equal(second.notice.winnerCount, 3);
  assert.deepEqual(second.notice.winners, ['空明禁心', '喻星星', '恶霸叁']);
  assert.equal(second.notice.summaryText, '12/13 · 月卡 · 共 3 位中奖');
  assert.deepEqual(second.notice, first.notice);
  assert.equal(buildRaffleNotice(first.notice).total, 3); // 无 total 时回落到本期记录数
  assert.notEqual(second.notice, first.notice); // 返回副本，不共享引用
});

test('raffle-notice: distinct prizes in one issue are merged and deduped', () => {
  const rows = [
    row({ id: 'a', prize: '月卡', winners: ['A'], publishedAt: '2026-12-13T21:00:00+08:00' }),
    row({ id: 'b', prize: '月卡x2', winners: ['B'], publishedAt: '2026-12-13T20:00:00+08:00' }),
    row({ id: 'c', prize: ' 月卡 ', winners: ['C'], publishedAt: '2026-12-13T19:00:00+08:00' })
  ];
  const view = buildRaffleNotice(rows);
  assert.deepEqual(view.notice.prizeList, ['月卡', '月卡x2']);
  assert.equal(view.notice.prize, '月卡 / 月卡x2');
  assert.equal(view.notice.summaryText, '12/13 · 月卡 / 月卡x2 · 共 3 位中奖');
  assert.equal(view.notice.issueCount, 3);
});

test('raffle-notice: same title on a different date is not merged across issues', () => {
  const rows = [
    row({ id: 'late', winners: ['新期'], publishedAt: '2026-12-14T00:05:00+08:00' }),
    row({ id: 'prev', winners: ['旧期'], publishedAt: '2026-12-13T23:55:00+08:00' }),
    row({ id: 'other', title: '11/29', winners: ['另期'], publishedAt: '2026-12-13T23:50:00+08:00' })
  ];
  const view = buildRaffleNotice(rows);
  assert.equal(view.notice.issueCount, 1);
  assert.deepEqual(view.notice.winners, ['新期']);
  assert.equal(view.notice.dateLabel, '2026年12月14日');
  assert.equal(view.notice.summaryText, '12/13 · 月卡 · 共 1 位中奖');
  assert.equal(view.total, 3);
});

test('raffle-notice: different titles and different years stay in separate issues', () => {
  const rows = [
    row({ id: 'a', winners: ['A'], publishedAt: '2026-12-13T21:18:43+08:00' }),
    row({ id: 'b', title: '11/29', winners: ['B'], publishedAt: '2026-12-13T21:00:00+08:00' }),
    row({ id: 'c', winners: ['C'], publishedAt: '2026-12-13T20:00:00+08:00' }),
    row({ id: 'lastYear', winners: ['去年'], publishedAt: '2025-12-13T21:18:43+08:00' })
  ];
  const view = buildRaffleNotice(rows);
  assert.equal(view.notice.dateKey, '2026-12-13');
  assert.equal(view.notice.issueCount, 2);
  assert.deepEqual(view.notice.winners, ['A', 'C']);
  assert.equal(view.notice.summaryText, '12/13 · 月卡 · 共 2 位中奖');
  assert.equal(view.total, 4);
});

test('raffle-notice: Shanghai timezone conversion handles explicit offsets, naive times and timestamps', () => {
  assert.equal(toShanghaiDateKey('2026-12-13T21:18:43+08:00'), '2026-12-13');
  assert.equal(toShanghaiDateKey('2026-12-13T16:30:00Z'), '2026-12-14');
  assert.equal(toShanghaiDateKey('2026-12-13T15:30:00Z'), '2026-12-13');
  assert.equal(toShanghaiDateKey('2026-12-13T21:18:43+0800'), '2026-12-13');
  assert.equal(toShanghaiDateKey('2026-12-13T21:18:43.500+08:00'), '2026-12-13');
  assert.equal(toShanghaiDateKey('2026-12-13T21:18:43-05:00'), '2026-12-14');
  assert.equal(toShanghaiDateKey('2026-12-13 21:18:43'), '2026-12-13');
  assert.equal(toShanghaiDateKey('2026-12-13'), '2026-12-13');
  assert.equal(toShanghaiDateKey('2026-1-5'), '2026-01-05');
  assert.equal(toShanghaiDateKey('2024-02-29'), '2024-02-29');

  const instant = Date.parse('2026-12-13T13:18:43Z'); // 上海 2026-12-13 21:18:43
  assert.equal(toShanghaiDateKey(String(instant)), '2026-12-13');
  assert.equal(toShanghaiDateKey(String(Math.floor(instant / 1000))), '2026-12-13');
  assert.equal(toShanghaiDateKey(String(Date.parse('2026-12-13T16:30:00Z'))), '2026-12-14');

  assert.equal(formatNoticeDate('2026-12-13T21:18:43+08:00'), '2026年12月13日');
  assert.equal(formatNoticeDate('2026-12-13T16:30:00Z'), '2026年12月14日');
  assert.equal(formatNoticeDate('2026-12-13'), '2026年12月13日');
});

test('raffle-notice: ISO Z records are aggregated by their Shanghai publish date', () => {
  const rows = [
    row({ id: 'z-late', winners: ['A'], publishedAt: '2026-12-13T16:30:00Z' }), // 上海 12/14 00:30
    row({ id: 'z-early', winners: ['B'], publishedAt: '2026-12-13T15:30:00Z' }), // 上海 12/13 23:30
    row({ id: 'plus-late', winners: ['C'], publishedAt: '2026-12-14T00:45:00+08:00' }) // 上海 12/14 00:45
  ];
  const view = buildRaffleNotice(rows);
  assert.equal(view.notice.id, 'plus-late');
  assert.equal(view.notice.dateKey, '2026-12-14');
  assert.equal(view.notice.issueCount, 2);
  assert.deepEqual(view.notice.winners, ['C', 'A']);
  assert.equal(view.notice.dateLabel, '2026年12月14日');
  assert.equal(view.notice.summaryText, '12/13 · 月卡 · 共 2 位中奖');
  assert.equal(view.total, 3);
});

test('raffle-notice: many winners across an issue show the first five and the remaining count', () => {
  const rows = [
    row({ id: 'a', winners: ['甲', '乙', '丙'], publishedAt: '2026-12-13T21:00:00+08:00' }),
    row({ id: 'b', winners: ['丁', '戊', '己', '庚'], publishedAt: '2026-12-13T20:00:00+08:00' })
  ];
  const view = buildRaffleNotice(rows);
  assert.equal(WINNER_PREVIEW_LIMIT, 5);
  assert.equal(view.notice.issueCount, 2);
  assert.equal(view.notice.winnerCount, 7);
  assert.deepEqual(view.notice.winnerChips.map((chip) => chip.name), ['甲', '乙', '丙', '丁', '戊']);
  assert.equal(view.notice.extraWinners, 2);
  assert.equal(view.notice.winnerText, '甲、乙、丙、丁、戊 等 7 人');
  assert.equal(view.notice.winnerSummary, '甲、乙、丙、丁、戊 等 7 人');
  assert.equal(view.notice.summaryText, '12/13 · 月卡 · 共 7 位中奖');

  const singleRowMany = buildRaffleNotice(row({
    id: 'many',
    title: '多人中奖',
    winners: ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
  }));
  assert.equal(singleRowMany.notice.issueCount, 1);
  assert.equal(singleRowMany.notice.winnerCount, 10);
  assert.equal(singleRowMany.notice.extraWinners, 5);
  assert.deepEqual(singleRowMany.notice.winnerChips.map((chip) => chip.name), ['甲', '乙', '丙', '丁', '戊']);
  assert.equal(singleRowMany.notice.winnerText, '甲、乙、丙、丁、戊 等 10 人');
});

test('raffle-notice: empty prize, note, winners and missing date fall back safely', () => {
  const view = buildRaffleNotice({
    id: 'empty-fields',
    title: '   ',
    prize: '  ',
    winners: ['', null, '  ', {}],
    note: '\n ',
    publishedAt: ''
  });
  assert.equal(view.visible, true);
  assert.equal(view.notice.title, '活动结果');
  assert.equal(view.notice.titleText, '活动结果');
  assert.equal(view.notice.prize, '');
  assert.equal(view.notice.prizeText, '—');
  assert.equal(view.notice.dateKey, '');
  assert.equal(view.notice.dateLabel, '日期待定');
  assert.equal(view.notice.winnerCount, 0);
  assert.deepEqual(view.notice.winnerChips, []);
  assert.equal(view.notice.winnerText, '');
  assert.equal(view.notice.winnerSummary, '暂无中奖名单');
  assert.equal(view.notice.summaryText, '活动结果 · 暂无中奖名单');
  assert.equal(view.notice.hasNote, false);
  assert.equal(view.notice.noteText, '');
  assert.equal(view.notice.issueCount, 1);
});

test('raffle-notice: formatWinnerText and normalizeWinners handle truncation and legacy shapes', () => {
  assert.equal(formatWinnerText([]), '');
  assert.equal(formatWinnerText(null), '');
  assert.equal(formatWinnerText('空明禁心'), '空明禁心');
  assert.equal(formatWinnerText(['A', 'B', 'C']), 'A、B、C');
  assert.equal(formatWinnerText(['A', 'B', 'C', 'D', 'E']), 'A、B、C、D、E');
  assert.equal(formatWinnerText(['A', 'B', 'C', 'D', 'E', 'F']), 'A、B、C、D、E 等 6 人');
  assert.equal(formatWinnerText(['A', 'B', 'C', 'D'], { max: 2 }), 'A、B 等 4 人');
  assert.equal(formatWinnerText(['A', 'B', 'C'], { max: 2, separator: ' / ' }), 'A / B 等 3 人');
  assert.equal(formatWinnerText(['A', 'B', 'C'], { max: 0 }), 'A、B、C');

  assert.deepEqual(normalizeWinners(['A', ' A ', '', null, { name: 'B' }, 'A', 'B']), ['A', 'B']);
  assert.deepEqual(normalizeWinners('甲、乙, 丙；甲\n丁'), ['甲', '乙', '丙', '丁']);
  assert.deepEqual(normalizeWinners([{ name: '  ' }, { other: 'x' }, undefined]), []);
  assert.deepEqual(normalizeWinners(undefined), []);
});

test('raffle-notice: long title, note and winner names are truncated with ellipsis', () => {
  const longTitle = '十二月十三日俱乐部抽奖活动结果公示'.repeat(3) + '最终解释权';
  const longNote = '请中奖成员在公示后七日内联系管理组领取月卡，逾期视为放弃。'.repeat(4);
  const longName = '这是一个非常非常长的中奖成员昵称';
  const view = buildRaffleNotice(row({
    id: 'long',
    title: '  ' + longTitle + '  ',
    prize: ' 月卡 ',
    winners: [longName, '短名'],
    note: '  第一行\n\n第二行 ' + longNote + '  '
  }));

  assert.equal(view.notice.title, longTitle);
  assert.equal(view.notice.titleText, Array.from(longTitle).slice(0, TITLE_LIMIT).join('') + '…');
  assert.equal(Array.from(view.notice.titleText).length, TITLE_LIMIT + 1);
  assert.equal(view.notice.summaryText, view.notice.titleText + ' · 月卡 · 共 2 位中奖');
  assert.equal(view.notice.prize, '月卡');
  assert.equal(view.notice.hasNote, true);
  assert.ok(view.notice.note.startsWith('第一行 第二行 '));
  assert.equal(Array.from(view.notice.noteText).length, NOTE_LIMIT + 1);
  assert.ok(view.notice.noteText.endsWith('…'));
  assert.ok(view.notice.note.startsWith(view.notice.noteText.slice(0, -1)));

  assert.equal(view.notice.winnerChips[0].name, longName);
  assert.equal(
    view.notice.winnerChips[0].text,
    Array.from(longName).slice(0, WINNER_NAME_LIMIT).join('') + '…'
  );
  assert.equal(view.notice.winnerChips[1].text, '短名');
  assert.equal(view.notice.winnerSummary, longName + '、短名');
});

test('raffle-notice: notes from the latest issue are merged and deduped, other issues ignored', () => {
  const rows = [
    row({ id: 'a', winners: ['A'], note: ' 领取方式：联系管理组 ', publishedAt: '2026-12-13T21:18:43+08:00' }),
    row({ id: 'b', winners: ['B'], note: '领取方式：联系管理组', publishedAt: '2026-12-13T21:00:00+08:00' }),
    row({ id: 'c', winners: ['C'], note: '逾期不候', publishedAt: '2026-12-13T20:00:00+08:00' }),
    row({ id: 'old', title: '11/29', winners: ['D'], note: '旧期备注', publishedAt: '2026-11-29T21:00:00+08:00' })
  ];
  const view = buildRaffleNotice(rows);
  assert.equal(view.notice.hasNote, true);
  assert.equal(view.notice.note, '领取方式：联系管理组；逾期不候');
  assert.equal(view.notice.noteText, '领取方式：联系管理组；逾期不候');
  assert.equal(view.notice.winnerCount, 3);
  assert.equal(view.notice.summaryText, '12/13 · 月卡 · 共 3 位中奖');
});

test('raffle-notice: total option overrides the issue count and invalid values fall back to valid rows', () => {
  const latest = row({ id: 'l', winners: ['A'] });
  const older = row({ id: 'o', title: '11/29', publishedAt: '2026-11-29T21:00:00+08:00' });

  const withTotal = buildRaffleNotice([latest, older], { total: 56 });
  assert.equal(withTotal.total, 56);
  assert.equal(withTotal.totalText, '共 56 场');
  assert.equal(withTotal.notice.issueCount, 1);
  assert.equal(withTotal.notice.summaryText, '12/13 · 月卡 · 共 1 位中奖');
  assert.equal(buildRaffleNotice(latest, { total: '56' }).total, 56);

  for (const bad of [undefined, null, '', 0, -3, 'abc', NaN]) {
    const view = buildRaffleNotice([latest, older], { total: bad });
    assert.equal(view.total, 2);
    assert.equal(view.totalText, '共 2 场');
  }

  const mixed = buildRaffleNotice([
    { id: 'x', title: '12/13', publishedAt: '2026-12-13T21:00:00+08:00' },
    null,
    {},
    'bad',
    7,
    { title: '11/29', publishedAt: '2026-11-29T21:00:00+08:00' }
  ]);
  assert.equal(mixed.visible, true);
  assert.equal(mixed.total, 2);
  assert.equal(mixed.notice.issueCount, 1);
});

test('raffle-notice: canViewRaffleNotice gates on session.pages including results', () => {
  assert.equal(canViewRaffleNotice({ pages: ['notifications', 'results'] }), true);
  assert.equal(canViewRaffleNotice(['results']), true);
  assert.equal(canViewRaffleNotice({ pages: ['home', 'notifications'] }), false);
  assert.equal(canViewRaffleNotice({ pages: 'results' }), false);
  assert.equal(canViewRaffleNotice({}), false);
  assert.equal(canViewRaffleNotice(null), false);
  assert.equal(canViewRaffleNotice(undefined), false);
});

test('raffle-notice: truncateText counts code points and keeps whitespace tidy', () => {
  assert.equal(truncateText('  a   b  ', 10), 'a b');
  assert.equal(truncateText('abcdefghij', 4), 'abcd…');
  assert.equal(truncateText('', 10), '');
  assert.equal(
    truncateText('😀😁😂😃😄😅😆😇😈😉😊😋😌😍', 10),
    '😀😁😂😃😄😅😆😇😈😉…'
  );
});

test('raffle-notice: invalid date inputs degrade to 日期待定', () => {
  const invalid = [
    '',
    null,
    undefined,
    'not-a-date',
    '2026-13-01',
    '2026-02-30',
    '2026-02-29',
    '2026-12-13T25:00:00Z',
    '2026-12-13T21:18:43+15:00',
    '2026-12-13T21:18:43+08',
    '20261213'
  ];
  for (const value of invalid) {
    assert.equal(toShanghaiDateKey(value), '', 'expected empty date key for ' + String(value));
    assert.equal(formatNoticeDate(value), '日期待定');
  }
});
