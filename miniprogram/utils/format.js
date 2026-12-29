function dateParts(value) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(value || ''));
  if (!match) return { year: '', month: '', day: '' };
  return {
    year: match[1],
    month: String(Number(match[2])),
    day: String(Number(match[3]))
  };
}

function badgeDate(value) {
  const parts = dateParts(value);
  if (!parts.month) return { month: '--', day: '--', label: '日期待定' };
  return {
    month: parts.month + '月',
    day: parts.day,
    label: parts.month + '月' + parts.day + '日'
  };
}

function dateLabel(value) {
  return badgeDate(value).label;
}

function fullDate(value) {
  const parts = dateParts(value);
  if (!parts.year) return '日期待定';
  return parts.year + '年' + parts.month + '月' + parts.day + '日';
}

/** 上海时区的今天/日期偏移，和主后端 localDate() 保持同一口径。 */
function todayText() {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
}

function shiftDate(value, days) {
  const parts = dateParts(value);
  if (!parts.year) return '';
  const date = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  date.setUTCDate(date.getUTCDate() + (Number(days) || 0));
  return date.toISOString().slice(0, 10);
}

function excerpt(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const limit = Number(max) || 64;
  if (text.length <= limit) return text;
  return text.slice(0, limit).trimEnd() + '…';
}

const ROLE_LABELS = {
  superadmin: '超级管理员',
  admin: '管理员',
  manager: '管理',
  member: '成员',
  viewer: '访客'
};

function roleLabel(role) {
  return ROLE_LABELS[String(role || '')] || '成员';
}

function accountLabel(user) {
  const name = String((user && (user.displayName || user.username)) || '俱乐部账号');
  return name + ' · ' + roleLabel(user && user.role);
}

module.exports = {
  dateParts,
  badgeDate,
  dateLabel,
  fullDate,
  todayText,
  shiftDate,
  excerpt,
  roleLabel,
  accountLabel
};
