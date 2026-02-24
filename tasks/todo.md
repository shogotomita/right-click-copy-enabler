# Right Click + Copy Enabler — TODO

## 実装チェックリスト（v1.0.0）

- [x] manifest.json + 基本構成
- [x] 右クリック有効化（content.js）
- [x] テキストコピー有効化（content.js）
- [x] ポップアップ UI（設定の保存・読み込み）
- [x] 画像抽出（コンテキストメニュー + 画像検出ロジック）
- [x] content.js 二重注入ガード追加
- [x] imageExtract トグル設定チェック追加（background.js）
- [x] manifest.json クリーンアップ（空の content_scripts 除去）
- [x] アイコン作成（icon-16/48/128.png）

## v1.1.0 — 17機能ギャップ解消

- [x] inject-main.js 新規作成（MAIN world スクリプト）
  - [x] Event.prototype.preventDefault 上書き（contextmenu/mousedown/copy/cut）
  - [x] Selection.prototype.removeAllRanges no-op 化
  - [x] window.alert ブロック
  - [x] CustomEvent 通信（rcce-enable / rcce-disable）
  - [x] 二重注入ガード
- [x] manifest.json 更新
  - [x] version 1.0.0 → 1.1.0
  - [x] web_accessible_resources 追加（inject-main.js）
  - [x] Firefox strict_min_version 109.0 → 128.0
- [x] background.js 修正
  - [x] allFrames: true（iframe 対応）
  - [x] inject-main.js を MAIN world で注入
  - [x] imageExtract フラグも features に含める
  - [x] moz-extension:// URL スキップ追加
- [x] content.js 大幅リライト
  - [x] 状態管理システム（state, onCleanup, addTrackedListener, addStyleElement, addObserver）
  - [x] 完全な状態復元（disableAll）
  - [x] MAIN world 通信（CustomEvent dispatch）
  - [x] 既存の効かない preventDefault 上書きを削除
  - 右クリック解除:
    - [x] contextmenu stopPropagation（既存改善）
    - [x] mousedown(button===2) stopPropagation（新規）
    - [x] MutationObserver に属性変更監視追加（新規）
  - テキストコピー解除:
    - [x] user-select CSS 注入（既存改善: ::before/::after 対応）
    - [x] copy/cut/selectstart/dragstart stopPropagation（既存改善）
    - [x] keydown 保護 Ctrl/Cmd + C/V/A/P（新規）
    - [x] ペースト取り消し防止（新規）
    - [x] スタイルシートルール書き換え（新規）
    - [x] 新規スタイルシート監視（新規）
    - [x] インライン style 監視（新規）
    - [x] elementsFromPoint チェック（新規）
    - [x] ::selection スタイル強制（新規）
    - [x] コピー保護クラス上書き（新規）
  - 画像抽出:
    - [x] pointer-events オーバーレイ除去（新規）
    - [x] 背景画像→不可視 <img>（新規）
    - [x] タッチイベント対応（新規）

## v1.1.1 — allow-right-click 比較ギャップ解消

- [x] inject-main.js: Object.defineProperty getter/setter トラップ化（全5オーバーライド）
- [x] inject-main.js: MouseEvent.prototype.returnValue 追加
- [x] inject-main.js: ClipboardEvent.prototype.preventDefault 分離
- [x] content.js: paste stopPropagation 追加
- [x] content.js: mousedown 全ボタン対応
- [x] content.js: WeakMap キャッシュ（スタイルシート処理）
- [x] content.js: TEXT_NODE 検出（スタイルシート監視）
- [x] content.js: click revert メカニズム（AbortController）
- [x] content.js: #single-article-right セレクタ対応
- [x] content.js: @layer で ::selection スタイル
- [x] background.js: injectImmediately: true
- [x] content.js: revertOverlays で注入画像クリーンアップ
- [x] content.js: user-select truthy チェック（!== 'none' → truthy）
- [x] content.js: e.code 使用（キーボードレイアウト非依存）
- [x] inject-main.js: returnValue getter を features.rightClick で条件分岐（バグ修正）
- [x] inject-main.js: try/catch で各 Object.defineProperty をラップ（カスケード障害防止）

## 未完了

- [ ] 手動テスト（Chrome サイドロード）
- [ ] README.md 完成

## レビュー

_テスト後に記載_
