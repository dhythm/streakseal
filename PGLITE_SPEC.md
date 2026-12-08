# streakseal PGlite 導入フェーズ 仕様

TypeScript 化（完了済み）の続編。モックのインメモリ store を、PGlite＋Drizzle ORM の実 DB バックエンドに差し替える。

## 前提（必ず守ること）

- GitHub Issue のアサイン等は不要（オーケストレーター確認済み）。`gh` は実行しない。コミット・push はしない（ワーキングツリーに残す）。
- ネットワークは使えない。依存はインストール済み：`@electric-sql/pglite` 0.6.2 / `drizzle-orm` 0.45.4（`npm install` は試みない）。
- Next.js 16 の規約は `node_modules/next/dist/docs/` を確認すること。PGlite はサーバー側専用（Route Handlers からのみ使う）。必要なら `next.config.mjs` に `serverExternalPackages` 等を検討し、理由を CHANGELOG に残す。
- `DESIGN.md` と `app/globals.css` は変更しない。画面・API の形式は原則現行どおり。

## やること

### 1. スキーマ定義（Drizzle）
現行ドメインモデル（`lib/types.ts` と現行 store の形が正）に合わせて、最低限次のテーブルを定義する：
- `habits`（id、名前、頻度、作成日、アーカイブ状態、並び順、凍結した周期など習慣に属する状態）
- `checkins`（習慣 id、周期キー、viaFreeze / viaAdvance の区別）
- `capsules`（id、習慣 id、種別 letter/milestone/anniversary 等、タイトル、本文、作成日、開封予定日、開封日、状態、節目対象、応援者情報など）
- `wallet` 相当（チケット残数・スピン数）と `wallet_log`（増減履歴）
- `gacha_history`（抽選履歴）
- `support_requests`（応援リクエストと回答状態）
- `app_state`（デモ時計の dayOffset などアプリ全体の状態を key-value で）

JSON で持つ方が自然な部分（カプセルの履歴スナップショット等）は jsonb 列でよい。テーブル作成は起動時に冪等に実行する（`CREATE TABLE IF NOT EXISTS` 相当の DDL を Drizzle の sql で流す方式でよい。drizzle-kit のマイグレーション生成はネットワーク不要だが必須ではない）。

### 2. store 層の DB 化
- Route Handlers が使う store のインターフェース（現行 `lib/store.ts` の公開関数群）は原則そのまま維持し、実装を PGlite＋Drizzle に差し替える。画面側・API のレスポンス形式・ステータスコード・エラー文言は現行と等価。
- PGlite のインスタンスは globalThis シングルトンで共有し、データディレクトリはプロジェクト内の `.pglite/`（`.gitignore` に追加）。環境変数で上書き可能にしておく（例：`STREAKSEAL_DATA_DIR`、テスト用にメモリ内も選べる）。
- 非同期化の影響：現行 store が同期関数の場合、DB 化で async になる。Route Handlers 側の呼び出しはそれに合わせて直す（内部変更であり API 形式は変えない）。
- **核体験の維持**：未開封カプセルの `body` は API レスポンスに含めない（現行のシリアライズ規則を DB 実装でも厳密に再現する）。エクスポートにだけ body が含まれる現行仕様も維持。

### 3. シード
- DB が空（テーブル作成直後）のときは、現行 `lib/seed.ts` のシードデータが自動で入る。デモ時計（dayOffset）も DB に保持し、再起動でリセットされない。
- demo/reset エンドポイントは従来どおりシード状態に戻す（DB を空にして再シードする実装でよい）。

### 4. テスト（vitest）
- 既存テスト（25件）が通る状態を維持する。store の公開インターフェースが async になる場合はテスト側も合わせる。
- DB store を直接叩くテストを追加する：テスト用の一時ディレクトリ（またはメモリ内）PGlite に対して、習慣・カプセル等の作成・取得・更新・削除が実 DB で動くこと、再起動（インスタンス再生成）を挟んでもデータが残ることを確認する。

### 5. 完了条件
- `typecheck` / `lint` / `format:check` / `knip` / `test` が全てグリーン。
- `npm run build` については注意：この VM では `next/font/google` のフォント取得がプロキシ都合で失敗する既知の環境問題がある（TS 化前から同一）。ビルドを試み、フォント取得以外の理由で失敗する場合は必ず直すこと。フォント取得だけが理由なら、その旨を完了報告に明記する。
- README 更新：DB の立ち上げ方（自動で `.pglite/` に作られること）、リセット／reseed 手順、エージェント向けの確認手順（サーバー起動→API で CRUD を確認する流れ）、スキーマと差し替えの考え方。
- CHANGELOG に PGlite フェーズのエントリを追加。

## 完了報告（作業後に表示すること）
- スキーマのテーブル一覧、store 差し替えの範囲、テスト件数（既存＋DB テスト）、各スクリプトの結果、build の結果（フォント環境問題に触れた場合はその旨）。
