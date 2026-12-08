import { Icon } from './art';
import { dateLabel, ticketNames, prizeNames } from './labels';

export function Wallet({ wallet, history, prize, spinning, spin }) {
  const limits = wallet?.nearLimit || [];
  return <section className="panel wallet" aria-labelledby="walletTitle">
    <div className="wallet-row"><h2 id="walletTitle"><span data-icon="ticket"><Icon name="ticket" /></span>チケット</h2>
      <div className="balances" id="balances">{wallet && Object.entries(ticketNames).map(([key,name]) => <span className="freq" key={key}>{name} ×{wallet[key === 'spin' ? 'spins' : key]}</span>)}</div>
      <button className="primary" id="spin" disabled={spinning || !wallet?.spins} onClick={spin}>ガチャを回す</button>
    </div>
    <p id="limitNote" hidden={!limits.length}>{limits.length > 0 && limits.map(key => wallet[key] >= wallet.limits[key] ? `${ticketNames[key]}は上限に達しています。` : `${ticketNames[key]}は上限まであと1枚です。`).join('') + '上限の券に当選すると「もう一回」に変わります。'}</p>
    <p id="spinResult" role="status" aria-busy={prize?.rolling || undefined}>{prize && (prize.rolling ? prize.name : <>ガチャ結果：<strong>{prize.name}！</strong></>)}</p>
    <div id="gachaHistory" hidden={!history.length}><h3>ガチャ履歴</h3><ol id="gachaResults">{history.slice(0,5).map(({date,prize}, index) => <li key={index}>{dateLabel(date)} · {prizeNames[prize]}</li>)}</ol></div>
    <ul id="ticketLog" aria-label="最近のチケット履歴">{wallet?.log.slice(0,5).map((entry,index) => <li key={index}>{dateLabel(entry.date)} · {ticketNames[entry.ticket]} {entry.action === 'gain' ? '+1' : '−1'} · {entry.label}</li>)}</ul>
  </section>;
}
