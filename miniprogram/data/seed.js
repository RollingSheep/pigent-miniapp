module.exports = {
  announcements: [
    {
      id: 'ann-1',
      title: '本周活动安排',
      body: '周三、周五例行活动照常进行，请各位成员提前十分钟到场。\n\n本周五活动结束后进行月末总结，预计额外占用二十分钟，请合理安排时间。',
      author: '俱乐部管理组',
      publishedAt: '2026-12-29T09:30:00+08:00'
    },
    {
      id: 'ann-2',
      title: '年末积分结算提醒',
      body: '本年度积分结算将于 12 月 31 日 23:59 截止。\n\n如需核对个人记录，请先在 Web 端「我的档案」查看；有疑问请在截止前联系管理组。',
      author: '俱乐部管理组',
      publishedAt: '2026-12-27T18:00:00+08:00'
    },
    {
      id: 'ann-3',
      title: '活动请假与补签说明',
      body: '临时无法参加活动的成员，请尽量提前在 Web 端提交请假申请。\n\n活动结束后的补签需由管理组核对实际出勤后处理，小程序仅展示已发布的公告与结果。',
      author: '活动组',
      publishedAt: '2026-12-24T20:15:00+08:00'
    },
    {
      id: 'ann-4',
      title: '新成员入会指引',
      body: '新成员请先在 Web 端完成档案登记，再联系管理组领取邀请码并绑定小程序账号。\n\n入会后的第一周以熟悉活动节奏为主，如需帮助可在俱乐部群内联系管理人员。',
      author: '俱乐部管理组',
      publishedAt: '2026-12-21T12:00:00+08:00'
    },
    {
      id: 'ann-5',
      title: '十二月活动日历更新',
      body: '十二月剩余活动已更新，请以 Web 端活动日历和群内通知为准。\n\n如遇到时间调整，管理组会提前在公告中说明。',
      author: '活动组',
      publishedAt: '2026-12-18T16:20:00+08:00'
    }
  ],
  results: [
    {
      id: 'result-1',
      title: '冬日团本物资分配',
      prize: '精炼材料 × 2',
      winners: ['秦东君', '白鸦', '灰烬'],
      note: '名单公示三天，如有疑问请联系管理组。',
      publishedAt: '2026-12-28T21:10:00+08:00'
    },
    {
      id: 'result-2',
      title: '十二月全勤纪念',
      prize: '限定徽章',
      winners: ['眠冬', '阿蒙', '宁秋'],
      note: '请名单中的成员在下次活动时联系管理组领取。',
      publishedAt: '2026-12-26T20:30:00+08:00'
    },
    {
      id: 'result-3',
      title: '周年活动纪念奖',
      prize: '纪念头像框',
      winners: ['一只鸽子', '廷根信使', '夜航船', '旧钟楼'],
      note: '抽取与登记均在 Web 管理端完成，本页仅作结果公示。',
      publishedAt: '2026-12-20T19:45:00+08:00'
    }
  ],
  // mock 活动模板：日期按当前上海日期偏移，方便浏览器/离线演示报名与签到。
  activitySessions: [
    {
      id: 'act-checkin',
      activity: '今日例行活动',
      offsetDays: 0,
      startTime: '00:01',
      source: 'operations',
      rolled: true
    },
    {
      id: 'act-signup',
      activity: '周末团队活动',
      offsetDays: 2,
      startTime: '20:00',
      source: 'operations',
      rolled: false
    },
    {
      id: 'act-auto',
      activity: '下周例行活动',
      offsetDays: 5,
      startTime: '20:30',
      source: 'auto',
      rolled: true
    }
  ],
  // 仅用于 mock 模式和浏览器本地预览；生产环境账号由 Web 后台创建。
  demoAccounts: [
    {
      username: 'admin',
      password: 'pigent-demo',
      displayName: '管理员',
      role: 'superadmin',
      memberId: 'demo-member-admin',
      pages: ['activities', 'announcements', 'results'],
      hint: '活动 + 公告 + 名单'
    },
    {
      username: 'manager',
      password: 'pigent-demo',
      displayName: '管理',
      role: 'manager',
      memberId: 'demo-member-manager',
      pages: ['activities', 'announcements', 'results'],
      hint: '活动 + 公告 + 名单'
    },
    {
      username: 'member',
      password: 'pigent-demo',
      displayName: '普通成员',
      role: 'member',
      memberId: 'demo-member-member',
      pages: ['activities', 'announcements'],
      hint: '活动 + 公告'
    },
    {
      username: 'viewer',
      password: 'pigent-demo',
      displayName: '访客',
      role: 'viewer',
      memberId: '',
      pages: ['announcements'],
      hint: '仅公告'
    }
  ]
};
