import { useState, useRef, useEffect } from 'react';

function PeriodSelect({ habit, disabled }) {
  const freq = habit?.frequency;
  const days = freq === 'daily' ? [1,7,30,90,365] : freq === 'weekly' ? [7,30,90,365] : [30,90,365];
  const labels = {1:'翌日',7:freq === 'weekly' ? '翌週' : '1週間後',30:freq === 'monthly' ? '翌月' : '1か月後',90:'3か月後',365:'1年後'};
  return <select name="openAfterDays" required disabled={disabled}>{days.map(day => <option key={day} value={day}>{labels[day]}（+{day}日）</option>)}</select>;
}

export function Dialogs({ dialogs, active, habits, today, preview, action, busy }) {
  const [habitId, setHabitId] = useState('');
  const [condition, setCondition] = useState('period');
  const [authorType, setAuthorType] = useState('self');
  const [doneSequence, setDoneSequence] = useState(null);
  const doneButton = useRef(null);
  const selectedId = active.some(habit => habit.id === habitId) ? habitId : active[0]?.id || '';
  const options = active.map(habit => <option key={habit.id} value={habit.id}>{habit.name}</option>);
  const anniversary = condition === 'anniversary';
  const minDate = today ? new Date(Date.parse(today) + 86400000).toISOString().slice(0,10) : undefined;
  const responded = doneSequence === preview.sequence;
  useEffect(() => { if (responded) doneButton.current?.focus(); }, [responded]);
  useEffect(() => { if (preview.request) dialogs.current.previewDialog.showModal(); }, [preview, dialogs]);

  function close(event) {
    if (!busy.current) event.currentTarget.closest('dialog').close();
  }
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (Object.hasOwn(data, 'openAfterDays')) data.openAfterDays = Number(data.openAfterDays);
    if (form.id === 'responseForm') {
      return action(`support-requests/${preview.request.token}/respond`, data, '応援を封印しました', () => {
        form.reset(); setDoneSequence(preview.sequence);
      });
    }
    const [path, message] = { habitForm:['habits','習慣を追加しました'], capsuleForm:['capsules','メッセージを封印しました'], requestForm:['support-requests','応援リクエストを作成しました'] }[form.id];
    action(path, data, message, () => {
      form.reset();
      if (form.id === 'capsuleForm') { setHabitId(''); setAuthorType('self'); setCondition('period'); }
      form.closest('dialog').close();
    });
  }
  return <>
    <dialog id="requestDialog" ref={node => { dialogs.current.requestDialog = node; }} aria-labelledby="requestTitle">
      <form id="requestForm" onSubmit={submit}>
        <div className="formhead"><h2 id="requestTitle">応援を頼む</h2><button type="button" data-close="" onClick={close} aria-label="閉じる">×</button></div>
        <label>習慣<select name="habitId" required>{options}</select></label>
        <label>依頼文<textarea name="note" rows={4} required /></label>
        <button className="primary">依頼を作成する</button>
      </form>
    </dialog>
    <dialog id="previewDialog" ref={node => { dialogs.current.previewDialog = node; }} aria-labelledby="previewTitle">
      <div className="formhead"><h2 id="previewTitle">応援メッセージ</h2><button type="button" data-close="" onClick={close} aria-label="閉じる">×</button></div>
      <p className="warning">相手にはこの画面が見えます（プレビュー）</p>
      <strong id="previewHabit">{preview.request?.habitName}</strong>
      <p className="letter" id="previewNote">{preview.request?.note}</p>
      <form id="responseForm" key={preview.sequence} hidden={responded} onSubmit={submit}>
        <label>差出人の名前<input name="authorName" required /></label>
        <label>タイトル<input name="title" required /></label>
        <label>本文<textarea name="body" rows={4} required /></label>
        <label>開封までの期間<PeriodSelect habit={habits.find(habit => habit.id === preview.request?.habitId)} /></label>
        <p className="warning">本文は開封まで誰にも見られなくなります。</p>
        <button className="primary">応援を封印する</button>
      </form>
      <div id="responseDone" hidden={!responded}>
        <p role="status">応援メッセージをカプセルに封印しました。</p>
        <button type="button" data-close="" onClick={close} ref={doneButton}>閉じる</button>
      </div>
    </dialog>
    <dialog id="habitDialog" ref={node => { dialogs.current.habitDialog = node; }}>
      <form id="habitForm" onSubmit={submit}>
        <div className="formhead"><h2>新しい習慣</h2><button type="button" data-close="" onClick={close} aria-label="閉じる">×</button></div>
        <label>習慣の名前<input name="name" required placeholder="例：読書" /></label>
        <label>頻度<select name="frequency"><option value="daily">毎日</option><option value="weekly">毎週</option><option value="monthly">毎月</option></select></label>
        <button className="primary">習慣を追加</button>
      </form>
    </dialog>
    <dialog id="capsuleDialog" ref={node => { dialogs.current.capsuleDialog = node; }}>
      <form id="capsuleForm" onSubmit={submit}>
        <div className="formhead"><h2>新しいカプセル</h2><button type="button" data-close="" onClick={close} aria-label="閉じる">×</button></div>
        <label>習慣<select name="habitId" required value={selectedId} onChange={event => setHabitId(event.target.value)}>{options}</select></label>
        <label>種別<select name="authorType" value={authorType} onChange={event => setAuthorType(event.target.value)}><option value="self">自分へ</option><option value="supporter">応援メッセージ</option></select></label>
        <label hidden={authorType !== 'supporter'} id="sender">差出人の名前<input name="authorName" required={authorType === 'supporter'} /></label>
        <label>タイトル<input name="title" required /></label>
        <label>本文<textarea name="body" rows={4} required /></label>
        <label>開封の条件<select id="openCondition" value={condition} onChange={event => setCondition(event.target.value)}><option value="period">期間で指定</option><option value="anniversary">記念日で指定</option></select></label>
        <label hidden={anniversary}>開封までの期間<PeriodSelect key={selectedId} habit={active.find(habit => habit.id === selectedId)} disabled={anniversary} /></label>
        <label hidden={!anniversary}>記念日<input name="openOnDate" type="date" required disabled={!anniversary} min={minDate} /></label>
        <p className="warning">作成すると、本文は開封まで誰にも（あなたにも）見られなくなります</p>
        <button className="primary">カプセルを封印する</button>
      </form>
    </dialog>
  </>;
}
