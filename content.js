// Right Click + Copy Enabler — Content Script (ISOLATED world)

// 二重注入ガード
if (window.__rcceInitialized) {
  // 既に初期化済みの場合はスキップ
} else {
window.__rcceInitialized = true;

const api = typeof browser !== 'undefined' ? browser : chrome;

// ============================================================
// 状態管理
// ============================================================
const state = {
  features: { rightClick: false, textCopy: false, imageExtract: false },
  cleanupFunctions: [],
  trackedListeners: [],
  observers: [],
  styleElements: [],
  modifiedInlineStyles: new Map(), // element → original style value
  injectedImages: []
};

const onCleanup = (fn) => {
  state.cleanupFunctions.push(fn);
};

const addTrackedListener = (target, event, handler, options) => {
  target.addEventListener(event, handler, options);
  const entry = { target, event, handler, options };
  state.trackedListeners.push(entry);
  onCleanup(() => target.removeEventListener(event, handler, options));
};

const addStyleElement = (id, css) => {
  const el = document.createElement('style');
  el.id = id;
  el.textContent = css;
  (document.head || document.documentElement).appendChild(el);
  state.styleElements.push(el);
  onCleanup(() => el.remove());
  return el;
};

const addObserver = (observer) => {
  state.observers.push(observer);
  onCleanup(() => observer.disconnect());
};

// ============================================================
// MAIN world 通信
// ============================================================
const notifyMainWorld = (eventName, detail) => {
  document.documentElement.dispatchEvent(
    new CustomEvent(eventName, { detail })
  );
};

// ============================================================
// 右クリック解除
// ============================================================
const enableRightClick = () => {
  // 1. インライン oncontextmenu を除去
  document.querySelectorAll('[oncontextmenu]').forEach((el) => {
    el.removeAttribute('oncontextmenu');
  });
  document.oncontextmenu = null;

  // 2. contextmenu キャプチャで stopPropagation（既存ハンドラ無効化）
  addTrackedListener(document, 'contextmenu', (e) => {
    e.stopPropagation();
  }, true);

  // 3. mousedown キャプチャで stopPropagation（全ボタン）
  //    一部サイトは全 mousedown でコンテキストメニュー妨害ロジックを実行するため
  addTrackedListener(document, 'mousedown', (e) => {
    e.stopPropagation();
  }, true);

  // 4. MutationObserver で動的に追加される oncontextmenu 属性を除去
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      // 新規ノード
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.hasAttribute('oncontextmenu')) {
            node.removeAttribute('oncontextmenu');
          }
          node.querySelectorAll?.('[oncontextmenu]').forEach((el) => {
            el.removeAttribute('oncontextmenu');
          });
        }
      }
      // 属性変更（oncontextmenu が再設定された場合）
      if (mutation.type === 'attributes' && mutation.attributeName === 'oncontextmenu') {
        mutation.target.removeAttribute('oncontextmenu');
      }
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['oncontextmenu']
  });
  addObserver(observer);
};

// ============================================================
// テキストコピー解除
// ============================================================
const enableTextCopy = () => {
  // 1. グローバル user-select CSS 注入
  addStyleElement('rcce-text-copy-style', `
    *, *::before, *::after {
      -webkit-user-select: auto !important;
      -moz-user-select: auto !important;
      user-select: auto !important;
    }
  `);

  // 2. ::selection スタイル強制（background: transparent 対策）
  //    @layer でもカバーしてサイトの CSS レイヤー優先度に対応
  addStyleElement('rcce-selection-style', `
    ::selection {
      color: #000 !important;
      background: #accef7 !important;
    }
    ::-moz-selection {
      color: #000 !important;
      background: #accef7 !important;
    }
    @layer rcce {
      ::selection {
        color: #000 !important;
        background: #accef7 !important;
      }
      ::-moz-selection {
        color: #000 !important;
        background: #accef7 !important;
      }
    }
  `);

  // 3. コピー保護クラス上書き（WP プラグイン対策）
  addStyleElement('rcce-copy-protection-style', `
    .copy-protection-on,
    .copy-protection-on #single-article-right,
    .wp-content-copy-protection,
    .protected-content,
    [data-copy-protected],
    .no-copy {
      -webkit-user-select: auto !important;
      -moz-user-select: auto !important;
      user-select: auto !important;
      pointer-events: initial !important;
    }
  `);

  // 4. copy/cut/selectstart/dragstart キャプチャで stopPropagation
  ['copy', 'cut', 'selectstart', 'dragstart'].forEach((event) => {
    addTrackedListener(document, event, (e) => {
      e.stopPropagation();
    }, true);
  });

  // 5. keydown 保護（Ctrl/Cmd + C/V/A/P）
  //    e.code を使用（物理キー位置ベース、非ラテン語キーボードでも確実に動作）
  addTrackedListener(document, 'keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['KeyC', 'KeyV', 'KeyA', 'KeyP'].includes(e.code)) {
      e.stopPropagation();
    }
  }, true);

  // 6. ペースト保護 + 取り消し防止
  //    paste 自体を stopPropagation し、ターゲット要素の input を1フレーム間ブロック
  const skipInput = (e) => e.stopPropagation();
  addTrackedListener(document, 'paste', (e) => {
    e.stopPropagation();
    e.target.addEventListener('input', skipInput, true);
    requestAnimationFrame(() => {
      e.target.removeEventListener('input', skipInput, true);
    });
  }, true);

  // 7. スタイルシートルール書き換え（user-select: none → initial）
  const sheetCache = new WeakMap();

  const cleanRules = (ruleContainer) => {
    try {
      const rules = ruleContainer.cssRules || ruleContainer.rules;
      if (!rules) return;
      for (let i = 0; i < rules.length; i++) {
        const rule = rules[i];
        if (rule.style) {
          if (rule.style['user-select']) {
            rule.style['user-select'] = 'initial';
          }
        }
        // @media 等のネストされたルール
        if (rule.cssRules) {
          cleanRules(rule);
        }
      }
    } catch {
      // クロスオリジン CSS はアクセス不可（無視）
    }
  };

  const rewriteAllStyleSheets = () => {
    for (const sheet of document.styleSheets) {
      if (sheetCache.has(sheet)) continue;
      const node = sheet.ownerNode;
      if (node && (node.tagName === 'STYLE' || node.tagName === 'LINK')) {
        sheetCache.set(sheet, true);
        cleanRules(sheet);
      }
    }
  };

  // 既存のスタイルシートを書き換え
  rewriteAllStyleSheets();

  // 8. 新規スタイルシート監視（動的追加の <style>/<link> + テキストノード変更）
  const sheetObserver = new MutationObserver((mutations) => {
    let needsRecheck = false;
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        // TEXT_NODE が <style> 内に追加された場合（CSS の動的書き換え）
        if (node.nodeType === Node.TEXT_NODE) {
          if (mutation.target.tagName === 'STYLE') {
            needsRecheck = true;
          }
          continue;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.tagName === 'STYLE') {
          needsRecheck = true;
        } else if (node.tagName === 'LINK' && node.rel === 'stylesheet') {
          node.addEventListener('load', () => rewriteAllStyleSheets());
        }
        // 子孫の <style>/<link> もチェック
        node.querySelectorAll?.('style, link[rel="stylesheet"]').forEach((child) => {
          if (child.tagName === 'STYLE') {
            needsRecheck = true;
          } else {
            child.addEventListener('load', () => rewriteAllStyleSheets());
          }
        });
      }
    }
    if (needsRecheck) {
      // <style> の場合は sheet がまだ更新されていない可能性があるため次ティックで処理
      setTimeout(() => rewriteAllStyleSheets(), 0);
    }
  });
  sheetObserver.observe(document.documentElement, { childList: true, subtree: true });
  addObserver(sheetObserver);

  // 9. インライン style 監視（style 属性の user-select 変更を検知し上書き）
  //    'none' だけでなく 'contain' 等の制限的な値もキャッチするため truthy チェック
  const inlineStyleObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type !== 'attributes' || mutation.attributeName !== 'style') continue;
      const el = mutation.target;
      if (el.style['user-select']) {
        if (!state.modifiedInlineStyles.has(el)) {
          state.modifiedInlineStyles.set(el, mutation.oldValue);
        }
        el.style['user-select'] = 'initial';
      }
    }
  });
  inlineStyleObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style'],
    attributeOldValue: true,
    subtree: true
  });
  addObserver(inlineStyleObserver);

  // 既存のインラインスタイルもチェック（truthy チェック: any non-empty user-select）
  document.querySelectorAll('[style]').forEach((el) => {
    if (el.style['user-select']) {
      state.modifiedInlineStyles.set(el, el.getAttribute('style'));
      el.style['user-select'] = 'initial';
    }
  });

  // 10. elementsFromPoint チェック（mousedown 時にカーソル下の全要素をチェック）
  addTrackedListener(document, 'mousedown', (e) => {
    const elements = document.elementsFromPoint(e.clientX, e.clientY);
    for (const el of elements) {
      const cs = getComputedStyle(el);
      if (cs.userSelect === 'none') {
        if (!state.modifiedInlineStyles.has(el)) {
          state.modifiedInlineStyles.set(el, el.getAttribute('style'));
        }
        el.style['user-select'] = 'initial';
      }
    }
  }, true);
};

// ============================================================
// 画像抽出支援
// ============================================================
const enableImageExtract = () => {
  // overlay 変更の追跡と click 時のリバート
  const overlayChanges = new Map(); // element → original pointer-events value
  const abortControllers = new Set();

  const revertOverlays = () => {
    for (const [el, val] of overlayChanges) {
      el.style['pointer-events'] = val;
    }
    overlayChanges.clear();
    for (const controller of abortControllers) {
      controller.abort();
    }
    abortControllers.clear();
    // 注入した背景画像用 <img> も除去
    for (const img of state.injectedImages) {
      img.remove();
    }
    state.injectedImages.length = 0;
  };

  onCleanup(() => revertOverlays());

  // 1. pointer-events オーバーレイ除去 + img/canvas/video の pointer-events 強制有効化
  const unblockAtPoint = (target, x, y) => {
    // 先にリバートして前回の変更をクリーン
    revertOverlays();

    const elements = document.elementsFromPoint(x, y);

    // target 付近の img/canvas/video の pointer-events を強制有効化
    const parent = target.parentElement || target;
    for (const mv of parent.querySelectorAll('img, canvas, video')) {
      overlayChanges.set(mv, mv.style['pointer-events']);
      mv.style.setProperty('pointer-events', 'all', 'important');
    }

    // img/canvas/video を最優先で露出
    const imgs = elements.filter((e) => (e.src && e.tagName !== 'VIDEO') || e.tagName === 'CANVAS');
    const vids = elements.filter((e) => e.src && e.tagName === 'VIDEO');
    const inputs = elements.filter((e) => e.type && e.type.startsWith('text'));

    const nullify = (el) => {
      overlayChanges.set(el, el.style['pointer-events']);
      el.style['pointer-events'] = 'none';
    };

    const focusTarget = (targets, fallbacks) => {
      for (const el of elements) {
        if (targets.includes(el) || fallbacks.includes(el)) {
          el.focus?.();
          break;
        } else {
          nullify(el);
        }
      }
    };

    if (vids.length) {
      focusTarget(vids, inputs);
    } else if (imgs.length) {
      focusTarget(imgs, inputs);
    } else if (inputs.length) {
      focusTarget(inputs, []);
    } else {
      // 背景画像チェック
      for (const el of elements) {
        if (['INPUT', 'TEXTAREA'].includes(el.tagName)) continue;
        const bg = getComputedStyle(el).backgroundImage;
        if (bg && bg !== 'none') {
          const match = bg.match(/url\(["']?(.+?)["']?\)/);
          if (match && !match[1].startsWith('javascript:')) {
            // 不可視 <img> を配置してブラウザの「画像を保存」を有効にする
            const img = document.createElement('img');
            img.width = 10;
            img.height = 10;
            img.style.cssText = `position:fixed;left:${x - 5}px;top:${y - 5}px;opacity:0;z-index:2147483647;`;
            img.src = match[1];
            document.body.appendChild(img);
            state.injectedImages.push(img);
            break;
          }
        }
      }
    }

    // 次の click で全変更をリバート
    const controller = new AbortController();
    abortControllers.add(controller);
    document.addEventListener('click', () => revertOverlays(), {
      once: true,
      signal: controller.signal
    });
  };

  // mousedown(右クリック) で overlay 除去
  addTrackedListener(document, 'mousedown', (e) => {
    if (e.button !== 2) return;
    e.stopPropagation();
    unblockAtPoint(e.target, e.clientX, e.clientY);
  }, true);

  // 2. タッチイベント対応
  addTrackedListener(document, 'touchstart', (e) => {
    if (e.touches.length > 0) {
      e.stopPropagation();
      unblockAtPoint(e.target, e.touches[0].clientX, e.touches[0].clientY);
    }
  }, true);

};

// ============================================================
// 全機能無効化（完全な状態復元）
// ============================================================
const disableAll = () => {
  // 全 cleanup 関数を実行（リスナー除去、Observer 切断、スタイル要素除去）
  for (const fn of state.cleanupFunctions) {
    try { fn(); } catch { /* ignore */ }
  }
  state.cleanupFunctions.length = 0;
  state.trackedListeners.length = 0;
  state.observers.length = 0;
  state.styleElements.length = 0;

  // インラインスタイルを復元
  for (const [el, origStyle] of state.modifiedInlineStyles) {
    if (origStyle === null) {
      el.removeAttribute('style');
    } else {
      el.setAttribute('style', origStyle);
    }
  }
  state.modifiedInlineStyles.clear();

  // 注入画像を除去
  for (const img of state.injectedImages) {
    img.remove();
  }
  state.injectedImages.length = 0;

  // MAIN world にも復元指示
  notifyMainWorld('rcce-disable');

  state.features = { rightClick: false, textCopy: false, imageExtract: false };
};

// ============================================================
// メッセージリスナー
// ============================================================
api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'enable') {
    const features = message.features || {};

    // 既に有効な場合は一度クリーンアップ
    if (state.features.rightClick || state.features.textCopy || state.features.imageExtract) {
      disableAll();
    }

    state.features = { ...features };

    // imageExtract はコンテキストメニュー経由のため、右クリック解除が必須
    if (features.rightClick || features.imageExtract) enableRightClick();
    if (features.textCopy) enableTextCopy();
    if (features.imageExtract) enableImageExtract();

    // MAIN world に有効化を通知
    notifyMainWorld('rcce-enable', {
      rightClick: features.rightClick || features.imageExtract || false,
      textCopy: features.textCopy || false
    });

    sendResponse({ success: true });
  } else if (message.action === 'disable') {
    disableAll();
    sendResponse({ success: true });
  }
  return true;
});

} // end of __rcceInitialized guard
