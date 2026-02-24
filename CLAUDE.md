# CLAUDE.md — Right Click + Copy Enabler

## プロジェクト概要

サイトによる右クリック禁止・テキスト選択禁止を解除し、通常取得できない画像の抽出も可能にするブラウザ拡張機能。  
Chrome（Brave 含む）と Firefox の両方に対応する。Manifest V3 で実装し、GitHub で配布する（ストア公開しない）。

## 技術スタック

- **Manifest Version**: V3（MV3）
- **対応ブラウザ**: Chrome / Brave / Firefox
- **言語**: Vanilla JavaScript（フレームワーク不使用）
- **ビルドツール**: 不要（素の JS/HTML/CSS のみ）
- **配布方法**: GitHub リポジトリ（ZIP ダウンロードまたは git clone → サイドロード）

## ディレクトリ構成

```
right-click-copy-enabler/
├── CLAUDE.md              # このファイル
├── manifest.json          # MV3 マニフェスト（Chrome/Firefox 共用）
├── background.js          # Service Worker
├── content.js             # Content Script（右クリック・コピー解除・画像検出）
├── popup.html             # ツールバーポップアップ UI
├── popup.js               # ポップアップのロジック
├── popup.css              # ポップアップのスタイル
├── icons/
│   ├── icon-16.png
│   ├── icon-48.png
│   └── icon-128.png
├── .skills/               # Claude Code 向けスキル定義
│   ├── ARCHITECTURE.md
│   └── BROWSER_EXTENSION_MV3.md
├── LICENSE                # MIT License
└── README.md              # インストール手順・使い方
```

## 機能仕様

### 1. 右クリック有効化

- `oncontextmenu` イベントの `preventDefault()` を無効化する
- `addEventListener('contextmenu', ...)` で登録されたハンドラを除去する
- `oncontextmenu` 属性（HTML インライン）を除去する
- ブラウザ標準のコンテキストメニューを復元する

### 2. 画像抽出

- 右クリックのコンテキストメニューに「画像を抽出」項目を追加する（`chrome.contextMenus` API）
- クリック位置の要素から以下を検出する:
  - `<img>` タグの `src` / `srcset`
  - CSS `background-image` の `url()`
  - `<canvas>` 要素 → `toDataURL()` で変換
  - `<video>` の `poster` 属性
  - `<picture>` / `<source>` 要素
- 検出した画像 URL を新しいタブで開く、またはダウンロードする
- 画像が見つからない場合は親要素を再帰的に探索する

### 3. テキストコピー有効化

- `user-select: none` を `user-select: auto` に上書きする
- `oncopy`, `oncut`, `onselectstart`, `ondragstart` イベントハンドラを除去する
- `-webkit-user-select`, `-moz-user-select` も対応する
- `document.designMode` を使った fallback は不要

### 4. 設定管理

- **粒度**: サイト（ホスト名）ごと × 機能ごとの ON/OFF
- **ストレージ**: `chrome.storage.local` を使用
- **デフォルト**: 全サイトで全機能 OFF（明示的に有効化する方式）
- **設定データ構造**:

```json
{
  "sites": {
    "vsco.co": {
      "rightClick": true,
      "imageExtract": true,
      "textCopy": false
    },
    "example.com": {
      "rightClick": true,
      "imageExtract": false,
      "textCopy": true
    }
  },
  "globalEnabled": true
}
```

### 5. ポップアップ UI

- ツールバーアイコンクリックで開くポップアップ
- 現在のサイトに対する 3 機能の ON/OFF トグル
- グローバル ON/OFF トグル
- 設定済みサイト一覧の表示（オプション）
- シンプルで軽量な UI（CSS フレームワーク不使用）

## MV3 対応の注意点

- `background` は Service Worker として登録する（`"type": "module"` は使わない）
- `chrome.scripting.executeScript` で動的にスクリプトを注入する
- `host_permissions` は `<all_urls>` を使用する（右クリック解除の性質上、全サイト対象が必要）
- Firefox との互換性のため `browser_specific_settings` を manifest.json に含める
- `activeTab` パーミッションも併用して権限を最小化する

## コーディング規約

- Vanilla JS のみ（TypeScript 不使用）
- セミコロンあり
- シングルクォート
- インデント: スペース 2
- 関数は arrow function を優先
- コメントは日本語 OK
- console.log はデバッグ時のみ、リリース前に除去する

## テスト方法

手動テストで以下のサイトを確認する:

| サイト | 確認項目 |
|-------|---------|
| vsco.co | 画像抽出（CSS背景画像） |
| note.com | 右クリック禁止解除 |
| 各種ニュースサイト | テキスト選択禁止解除 |
| pixiv.net | 画像抽出（canvas） |

## 実装の優先順位

1. `manifest.json` + 基本構成
2. 右クリック有効化（content.js）
3. テキストコピー有効化（content.js）
4. ポップアップ UI（設定の保存・読み込み）
5. 画像抽出（コンテキストメニュー + 画像検出ロジック）
6. アイコン作成
7. README.md 完成
