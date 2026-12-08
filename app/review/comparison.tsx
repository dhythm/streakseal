import { useEffect, useState } from 'react';
import type { Comparison } from '../../lib/types';
import { api, useApp } from '../app-shell';
import { dateLabel } from '../labels';

const metrics = [
  ['checkedPeriods', '続けた周期数', '周期'],
  ['achievementRate', '達成率', '%'],
  ['openedCapsules', '開封したカプセル数', '個'],
  ['bestStreak', '自己ベスト', '周期'],
] as const;

function ComparisonMetrics({ unit }: { unit: Comparison['unit'] }) {
  const { dashboard } = useApp();
  const [result, setResult] = useState<Comparison | null>();
  useEffect(() => {
    let active = true;
    api<Comparison>(`report/compare?unit=${unit}`).then(
      (data) => {
        if (active) setResult(data);
      },
      () => {
        if (active) setResult(null);
      },
    );
    return () => {
      active = false;
    };
  }, [unit, dashboard]);

  if (!result)
    return (
      <p>
        {result === null
          ? '比較を取得できませんでした。'
          : '比較を読み込み中です。'}
      </p>
    );
  const { current, previous } = result;
  const prior = unit === 'month' ? '先月' : '先週';
  return (
    <>
      <p>
        {unit === 'month' ? '今月' : '今週'}：{dateLabel(current.startDate)}〜
        {dateLabel(current.endDate)}
      </p>
      {!previous && (
        <p className="review-empty">{prior}の記録はまだありません。</p>
      )}
      <dl className="review-metrics">
        {metrics.map(([key, label, suffix]) => {
          const scale = key === 'achievementRate' ? 100 : 1;
          const value = current[key];
          const before = previous?.[key];
          const delta =
            value != null && before != null
              ? Math.round((value - before) * scale)
              : null;
          return (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                {value === null ? (
                  '対象周期なし'
                ) : (
                  <>
                    <strong>{Math.round(value * scale)}</strong>
                    {suffix}
                  </>
                )}
              </dd>
              <dd className="comparison-change">
                {!previous
                  ? '前期データなし'
                  : delta === null
                    ? '比較対象なし'
                    : `${prior}より ${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta)}${key === 'achievementRate' ? 'ポイント' : suffix}`}
              </dd>
            </div>
          );
        })}
      </dl>
    </>
  );
}

export function ComparisonSection() {
  const [unit, setUnit] = useState<Comparison['unit']>('month');
  return (
    <section className="section" aria-labelledby="comparison-title">
      <div className="sectionhead">
        <h2 id="comparison-title">過去の自分との比較</h2>
        <div className="segmented" role="group" aria-label="比較する期間">
          {(['month', 'week'] as const).map((key) => (
            <button
              key={key}
              aria-pressed={key === unit}
              onClick={() => setUnit(key)}
            >
              {key === 'month' ? '今月と先月' : '今週と先週'}
            </button>
          ))}
        </div>
      </div>
      <div className="review-panel" aria-live="polite">
        <ComparisonMetrics key={unit} unit={unit} />
      </div>
    </section>
  );
}
