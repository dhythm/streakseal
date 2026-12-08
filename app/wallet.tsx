import type { DashboardData, Ticket } from '../lib/types';
import type { PrizeDisplay } from './ui-types';
import { Icon } from './art';
import { dateLabel, ticketNames, prizeNames } from './labels';

const ticketHelp = {
  freeze: '過去の欠けを1周期補う',
  advance: '次の周期を先にチェック',
  hint: '封印中の手紙の文字数を見る',
  spin: 'チェックインで1回ふえる',
};

export function Wallet({
  wallet,
  history,
  prize,
  spinning,
  spin,
}: {
  wallet?: DashboardData['wallet'];
  history: DashboardData['history'];
  prize: PrizeDisplay | null;
  spinning: boolean;
  spin: () => void;
}) {
  const limits = wallet?.nearLimit || [];
  return (
    <section className="wallet" id="tickets" aria-labelledby="walletTitle">
      <div className="wallet-head">
        <h2 id="walletTitle">チケット</h2>
        <p>チェックインするたびに、ガチャを1回まわせます。</p>
      </div>
      <ul className="stubs" id="balances">
        {wallet &&
          (Object.keys(ticketNames) as Ticket[]).map((key) => {
            const name = ticketNames[key];
            const count = wallet[key === 'spin' ? 'spins' : key];
            return (
              <li
                key={key}
                className={`stub stub-${key}${count ? '' : ' is-empty'}`}
              >
                <span className="stub-name">{name}</span>
                <span className="stub-count">
                  <strong>{count}</strong>
                  {key !== 'spin' && wallet.limits[key] && (
                    <small>／{wallet.limits[key]}</small>
                  )}
                </span>
                <span className="stub-help">{ticketHelp[key]}</span>
              </li>
            );
          })}
      </ul>
      <div className="gacha">
        <button
          className="ink"
          id="spin"
          disabled={spinning || !wallet?.spins}
          onClick={spin}
        >
          <Icon name="ticket" />
          ガチャを回す
        </button>
        <p
          id="spinResult"
          role="status"
          aria-busy={prize?.rolling || undefined}
          className={prize?.rolling ? 'is-rolling' : undefined}
        >
          {prize &&
            (prize.rolling ? (
              prize.name
            ) : (
              <>
                ガチャ結果：
                <strong key={prize.name + history.length}>
                  {prize.name}！
                </strong>
              </>
            ))}
        </p>
      </div>
      <p id="limitNote" hidden={!limits.length}>
        {wallet &&
          limits.length > 0 &&
          limits
            .map((key) =>
              wallet[key] >= wallet.limits[key]
                ? `${ticketNames[key]}は上限に達しています。`
                : `${ticketNames[key]}は上限まであと1枚です。`,
            )
            .join('') + '上限の券に当選すると「もう一回」に変わります。'}
      </p>
      <div className="wallet-logs">
        <div id="gachaHistory" hidden={!history.length}>
          <h3>ガチャ履歴</h3>
          <ol id="gachaResults">
            {history.slice(0, 5).map(({ date, prize }, index) => (
              <li key={index}>
                <time>{dateLabel(date)}</time>
                {prizeNames[prize]}
              </li>
            ))}
          </ol>
        </div>
        {wallet && wallet.log.length > 0 && (
          <div>
            <h3>最近のチケット履歴</h3>
            <ul id="ticketLog">
              {wallet.log.slice(0, 5).map((entry, index) => (
                <li key={index}>
                  <time>{dateLabel(entry.date)}</time>
                  <span className={entry.action === 'gain' ? 'gain' : 'use'}>
                    {ticketNames[entry.ticket]}{' '}
                    {entry.action === 'gain' ? '+1' : '−1'}
                  </span>
                  <span className="log-label">{entry.label}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
