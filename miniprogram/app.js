const theme = require('./utils/theme.js');

App({
  globalData: {
    theme: 'light',
  },
  onLaunch() {
    this.globalData.theme = theme.read();
  },
});
