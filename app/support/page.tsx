'use client';

import { DialogButton, Heading, LoginPrompt, useApp } from '../app-shell';
import { RequestCard } from '../cards';

export default function SupportPage() {
  const {
    me,
    dashboard,
    setPreview,
    busy,
    downloadBackup,
    backupFile,
    importBackup,
  } = useApp();
  if (me === undefined) return null;
  if (me === null) return <LoginPrompt />;
  const requests = dashboard?.requests ?? [];
  return (
    <div className="aside-sections">
      <section id="supportRequests" className="section">
        <Heading title="応援リクエスト">
          <DialogButton
            id="requestDialog"
            label="応援を頼む"
            className="quiet"
          />
        </Heading>
        <p className="warning">
          リンクはダミーです。プレビューで相手役を体験できます。
        </p>
        <div className="requests" id="requestList">
          {requests.map((request) => (
            <RequestCard
              key={request.token}
              request={request}
              preview={() =>
                !busy.current &&
                setPreview((old) => ({
                  request,
                  sequence: old.sequence + 1,
                }))
              }
            />
          ))}
        </div>
      </section>
      <section id="data" className="section">
        <Heading title="データ" />
        <p className="warning">
          エクスポートファイルには封印中の手紙の本文も含まれます。自分のバックアップ用として大切に扱ってください。
        </p>
        <div className="data-buttons">
          <button className="quiet" id="exportData" onClick={downloadBackup}>
            記録をエクスポート（JSON）
          </button>
          <button
            className="quiet"
            id="importData"
            onClick={() => !busy.current && backupFile.current?.click()}
          >
            記録をインポート
          </button>
        </div>
        <input
          id="backupFile"
          ref={backupFile}
          type="file"
          accept=".json"
          hidden
          onChange={importBackup}
        />
      </section>
    </div>
  );
}
