// Ported from pigent/public/damage-rules.js for the WeChat Mini Program.
// CommonJS on purpose: no window / document / localStorage access.
const { WORKBOOK } = require('./damage-workbook.js');

const DAMAGE_INPUTS = []
  .concat(Array.from({ length: 13 }, (_, i) => 'C' + (i + 7)))
  .concat(Array.from({ length: 17 }, (_, i) => 'K' + (i + 7)))
  .concat(Array.from({ length: 17 }, (_, i) => 'O' + (i + 7)))
  .concat(['R7', 'V7']);

function damageDefaults() {
  const values = {};
  for (const address of DAMAGE_INPUTS) {
    const entry = WORKBOOK[address];
    values[address] = entry && entry.value !== undefined && entry.value !== null ? entry.value : 0;
  }
  return values;
}

function flatten(items) {
  const out = [];
  for (const item of items) {
    if (Array.isArray(item)) {
      for (const nested of flatten(item)) out.push(nested);
    } else {
      out.push(item);
    }
  }
  return out;
}

// Restricted expression parser: arithmetic, comparisons, cell references and the
// six spreadsheet functions used by the source. No eval or generated JavaScript.
function calculateDamage(inputs) {
  inputs = inputs || {};
  for (const address of Object.keys(inputs)) {
    const value = inputs[address];
    if (DAMAGE_INPUTS.indexOf(address) === -1 && !/^G(?:[7-9]|1[0-9])$/.test(address)) {
      throw new Error('未知输入：' + address);
    }
    if (!Number.isFinite(value) || Math.abs(value) > 1e9) {
      throw new Error('请输入有效数字（绝对值不超过十亿）');
    }
  }
  const levels = Object.assign({}, damageDefaults(), inputs);
  if (!Number.isInteger(levels.R7) || levels.R7 < 94 || levels.R7 > 100) {
    throw new Error('原表支持的角色等级为 94–100（含神性等级）');
  }
  if (!Number.isInteger(levels.V7) || levels.V7 < 1) {
    throw new Error('技能等级必须为正整数');
  }
  for (const address of ['K16', 'O16']) {
    if (levels[address] !== 0 && levels[address] !== 1) {
      throw new Error('愚者请选择未佩带或已佩带');
    }
  }
  const cache = {};
  const active = new Set();
  function cell(address) {
    address = address.replace(/\$/g, '');
    if (Object.prototype.hasOwnProperty.call(cache, address)) return cache[address];
    if (address in inputs) return inputs[address];
    const entry = WORKBOOK[address];
    if (!entry) return 0;
    if (!entry.formula) return entry.value === undefined ? 0 : entry.value;
    if (active.has(address)) throw new Error('公式循环引用');
    active.add(address);
    const result = parse(entry.formula);
    active.delete(address);
    cache[address] = result;
    return result;
  }
  function parse(formula) {
    const tokens = formula.replace(/\$/g, '').match(/"[^"]*"|\d*\.\d+|\d+|[A-Z]+\d*|>=|<=|<>|[+*/%(),:<>^=\-]/g) || [];
    let pos = 0;
    const peek = () => tokens[pos];
    const take = () => tokens[pos++];
    const expect = (token) => {
      if (take() !== token) throw new Error('不支持的公式语法');
    };
    function primary() {
      const token = take();
      let value;
      if (token === '(') {
        value = comparison();
        expect(')');
      } else if (token === '-') {
        return -primary();
      } else if (token === '+') {
        return +primary();
      } else if (token && token.charAt(0) === '"') {
        value = token.slice(1, -1);
      } else if (/^\d*\.?\d+$/.test(token)) {
        value = Number(token);
      } else if (/^[A-Z]+\d+$/.test(token || '')) {
        if (peek() === ':') {
          take();
          const end = take();
          const startMatch = token.match(/^([A-Z]+)(\d+)$/);
          const endMatch = end.match(/^([A-Z]+)(\d+)$/);
          if (startMatch[1] !== endMatch[1]) throw new Error('不支持跨列范围');
          value = Array.from(
            { length: Number(endMatch[2]) - Number(startMatch[2]) + 1 },
            (_, i) => cell(startMatch[1] + (Number(startMatch[2]) + i))
          );
        } else {
          value = cell(token);
        }
      } else {
        expect('(');
        const args = [];
        if (peek() !== ')') {
          args.push(comparison());
          while (peek() === ',') {
            take();
            args.push(comparison());
          }
        }
        expect(')');
        const flat = flatten(args).map((item) => (typeof item === 'number' ? item : 0));
        if (token === 'IF') value = args[0] ? args[1] : args.length > 2 ? args[2] : false;
        else if (token === 'AND') value = args.every(Boolean);
        else if (token === 'MIN') value = Math.min.apply(null, flat);
        else if (token === 'MAX') value = Math.max.apply(null, flat);
        else if (token === 'SUM') value = flat.reduce((a, b) => a + b, 0);
        else if (token === 'RANK') value = 1 + args[1].filter((item) => item > args[0]).length;
        else throw new Error('不支持的公式函数：' + token);
      }
      while (peek() === '%') {
        take();
        value /= 100;
      }
      return value;
    }
    function product() {
      let value = primary();
      while (['*', '/', '^'].indexOf(peek()) !== -1) {
        const op = take();
        const right = primary();
        value = op === '*' ? value * right : op === '/' ? value / right : Math.pow(value, right);
      }
      return value;
    }
    function addition() {
      let value = product();
      while (['+', '-'].indexOf(peek()) !== -1) {
        const op = take();
        const right = product();
        value = op === '+' ? value + right : value - right;
      }
      return value;
    }
    function comparison() {
      let value = addition();
      while (['>', '<', '>=', '<=', '=', '<>'].indexOf(peek()) !== -1) {
        const op = take();
        const right = addition();
        value = op === '>' ? value > right
          : op === '<' ? value < right
            : op === '>=' ? value >= right
              : op === '<=' ? value <= right
                : op === '=' ? value === right
                  : value !== right;
      }
      return value;
    }
    const result = comparison();
    if (pos !== tokens.length) throw new Error('公式未完全解析');
    return result;
  }
  for (const address of Object.keys(WORKBOOK)) {
    if (WORKBOOK[address].formula) cell(address);
  }
  const result = {};
  for (const address of Object.keys(WORKBOOK)) {
    if (!WORKBOOK[address].formula) result[address] = WORKBOOK[address].value;
  }
  return Object.assign(result, inputs, cache);
}

module.exports = {
  DAMAGE_INPUTS,
  damageDefaults,
  calculateDamage,
};
