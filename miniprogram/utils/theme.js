/**
 * 深色外观工具。
 *
 * normalize / isDark / next 为纯函数，不依赖 wx，可直接在 Node 中测试。
 * storage 读写集中在本文件的 withStorage 中：key 为 pigent_theme，值仅 'dark' / 'light'。
 * 未设置、值非法或 storage 异常时一律回退 light。
 */
const STORAGE_KEY = 'pigent_theme';
const LIGHT = 'light';
const DARK = 'dark';
const CHROME = {
  light: { frontColor: '#000000', backgroundColor: '#eaf1f3' },
  dark: { frontColor: '#ffffff', backgroundColor: '#1e2c39' },
};

function normalize(value) {
  return value === DARK ? DARK : LIGHT;
}

function isDark(value) {
  return normalize(value) === DARK;
}

function next(value) {
  return isDark(value) ? LIGHT : DARK;
}

/** 读取时 value 传 undefined；写入时传目标主题（同时返回规范化结果）。 */
function withStorage(value) {
  if (typeof wx === 'undefined' || !wx) return normalize(value);
  try {
    if (value === undefined) {
      return typeof wx.getStorageSync === 'function'
        ? normalize(wx.getStorageSync(STORAGE_KEY))
        : LIGHT;
    }
    const theme = normalize(value);
    if (typeof wx.setStorageSync === 'function') {
      wx.setStorageSync(STORAGE_KEY, theme);
    }
    return theme;
  } catch (error) {
    return normalize(value);
  }
}

/** 读取持久化主题。 */
function read() {
  return withStorage();
}

/** 持久化主题，返回实际保存的值。 */
function save(value) {
  return withStorage(normalize(value));
}

/**
 * 把主题同步到全局状态（App.globalData.theme）与原生导航栏配色。
 * 页面自身的外观由调用方 setData 驱动；其他页面在 onShow 时重新 read()。
 */
function sync(value) {
  const theme = normalize(value);
  try {
    if (typeof getApp === 'function') {
      const app = getApp();
      if (app) {
        if (!app.globalData) app.globalData = {};
        app.globalData.theme = theme;
      }
    }
  } catch (error) {
    // App 尚未创建时忽略全局同步。
  }
  try {
    if (typeof wx !== 'undefined' && wx && typeof wx.setNavigationBarColor === 'function') {
      wx.setNavigationBarColor({
        frontColor: CHROME[theme].frontColor,
        backgroundColor: CHROME[theme].backgroundColor,
        animation: { duration: 0, timingFunc: 'linear' },
      });
    }
  } catch (error) {
    // 个别基础库不支持时忽略导航栏同步。
  }
  return theme;
}

module.exports = {
  STORAGE_KEY,
  normalize,
  isDark,
  next,
  read,
  save,
  sync,
};
