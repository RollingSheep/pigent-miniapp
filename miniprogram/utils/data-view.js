const format = require('./format.js');

const CHOICE_LABELS = { yes: '参加', no: '不参加', pending: '待定' };
const MEMBERSHIP_LABELS = { official: '正式', reserve: '候补', trial: '试用' };
const TRANSFER_LABELS = { planned: '计划', transit: '途中', arrived: '已到达' };
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function comma(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return Math.round(number).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function membershipLabel(value) {
  return MEMBERSHIP_LABELS[String(value || '')] || '正式';
}

function choiceLabel(value) {
  if (value === null || value === undefined || value === '') return '未回复';
  return CHOICE_LABELS[String(value)] || String(value);
}

function regularLabel(value) {
  if (value === null || value === undefined || value === '') return '未设置';
  return CHOICE_LABELS[String(value)] || String(value);
}

function actualLabel(value) {
  if (value === null || value === undefined) return '未记录';
  return value ? '到场' : '未到场';
}

function weekdayLabel(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  if (!match) return '';
  return WEEKDAYS[new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).getUTCDay()];
}

function rosterMap(raw) {
  const map = {};
  for (const member of Array.isArray(raw && raw.roster) ? raw.roster : []) {
    map[String(member.id)] = member;
  }
  return map;
}

function planVersion(raw) {
  // Feedback writes are validated against the latest published plan version.
  // Only trust the response's top-level published version; selected.version
  // can be a staff-only draft and must never be submitted.
  const published = raw && raw.published;
  if (typeof published === 'string' && published !== '') return published;
  if (typeof published === 'number') return published;
  return '';
}

function membersView(raw) {
  const ownId = raw && raw.ownId ? String(raw.ownId) : '';
  const rows = (Array.isArray(raw && raw.rows) ? raw.rows : []).map((row) => {
    const membership = String(row.membership || 'official');
    const tags = Array.isArray(row.tags) ? row.tags.map(String).filter(Boolean) : [];
    const view = {
      id: String(row.id || ''),
      name: String(row.name || ''),
      path: String(row.path || ''),
      cls: String(row.cls || ''),
      role: String(row.role || ''),
      membership,
      membershipLabel: membershipLabel(membership),
      level: row.level == null ? '—' : String(row.level),
      power: Number(row.power || 0),
      powerText: comma(row.power),
      adventure: row.adventure_power == null ? null : Number(row.adventure_power),
      adventureText: row.adventure_power == null ? '—' : comma(row.adventure_power),
      activity: Number(row.activity || 0),
      joinedDays: Number(row.joined_days || 0),
      contactSkill: String(row.contact_skill || ''),
      puppetSkill: String(row.puppet_skill || ''),
      tags,
      isMe: Boolean(ownId) && String(row.id || '') === ownId,
    };
    view.searchText = [
      view.name, view.path, view.cls, view.role, view.membershipLabel,
      view.contactSkill, view.puppetSkill, ...view.tags,
    ].join(' ').toLowerCase();
    return view;
  });
  return { rows, ownId: ownId || null, total: rows.length };
}

function filterMemberRows(rows, query) {
  const keyword = String(query || '').trim().toLowerCase();
  if (!keyword) return rows.slice();
  return rows.filter((row) => row.searchText.indexOf(keyword) >= 0);
}

function rankView(raw) {
  const batch = raw && raw.batch ? raw.batch : null;
  const ownId = raw && raw.own && raw.own.id != null ? String(raw.own.id) : '';
  const rawRows = Array.isArray(batch && batch.rows) ? batch.rows : [];
  let previousScore = null;
  const rows = rawRows.map((row) => {
    const scope = String(row.scope || 'reserve');
    const delta = row.delta === null || row.delta === undefined ? null : Number(row.delta);
    const view = {
      id: String(row.id || ''),
      name: String(row.name || ''),
      path: String(row.path || ''),
      scope,
      scopeLabel: scope === 'official' ? '正式' : '候补',
      rank: Number(row.rank || 0),
      competitive: Number(row.competitive || 0),
      scoreText: comma(row.competitive),
      adventure: row.adventure == null ? null : Number(row.adventure),
      adventureText: row.adventure == null ? '—' : comma(row.adventure),
      activity: Number(row.activity || 0),
      delta,
      deltaText: delta === null ? '' : (delta > 0 ? '+' + comma(delta) : (delta < 0 ? '-' + comma(Math.abs(delta)) : '0')),
      isMe: Boolean(ownId) && String(row.id || '') === ownId,
    };
    view.searchText = [view.name, view.path, view.scopeLabel].join(' ').toLowerCase();
    previousScore = view.competitive;
    return view;
  });
  const officialRows = rows.filter((row) => row.scope === 'official');
  const reserveRows = rows.filter((row) => row.scope === 'reserve');
  const totals = batch && batch.totals ? batch.totals : {};
  return {
    rows,
    summary: {
      date: batch && batch.date ? format.dateLabel(batch.date) : '',
      region: String((raw && raw.region) || ''),
      total: rows.length,
      official: Number(batch && batch.official != null ? batch.official : officialRows.length),
      reserve: Number(batch && batch.reserve != null ? batch.reserve : reserveRows.length),
      totalScore: comma(totals.all || 0),
      officialScore: comma(totals.official || 0),
      clubRank: raw && raw.game && raw.game.rank != null ? Number(raw.game.rank) : null,
      ownRank: raw && raw.own && raw.own.rank != null ? Number(raw.own.rank) : null,
      live: Boolean(batch && batch.profiles),
      previousScore,
    },
  };
}

function filterRankRows(rows, query, scope, onlyMine) {
  const keyword = String(query || '').trim().toLowerCase();
  return rows.filter((row) => {
    if (keyword && row.searchText.indexOf(keyword) < 0) return false;
    if (scope && scope !== 'all' && row.scope !== scope) return false;
    if (onlyMine && !row.isMe) return false;
    return true;
  });
}

function teamView(raw) {
  const roster = rosterMap(raw);
  const ownId = raw && raw.own ? String(raw.own) : '';
  const rows = Array.isArray(raw && raw.rows) ? raw.rows : [];
  const selected = raw && raw.selected ? raw.selected : null;
  const publishedVersion = planVersion(raw);
  const byTeam = new Map();
  rows.forEach((row, rowIndex) => {
    if (!row) return;
    const raid = Number(row.raid || 0);
    const squad = Number(row.squad || 0);
    if (!raid || !squad) return;
    const key = raid + '/' + squad;
    if (!byTeam.has(key)) byTeam.set(key, { raid, squad, rows: [] });
    byTeam.get(key).rows.push({ row, rowIndex });
  });
  const groups = [];
  let filledCount = 0;
  let ownTeam = null;
  [...byTeam.values()]
    .sort((left, right) => left.raid - right.raid || left.squad - right.squad)
    .forEach((team) => {
      const seats = Array.from({ length: 6 }, (_, index) => {
        const seatNumber = index + 1;
        const found = team.rows.find((item) => Number(item.row.seat) === seatNumber) || null;
        const row = found ? found.row : null;
        const member = row && row.member ? roster[String(row.member)] : null;
        const empty = !row || !row.member;
        const answer = !empty && row.answers ? row.answers[String(row.member)] : null;
        const choice = answer && answer.choice ? String(answer.choice) : '';
        if (!empty) filledCount += 1;
        if (!empty && String(row.member) === ownId) {
          ownTeam = { raid: team.raid, squad: team.squad, seat: seatNumber };
        }
        return {
          seat: seatNumber,
          // Original index in the plan's raw rows array; the API addresses
          // feedback by this index, not by the padded seat position.
          rowIndex: found ? found.rowIndex : null,
          empty,
          name: empty ? '空位' : String(member ? member.name : row.member),
          path: empty ? '' : String((member && member.path) || ''),
          role: row && row.role ? String(row.role) : '',
          // presetContact/presetPuppet are the seat presets for an empty seat;
          // a filled seat must use the member's own equipment only.
          contact: empty ? String((row && row.presetContact) || '') : String(row.contact || ''),
          puppet: empty ? String((row && row.presetPuppet) || '') : String(row.puppet || ''),
          isMe: !empty && String(row.member) === ownId,
          choice,
          feedback: choice ? (choice === 'confirmed' ? '已确认参加' : '无法参加') : '',
        };
      });
      groups.push({
        raid: team.raid,
        squad: team.squad,
        label: '第 ' + team.raid + ' 团 · 第 ' + team.squad + ' 队',
        seats,
        filled: seats.filter((seat) => !seat.empty).length,
      });
    });
  return {
    date: raw && raw.date ? format.dateLabel(raw.date) : '',
    rawDate: raw && raw.date ? String(raw.date) : '',
    week: raw && raw.week || '',
    // Version sent to PUT /api/miniapp/data/feedback as `version`.
    version: publishedVersion,
    publishedVersion,
    kind: 'teams',
    status: !selected ? '暂无队伍安排' : (selected.published ? '已发布' : '草稿版本'),
    published: Boolean(selected && selected.published),
    groups,
    filledCount,
    ownTeam,
    ownName: ownId ? String((roster[ownId] && roster[ownId].name) || '') : '',
  };
}

function groupHuntRows(rows) {
  return Array.isArray(rows) ? rows : [];
}

function huntView(raw) {
  const staff = Boolean(raw && raw.staff);
  const ownId = raw && raw.own ? String(raw.own) : '';
  const members = groupHuntRows(raw && raw.hunt);
  const own = ownId ? members.find((row) => String(row.id) === ownId) || null : null;
  const ownChoices = own && Array.isArray(own.choices) ? own.choices : [];
  const ownRegulars = own && Array.isArray(own.regular) ? own.regular : [];
  const sessions = (Array.isArray(raw && raw.sessions) ? raw.sessions : []).map((session, index) => {
    const choices = members.map((row) => row.choices && row.choices[index]);
    const choice = own ? (ownChoices[index] ?? null) : null;
    const regular = own ? (ownRegulars[index] ?? null) : null;
    let replyStatusLabel = '未回复';
    let replyTone = 'idle';
    if (choice === 'yes') { replyStatusLabel = '确认参加'; replyTone = 'ok'; }
    else if (choice === 'no') { replyStatusLabel = '本周请假'; replyTone = 'off'; }
    else if (choice === 'pending') { replyStatusLabel = '待定'; replyTone = 'idle'; }
    else if (!own) { replyStatusLabel = '未绑定成员'; replyTone = 'off'; }
    else if (regular === 'yes') { replyStatusLabel = '常规参加'; replyTone = 'plan'; }
    else if (regular === 'no') { replyStatusLabel = '常规不参加'; replyTone = 'off'; }
    else if (regular === 'pending') { replyStatusLabel = '常规待定'; replyTone = 'idle'; }
    return {
      index,
      title: String(session.title || '讨伐'),
      date: String(session.date || ''),
      dateLabel: format.dateLabel(session.date),
      weekday: weekdayLabel(session.date),
      timeLabel: [session.start, session.end].filter(Boolean).join('–') || '时间待定',
      difficulty: String(session.difficulty || ''),
      deadline: String(session.deadline || ''),
      closed: Boolean(session.closed),
      statusLabel: session.closed ? '已截止' : '本周安排',
      tone: session.closed ? 'off' : 'ok',
      ownChoice: choice,
      ownChoiceLabel: choiceLabel(choice),
      ownRegular: regular,
      ownRegularLabel: regularLabel(regular),
      replyStatusLabel,
      replyTone,
      counts: {
        yes: choices.filter((value) => value === 'yes').length,
        no: choices.filter((value) => value === 'no').length,
        pending: choices.filter((value) => value === 'pending').length,
        noReply: choices.filter((value) => !value).length,
      },
      version: String(session.version || ''),
    };
  });
  const ownName = own ? String(own.name || '') : '';
  return {
    staff,
    date: raw && raw.date ? String(raw.date) : '',
    week: raw && raw.week ? String(raw.week) : '',
    ownId: ownId || null,
    ownName,
    ownExists: Boolean(own),
    hasWeeklyReply: ownChoices.some((value) => Boolean(value)),
    sessions,
    regular: ownRegulars,
    choices: ownChoices,
  };
}

function auctionView(raw) {
  const roster = rosterMap(raw);
  const ownId = raw && raw.own ? String(raw.own) : '';
  const publishedVersion = planVersion(raw);
  const rows = (Array.isArray(raw && raw.rows) ? raw.rows : [])
    .map((row, rowIndex) => ({ row: row || {}, rowIndex }))
    .sort((left, right) => String((left.row.date || '') + (left.row.time || '')).localeCompare(String((right.row.date || '') + (right.row.time || ''))))
    .map((entry, index) => {
      const row = entry.row;
      const members = Array.isArray(row.members) ? row.members.map(String) : [];
      const names = members.map((id) => String((roster[id] && roster[id].name) || id));
      const ownAnswer = ownId && row.answers ? row.answers[ownId] : null;
      const choice = ownAnswer && ownAnswer.choice ? String(ownAnswer.choice) : '';
      return {
        key: String(index),
        // Original index in the plan's raw rows array; rows are re-sorted for
        // display, so this must stay the unsorted index for feedback writes.
        rowIndex: entry.rowIndex,
        kind: 'auction',
        version: publishedVersion,
        date: String(row.date || ''),
        dateLabel: format.dateLabel(row.date),
        weekday: weekdayLabel(row.date),
        time: String(row.time || ''),
        place: String(row.place || '地点待定'),
        members,
        names,
        memberText: names.length ? names.join('、') : '暂未指定成员',
        memberCount: names.length,
        pending: String(row.pending || ''),
        support: String(row.support || ''),
        choice,
        feedback: choice === 'confirmed' ? '已确认' : (choice === 'unavailable' ? '无法参加' : '未反馈'),
        feedbackTone: choice === 'confirmed' ? 'ok' : (choice === 'unavailable' ? 'off' : 'idle'),
        isMine: Boolean(ownId && members.indexOf(ownId) >= 0),
      };
    });
  return {
    staff: Boolean(raw && raw.staff),
    date: raw && raw.date ? format.dateLabel(raw.date) : '',
    rawDate: raw && raw.date ? String(raw.date) : '',
    // Version sent to PUT /api/miniapp/data/feedback as `version`.
    version: publishedVersion,
    publishedVersion,
    kind: 'auction',
    status: raw && raw.selected ? (raw.selected.published ? '已发布' : '草稿版本') : '暂无拍卖安排',
    published: Boolean(raw && raw.selected && raw.selected.published),
    rows,
  };
}

function alliesView(raw) {
  const rows = (Array.isArray(raw && raw.rows) ? raw.rows : [])
    .filter((row) => row && row.active !== false)
    .map((row, index) => ({
      key: String(index),
      name: String(row.name || ''),
      scope: row.scope === 'local' ? 'local' : 'cross',
      scopeLabel: row.scope === 'local' ? '本服' : '跨服',
      region: String(row.region || ''),
      alias: String(row.alias || ''),
      chief: String(row.chief || ''),
      note: String(row.note || ''),
    }));
  return {
    rows,
    local: rows.filter((row) => row.scope === 'local'),
    cross: rows.filter((row) => row.scope === 'cross'),
  };
}

function dragonView(raw) {
  const rows = Array.isArray(raw && raw.rows) ? raw.rows : [];
  const allies = new Set((Array.isArray(raw && raw.allies) ? raw.allies : []).map((item) => String(item.name || '')));
  const names = [];
  for (const line of Array.isArray(raw && raw.lines) ? raw.lines : []) {
    if (line && names.indexOf(String(line)) < 0) names.push(String(line));
  }
  for (const row of rows) {
    if (row && row.line && names.indexOf(String(row.line)) < 0) names.push(String(row.line));
  }
  return {
    scope: raw && raw.scope === 'cross' ? 'cross' : 'local',
    scopeLabel: raw && raw.scope === 'cross' ? '跨服' : '本服',
    phase: raw && raw.phase === 'battle' ? 'battle' : 'planning',
    phaseLabel: raw && raw.phase === 'battle' ? '开战' : '备战',
    groups: names.map((line) => {
      const clubs = rows.filter((row) => String(row.line) === line).map((row, index) => {
        const planned = row.planned == null ? null : Number(row.planned);
        const actual = row.actual == null ? null : Number(row.actual);
        return {
          key: line + '/' + index,
          club: String(row.club || ''),
          chief: String(row.chief || '会长待补'),
          planned,
          plannedText: planned === null ? '待定' : String(planned),
          actual,
          actualText: actual === null ? '待定' : String(actual),
          rank: row.rank == null ? '' : String(row.rank),
          score: row.score == null ? '' : comma(row.score),
          support: String(row.support || ''),
          transfer: row.transfer && row.transfer.target
            ? {
                target: String(row.transfer.target),
                count: Number(row.transfer.count || 0),
                stateLabel: TRANSFER_LABELS[String(row.transfer.state)] || String(row.transfer.state || ''),
              }
            : null,
          isAlly: allies.has(String(row.club || '')),
        };
      });
      return {
        line,
        clubs,
        plannedTotal: clubs.reduce((sum, club) => sum + (club.planned || 0), 0),
        actualTotal: clubs.reduce((sum, club) => sum + (club.actual || 0), 0),
        unknownPlanned: clubs.filter((club) => club.planned === null).length,
      };
    }),
    allies: [...allies],
  };
}

function auditView(raw) {
  const sessions = (Array.isArray(raw && raw.sessions) ? raw.sessions : []).map((session, index) => ({
    key: String(index),
    title: String(session.title || '讨伐'),
    dateLabel: format.dateLabel(session.date),
    weekday: weekdayLabel(session.date),
    timeLabel: [session.start, session.end].filter(Boolean).join('–') || '时间待定',
    difficulty: String(session.difficulty || ''),
    closed: Boolean(session.closed),
    statusLabel: session.closed ? '已截止' : '本周安排',
    actualRecordedAt: String(session.actualRecordedAt || ''),
    counts: {
      yes: Number(session.counts && session.counts.yes || 0),
      no: Number(session.counts && session.counts.no || 0),
      pending: Number(session.counts && session.counts.pending || 0),
      noReply: Number(session.counts && session.counts.noReply || 0),
      actual: Number(session.counts && session.counts.actual || 0),
      recorded: Boolean(session.counts && session.counts.recorded),
    },
    members: (Array.isArray(session.members) ? session.members : []).map((member) => ({
      id: String(member.id || ''),
      name: String(member.name || ''),
      path: String(member.path || ''),
      choice: member.choice,
      choiceLabel: choiceLabel(member.choice),
      regularLabel: regularLabel(member.regular),
      actual: member.actual,
      actualLabel: actualLabel(member.actual),
    })),
    expanded: false,
  }));
  return {
    week: raw && raw.week ? String(raw.week) : '',
    date: raw && raw.date ? String(raw.date) : '',
    sessions,
  };
}

module.exports = {
  comma,
  choiceLabel,
  regularLabel,
  actualLabel,
  membershipLabel,
  weekdayLabel,
  membersView,
  filterMemberRows,
  rankView,
  filterRankRows,
  teamView,
  huntView,
  auctionView,
  alliesView,
  dragonView,
  auditView,
};
