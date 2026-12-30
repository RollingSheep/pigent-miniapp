// Extracted from public/damage-ui-pity.js data declarations (no UI/DOM).
const FOOL_LIMIT = 105;
const FOOL_RATE = '1.12%';

const PITY_GROUPS = [
  {
    id: 'equip-words',
    category: 'equip',
    title: '装备 · 重塑非凡词条',
    note: '重铸装备时，每次出现的非凡词条数量。',
    rows: [
      { id: 'equip-0', label: '0 条非凡', rate: '51.77%', pity: null },
      { id: 'equip-1', label: '1 条非凡', rate: '32.30%', pity: 8 },
      { id: 'equip-2', label: '2 条非凡', rate: '14.29%', pity: 20 },
      { id: 'equip-3', label: '3 条非凡', rate: '1.41%', pity: 90 },
      { id: 'equip-4', label: '4 条非凡', rate: '0.23%', pity: 504 },
    ],
  },
  {
    id: 'mythic-weapon',
    category: 'equip',
    title: '神话武器 · 隐秘之刺',
    note: '重塑神话武器「隐秘之刺」的专属保底，比普通装备多一档 5 条非凡。',
    rows: [
      { id: 'mythic-0', label: '0 条非凡', rate: '51.68%', pity: null },
      { id: 'mythic-1', label: '1 条非凡', rate: '32.30%', pity: 8 },
      { id: 'mythic-2', label: '2 条非凡', rate: '14.29%', pity: 20 },
      { id: 'mythic-3', label: '3 条非凡', rate: '1.41%', pity: 90 },
      { id: 'mythic-4', label: '4 条非凡', rate: '0.23%', pity: 504 },
      { id: 'mythic-5', label: '5 条非凡', rate: '0.09%', pity: 1200 },
    ],
  },
  {
    id: 'seal-words',
    category: 'material',
    title: '非凡物质 · 合成词条数量',
    note: '两个相同词条数量的非凡物质合成；例如 4+4 即两件 4 词条物质合成。',
    rows: [
      { id: 'seal-1', label: '1+1 → 2 词条', rate: '25.72%', pity: 10 },
      { id: 'seal-2', label: '2+2 → 3 词条', rate: '24.72%', pity: 10 },
      { id: 'seal-3', label: '3+3 → 4 词条', rate: '23.91%', pity: 8 },
      { id: 'seal-4', label: '4+4 → 5 词条', rate: '22.88%', pity: 8 },
      { id: 'seal-5', label: '5+5 → 6 词条', rate: '21.92%', pity: 8 },
    ],
  },
];

const BLESSINGS = {
  武器: [
    { count: 5, effect: '收集纷争的征服', rate: '50.00%' },
    { count: 5, effect: '不灭战火的宣言书', rate: '50.00%' },
    { count: 4, effect: '铁火铸就的盟约', rate: '31.25%' },
    { count: 4, effect: '血源共襄的枢纽', rate: '31.25%' },
    { count: 4, effect: '红焰为誓的旗幡', rate: '37.50%' },
    { count: 3, effect: '征服宣言', rate: '50.00%' },
    { count: 3, effect: '血焰之赦', rate: '50.00%' },
    { count: 2, effect: '血锋', rate: '50.00%' },
    { count: 2, effect: '战刃', rate: '50.00%' },
    { count: 1, effect: '野心', rate: '25.00%' },
  ],
  胸针: [
    { count: 4, effect: '圣神秩序的誓约', rate: '31.25%' },
    { count: 3, effect: '目圣光冕', rate: '31.25%' },
    { count: 3, effect: '永恒光明的颂歌', rate: '37.50%' },
    { count: 2, effect: '阳焰之冕', rate: '50.00%' },
    { count: 2, effect: '织烈之血', rate: '50.00%' },
    { count: 1, effect: '积光', rate: '50.00%' },
    { count: 1, effect: '永恒', rate: '50.00%' },
    { count: 1, effect: '先羽', rate: '50.00%' },
  ],
  帽子: [
    { count: 3, effect: '黑骑士的恐吓', rate: '31.25%' },
    { count: 3, effect: '铁血十字的狮吼', rate: '31.25%' },
    { count: 2, effect: '血源祭祀的狂宴', rate: '37.50%' },
    { count: 2, effect: '残暴狮冕', rate: '50.00%' },
    { count: 2, effect: '守秘之冕', rate: '50.00%' },
    { count: 1, effect: '律咒', rate: '50.00%' },
    { count: 1, effect: '黑冠', rate: '25.00%' },
    { count: 1, effect: '桂冠', rate: '25.00%' },
  ],
  护甲: [
    { count: 4, effect: '丰饶乐土的呼唤', rate: '31.25%' },
    { count: 4, effect: '大地眷族的回响', rate: '31.25%' },
    { count: 4, effect: '荒芜主母的怀抱', rate: '37.50%' },
    { count: 3, effect: '腐植甲胄', rate: '50.00%' },
    { count: 3, effect: '橡树之子', rate: '50.00%' },
    { count: 2, effect: '藤甲', rate: '50.00%' },
    { count: 2, effect: '藤衣', rate: '50.00%' },
    { count: 1, effect: '枯铠', rate: '25.00%' },
  ],
};

const FOOL_FIELDS = [
  { id: 'fool-44', label: '4+4 次数', weight: 1, weightText: '每手 ×1' },
  { id: 'fool-53', label: '5+3 次数', weight: 0.2, weightText: '每手 ×0.2' },
  { id: 'fool-55', label: '5+5 次数', weight: 5, weightText: '每手 ×5' },
  { id: 'fool-66', label: '6+6 次数', weight: 25, weightText: '每手 ×25' },
];

module.exports = { PITY_GROUPS, BLESSINGS, FOOL_FIELDS, FOOL_LIMIT, FOOL_RATE };
