'use strict';
const select = selector => document.querySelector(selector);
const paths = {
  ticket: '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 2v2m0 4v2"/>',
  capsule: '<g transform="rotate(42 12 12)"><rect x="6.5" y="2" width="11" height="20" rx="5.5"/><path d="M7 12h10m-7-5v2"/></g>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9m-10 4h6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', reset: '<path d="M4 5v5h5M4 10a8 8 0 1 1 1 8"/>',
  run: '<path d="m4 7 4 3 3-4 2 3-1 3 3 2 5 1q2 1 1 4H4q-2 0-2-2l2-10Zm9 4-2 2m5 0-2 2M3 16q8 3 18 1"/>', book: '<path d="M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  check: '<path d="m5 12 4 4L19 6"/>', lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>', mail: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>', leaf:'<path d="M4 19Q1 5 20 3q2 16-13 15m-3 3L15 9"/>'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
const dateLabel = date => `${Number(date.slice(5,7))}月${Number(date.slice(8,10) || 1)}日`;
const frequency = { daily:['毎日','日','今日'], weekly:['毎週','週','今週'], monthly:['毎月','か月','今月'] };
let habits = [];
let requests = [];
let wallet;
const ticketNames = { freeze:'お休み券', advance:'前倒しクリア券', hint:'ヒント券', spin:'ガチャ スピン' };
const prizeNames = { freeze:ticketNames.freeze, advance:ticketNames.advance, hint:ticketNames.hint, again:'もう一回' };
let busy = false;
async function api(path, data) {
  const response = await fetch(`/api/${path}`, data === undefined ? {} : {method:'POST', headers:{'Content-Type':'application/json'}, body:data instanceof File ? data : JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
function periodLabel(key, frequency) {
  if (frequency === 'monthly') return `${key.slice(0,4)}年${Number(key.slice(5))}月`;
  return `${key.slice(0,4)}年${dateLabel(key)}${frequency === 'weekly' ? 'の週' : ''}`;
}
function freezePanel(habit) {
  const label = key => periodLabel(key, habit.frequency);
  const used = habit.frozenPeriods.map(label).join('、');
  const target = habit.nextMissedPeriod;
  let action = '';
  if (target) action = wallet.freeze > 0
    ? `<button data-freeze="${habit.id}" data-period="${target}">${label(target)}をお休み券でカバーする</button>`
    : '<span>お休み券がありません</span>';
  const advance = habit.nextPeriodPrechecked ? '<span class="status green">次の周期は前倒し済み</span>'
    : wallet.advance > 0 && habit.status === 'active' ? `<button data-advance="${habit.id}">前倒しクリア券で次の周期を先にやる</button>` : '';
  return used || action || advance ? `<div class="freeze-panel">${used ? `<span>お休み券 使用済み: ${used}</span>` : ''}${action}${advance}</div>` : '';
}
const timelineStates = { done:'チェックイン', freeze:'お休み券', advance:'前倒し', missed:'欠け', current:'今周期・未チェック', 'current-done':'今周期・チェック済み' };
function timelineBand(timeline) {
  const cells = timeline.map(({ periodKey, state, events }) => {
    const label = escapeHtml([`${periodKey}：${timelineStates[state]}`, ...events.map(event => `${event.title}を${event.type === 'created' ? '作成' : '開封'}`)].join('\n'));
    return `<li class="timeline-cell ${state}" title="${label}" aria-label="${label}">${events.length ? '•' : ''}</li>`;
  });
  const legend = Object.entries(timelineStates).map(([state, label]) => `<span><i class="timeline-cell ${state}"></i>${label}</span>`).join('');
  return `<div class="timeline"><strong>習慣タイムライン</strong><ol class="timeline-band" aria-label="古い周期から順に表示">${cells.join('')}</ol><div class="timeline-legend">${legend}<span>• カプセルの出来事</span></div></div>`;
}
function habitCard(habit) {
  const [freq, unit, current] = frequency[habit.frequency];
  const [symbol, theme] = ({run:['run','mint'], english:['book','blue'], early:['sun','peach']})[habit.id] || ['leaf','mint'];
  const active = habit.status === 'active';
  const next = habit.nextMilestone;
  const moveButton = (direction, label, arrow, edge) => `<button data-move="${habit.id}" data-direction="${direction}" aria-label="${escapeHtml(habit.name)}を${label}へ移動" ${habit === edge ? 'disabled' : ''}>${arrow}</button>`;
  const controls = `<div class="habit-tools">${moveButton('up','上','↑',habits[0])}${moveButton('down','下','↓',habits[habits.length - 1])}<button data-archive="${habit.id}">アーカイブする</button></div>`;
  const progress = next ? `次の節目 ${next.target}${unit}まで あと${next.remaining}周期（自己ベスト${habit.maxStreak}周期）<progress aria-label="次の節目までの進捗" value="${habit.maxStreak}" max="${next.target}"></progress>` : '全ての節目を達成済み';
  return `<article class="panel habit"><div class="cardtop"><span class="iconbox ${theme}">${icon(symbol)}</span><span class="freq">${freq}</span></div><h3>${escapeHtml(habit.name)}</h3><div class="streak"><span class="status ${active?'green':'gray'}"><i></i>${active?'継続中':'継続終了'}</span><span>${active?`継続 <b>${habit.currentStreak}</b> ${unit}`:`${dateLabel(habit.brokePeriod)}に途切れた`}</span></div><div class="milestone-progress">${progress}</div><button class="checkin" data-check="${habit.id}" ${habit.checkedCurrentPeriod?'disabled':''}>${icon('check')}${habit.checkedCurrentPeriod?'済み':current+'やった'}</button>${freezePanel(habit)}${timelineBand(habit.timeline)}${controls}</article>`;
}
function archiveCard(item) {
  const habit = habits.find(row => row.id === item.habitId);
  return `<article class="panel capsule opened"><div class="cardtop"><span class="habit-tag">${escapeHtml(habit.name)}</span><span class="status purple">${capsuleLabels[item.kind]}</span></div><h3>${escapeHtml(item.title)}</h3><div class="sender">${periodLabel(item.openedDate, 'daily')} 開封 · ${item.openedStreak}周期続けて開封</div><p class="letter">${escapeHtml(item.body)}</p></article>`;
}
const capsuleLabels = { milestone: '節目', anniversary: '記念日', letter: '手紙' };
function capsuleCard(item) {
  const habit = habits.find(row => row.id === item.habitId);
  const unit = frequency[habit.frequency][1];
  const milestone = item.kind === 'milestone';
  const anniversary = item.kind === 'anniversary';
  const [label, tone] = {sealed:['封印中','purple'],openable:['開封できます','green'],opened:['開封済み','green'],locked:['未開封のまま封印','gray']}[item.status];
  let details;
  if (item.status === 'sealed') details = milestone
    ? `${item.milestoneTarget}周期続くと開きます（現在${item.progressPeriods}周期／あと${item.remainingPeriods}周期）`
    : `<strong class="countdown">あと${item.remainingDays}日</strong><span>（${item.remainingPeriods}周期）で開封</span>`;
  if (item.status === 'sealed' && !milestone) {
    if (anniversary) details += item.onTrack ? '<span class="status green">継続中</span>' : '<p>欠けあり：お休み券で補える場合があります。</p>';
    if (item.hintRevealed) details += `<p class="freeze-hint">本文は${item.bodyLength}文字です</p>`;
    else if (wallet.hint > 0) details += `<button data-hint="${item.id}">ヒント券で文字数をのぞく</button>`;
  }
  if (item.status === 'openable') details = `<button class="primary" data-open="${item.id}">カプセルを開封</button>`;
  if (item.status === 'locked') details = `<b>あと${item.missedCount}${unit}続けていれば…</b><p>${dateLabel(item.firstMissedDate)}の周期に途切れていなければ、${dateLabel(item.openDate)}に開けられました。</p>`;
  if (item.status === 'locked' && item.rescuable) details += '<p class="freeze-hint">お休み券でカバーすれば、開封できるようになります。</p>';
  if (item.status === 'opened') details = `<p class="letter">${escapeHtml(item.body)}</p><details><summary>チェックイン履歴 · ${item.history.length}周期</summary>${item.history.map(row=>`<span class="record">${row.periodKey} ${row.viaFreeze?'❄ お休み券':row.viaAdvance?'✓ 前倒し':row.checked?'✓':'−'}</span>`).join('')}</details>`;
  const schedule = milestone ? '' : `<div>${icon('calendar')} ${anniversary ? `${dateLabel(item.openDate)}の記念日に開封予定` : `開封予定日：${dateLabel(item.openDate)}`}</div>`;
  const badge = milestone || anniversary ? `<span class="freq">${capsuleLabels[item.kind]}</span>` : '';
  return `<article class="panel capsule ${item.status}"><div class="cardtop"><span class="status ${tone}">${icon(item.status==='sealed'||item.status==='locked'?'lock':'mail')}${label}</span>${badge}<span class="habit-tag">${escapeHtml(habit.name)}</span></div><h3>${escapeHtml(item.title)}</h3><div class="sender">${icon('mail')} ${escapeHtml(item.authorName)}から</div><div class="capsulefoot">${schedule}<div>${details}</div></div></article>`;
}
const form = select('#capsuleForm');
const requestForm = select('#requestForm');
const responseForm = select('#responseForm');
function requestCard(request) {
  const pending = request.status === 'pending';
  return `<article class="panel capsule"><div class="cardtop"><span class="habit-tag">${escapeHtml(request.habitName)}</span><span class="status ${pending?'purple':'green'}">${pending?'依頼中':'応援が届いた'}</span></div><p class="letter">${escapeHtml(request.note)}</p><div class="capsulefoot">作成日：${periodLabel(request.createdDate, 'daily')}${pending ? `<span>${escapeHtml(request.mockUrl)}</span><button data-preview="${request.token}">相手の画面をプレビュー</button>` : ''}</div></article>`;
}
function preview(request) {
  responseForm.reset();
  responseForm.dataset.token = request.token;
  select('#previewHabit').textContent = request.habitName;
  select('#previewNote').textContent = request.note;
  periods(responseForm, request.habitId);
  responseForm.hidden = false;
  select('#responseDone').hidden = true;
  select('#previewDialog').showModal();
}
function periods(target, habitId) {
  const freq = habits.find(habit=>habit.id===habitId)?.frequency;
  const days = freq==='daily'?[1,7,30,90,365]:freq==='weekly'?[7,30,90,365]:[30,90,365];
  target.elements.openAfterDays.innerHTML = days.map(day=>`<option value="${day}">${({1:'翌日',7:freq==='weekly'?'翌週':'1週間後',30:freq==='monthly'?'翌月':'1か月後',90:'3か月後',365:'1年後'})[day]}（+${day}日）</option>`).join('');
}
function sender() { const shown = form.elements.authorType.value==='supporter'; select('#sender').hidden=!shown; form.elements.authorName.required=shown; }
function updateCondition() {
  const anniversary = select('#openCondition').value === 'anniversary';
  for (const field of [form.elements.openAfterDays, form.elements.openOnDate]) {
    field.disabled = (field.name === 'openOnDate') !== anniversary;
    field.closest('label').hidden = field.disabled;
  }
}
let reviewRange = 'week';
let reviewRequest = 0;
function renderReview({ startDate, endDate, totals, openedCapsules, perHabit }) {
  select('#reviewPeriod').textContent = `${dateLabel(startDate)}〜${dateLabel(endDate)}`;
  const metrics = [['続けた周期', totals.checkedPeriods, '周期'], ['開封したカプセル', totals.openedCapsules, '個'],
    ['お休み券で救済した周期', totals.freezeUsed, '周期'], ['ガチャを回した回数', totals.spins, '回']];
  const cards = metrics.map(([label, count, unit]) => `<div><dt>${label}</dt><dd><strong>${count}</strong> ${unit}</dd></div>`).join('');
  const tickets = Object.entries(totals.tickets).map(([key, { gain, use }]) => `<li>${ticketNames[key]}：獲得 +${gain} ／ 使用 −${use}</li>`).join('');
  const opened = openedCapsules.map(item => `<li><strong>${escapeHtml(item.title)}</strong> · ${escapeHtml(item.habitName)} · ${dateLabel(item.openedDate)} 開封</li>`).join('');
  const rows = perHabit.map(habit => `<li><strong>${escapeHtml(habit.name)}</strong> · 期間内 ${habit.checkedPeriods}周期 · 現在の連続 ${habit.currentStreak}${frequency[habit.frequency][1]} · ${habit.status === 'active' ? '継続中' : '継続終了'}</li>`).join('');
  const empty = !totals.checkedPeriods && !openedCapsules.length && !Object.values(totals.tickets).some(ticket => ticket.gain || ticket.use);
  select('#reviewContent').innerHTML = `${empty ? '<p>この期間はまだ記録がありません。今日のチェックインから始めましょう。</p>' : ''}<dl class="review-metrics">${cards}</dl>
    <h4>チケットの増減</h4><ul>${tickets}</ul><h4>この期間に開封したカプセル</h4>${opened ? `<ul>${opened}</ul>` : '<p>次の開封が、ここに新しい思い出として残ります。</p>'}
    <h4>習慣ごとの記録</h4>${rows ? `<ul>${rows}</ul>` : '<p>習慣をひとつ追加して、最初の一歩を記録しましょう。</p>'}`;
}
async function refreshReview(range = reviewRange) {
  reviewRange = range;
  const request = ++reviewRequest;
  document.querySelectorAll('[data-range]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.range === range)));
  try {
    const report = await api(`report?range=${range}`);
    if (request === reviewRequest) renderReview(report);
  } catch (err) {
    if (request !== reviewRequest) return;
    select('#reviewPeriod').textContent = 'レポートを取得できませんでした';
    select('#reviewContent').textContent = '今週・今月のボタンで再読み込みできます。';
    notify(err.message);
  }
}
async function refresh() {
  const [state, rows, capsules, inventory, requestRows, gachaHistory] = await Promise.all([api('state'), api('habits'), api('capsules'), api('wallet'), api('support-requests'), api('gacha/history'), refreshReview()]);
  requests = requestRows;
  select('#requestList').innerHTML = requests.map(requestCard).join('');
  wallet = inventory;
  const limitNote = select('#limitNote');
  limitNote.hidden = !wallet.nearLimit.length;
  limitNote.textContent = wallet.nearLimit.length ? wallet.nearLimit.map(ticket => wallet[ticket] >= wallet.limits[ticket]
    ? `${ticketNames[ticket]}は上限に達しています。` : `${ticketNames[ticket]}は上限まであと1枚です。`).join('') + '上限の券に当選すると「もう一回」に変わります。' : '';
  select('#gachaHistory').hidden = !gachaHistory.length;
  select('#gachaResults').innerHTML = gachaHistory.slice(0, 5).map(({ date, prize }) => `<li>${dateLabel(date)} · ${prizeNames[prize]}</li>`).join('');
  select('#balances').innerHTML = Object.entries(ticketNames).map(([key,name]) => `<span class="freq">${name} ×${wallet[key === 'spin' ? 'spins' : key]}</span>`).join('');
  select('#ticketLog').innerHTML = wallet.log.slice(0,5).map(entry => `<li>${dateLabel(entry.date)} · ${ticketNames[entry.ticket]} ${entry.action === 'gain' ? '+1' : '−1'} · ${escapeHtml(entry.label)}</li>`).join('');
  select('#spin').disabled = !wallet.spins;
  habits = rows;
  select('#today').textContent = `${state.today.slice(0,4)}年${dateLabel(state.today)}`;
  select('#offset').textContent = `+${state.dayOffset}日`;
  const active = rows.filter(habit => !habit.archived);
  const archived = rows.filter(habit => habit.archived);
  select('#habitList').innerHTML = active.map(habitCard).join('');
  select('#archivedHabits').hidden = !archived.length;
  select('#archivedHabitCount').textContent = archived.length;
  select('#archivedHabitList').innerHTML = archived.map(habit => `<article class="panel archived-habit"><strong>${escapeHtml(habit.name)}</strong><button data-unarchive="${habit.id}">戻す</button></article>`).join('');
  select('#capsuleList').innerHTML = capsules.map(capsuleCard).join('');
  const opened = capsules.filter(item => item.status === 'opened').sort((first, second) => second.openedDate.localeCompare(first.openedDate));
  select('#archiveList').innerHTML = opened.length ? opened.map(archiveCard).join('') : '<p>まだ開封したカプセルはありません</p>';
  select('#habitCount').textContent = active.length; select('#capsuleCount').textContent = capsules.length;
  const options = active.map(row=>`<option value="${row.id}">${escapeHtml(row.name)}</option>`).join('');
  form.elements.habitId.innerHTML = requestForm.elements.habitId.innerHTML = options;
  form.elements.openOnDate.min = new Date(Date.parse(state.today) + 86400000).toISOString().slice(0, 10);
  periods(form, form.elements.habitId.value); sender(); updateCondition();
}
let timer;
function notify(message) { const node=select('#notice'); node.textContent=message; node.classList.add('show'); clearTimeout(timer); timer=setTimeout(()=>node.classList.remove('show'),3400); }
async function action(path, data, message, completed) {
  if (busy) return;
  busy=true;
  try { const result = await api(path,data); if(completed) await completed(result); await refresh(); notify(message); }
  catch(err) { notify(err.message); } finally { busy=false; }
}
form.elements.habitId.onchange=()=>periods(form, form.elements.habitId.value); form.elements.authorType.onchange=sender;
select('#openCondition').onchange=updateCondition;
async function downloadBackup() {
  busy = true;
  try {
    const backup = await api('export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `streakseal-${backup.exportedAt}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  } catch (err) { notify(err.message); } finally { busy = false; }
}
const backupFile = select('#backupFile');
backupFile.onchange = () => {
  const [file] = backupFile.files;
  backupFile.value = '';
  if (!file || busy) return;
  if (file.size > 2 * 1024 * 1024) return notify('インポートできるファイルは2MBまでです。');
  if (confirm('現在の記録はすべて置き換わります。インポートしますか？')) {
    action('import', file, '記録をインポートしました', () => { select('#spinResult').textContent = ''; });
  }
};
async function showPrize({ prize }) {
  const result = select('#spinResult');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    result.setAttribute('aria-busy', 'true');
    for (const name of Object.values(prizeNames)) {
      result.textContent = name;
      await new Promise(resolve => setTimeout(resolve, 60));
    }
  }
  const winner = document.createElement('strong');
  winner.textContent = `${prizeNames[prize]}！`;
  result.replaceChildren('ガチャ結果：', winner);
  result.removeAttribute('aria-busy');
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button'); if(!button || busy) return;
  if(button.dataset.range) return refreshReview(button.dataset.range);
  if(button.id==='exportData') downloadBackup();
  if(button.id==='importData') backupFile.click();
  if(button.dataset.dialog) select('#'+button.dataset.dialog).showModal();
  if(button.dataset.preview) preview(requests.find(request=>request.token===button.dataset.preview));
  if(button.hasAttribute('data-close')) button.closest('dialog').close();
  if(button.dataset.days) action('demo/advance',{days:Number(button.dataset.days)},'デモ時計を進めました');
  if(button.id==='reset' && confirm('追加したデータを削除し、初期状態に戻しますか？')) action('demo/reset',{},'初期状態に戻しました',()=>{select('#spinResult').textContent='';});
  if(button.id==='spin') {
    button.disabled = true;
    action('gacha/spin',{},'抽選しました',showPrize).finally(()=>{button.disabled=!wallet.spins;});
  }
  if(button.dataset.check) action(`habits/${button.dataset.check}/checkin`,{},'チェックインしました。ガチャが回せます');
  if(button.dataset.move) action(`habits/${button.dataset.move}/move`,{direction:button.dataset.direction},'習慣を並び替えました');
  if(button.dataset.archive) action(`habits/${button.dataset.archive}/archive`,{},'習慣をアーカイブしました');
  if(button.dataset.unarchive) action(`habits/${button.dataset.unarchive}/unarchive`,{},'習慣を一覧に戻しました');
  if(button.dataset.advance) action(`habits/${button.dataset.advance}/advance-checkin`,{},'次の周期を前倒ししました');
  if(button.dataset.hint) action(`capsules/${button.dataset.hint}/hint`,{},'手紙の文字数を確認しました');
  if(button.dataset.freeze) action(`habits/${button.dataset.freeze}/freeze`,{periodKey:button.dataset.period},'お休み券でカバーしました');
  if(button.dataset.open) action(`capsules/${button.dataset.open}/open`,{},'カプセルを開封しました');
});
document.addEventListener('submit',event=>{
  event.preventDefault(); const target=event.target; const data=Object.fromEntries(new FormData(target)); const capsule=target===form;
  if(Object.hasOwn(data, 'openAfterDays')) data.openAfterDays=Number(data.openAfterDays);
  if(target===responseForm) return action(`support-requests/${target.dataset.token}/respond`,data,'応援を封印しました',()=>{
    target.reset(); target.hidden=true; select('#responseDone').hidden=false; select('#responseDone button').focus();
  });
  if(target===requestForm) return action('support-requests',data,'応援リクエストを作成しました',()=>{target.reset(); target.closest('dialog').close();});
  action(capsule?'capsules':'habits',data,capsule?'メッセージを封印しました':'習慣を追加しました',()=>{target.reset(); target.closest('dialog').close();});
});
function navState(){ document.querySelectorAll('nav a').forEach(link=>link.classList.toggle('selected',link.hash===(location.hash==='#capsules'?'#capsules':'#top'))); }
window.addEventListener('hashchange',navState); navState(); refresh().catch(err=>notify(err.message));
