import type { Report, Ticket } from '../lib/types';
import type { ReviewState } from './ui-types';
type Range = Report['range'];
import { dateLabel, frequency, ticketNames } from './labels';

function ReviewContent({
  report: { totals, openedCapsules, perHabit },
}: {
  report: Report;
}) {
  const metrics = [
    ['続けた周期', totals.checkedPeriods, '周期'],
    ['開封したカプセル', totals.openedCapsules, '個'],
    ['お休み券で救済した周期', totals.freezeUsed, '周期'],
    ['ガチャを回した回数', totals.spins, '回'],
  ];
  const empty =
    !totals.checkedPeriods &&
    !openedCapsules.length &&
    !Object.values(totals.tickets).some((ticket) => ticket.gain || ticket.use);
  return (
    <>
      {empty && (
        <p className="review-empty">
          この期間はまだ記録がありません。今日のチェックインから始めましょう。
        </p>
      )}
      <dl className="review-metrics">
        {metrics.map(([label, count, unit]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <strong>{count}</strong>
              {unit}
            </dd>
          </div>
        ))}
      </dl>
      <div className="review-cols">
        <div>
          <h4>習慣ごとの記録</h4>
          {perHabit.length ? (
            <ul className="review-list">
              {perHabit.map((habit) => (
                <li key={habit.habitId}>
                  <strong>{habit.name}</strong>
                  <span>
                    期間内 {habit.checkedPeriods}周期、現在の連続{' '}
                    {habit.currentStreak}
                    {frequency[habit.frequency][1]}、
                    {habit.status === 'graduated'
                      ? '卒業'
                      : habit.status === 'active'
                        ? '継続中'
                        : '継続終了'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="review-empty">
              習慣をひとつ追加して、最初の一歩を記録しましょう。
            </p>
          )}
        </div>
        <div>
          <h4>この期間に開封したカプセル</h4>
          {openedCapsules.length ? (
            <ul className="review-list">
              {openedCapsules.map((item, index) => (
                <li key={index}>
                  <strong>{item.title}</strong>
                  <span>
                    {item.habitName}、{dateLabel(item.openedDate)} 開封
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="review-empty">
              次の開封が、ここに新しい思い出として残ります。
            </p>
          )}
        </div>
        <div>
          <h4>チケットの増減</h4>
          <table className="review-tickets">
            <tbody>
              {Object.entries(totals.tickets).map(([key, { gain, use }]) => (
                <tr key={key}>
                  <th scope="row">{ticketNames[key as Ticket]}</th>
                  <td>獲得 +{gain}</td>
                  <td>使用 −{use}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function Review({
  range,
  selectRange,
  report,
  error,
}: ReviewState & { range: Range; selectRange: (key: Range) => void }) {
  return (
    <section id="review" className="section">
      <div className="sectionhead">
        <h2>振り返り</h2>
        <div className="segmented" role="group" aria-label="振り返る期間">
          {(
            [
              ['week', '今週'],
              ['month', '今月'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              data-range={key}
              aria-pressed={range === key}
              onClick={() => selectRange(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="review-panel">
        <h3 id="reviewPeriod" aria-live="polite">
          {error
            ? 'レポートを取得できませんでした'
            : report &&
              `${dateLabel(report.startDate)}〜${dateLabel(report.endDate)}`}
        </h3>
        <div id="reviewContent">
          {error
            ? '今週・今月のボタンで再読み込みできます。'
            : report && <ReviewContent report={report} />}
        </div>
      </div>
    </section>
  );
}
