// Pure view helpers for pages/damage. Mirrors public/damage-calculator.js formatting
// and derives every editable field (label + cell key) from the workbook.
const { WORKBOOK } = require('./damage-workbook.js');
const { damageDefaults } = require('./damage-rules.js');

const PERCENT_ROWS = [36, 37, 49];

function text(address) {
  const entry = WORKBOOK[address];
  return entry && entry.value !== undefined && entry.value !== null ? String(entry.value) : '';
}

function rows(column, start, end) {
  const list = [];
  for (let row = start; row <= end; row++) list.push(column + row);
  return list;
}

function expandExponential(text) {
  const lower = text.toLowerCase();
  if (lower.indexOf('e') === -1) return lower;
  const parts = lower.split('e');
  const exponent = Number(parts[1]);
  const mantissa = parts[0];
  const dot = mantissa.indexOf('.');
  const digits = mantissa.replace('.', '');
  const point = (dot === -1 ? mantissa.length : dot) + exponent;
  if (point <= 0) return '0.' + '0'.repeat(-point) + digits;
  if (point >= digits.length) return digits + '0'.repeat(point - digits.length);
  return digits.slice(0, point) + '.' + digits.slice(point);
}

function incrementDigits(digits) {
  const chars = digits.split('');
  for (let i = chars.length - 1; i >= 0; i--) {
    if (chars[i] === '9') {
      chars[i] = '0';
    } else {
      chars[i] = String(Number(chars[i]) + 1);
      return chars.join('');
    }
  }
  return '1' + chars.join('');
}

function groupDigits(digits) {
  return digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 与网页 toLocaleString('zh-CN',{maximumFractionDigits:2}) 一致：
// 按十进制表示四舍五入（0.825 -> 0.83），最多两位小数并加千分位。
function formatNumber(value) {
  if (typeof value !== 'number' || !isFinite(value)) return '—';
  if (value === 0) return 1 / value < 0 ? '-0' : '0';
  const negative = value < 0;
  const plain = expandExponential(String(Math.abs(value)));
  const dot = plain.indexOf('.');
  const integer = dot === -1 ? plain : plain.slice(0, dot);
  const fraction = dot === -1 ? '' : plain.slice(dot + 1);
  if (fraction.length <= 2) {
    const trimmed = fraction.replace(/0+$/, '');
    return (negative ? '-' : '') + groupDigits(integer) + (trimmed ? '.' + trimmed : '');
  }
  let scaled = integer + fraction.slice(0, 2);
  if (fraction.charCodeAt(2) >= 53) scaled = incrementDigits(scaled);
  const whole = scaled.slice(0, scaled.length - 2);
  const keep = scaled.slice(-2).replace(/0+$/, '');
  return (negative ? '-' : '') + groupDigits(whole || '0') + (keep ? '.' + keep : '');
}

function formatPercent(value) {
  return typeof value === 'number' && isFinite(value)
    ? (value * 100).toFixed(2) + '%'
    : '—';
}

function formatMultiple(value) {
  const number = formatNumber(value);
  return number === '—' ? number : number + '×';
}

function formatCell(value, format) {
  if (format === 'text') return value === undefined || value === null ? '—' : String(value);
  if (format === 'percent') return formatPercent(value);
  if (format === 'multiple') return formatMultiple(value);
  return formatNumber(value);
}

function inputText(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number' && !isFinite(value)) return '';
  return String(value);
}

function labelWithNote(labelCell, noteCell) {
  const note = text(noteCell);
  return text(labelCell) + (note === '不带%' ? '（% 数值）' : '');
}

function coreFields(values) {
  return [
    {
      key: 'R7',
      label: '角色等级（含神性，94–100）',
      note: '整数 94–100',
      inputType: 'number',
      value: inputText(values.R7),
    },
    {
      key: 'V7',
      label: '技能等级',
      note: '正整数',
      inputType: 'number',
      value: inputText(values.V7),
    },
  ];
}

function panelFields(values) {
  return rows('C', 7, 19).map((key) => {
    const row = key.slice(1);
    return {
      key,
      label: labelWithNote('B' + row, 'D' + row),
      inputType: 'digit',
      value: inputText(values[key]),
    };
  });
}

function enemyFields() {
  return rows('G', 7, 19).map((key) => {
    const row = key.slice(1);
    return {
      key,
      label: labelWithNote('F' + row, 'H' + row),
      value: '—',
    };
  });
}

function materialRows(values, column, resultColumn) {
  return rows(column, 7, 23).map((key) => {
    const row = key.slice(1);
    const toggle = key === 'K16' || key === 'O16';
    const value = values[key];
    return {
      key,
      label: text('J' + row),
      resultKey: resultColumn + row,
      toggle,
      inputType: 'digit',
      value: toggle ? value : inputText(value),
      benefit: '—',
    };
  });
}

function buildFields(values) {
  return {
    coreFields: coreFields(values),
    panelFields: panelFields(values),
    enemyFields: enemyFields(),
    attackRows: materialRows(values, 'K', 'L'),
    specialRows: materialRows(values, 'O', 'P'),
  };
}

const RESULT_DEFS = [
  { key: 'B24', label: '期望伤害', format: 'number' },
  { key: 'C24', label: '期望击杀总倍率', format: 'multiple' },
  { key: 'F24', label: '暴击伤害', format: 'number' },
  { key: 'G24', label: '暴击击杀总倍率', format: 'multiple' },
];

function buildResultCards(result) {
  return RESULT_DEFS.map((def) => ({
    key: def.key,
    label: def.label,
    value: formatCell(result ? result[def.key] : undefined, def.format),
  }));
}

function emptyResultCards() {
  return RESULT_DEFS.map((def) => ({
    key: def.key,
    label: def.label,
    value: '—',
  }));
}

function buildPriorityRows(result) {
  const list = [];
  for (let row = 36; row <= 43; row++) {
    list.push({
      row,
      label: text('G' + row),
      rank: result ? result['I' + row] : undefined,
      benefit: result ? result['L' + row] : undefined,
    });
  }
  list.sort((a, b) => (a.rank - b.rank) || (a.row - b.row));
  return list.map((item) => ({
    row: item.row,
    label: item.label,
    priority: formatNumber(item.rank),
    benefit: formatPercent(item.benefit),
  }));
}

function buildParamRows(result) {
  return rows('B', 36, 49).map((labelCell) => {
    const row = labelCell.slice(1);
    const value = result ? result['C' + row] : undefined;
    const percent = PERCENT_ROWS.indexOf(Number(row)) !== -1;
    return {
      key: 'C' + row,
      row,
      label: text(labelCell),
      value: formatCell(value, percent ? 'percent' : 'number'),
      note: text('D' + row),
    };
  });
}

function buildRatingRules() {
  return rows('N', 36, 42).map((rangeCell) => {
    const row = rangeCell.slice(1);
    return {
      range: text(rangeCell),
      rating: text('O' + row),
    };
  });
}

function buildMeta() {
  return {
    author: text('B3'),
    intro: text('B3'),
    panelNote: text('B27'),
    materialNote: text('J27'),
    priorityNote: text('G44'),
    versionNote: text('R34'),
    workbookVersion: text('B1'),
    attackSealLevel: text('K24'),
    attackCount: text('K25'),
    specialSealLevel: text('O24'),
    specialCount: text('O25'),
    pvpNote: 'PVP 玩法系数为 0.2，适用于原表注明的玩法（插旗、33、66 除外）。伤害按 100% 技能倍率计算。',
    sourceNote: '按《1.4.1战略服输出职业PVP计算器(2)》工作簿移植；原表封印物等级和词条数均为说明常量，未参与公式。',
  };
}

function defaultValues() {
  return damageDefaults();
}

module.exports = {
  formatNumber,
  formatPercent,
  formatMultiple,
  formatCell,
  text,
  rows,
  buildFields,
  buildResultCards,
  emptyResultCards,
  buildPriorityRows,
  buildParamRows,
  buildRatingRules,
  buildMeta,
  defaultValues,
  RESULT_DEFS,
};
