# streakseal TypeScript 化＋品質ツール導入 仕様

## 前提（必ず守ること）

- このリポジトリは個人プロトタイプで、GitHub Issue のアサインや Blocked-by 確認は不要（オーケストレーター確認済み）。`gh` コマンドは実行しないこと（サンドボックスから GitHub へは到達できない）。
- コミット・push はしないこと。変更はワーキングツリーに残す（コミットはオーケストレーターが行う）。
- ネットワークは使えない。依存パッケージはインストール済み（typescript 6.0.3 / eslint 9.39.5 / eslint-config-next 16.5.1 / eslint-config-prettier 10.2.0 / prettier 3.10.2 / knip 6.53.0 / vitest 5.1.2 / @types/node / @types/react / @types/react-dom）。`npm install` は試みないこと。
- Next.js 16 は学習データと異なる可能性がある。このリポジトリの `AGENTS.md` の指示どおり、Route Handler の型・params の扱いなどは `node_modules/next/dist/docs/` の該当ガイドを読んでから書くこと。
- ベースは最新 main（8950b16）。オーナーがデザインを更新した直後であり、`DESIGN.md` と `app/globals.css` がデザインの正。**見た目・CSS・マークアップ構造は等価変換に徹し、デザイン変更は一切しない**。`DESIGN.md` は編集しない。

## 1. TypeScript 化

- `app/` 配下の全 `.js`（page / cards / dialogs / wallet / review / art / labels / layout / api の全 route）と `lib/` 配下の全 `.js`（store / seed / api-helpers）を `.ts` / `.tsx` に変換する。
- `tsconfig.json` は Next.js 16 標準ベースで `strict: true`。パスエイリアス `@/*` を使う場合は vitest 側にも同じ解決を設定する。
- ドメインモデル（習慣 Habit、カプセル Capsule、チケット／ウォレット Wallet、履歴エントリ、ガチャ結果、エクスポート形式など）の型定義を `lib/types.ts` に集約し、store・seed・API・UI から共有する。
- 型は実態に即して付ける。`any` の濫用禁止（やむを得ない境界では `unknown` から絞る。どうしても必要な箇所は理由コメントを残す）。`tsc --noEmit` が strict で通ること。
- 機能・見た目・API のリクエスト/レスポンス形式・ステータスコード・エラー文言は現行と等価を維持する。

## 2. ESLint / Prettier

- ESLint は flat config（`eslint.config.mjs`）で eslint-config-next（core-web-vitals 相当）＋ eslint-config-prettier を使う。
- Prettier 設定（`.prettierrc` 等）を置き、対象は TS/TSX/JS/JSON とする。`app/globals.css` と `DESIGN.md` は `.prettierignore` に入れる（オーナーがデザイン編集中のファイルで、巨大な整形 diff と競合を避けるため。この理由を `.prettierignore` のコメントか CHANGELOG に残す）。
- コード全体に Prettier を適用し、ESLint エラーは全て解消する。

## 3. knip

- knip を導入し（設定は `knip.json` か package.json 内）、未使用ファイル・エクスポート・依存を検出して解消する。
- Next.js の規約で使われるファイル（route / layout / page 等）が誤検出される場合は設定で調整し、調整理由を設定コメントまたは CHANGELOG に残す。

## 4. vitest（核ロジックの単体テスト）

- vitest を導入し、`test` スクリプトで `vitest run` が動くようにする。テストはロジック中心（UI テスト不要）。配置は `lib/__tests__/` など分かりやすい場所に。
- 最低限カバーする対象：
  1. 周期キー計算（毎日／毎週／毎月）
  2. ストリーク計算（お休み券による救済・前倒しチェックインを含む）
  3. カプセル開封条件（通常／節目／記念日、途切れた場合に開封不可になること）
  4. ガチャの抽選（分布の妥当性と、在庫上限時の「もう一回」への変換）
  5. エクスポート／インポートの検証（正常系と不正データの拒否）
- テスト可能性のための最小限のリファクタ（純粋関数の切り出し、乱数源の差し替え可能化など）は、振る舞いを変えない範囲で可。store の globalThis シングルトンの仕組みは維持する。

## 5. npm scripts と完了条件

package.json に以下を用意し、**全てグリーン**にすること：

- `typecheck`: `tsc --noEmit`
- `lint`: `eslint .`
- `format`: Prettier 書き込み / `format:check`: Prettier チェック
- `knip`: `knip`
- `test`: `vitest run`
- `build`（既存）も成功すること。

## 6. ドキュメント

- README に「開発用コマンド」節を追記（各スクリプトの説明）。
- CHANGELOG に TypeScript 化のエントリを追加（変換範囲、導入ツールとバージョン、テスト概要、Prettier 除外の理由を含む）。

## 完了報告（作業後に表示すること）

- 変換したファイル数、テスト件数と対象、typecheck/lint/format:check/knip/test/build の各結果。
