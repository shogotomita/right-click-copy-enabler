// Right Click + Copy Enabler — MAIN World Script
// ページの JS コンテキストで動作し、Object.defineProperty でプロトタイプを上書きする
// サイトによる再上書きを setter トラップで防止する

(() => {
  // 二重注入ガード
  if (window.__rcceMainInjected) return;
  window.__rcceMainInjected = true;

  let enabled = false;
  let features = { rightClick: false, textCopy: false };

  // オリジナルを保存
  const ogs = {
    mousePreventDefault: MouseEvent.prototype.preventDefault,
    clipboardPreventDefault: ClipboardEvent.prototype.preventDefault,
    removeAllRanges: Selection.prototype.removeAllRanges,
    alert: window.alert
  };

  const applyOverrides = () => {
    try {
      // --- MouseEvent.prototype.preventDefault ---
      Object.defineProperty(MouseEvent.prototype, 'preventDefault', {
        get() {
          if (features.rightClick) {
            return () => {};
          }
          return ogs.mousePreventDefault;
        },
        set(c) {
          ogs.mousePreventDefault ||= c;
        },
        configurable: true
      });
    } catch {}

    try {
      // --- MouseEvent.prototype.returnValue ---
      Object.defineProperty(MouseEvent.prototype, 'returnValue', {
        get() {
          // rightClick 無効時かつ値が設定されている場合は設定値を返す
          if (!features.rightClick && '__rcceReturnValue' in this) {
            return this.__rcceReturnValue;
          }
          // rightClick 有効時は常に true（= preventDefault されていない状態）
          return true;
        },
        set(c) {
          this.__rcceReturnValue = c;
        },
        configurable: true
      });
    } catch {}

    try {
      // --- ClipboardEvent.prototype.preventDefault ---
      Object.defineProperty(ClipboardEvent.prototype, 'preventDefault', {
        get() {
          if (features.textCopy) {
            return () => {};
          }
          return ogs.clipboardPreventDefault;
        },
        set(c) {
          ogs.clipboardPreventDefault ||= c;
        },
        configurable: true
      });
    } catch {}

    try {
      // --- Selection.prototype.removeAllRanges ---
      if (features.textCopy) {
        Object.defineProperty(Selection.prototype, 'removeAllRanges', {
          get() {
            return () => {};
          },
          set(c) {
            ogs.removeAllRanges ||= c;
          },
          configurable: true
        });
      }
    } catch {}

    try {
      // --- window.alert ---
      if (features.rightClick) {
        Object.defineProperty(window, 'alert', {
          get() {
            return (...args) => console.info('[RCCE] Blocked alert:', ...args);
          },
          set(c) {
            ogs.alert ||= c;
          },
          configurable: true
        });
      }
    } catch {}
  };

  const restoreAll = () => {
    try {
      Object.defineProperty(MouseEvent.prototype, 'preventDefault', {
        get() {
          return ogs.mousePreventDefault;
        },
        configurable: true
      });
    } catch {}

    try {
      Object.defineProperty(MouseEvent.prototype, 'returnValue', {
        get() {
          return '__rcceReturnValue' in this ? this.__rcceReturnValue : true;
        },
        set(c) {
          this.__rcceReturnValue = c;
        },
        configurable: true
      });
    } catch {}

    try {
      Object.defineProperty(ClipboardEvent.prototype, 'preventDefault', {
        get() {
          return ogs.clipboardPreventDefault;
        },
        configurable: true
      });
    } catch {}

    try {
      Object.defineProperty(Selection.prototype, 'removeAllRanges', {
        get() {
          return ogs.removeAllRanges;
        },
        configurable: true
      });
    } catch {}

    try {
      Object.defineProperty(window, 'alert', {
        get() {
          return ogs.alert;
        },
        configurable: true
      });
    } catch {}
  };

  // content.js からの有効化イベント
  document.documentElement.addEventListener('rcce-enable', (e) => {
    features = e.detail || {};
    enabled = true;
    applyOverrides();
  });

  // content.js からの無効化イベント
  document.documentElement.addEventListener('rcce-disable', () => {
    enabled = false;
    features = { rightClick: false, textCopy: false };
    restoreAll();
  });
})();
