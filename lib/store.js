const { randomUUID } = require('node:crypto');
const seed = require('./seed');

const DAY = 86400000;
const choices = { daily: [1, 7, 30, 90, 365], weekly: [7, 30, 90, 365], monthly: [30, 90, 365] };
const iso = value => new Date(value).toISOString().slice(0, 10);
const addDays = (date, days) => iso(Date.parse(date) + days * DAY);
const realToday = () => iso(Date.now());
function periodKey(date, frequency) {
  if (frequency === 'monthly') return date.slice(0, 7);
  if (frequency === 'weekly') return addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
  return date;
}
function next(key, frequency) {
  if (frequency !== 'monthly') return addDays(key, frequency === 'weekly' ? 7 : 1);
  const month = new Date(`${key}-01`);
  month.setUTCMonth(month.getUTCMonth() + 1);
  return iso(month).slice(0, 7);
}
const milestoneTargets = [10, 30, 100, 365];
function createMilestones(habit) {
  const unit = { daily: '日', weekly: '週', monthly: 'か月' }[habit.frequency];
  return milestoneTargets.map(target => ({
    id: `${habit.id}-milestone-${target}`, habitId: habit.id, kind: 'milestone', milestoneTarget: target,
    title: `節目カプセル：${target}${unit}継続`, body: `「${habit.name}」を${target}${unit}続けましたね。積み重ねた時間を、今日はゆっくり振り返ってみましょう。`,
    authorType: 'system', authorName: 'streakseal', createdDate: habit.createdDate, openDate: null, openedDate: null
  }));
}
function initialData() { return seed(realToday(), addDays, periodKey, createMilestones); }
let db = initialData();
function state() { return { today: addDays(realToday(), db.dayOffset), dayOffset: db.dayOffset }; }
function fail(status, message) { throw Object.assign(new Error(message), { status }); }
function text(value) {
  if (typeof value !== 'string' || !value.trim()) fail(400, '未入力の項目があります。');
  return value.trim();
}
function byId(rows, id) { return rows.find(row => row.id === id) || fail(404, '対象が見つかりません。'); }
function history(habit, start, end, includeEnd = false) {
  const result = [];
  const stop = periodKey(end, habit.frequency);
  for (let key = periodKey(start, habit.frequency); key < stop || (includeEnd && key === stop); key = next(key, habit.frequency)) {
    const checkedIn = db.checkins[habit.id].has(key);
    const viaFreeze = !checkedIn && db.freezes[habit.id].has(key);
    result.push({ periodKey: key, checked: checkedIn || viaFreeze, viaFreeze });
  }
  return result;
}
function habitView(habit) {
  const today = state().today;
  const past = history(habit, habit.createdDate, today, true);
  const checkedCurrentPeriod = past.pop().checked;
  const brokePeriod = past.find(row => !row.checked)?.periodKey || null;
  let currentStreak = 0;
  let maxStreak = 0;
  for (const row of past) {
    currentStreak = row.checked ? currentStreak + 1 : 0;
    maxStreak = Math.max(maxStreak, currentStreak);
  }
  currentStreak += Number(checkedCurrentPeriod);
  maxStreak = Math.max(maxStreak, currentStreak);
  const target = milestoneTargets.find(target => target > maxStreak);
  const { id, name, frequency, createdDate, freezeTickets } = habit;
  return { id, name, frequency, createdDate, freezeTickets, frozenPeriods: [...db.freezes[id]].sort(), nextMissedPeriod: brokePeriod,
    status: brokePeriod ? 'broken' : 'active', brokePeriod, checkedCurrentPeriod,
    currentStreak, maxStreak, nextMilestone: target ? { target, remaining: target - maxStreak } : null };
}
function capsuleView(capsule) {
  const { body, ...meta } = capsule;
  const today = state().today;
  const habit = byId(db.habits, meta.habitId);
  if (meta.kind === 'milestone') {
    if (meta.openedDate) return { ...meta, status: 'opened', body, history: history(habit, meta.createdDate, meta.openedDate, true) };
    const { maxStreak } = habitView(habit);
    if (maxStreak >= meta.milestoneTarget) return { ...meta, status: 'openable' };
    return { ...meta, status: 'sealed', progressPeriods: maxStreak, remainingPeriods: meta.milestoneTarget - maxStreak };
  }
  if (!meta.openedDate && today < meta.openDate) {
    return { ...meta, status: 'sealed', remainingDays: (Date.parse(meta.openDate) - Date.parse(today)) / DAY,
      remainingPeriods: history(habit, today, meta.openDate).length };
  }
  const records = history(habit, meta.createdDate, meta.openDate);
  if (meta.openedDate) return { ...meta, status: 'opened', body, history: records };
  const missed = records.filter(row => !row.checked);
  if (!missed.length) return { ...meta, status: 'openable' };
  return { ...meta, status: 'locked', missedCount: missed.length,
    rescuable: missed.length <= habit.freezeTickets,
    firstMissedDate: missed[0].periodKey + (habit.frequency === 'monthly' ? '-01' : '') };
}
function createHabit(input) {
  const name = text(input.name);
  const frequency = input.frequency;
  if (typeof frequency !== 'string' || !Object.hasOwn(choices, frequency)) fail(400, '頻度を選んでください。');
  const habit = { id: randomUUID(), name, frequency, createdDate: state().today, freezeTickets: 2, freezeGrantStreaks: [] };
  db.habits.push(habit);
  db.checkins[habit.id] = new Set();
  db.freezes[habit.id] = new Set();
  db.capsules.push(...createMilestones(habit));
  return habitView(habit);
}
function checkin(id) {
  const habit = byId(db.habits, id);
  const key = periodKey(state().today, habit.frequency);
  if (db.checkins[id].has(key)) return habitView(habit);
  db.checkins[id].add(key);
  const view = habitView(habit);
  if (view.currentStreak % 30 === 0 && !habit.freezeGrantStreaks.includes(view.currentStreak)) {
    habit.freezeGrantStreaks.push(view.currentStreak);
    habit.freezeTickets = Math.min(3, habit.freezeTickets + 1);
    view.freezeTickets = habit.freezeTickets;
  }
  return view;
}
function applyFreeze(id, periodKey) {
  const habit = byId(db.habits, id);
  if (!habit.freezeTickets) fail(400, 'お休み券がありません');
  const target = history(habit, habit.createdDate, state().today).find(row => !row.checked && (periodKey === undefined || row.periodKey === periodKey));
  if (!target) fail(400, 'カバーできる未チェックの過去周期がありません。');
  db.freezes[id].add(target.periodKey);
  habit.freezeTickets--;
  return habitView(habit);
}
function createCapsule(input) {
  const habit = byId(db.habits, input.habitId);
  if (!choices[habit.frequency].includes(input.openAfterDays)) fail(400, '開封までの期間が正しくありません。');
  if (!['self', 'supporter'].includes(input.authorType)) fail(400, '差出人の種別が正しくありません。');
  const today = state().today;
  const capsule = { id: randomUUID(), kind: 'letter', habitId: habit.id, title: text(input.title), body: text(input.body), authorType: input.authorType,
    authorName: input.authorType === 'self' ? '自分' : text(input.authorName), createdDate: today, openDate: addDays(today, input.openAfterDays), openedDate: null };
  db.capsules.push(capsule);
  return capsuleView(capsule);
}
function openCapsule(id) {
  const capsule = byId(db.capsules, id);
  if (capsuleView(capsule).status !== 'openable') fail(409, 'このカプセルは開封できません。');
  capsule.openedDate = state().today;
  return capsuleView(capsule);
}
function advance(days) {
  if (!Number.isSafeInteger(days) || days < 0 || db.dayOffset + days > 36500) fail(400, '時計は0〜36500日の範囲で進められます。');
  db.dayOffset += days;
  return state();
}
module.exports = { state, habits: () => db.habits.map(habitView), capsules: () => db.capsules.map(capsuleView),
  createHabit, checkin, applyFreeze, createCapsule, openCapsule, advance, reset() { db = initialData(); return state(); } };
