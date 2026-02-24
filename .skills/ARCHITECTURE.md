# ARCHITECTURE.md — 拡張機能の全体アーキテクチャ

## コンポーネント間の関係

```
┌─────────────┐     chrome.storage      ┌─────────────┐
│  popup.js   │ ◄──────────────────────► │ background.js│
│ (設定 UI)    │                          │ (Service     │
│             │     chrome.runtime       │  Worker)     │
│             │ ────── message ────────► │             │
└─────────────┘                          └──────┬──────┘
                                                │
                                   chrome.scripting
                                   .executeScript
                                                │
                                         ┌──────▼──────┐
                                         │ content.js   │
                                         │ (ページ注入)   │
                                         └─────────────┘
```

## 各コンポーネントの責務

### background.js（Service Worker）

- コンテキストメニュー「画像を抽出」の登録と管理
- タブ切り替え・ページ遷移時に設定を読み込み、content.js を注入するかどうかを判定
- content.js からのメッセージ（画像 URL など）を受け取り、ダウンロードまたは新規タブで開く
- ポップアップからの設定変更メッセージを受け取り、アクティブタブに反映

### content.js（Content Script）

- 右クリック有効化: イベントリスナーの除去・上書き
- テキストコピー有効化: CSS の上書き・イベントリスナーの除去
- 画像抽出: クリック位置の要素から画像 URL を検出し、background.js に送信
- ページの `<head>` に `<style>` を注入して CSS を上書き
- `MutationObserver` で動的に追加される要素にも対応

### popup.js / popup.html / popup.css

- 現在のタブのホスト名を取得
- そのサイトの 3 機能の ON/OFF 状態を `chrome.storage.local` から読み込み表示
- トグル操作で設定を保存し、background.js にメッセージを送って即時反映

## メッセージングプロトコル

### popup → background

```js
// 設定変更を通知
{ action: 'updateSettings', host: 'vsco.co', settings: { rightClick: true, imageExtract: true, textCopy: false } }

// 現在のタブに設定を即時適用
{ action: 'applyToActiveTab' }
```

### background → content

```js
// 機能の有効化/無効化
{ action: 'enable', features: { rightClick: true, imageExtract: true, textCopy: false } }
{ action: 'disable' }
```

### content → background

```js
// 画像抽出結果
{ action: 'extractedImage', url: 'https://...' }
{ action: 'extractedImage', dataUrl: 'data:image/png;base64,...' }
```

## ストレージ設計

`chrome.storage.local` を使用。構造:

```json
{
  "sites": {
    "vsco.co": { "rightClick": true, "imageExtract": true, "textCopy": false },
    "example.com": { "rightClick": true, "imageExtract": false, "textCopy": true }
  },
  "globalEnabled": true
}
```

- サイトが `sites` に存在しない場合 → 全機能 OFF として扱う
- `globalEnabled` が `false` の場合 → 全サイトで無効化

## 画像検出の探索アルゴリズム

1. クリック位置の要素を `document.elementFromPoint(x, y)` で取得
2. 以下の順序で画像を探す:
   - `<img>` → `src`, `srcset` の最大解像度
   - `<picture>` → 子 `<source>` の `srcset`
   - `<video>` → `poster` 属性
   - `<canvas>` → `toDataURL('image/png')`
   - 任意の要素 → `getComputedStyle().backgroundImage` の `url()`
3. 見つからない場合は `parentElement` に遡って再探索（最大 5 階層）
4. 見つかった URL を background.js に送信

## Firefox 互換性の注意点

- `chrome.*` API は Firefox でもほぼ互換だが、`browser.*` が推奨される
- 互換レイヤー: `const api = typeof browser !== 'undefined' ? browser : chrome;` を各ファイルの先頭で定義
- `manifest.json` に `browser_specific_settings.gecko.id` を含める
- Firefox では Service Worker の代わりに background script として動くため、`manifest.json` で `"background": { "scripts": ["background.js"] }` と `"background": { "service_worker": "background.js" }` の両対応が必要（MV3 では Firefox も Service Worker をサポートしつつあるが、fallback を用意する）
