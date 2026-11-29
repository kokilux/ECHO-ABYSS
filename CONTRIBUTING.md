# Contributing

ECHO//ABYSS はクライアントサイドのみで動くゲームです。サーバー・APIキー・DBは使いません。
以下の流れを守れば、`main` は常に公開可能な状態に保たれます。

## セットアップ

```bash
npm ci
npm run dev          # http://localhost:5173
```

Node 22（`.nvmrc`）を想定しています。`npm install` ではなく `npm ci` を使うと
`package-lock.json` と一致した依存関係が入ります。

## 変更の流れ

1. ブランチを切る（`main` へ直接 push しない）。
2. 変更を加える。
3. ローカルで `npm run lint && npm run build && npm test` を通す。
4. PR を作る。CI（`.github/workflows/ci.yml`）が lint / 型 / build / ユニット / E2E を実行します。
5. レビュー後にマージする。`main` への push で GitHub Pages へ自動デプロイされます。

CI は PR で必ず走ります。ローカルで落ちるものを push すると、同じ失敗を待つだけになります。

## テストの書き分け

| 種類 | 場所 | 使う場面 |
| --- | --- | --- |
| ユニット（Vitest） | `tests/*.test.ts` | 保存データ、EXP・コスト計算、ステージ解放、純粋関数 |
| E2E（Playwright） | `tests/*.spec.ts` | 描画、入力、モーダル、モバイルレイアウト、実ブラウザ依存 |

新しい規則を `GameEngine.ts` の中に直接書くと、E2E でしか検証できません。
`src/game/storage.ts` / `campaign.ts` / `records.ts` のように純粋関数として切り出せないか
先に検討してください。切り出せた場合はユニットテストを追加します。

E2E は `window.__ECHO__`（DEV ビルド限定）でエンジンを操作します。本番ビルドには
存在しないため、E2E 専用のフックを本番コードへ足さないでください。

## 保存データを変更するとき

`src/game/storage.ts` の `STORAGE_KEYS` 以外から `localStorage` を直接触らないでください。

- キーを追加・改名するときは `STORAGE_KEYS` に定義を足す。
- 値の意味や形式を変えるときは `STORAGE_SCHEMA_VERSION` を上げ、`initializeStorage()` に
  移行処理を書く。古いプロフィールを持つプレイヤーが起動できなくなる変更は不可。
- 読み出しは `readInt`（範囲つき）または `readString` を使う。生の `Number()` は
  破損値で `NaN` になり、比較がすべて false になります。

## デモ映像

マージ後にそのバージョンのプレイ映像を撮る運用です。手順・シーン一覧・容量の方針は
[`demos/README.md`](demos/README.md) を参照してください。

- 撮影は**開発サーバー必須**（`window.__ECHO__` は DEV ビルドのみ）。
- ゲームの絵に効くファイル（`src/`・`public/`・`index.html`・`vite.config.ts`・`package*.json`）が
  変わっていないマージは自動でスキップされます。撮り直すときだけ `--force`。
- `demos/` は1バージョン約 17MB 増えます。古いものは Release 添付へ移す方針です。

## ゲームバランスを変えるとき

`scripts/probe.mjs` で描画なしの高速計測を行い、`ace` / `good` / `casual` の3段階で
確認します。`playtest` は実ブラウザでの確認用で、1回1分以上かかります。

```bash
node scripts/probe.mjs '[{"mode":"level","stage":30,"meta":"progression","policies":["ace","good","casual"],"seeds":["A","B"],"seconds":120}]'
```

数値を変えた PR には、変更前後の計測値を本文へ書いてください。

## スタイル

- `npm run lint`（ESLint）が必須。`npm run format`（Prettier）は任意ですが、
  新規ファイルは整形済みで入れてください。
- コメントは「何をしているか」ではなく「なぜそうするのか」を書きます。
  既存コードのコメント量に合わせてください。
