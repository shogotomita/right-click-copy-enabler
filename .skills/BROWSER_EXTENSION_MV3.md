# BROWSER_EXTENSION_MV3.md — Manifest V3 拡張開発スキル

## Manifest V3 の基本ルール

### manifest.json テンプレート（Chrome/Firefox 両対応）

```json
{
  "manifest_version": 3,
  "name": "Right Click + Copy Enabler",
  "version": "1.0.0",
  "description": "サイトによる右クリック禁止・テキスト選択禁止を解除し、画像抽出を可能にする",
  "permissions": [
    "activeTab",
    "storage",
    "contextMenus",
    "scripting"
  ],
  "host_permissions": [
    "<all_urls>"
  ],
  "background": {
    "service_worker": "background.js"
  },
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icons/icon-16.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png"
    }
  },
  "content_scripts": [],
  "icons": {
    "16": "icons/icon-16.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png"
  },
  "browser_specific_settings": {
    "gecko": {
      "id": "right-click-copy-enabler@example.com",
      "strict_min_version": "109.0"
    }
  }
}
```

### 重要: content_scripts を空にする理由

設定に基づいて動的に注入するため、manifest.json の `content_scripts` には宣言しない。
代わりに `chrome.scripting.executeScript()` を background.js から呼ぶ。
これにより、サイトごとの ON/OFF 制御が可能になる。

## MV3 で変わった点（MV2 からの移行知識）

| MV2 | MV3 | 備考 |
|-----|-----|------|
| `background.scripts` | `background.service_worker` | 永続的でなくなる。状態は storage に保存 |
| `chrome.browserAction` | `chrome.action` | 統合された |
| `chrome.tabs.executeScript` | `chrome.scripting.executeScript` | 新 API に移行 |
| `webRequestBlocking` | `declarativeNetRequest` | 本拡張では不使用 |

## ブラウザ互換レイヤー

各 JS ファイルの先頭に配置:

```js
const api = typeof browser !== 'undefined' ? browser : chrome;
```

ただし、以下の API は挙動が異なる場合がある:
- `chrome.storage.local.get()`: Chrome は callback、Firefox は Promise を返す
  → `chrome.storage.local.get(keys)` は MV3 では両方 Promise 対応済み
- `chrome.scripting.executeScript()`: Firefox は MV3 で対応済み（v109+）

## Content Script のパターン

### 右クリック・コピー解除の実装パターン

```js
// === 右クリック解除 ===
const enableRightClick = () => {
  // 1. インライン oncontextmenu を除去
  document.querySelectorAll('[oncontextmenu]').forEach(el => {
    el.removeAttribute('oncontextmenu');
  });

  // 2. document レベルのハンドラを上書き
  document.oncontextmenu = null;

  // 3. addEventListener で登録されたものを無効化
  //    → capturing phase で stopPropagation を防ぐ
  document.addEventListener('contextmenu', (e) => {
    e.stopPropagation();
  }, true);

  // 4. Event.prototype.preventDefault を一時的にラップ
  //    注意: 影響範囲が広いので contextmenu イベント時のみ適用
};

// === テキスト選択解除 ===
const enableTextCopy = () => {
  // 1. CSS 上書き
  const style = document.createElement('style');
  style.textContent = `
    * {
      -webkit-user-select: auto !important;
      -moz-user-select: auto !important;
      user-select: auto !important;
    }
  `;
  document.head.appendChild(style);

  // 2. コピー関連イベントの除去
  ['copy', 'cut', 'selectstart', 'dragstart'].forEach(event => {
    document.addEventListener(event, (e) => {
      e.stopPropagation();
    }, true);
  });
};
```

### 画像検出の実装パターン

```js
const extractImage = (x, y) => {
  const el = document.elementFromPoint(x, y);
  if (!el) return null;

  // 再帰探索（最大 5 階層）
  let current = el;
  for (let i = 0; i < 5 && current; i++) {
    const result = detectImageFromElement(current);
    if (result) return result;
    current = current.parentElement;
  }
  return null;
};

const detectImageFromElement = (el) => {
  // <img>
  if (el.tagName === 'IMG' && el.src) {
    return { type: 'url', value: el.currentSrc || el.src };
  }

  // <canvas>
  if (el.tagName === 'CANVAS') {
    try {
      return { type: 'dataUrl', value: el.toDataURL('image/png') };
    } catch (e) {
      // tainted canvas（CORS 制限）
      return null;
    }
  }

  // <video> poster
  if (el.tagName === 'VIDEO' && el.poster) {
    return { type: 'url', value: el.poster };
  }

  // CSS background-image
  const bg = getComputedStyle(el).backgroundImage;
  if (bg && bg !== 'none') {
    const match = bg.match(/url\(["']?(.+?)["']?\)/);
    if (match) return { type: 'url', value: match[1] };
  }

  // <picture> > <source>
  if (el.tagName === 'PICTURE') {
    const source = el.querySelector('source[srcset]');
    if (source) return { type: 'url', value: source.srcset.split(',')[0].trim().split(' ')[0] };
  }

  return null;
};
```

## コンテキストメニューの登録（background.js）

```js
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'extract-image',
    title: '画像を抽出',
    contexts: ['all']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'extract-image') {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractImageAtPoint,
      args: [/* クリック座標は info から取得できないため、別の方法が必要 */]
    });
  }
});
```

### コンテキストメニューのクリック座標問題

`chrome.contextMenus.onClicked` ではクリック座標が取得できない。
対策: content.js 側で `contextmenu` イベントをリッスンし、最後の右クリック座標を保持する。
background.js からメッセージで座標を問い合わせる。

```js
// content.js
let lastContextMenuPosition = { x: 0, y: 0 };
document.addEventListener('contextmenu', (e) => {
  lastContextMenuPosition = { x: e.clientX, y: e.clientY };
}, true);

// background → content へのメッセージで座標を取得
```

## セキュリティ上の注意

- `eval()` は絶対に使わない（MV3 の CSP で禁止されている）
- `innerHTML` への外部データ代入を避ける（XSS 防止）
- 画像 URL をユーザーに提示する際、`javascript:` スキームを除外する
- `toDataURL()` は CORS 制限で失敗する場合があるため、try-catch 必須
- ダウンロード時はユーザーに確認してから実行する

## テスト・デバッグ

### Chrome / Brave

1. `chrome://extensions` を開く
2. 「デベロッパーモード」を有効化
3. 「パッケージ化されていない拡張機能を読み込む」でプロジェクトフォルダを選択
4. Service Worker のログは拡張の「Service Worker」リンクから DevTools を開いて確認

### Firefox

1. `about:debugging#/runtime/this-firefox` を開く
2. 「一時的なアドオンを読み込む」で `manifest.json` を選択
3. Firefox を閉じると消えるため、開発中は毎回読み込みが必要
4. 永続インストールには署名なしアドオンを許可する設定が必要:
   `about:config` → `xpinstall.signatures.required` → `false`（Developer Edition / Nightly のみ）
