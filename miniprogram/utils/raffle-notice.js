/**
 * 抽奖结果通知纯函数（不依赖 wx / 页面，可直接在 Node 单测加载）。
 *
 * 数据来源固定为网页后台抽奖记录：api.getResults() → GET /api/miniapp/results，
 * 记录字段 { id, title, prize, winners, note, publishedAt }。
 *
 * “最新一期”口径：按 publishedAt 倒序取最新一条，再用它的 title + 上海时区发布日期
 * （YYYY-MM-DD）聚合同一期全部记录，合并去重中奖名单、归并同奖品、合并 note。
 * 生产 12/13 有 27 条单人中奖记录，聚合后展示为「12/13 · 月卡 · 共 N 位中奖」，
 * 避免用户误以为本期只有一个人中奖；只有一条记录时自然退化为单人中奖。
 */
const format = require('./format.js');

const TITLE_LIMIT = 28;
const NOTE_LIMIT = 80;
const WINNER_NAME_LIMIT = 12;
const WINNER_PREVIEW_LIMIT = 5;
const EMPTY_WINNER_TEXT = '暂无中奖名单';
const EMPTY_PRIZE_TEXT = '—';
const FALLBACK_TITLE = '活动结果';
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

function cleanText(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

function pad2(value) {
  return (Number(value) < 10 ? '0' : '') + Number(value);
}

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

/** 截断到 max 个字符（按码点计，不会拆开 emoji），超长时补省略号。 */
function truncateText(value, max) {
  const text = cleanText(value);
  const limit = positiveInt(max, TITLE_LIMIT);
  const chars = Array.from(text);
  if (chars.length <= limit) return text;
  return chars.slice(0, limit).join('').trimEnd() + '…';
}

/** 校验并规范化 YYYY-MM-DD；非法日历日期返回空串。 */
function dateKeyFromParts(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return '';
  if (y < 1970 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return '';
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return '';
  return y + '-' + pad2(m) + '-' + pad2(d);
}

/** 时间戳（毫秒）→ 上海时区 YYYY-MM-DD，不依赖运行环境时区。 */
function timestampToDateKey(ms) {
  if (!Number.isFinite(ms)) return '';
  const date = new Date(ms + SHANGHAI_OFFSET_MS);
  if (Number.isNaN(date.getTime())) return '';
  return dateKeyFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** 时区后缀 → 相对 UTC 的分钟偏移；非法值返回 null。 */
function zoneOffsetMinutes(zone) {
  if (!zone) return null;
  const text = String(zone).toUpperCase();
  if (text === 'Z') return 0;
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(text);
  if (!match) return null;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (hours > 14 || minutes > 59) return null;
  return (match[1] === '-' ? -1 : 1) * (hours * 60 + minutes);
}

/**
 * 把 publishedAt 归一为上海时区的 YYYY-MM-DD：
 * - 纯日期 / 不带时区的日期时间：后台按上海本地时间记录，直接取日期前缀，不按运行环境时区换算；
 * - 带 Z / ±HH:MM 时区的 ISO 时间：按真实时刻换算到 UTC+8 后取日期；
 * - 10 位秒 / 13 位毫秒时间戳：按 UTC+8 取日期；
 * - 空值或非法值：返回空串。
 */
function toShanghaiDateKey(value) {
  const text = cleanText(value);
  if (!text) return '';
  if (/^\d{10}$/.test(text) || /^\d{13}$/.test(text)) {
    return timestampToDateKey(text.length === 10 ? Number(text) * 1000 : Number(text));
  }
  const dateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (dateOnly) return dateKeyFromParts(dateOnly[1], dateOnly[2], dateOnly[3]);
  const dateTime = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(text);
  if (!dateTime) return '';
  const dateKey = dateKeyFromParts(dateTime[1], dateTime[2], dateTime[3]);
  if (!dateKey) return '';
  const hour = Number(dateTime[4]);
  const minute = Number(dateTime[5]);
  const second = dateTime[6] === undefined ? 0 : Number(dateTime[6]);
  if (hour > 23 || minute > 59 || second > 59) return '';
  const zone = dateTime[7];
  if (!zone) return dateKey;
  const offset = zoneOffsetMinutes(zone);
  if (offset === null) return '';
  const utcMs = Date.UTC(
    Number(dateTime[1]),
    Number(dateTime[2]) - 1,
    Number(dateTime[3]),
    hour,
    minute,
    second
  ) - offset * 60000;
  return timestampToDateKey(utcMs);
}

/** 公示日期展示标签：如 2026年12月13日；无效值回落为“日期待定”。 */
function formatNoticeDate(value) {
  const dateKey = toShanghaiDateKey(value);
  return dateKey ? format.fullDate(dateKey) : '日期待定';
}

/** 中奖名单归一：支持字符串数组 / 旧版 { name } 对象 / 顿号或逗号分隔字符串，去空去重。 */
function normalizeWinners(value) {
  let list = [];
  if (Array.isArray(value)) list = value;
  else if (typeof value === 'string') list = value.split(/[、,，;；\n]/);
  const winners = [];
  list.forEach((item) => {
    const raw = item && typeof item === 'object' ? item.name : item;
    const name = cleanText(raw);
    if (name && winners.indexOf(name) < 0) winners.push(name);
  });
  return winners;
}

/**
 * 中奖名单文本摘要：超过 max 人时显示“A、B、C 等 N 人”（N 为总人数）。
 * winners 为空时返回空串，由调用方决定空态文案。
 */
function formatWinnerText(winners, options) {
  const list = normalizeWinners(winners);
  if (!list.length) return '';
  const settings = options && typeof options === 'object' ? options : {};
  const max = positiveInt(settings.max, WINNER_PREVIEW_LIMIT);
  const separator = typeof settings.separator === 'string' ? settings.separator : '、';
  if (list.length <= max) return list.join(separator);
  return list.slice(0, max).join(separator) + ' 等 ' + list.length + ' 人';
}

/** 页面权限门槛：会话 pages 含 results 才展示/请求抽奖结果。 */
function canViewRaffleNotice(session) {
  const pages = Array.isArray(session)
    ? session
    : (session && Array.isArray(session.pages) ? session.pages : []);
  return pages.indexOf('results') >= 0;
}

function hasNoticeContent(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
  return Boolean(
    cleanText(row.id) ||
    cleanText(row.title) ||
    cleanText(row.prize) ||
    cleanText(row.note) ||
    cleanText(row.publishedAt) ||
    normalizeWinners(row.winners).length
  );
}

/** 数组按元素过滤；单个对象视为只有一条记录；其余输入视为无数据。 */
function toNoticeRows(input) {
  if (Array.isArray(input)) return input.filter(hasNoticeContent);
  return hasNoticeContent(input) ? [input] : [];
}

/** 与 services/api.js 的 sortByDateDesc 同口径：publishedAt 字符串倒序，同值保留原顺序。 */
function comparePublishedDesc(left, right) {
  const a = String((left && left.publishedAt) || '');
  const b = String((right && right.publishedAt) || '');
  if (a === b) return 0;
  return a < b ? 1 : -1;
}

/** 返回按 publishedAt 倒序的新数组，不修改入参；非法行会被丢弃。 */
function sortNotices(input) {
  return toNoticeRows(input)
    .map((row, index) => ({ row, index }))
    .sort((left, right) => comparePublishedDesc(left.row, right.row) || left.index - right.index)
    .map((item) => item.row);
}

function pickLatestNotice(input) {
  const sorted = sortNotices(input);
  return sorted.length ? sorted[0] : null;
}

/**
 * 取“最新一期”：最新一条的 title + 上海时区发布日期相同的一批记录。
 * - 跨期不混：title 或发布日期任一不同都不合并；
 * - 同 title 不同日期不混（例如去年同一天的 12/13 记录）；
 * - 返回 rows 已按 publishedAt 倒序（最新一条在最前）。
 */
function pickLatestIssue(input) {
  const sorted = sortNotices(input);
  if (!sorted.length) return null;
  const latest = sorted[0];
  const title = cleanText(latest.title) || FALLBACK_TITLE;
  const dateKey = toShanghaiDateKey(latest.publishedAt);
  const rows = sorted.filter((row) => {
    const rowTitle = cleanText(row.title) || FALLBACK_TITLE;
    return rowTitle === title && toShanghaiDateKey(row.publishedAt) === dateKey;
  });
  return { title, dateKey, latest, rows };
}

/** 判断是否为 buildRaffleNotice 已生成的视图数据（组件二次渲染时原样沿用，避免丢失一期聚合信息）。 */
function isBuiltNotice(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof value.issueKey === 'string' && value.issueKey &&
    typeof value.summaryText === 'string' &&
    typeof value.winnerCount === 'number' &&
    Array.isArray(value.winners) &&
    Array.isArray(value.winnerChips)
  );
}

/**
 * 生成抽奖结果通知组件所需的视图数据；无有效记录时返回 visible:false。
 *
 * @param {Array|Object} input api.getResults() 的行数组、单条原始记录，或已生成的 notice 视图数据
 * @param {Object} [options] { total }：全部抽奖记录条数（展示“共 N 场”）；缺省时用有效行数
 * @returns {{visible:boolean, notice:Object|null, total:number, totalText:string}}
 */
function buildRaffleNotice(input, options) {
  const settings = options && typeof options === 'object' ? options : {};

  // 页面把 buildRaffleNotice(rows).notice 作为组件 prop 传入时，直接沿用一期聚合结果，
  // 只按 total prop 刷新“共 N 场”；只有原始记录（单条或数组）才重新聚合。
  if (!Array.isArray(input) && isBuiltNotice(input)) {
    const total = positiveInt(settings.total, 0) || positiveInt(input.issueCount, 0) || 1;
    return {
      visible: true,
      total,
      totalText: '共 ' + total + ' 场',
      notice: Object.assign({}, input)
    };
  }

  const issue = pickLatestIssue(input);
  if (!issue) return { visible: false, notice: null, total: 0, totalText: '' };

  const rows = toNoticeRows(input);
  const total = positiveInt(settings.total, 0) || rows.length;
  const latest = issue.latest;
  const title = issue.title;

  const winners = [];
  const prizeList = [];
  const noteList = [];
  issue.rows.forEach((row) => {
    normalizeWinners(row.winners).forEach((name) => {
      if (winners.indexOf(name) < 0) winners.push(name);
    });
    const prize = cleanText(row.prize);
    if (prize && prizeList.indexOf(prize) < 0) prizeList.push(prize);
    const note = cleanText(row.note);
    if (note && noteList.indexOf(note) < 0) noteList.push(note);
  });

  const prize = prizeList.join(' / ');
  const note = noteList.join('；');
  const titleText = truncateText(title, TITLE_LIMIT);
  const winnerText = formatWinnerText(winners);
  const winnerCount = winners.length;
  const winnerChips = winners.slice(0, WINNER_PREVIEW_LIMIT).map((name, index) => ({
    key: 'winner-' + index,
    name,
    text: truncateText(name, WINNER_NAME_LIMIT)
  }));
  const extraWinners = Math.max(0, winnerCount - winnerChips.length);
  // 汇总带里的标题与卡片标题同一截断口径，超长标题不会把汇总带撑成多行。
  const summaryParts = [titleText];
  if (prize) summaryParts.push(prize);
  summaryParts.push(winnerCount > 0 ? '共 ' + winnerCount + ' 位中奖' : EMPTY_WINNER_TEXT);
  const summaryText = summaryParts.join(' · ');

  return {
    visible: true,
    total,
    totalText: '共 ' + total + ' 场',
    notice: {
      id: cleanText(latest.id),
      issueKey: issue.dateKey + '|' + title,
      title,
      titleText,
      publishedAt: cleanText(latest.publishedAt),
      dateKey: issue.dateKey,
      dateLabel: issue.dateKey ? formatNoticeDate(issue.dateKey) : '日期待定',
      prize,
      prizeText: prize || EMPTY_PRIZE_TEXT,
      prizeList,
      winners,
      winnerCount,
      winnerChips,
      extraWinners,
      winnerText,
      winnerSummary: winnerText || EMPTY_WINNER_TEXT,
      summaryText,
      issueCount: issue.rows.length,
      note,
      noteText: truncateText(note, NOTE_LIMIT),
      hasNote: Boolean(note)
    }
  };
}

module.exports = {
  TITLE_LIMIT,
  NOTE_LIMIT,
  WINNER_NAME_LIMIT,
  WINNER_PREVIEW_LIMIT,
  EMPTY_WINNER_TEXT,
  EMPTY_PRIZE_TEXT,
  FALLBACK_TITLE,
  cleanText,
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
};
