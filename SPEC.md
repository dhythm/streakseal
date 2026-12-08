# つづけるカプセル — プロトタイプ実装仕様

## コンセプト
習慣を決め、未来の自分（や応援してくれる人）へのメッセージを「封印」するWebアプリ。
設定した開封日時点で継続が続いていれば開封でき、途切れていたら開けない。
「作成後は本人にも本文が見えなくなる」ことが体験の核。

## 技術構成（厳守）
- Node.js 標準ライブラリのみ（外部依存ゼロ）。`node server.js` で起動、ポートは `process.env.PORT || 3000`。
- ファイル構成:
  - `server.js` — HTTPサーバー。静的ファイル配信（`public/`）と REST API（`/api/*`）。データアクセスは必ず `lib/store.js` の関数越しに行い、server.js 内に状態を持たない。
  - `lib/store.js` — インメモリデータストア。**データ層はこの1モジュールに分離**し、将来DBへ差し替える前提で、純粋な関数群としてエクスポートする（状態はモジュール内の1オブジェクトに集約）。シード投入・論理時計もここが管理する。
  - `lib/seed.js` — シードデータ生成（起動時点の「今日」からの相対日付で生成し、いつ起動してもデモが成立するようにする）。
  - `public/index.html`, `public/app.js`, `public/style.css` — バニラJSのフロント（ビルドなし）。
- README.md も作成する（概要、起動方法、モック構成とDB差し替えポイント、インセンティブ設計の意図、デモ時計の使い方）。

## 論理時計（デモ用）
- store は `dayOffset`（初期値0）を持ち、「今日」= 実日付 + dayOffset 日として全ロジックを計算する。
- `GET /api/state` → `{ today: "YYYY-MM-DD", dayOffset }`
- `POST /api/demo/advance` body `{days: number}` → dayOffset を加算し、新しい today を返す。
- `POST /api/demo/reset` → シード再投入＋dayOffset=0。

## ドメインモデルとルール
### Habit（習慣）
- `{ id, name, frequency: "daily"|"weekly"|"monthly"|"weekdays", weekdays?, createdDate }`
- weekdays は指定曜日だけが期日。`weekdays` に UTC の曜日（0=日〜6=土）を重複なし・昇順で保存する。1期日を1周期と数え、指定外の日はチェックインできず、継続にも影響しない。
- チェックインは周期キーで管理する: daily・weekdays=`YYYY-MM-DD`、weekly=その週の月曜日の日付 `YYYY-MM-DD`、monthly=`YYYY-MM`。
- `POST /api/habits/:id/checkin` は「現在の周期」にチェックインする（冪等）。
- 継続判定:
  - 作成周期から「現在の周期の1つ前」までの全周期にチェックインがあれば「継続中」。現在の周期は未チェックでも継続中（猶予）。
  - 過去周期に欠けがあれば「途切れた」。最初に欠けた周期（brokePeriod）を特定できること。

### Capsule（封印メッセージ）
- `{ id, habitId, title, body, authorType: "self"|"supporter", authorName, createdDate, openDate, openedDate|null }`
- 開封までの期間の選択肢は習慣の周期と矛盾しないもの:
  - daily・weekdays: 翌日(+1日) / 1週間後(+7日) / 1か月後(+30日) / 3か月後(+90日) / 1年後(+365日)
  - weekly: 翌週(+7日) / 1か月後(+30日) / 3か月後(+90日) / 1年後(+365日)
  - monthly: 翌月(+30日) / 3か月後(+90日) / 1年後(+365日)
  - API は `openAfterDays` を受け取り openDate = createdDate + openAfterDays とする。フロントは周期に応じた選択肢だけを出す。
- 状態（サーバー側で導出し、APIはこの状態で返す）:
  - `sealed`: today < openDate。**body は絶対に返さない**（title, authorName, openDate, 残り日数のみ）。
  - `openable`: today >= openDate かつ、作成周期から openDate を含む周期の1つ前までの全周期にチェックインがある。
  - `locked`: today >= openDate だが上記の継続条件を満たさない。body は返さない。代わりに `missedCount`（欠けた周期数）と `firstMissedDate`（最初に途切れた周期の開始日）を返し、「あと○周期続けていれば開けられた」が分かるようにする。
  - `opened`: `POST /api/capsules/:id/open` で開封済み。body と、その期間のチェックイン履歴（周期キー一覧＋各周期のチェック有無）を返す。open は openable のときだけ成功し、それ以外は 409 を返す。
- 一覧API `GET /api/capsules` と `GET /api/habits` は上記ルールに従い body を出し分けること（封印中・封印確定のカプセルの body がレスポンスJSONに含まれないことが重要）。
- 往復書簡：`POST /api/capsules` に `replyToId` を指定すると、自分の習慣の開封済みカプセルへ、同じ習慣の手紙として返事を封印できる。返信元と返事は一覧から相互にたどれ、開封アーカイブでは同じ書簡を開封順に読み返せる。本文の公開条件は通常の手紙と同じ。

### API一覧
- `GET /api/state`
- `GET /api/habits`（各習慣に status: "active"|"broken", currentStreak（継続周期数）, checkedCurrentPeriod, brokePeriod を付ける）
- `POST /api/habits` `{name, frequency}`
- `POST /api/habits/:id/checkin`
- `GET /api/capsules`（habitId で絞れる任意クエリは不要。全件でよい）
- `POST /api/capsules` `{habitId, title, body, authorType, authorName, openAfterDays}`
- `POST /api/capsules/:id/open`
- `POST /api/demo/advance` `{days}`
- `POST /api/demo/reset`

## シードデータ（lib/seed.js、起動日からの相対で生成）
1. 習慣「ランニング」(daily, 40日前に作成): 昨日まで毎日チェックイン済み（継続中）。
   - カプセルA: 自分から。30日前に作成、開封日=明日（開封直前）。タイトル例「1か月続けた自分へ」。本文は短い手紙。
   - カプセルB: 応援メッセージ（authorName「ミホ」）。5日前に作成、開封日=20日後（封印中）。
2. 習慣「英語の勉強」(weekly, 10週間前に作成): 全週チェックイン済み。
   - カプセルC: 自分から。開封日=5日前で**開封済み**（openedDateあり、本文と履歴が見える状態）。
3. 習慣「早起き」(daily, 30日前に作成): 20日間チェックインした後、10日前に途切れた（継続終了）。
   - カプセルD: 自分から。開封日=3日前 → `locked` 状態になる（「あと○日続けていれば」が表示される）。

## フロントエンド（public/）
- ライトモード基調。以下の Yuta Light トークンを style.css の `:root` にそのまま使う:
  --bg:#F7F6F3; --surface:#FFFFFF; --surface-subtle:#FBFAF8; --border:#E7E4DD;
  --text:#23262B; --text-secondary:#6E6C66; --text-faint:#9B978E;
  --primary:#4658D6; --primary-pressed:#3748B8; --primary-soft:#EEF0FC; --emphasis:#26282E;
  --success:#2E9E6B; --warning:#C77F0A; --danger:#D64545;
  角丸: カード16px / ボタン12px / 入力10px。フォントはシステムフォントスタック。数値は tabular-nums。
- 画面構成（1ページ）:
  1. ヘッダー: アプリ名「つづけるカプセル」とコンセプト1行。
  2. **デモ時計バー**: 「デモ時計：○月○日（+N日）」＋ボタン「+1日」「+1週間」「+1か月」「リセット」。目立つ場所に置く。
  3. 習慣セクション: 習慣カード一覧。各カードに名前、頻度バッジ（毎日/毎週/毎月/指定曜日の並び）、継続状況（継続○日・継続中／○月○日に途切れた）、**チェックインボタン（「今日やった」「今週やった」「今月やった」と周期で文言が変わる。済みなら「✓ 済み」）**。
  4. 新しい習慣フォーム（名前＋頻度セレクト）。
  5. カプセルセクション: カプセルカード一覧。状態で見た目を変える:
     - sealed: 鍵アイコン風の表示、タイトル、誰からか、開封予定日、**「あと○日（○周期）で開封」**。本文は出さない。
     - openable: 「開封できます」＋開封ボタン。
     - opened: 本文＋期間中のチェックイン履歴（周期ごとの ✓/−）。
     - locked: グレーアウト、「未開封のまま封印」。「○月○日の周期に途切れていなければ、○月○日に開けられました」の一文。
  6. 新しいカプセルフォーム: 習慣セレクト、種別（自分へ／応援メッセージ＋名前）、タイトル、本文、開封までの期間セレクト（習慣の周期で選択肢が変わる）。注意書き「作成すると、本文は開封まで誰にも（あなたにも）見られなくなります」。
- 操作のたびに API を叩き直して再描画する素直な実装でよい。

## 検証
- `node server.js` で起動し、主要エンドポイントが 200 を返すこと、封印中カプセルのレスポンスに body が含まれないことを確認する。
- 余計な依存・ビルドツールを入れない。package.json は `{"scripts":{"start":"node server.js"}}` 程度でよい。
- SPEC.md 自体は成果物に含めなくてよい（残してもよい）。
