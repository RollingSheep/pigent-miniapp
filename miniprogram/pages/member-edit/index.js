const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

const MEMBERSHIPS = [
  { value: 'official', label: '正式' },
  { value: 'reserve', label: '候补' },
  { value: 'trial', label: '观察' }
];
const SEAL_TYPES = ['攻击', '防御'];
const MAX_SCORE = 999999999;

function isStaffRole(role) {
  return role === 'manager' || role === 'admin' || role === 'superadmin';
}

function toText(value) {
  return value === null || value === undefined ? '' : String(value);
}

function trimmed(value) {
  return toText(value).trim();
}

function displayLength(value) {
  return Array.from(String(value || '')).length;
}

function isIntegerInRange(text, min, max) {
  if (!/^\d+$/.test(text)) return false;
  const value = Number(text);
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

/** 逗号/顿号/换行分隔的文本 → 去重后的数组；空项忽略。 */
function splitList(text) {
  const seen = {};
  return String(text || '')
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter((item) => {
      if (!item || seen[item]) return false;
      seen[item] = true;
      return true;
    });
}

function membershipOption(value) {
  const found = MEMBERSHIPS.find((item) => item.value === value);
  return found || MEMBERSHIPS[0];
}

/** 表单固定渲染 3 个封印物槽位，回显时补齐空项。 */
function sealSlots(value) {
  const list = Array.isArray(value) ? value.slice(0, 3) : [];
  return [0, 1, 2].map((index) => {
    const seal = list[index] || {};
    const type = seal.type === '防御' ? '防御' : '攻击';
    const materials = Array.isArray(seal.materials) ? seal.materials : [];
    return {
      key: 'seal-' + index,
      type,
      typeIndex: type === '防御' ? 1 : 0,
      name: toText(seal.name),
      materials: [toText(materials[0]), toText(materials[1])]
    };
  });
}

function buildForm(member) {
  const membership = membershipOption(member.membership);
  return {
    form: {
      name: toText(member.name),
      membership: membership.value,
      membershipIndex: MEMBERSHIPS.indexOf(membership),
      role: toText(member.role),
      path: toText(member.path),
      cls: toText(member.cls),
      branch: toText(member.branch),
      level: toText(member.level),
      power: toText(member.power),
      adventurePower: toText(member.adventurePower),
      style: toText(member.style),
      activity: toText(member.activity),
      group: toText(member.group),
      joinedDays: toText(member.joinedDays),
      contactSkill: toText(member.contactSkill),
      puppetSkill: toText(member.puppetSkill),
      mutation: toText(member.mutation),
      tagsText: (Array.isArray(member.tags) ? member.tags : []).join('、'),
      adminNote: toText(member.adminNote),
      formerNamesText: (Array.isArray(member.formerNames) ? member.formerNames : []).join('、')
    },
    membershipLabel: membership.label,
    seals: sealSlots(member.seals)
  };
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    mode: 'self',
    memberId: '',
    pageTitle: '我的档案',
    saving: false,
    membershipLabel: '正式',
    membershipLabels: MEMBERSHIPS.map((item) => item.label),
    sealTypeLabels: SEAL_TYPES,
    form: {
      name: '',
      membership: 'official',
      membershipIndex: 0,
      role: '',
      path: '',
      cls: '',
      branch: '',
      level: '',
      power: '',
      adventurePower: '',
      style: '',
      activity: '',
      group: '',
      joinedDays: '',
      contactSkill: '',
      puppetSkill: '',
      mutation: '',
      tagsText: '',
      adminNote: '',
      formerNamesText: ''
    },
    seals: sealSlots([])
  },

  onLoad(options) {
    let id = String((options && options.id) || '').trim();
    try {
      id = decodeURIComponent(id);
    } catch (error) {
      // 保留原始值，交由后端校验。
    }
    this.memberId = id;
    const admin = Boolean(id);
    this.setData({
      mode: admin ? 'admin' : 'self',
      memberId: id,
      pageTitle: admin ? '编辑成员' : '我的档案'
    });
    this.init();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadMember(true);
  },

  init() {
    const admin = this.data.mode === 'admin';
    api.requirePage(admin ? 'members' : 'profile').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      if (admin && !isStaffRole(session.user && session.user.role)) {
        this.setData({ loading: false, error: '仅管理员可编辑其他成员资料' });
        return;
      }
      this.loadMember();
    });
  },

  onRetry() {
    this.init();
  },

  loadMember(fromPullDown) {
    if (!this.session) {
      if (fromPullDown) wx.stopPullDownRefresh();
      return Promise.resolve();
    }
    const admin = this.data.mode === 'admin';
    this.setData({ loading: true, error: '' });
    const task = admin
      ? api.getMemberForAdmin(this.data.memberId)
      : api.getMyMemberEdit();
    return task
      .then((result) => {
        const member = result && result.member ? result.member : null;
        if (!member) {
          throw new Error(admin ? '成员档案不存在或已被删除' : '当前账号未绑定成员档案');
        }
        this.applyMember(member);
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '成员资料加载失败'
        });
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  applyMember(member) {
    const next = buildForm(member);
    this.setData({
      loading: false,
      error: '',
      form: next.form,
      membershipLabel: next.membershipLabel,
      seals: next.seals
    });
  },

  onFieldInput(event) {
    const field = String((event.currentTarget && event.currentTarget.dataset.field) || '');
    if (!field) return;
    const raw = event.detail && event.detail.value !== undefined && event.detail.value !== null
      ? String(event.detail.value)
      : '';
    const value = field === 'mutation' ? Array.from(raw).slice(0, 4).join('') : raw;
    this.setData({ ['form.' + field]: value });
  },

  onMembershipChange(event) {
    const raw = Number(event.detail && event.detail.value);
    const index = Number.isInteger(raw) ? Math.min(MEMBERSHIPS.length - 1, Math.max(0, raw)) : 0;
    const option = MEMBERSHIPS[index];
    this.setData({
      'form.membership': option.value,
      'form.membershipIndex': index,
      membershipLabel: option.label
    });
  },

  onSealTypeChange(event) {
    const index = Number(event.currentTarget && event.currentTarget.dataset.index);
    if (!Number.isInteger(index) || index < 0 || index >= 3) return;
    const raw = Number(event.detail && event.detail.value);
    const typeIndex = raw === 1 ? 1 : 0;
    this.setData({
      ['seals[' + index + '].type']: SEAL_TYPES[typeIndex],
      ['seals[' + index + '].typeIndex']: typeIndex
    });
  },

  onSealInput(event) {
    const dataset = (event.currentTarget && event.currentTarget.dataset) || {};
    const index = Number(dataset.index);
    if (!Number.isInteger(index) || index < 0 || index >= 3) return;
    const value = event.detail && event.detail.value !== undefined && event.detail.value !== null
      ? String(event.detail.value)
      : '';
    if (dataset.key === 'name') {
      this.setData({ ['seals[' + index + '].name']: value });
      return;
    }
    const material = Number(dataset.material);
    if (material !== 0 && material !== 1) return;
    this.setData({ ['seals[' + index + '].materials[' + material + ']']: value });
  },

  /** 组装封印物：仅保留名称或任一物质非空的项。 */
  collectSeals() {
    return (this.data.seals || [])
      .map((seal) => ({
        type: seal.type === '防御' ? '防御' : '攻击',
        name: trimmed(seal.name),
        materials: [
          trimmed(seal.materials && seal.materials[0]),
          trimmed(seal.materials && seal.materials[1])
        ]
      }))
      .filter((seal) => seal.name || seal.materials[0] || seal.materials[1]);
  },

  showValidation(message) {
    wx.showToast({ title: message, icon: 'none' });
  },

  saveMember() {
    if (this.data.saving) return;
    if (this.data.mode === 'admin') this.saveAdmin();
    else this.saveSelf();
  },

  runSave(task) {
    if (this.data.saving) return;
    this.setData({ saving: true });
    task()
      .then(() => {
        wx.showToast({ title: '保存成功', icon: 'success' });
        return this.loadMember();
      })
      .catch((error) => {
        wx.showModal({
          title: '保存失败',
          content: (error && error.message) || '保存失败，请稍后重试',
          showCancel: false,
          confirmText: '知道了'
        });
      })
      .then(() => {
        this.setData({ saving: false });
      });
  },

  saveSelf() {
    const form = this.data.form || {};
    const powerText = trimmed(form.power);
    const adventureText = trimmed(form.adventurePower);
    const mutation = trimmed(form.mutation);

    if (!isIntegerInRange(powerText, 0, MAX_SCORE)) {
      this.showValidation('竞技评分须为 0 到 999999999 之间的整数');
      return;
    }
    let adventurePower = null;
    if (adventureText !== '') {
      if (!isIntegerInRange(adventureText, 0, MAX_SCORE)) {
        this.showValidation('冒险评分须为 0 到 999999999 之间的整数');
        return;
      }
      adventurePower = Number(adventureText);
    }
    if (displayLength(mutation) > 4) {
      this.showValidation('4字异变最多 4 个字');
      return;
    }

    const input = {
      contactSkill: trimmed(form.contactSkill),
      puppetSkill: trimmed(form.puppetSkill),
      mutation,
      power: Number(powerText),
      adventurePower,
      seals: this.collectSeals()
    };
    this.runSave(() => api.saveMyLoadout(input));
  },

  saveAdmin() {
    const form = this.data.form || {};
    const name = trimmed(form.name);
    if (!name) {
      this.showValidation('请填写成员姓名');
      return;
    }

    const levelText = trimmed(form.level);
    const powerText = trimmed(form.power);
    const adventureText = trimmed(form.adventurePower);
    const styleText = trimmed(form.style);
    const activityText = trimmed(form.activity);
    const joinedText = trimmed(form.joinedDays);
    const numericFields = [
      { text: powerText, message: '竞技评分须为 0 到 999999999 之间的整数' },
      { text: adventureText, message: '冒险评分须为 0 到 999999999 之间的整数' },
      { text: levelText, message: '等级须为 0 到 999999999 之间的整数' },
      { text: styleText, message: '风格分须为 0 到 999999999 之间的整数' },
      { text: activityText, message: '活跃度须为 0 到 999999999 之间的整数' },
      { text: joinedText, message: '入帮天数须为 0 到 999999999 之间的整数' }
    ];
    for (const field of numericFields) {
      if (field.text !== '' && !isIntegerInRange(field.text, 0, MAX_SCORE)) {
        this.showValidation(field.message);
        return;
      }
    }

    const mutation = trimmed(form.mutation);
    if (displayLength(mutation) > 4) {
      this.showValidation('4字异变最多 4 个字');
      return;
    }

    const payload = {
      name,
      membership: membershipOption(form.membership).value,
      role: trimmed(form.role),
      path: trimmed(form.path),
      cls: trimmed(form.cls),
      branch: trimmed(form.branch),
      level: levelText === '' ? null : Number(levelText),
      power: powerText === '' ? 0 : Number(powerText),
      adventurePower: adventureText === '' ? null : Number(adventureText),
      style: styleText === '' ? 0 : Number(styleText),
      activity: activityText === '' ? 0 : Number(activityText),
      group: trimmed(form.group),
      joinedDays: joinedText === '' ? 0 : Number(joinedText),
      contactSkill: trimmed(form.contactSkill),
      puppetSkill: trimmed(form.puppetSkill),
      mutation,
      tags: splitList(form.tagsText),
      seals: this.collectSeals(),
      adminNote: trimmed(form.adminNote),
      formerNames: splitList(form.formerNamesText)
    };
    this.runSave(() => api.saveMemberAsAdmin(this.data.memberId, payload));
  }
});
