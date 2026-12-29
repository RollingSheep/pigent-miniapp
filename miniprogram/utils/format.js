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

function excerpt(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  const limit = Number(max) || 64;
  if (text.length <= limit) return text;
  return text.slice(0, limit).trimEnd() + '…';
}

module.exports = {
  dateParts,
  badgeDate,
  dateLabel,
  fullDate,
  excerpt
};
