const themeUtil = require('../../utils/theme.js');

const MODULES = [
  {
    id: 'pve',
    seq: '01',
    title: '桩子测试',
    desc: 'PVE 面板、目标与连招秒伤',
    icon: '/assets/Swords-mint.png',
    color: 'aqua',
    url: '/pages/damage-calc/index?mode=pve'
  },
  {
    id: 'pvp',
    seq: '02',
    title: 'PVP属性分析',
    desc: 'PVP 面板与标准玩家目标',
    icon: '/assets/Shield-blue.png',
    color: 'ice',
    url: '/pages/damage-calc/index?mode=pvp'
  },
  {
    id: 'skills',
    seq: '03',
    title: '技能查询',
    desc: '46 条技能 · 分段与效果',
    icon: '/assets/Sparkles-mint.png',
    color: 'aqua',
    url: '/pages/damage-query/index?kind=skills'
  },
  {
    id: 'puppets',
    seq: '04',
    title: '秘偶技能',
    desc: '22 个秘偶 · 机制与成长',
    icon: '/assets/UserRound-gray.png',
    color: 'lav',
    url: '/pages/damage-query/index?kind=puppets'
  },
  {
    id: 'seals',
    seq: '05',
    title: '封印物查询',
    desc: '48 条记录 · 效果与负面',
    icon: '/assets/ShieldCheck-mint.png',
    color: 'aqua',
    url: '/pages/damage-query/index?kind=seals'
  },
  {
    id: 'materials',
    seq: '06',
    title: '物质对比',
    desc: '左右方案 · 等效秒伤收益',
    icon: '/assets/Settings2-blue.png',
    color: 'ice',
    url: '/pages/damage-materials/index?tab=compare'
  },
  {
    id: 'synthesis',
    seq: '07',
    title: '物质合成',
    desc: '五档概率 · 库存与保底',
    icon: '/assets/Feather-mint.png',
    color: 'aqua',
    url: '/pages/damage-materials/index?tab=synthesis'
  },
  {
    id: 'combos',
    seq: '08',
    title: '一键连招',
    desc: '35 条攻略 · 筛选与复制',
    icon: '/assets/Route-mint.png',
    color: 'aqua',
    url: '/pages/damage-combos/index'
  },
  {
    id: 'pity',
    seq: '09',
    title: '保底记录',
    desc: '失败计数 · 剩余必出',
    icon: '/assets/ClipboardCheck-blue.png',
    color: 'ice',
    url: '/pages/damage-pity/index'
  }
];

Page({
  data: {
    theme: '',
    modules: MODULES
  },

  onLoad() {
    this.syncTheme();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  openModule(event) {
    const url = event.currentTarget.dataset.url;
    if (!url) return;
    wx.navigateTo({ url });
  },

  openLegacy() {
    wx.navigateTo({ url: '/pages/damage/index' });
  }
});
