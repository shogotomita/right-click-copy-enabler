// Right Click + Copy Enabler — Service Worker
const api = typeof browser !== 'undefined' ? browser : chrome;

// スクリプト注入不可の URL パターン
const isRestrictedUrl = (url) => {
  if (!url) return true;
  return url.startsWith('chrome://') ||
    url.startsWith('about:') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('moz-extension://') ||
    url.startsWith('edge://');
};

// content.js と inject-main.js を注入
const injectScripts = async (tabId) => {
  // ISOLATED world: content.js
  await api.scripting.executeScript({
    target: { tabId, allFrames: true },
    injectImmediately: true,
    files: ['content.js']
  });

  // MAIN world: inject-main.js
  await api.scripting.executeScript({
    target: { tabId, allFrames: true },
    injectImmediately: true,
    files: ['inject-main.js'],
    world: 'MAIN'
  });
};

// 設定を読み込んでタブに適用
const applySettingsToTab = async (tabId, url) => {
  if (isRestrictedUrl(url)) return;

  let hostname;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return;
  }

  const data = await api.storage.local.get(['sites', 'globalEnabled']);
  const globalEnabled = data.globalEnabled !== false;
  if (!globalEnabled) return;

  const siteSettings = data.sites?.[hostname];
  if (!siteSettings) return;

  const hasAnyFeature = siteSettings.rightClick || siteSettings.imageExtract || siteSettings.textCopy;
  if (!hasAnyFeature) return;

  try {
    await injectScripts(tabId);

    // 機能を有効化（imageExtract も含める）
    await api.tabs.sendMessage(tabId, {
      action: 'enable',
      features: {
        rightClick: siteSettings.rightClick || false,
        textCopy: siteSettings.textCopy || false,
        imageExtract: siteSettings.imageExtract || false
      }
    });
  } catch {
    // タブがアクセス不可の場合は無視
  }
};

// タブ更新時に設定を適用
api.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    applySettingsToTab(tabId, tab.url);
  }
});

// popup からのメッセージ処理
api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'applyToActiveTab') {
    api.tabs.query({ active: true, currentWindow: true }).then(async (tabs) => {
      if (tabs[0]) {
        await applySettingsToTab(tabs[0].id, tabs[0].url);
        sendResponse({ success: true });
      }
    });
    return true;
  }

  if (message.action === 'disableActiveTab') {
    api.tabs.query({ active: true, currentWindow: true }).then(async (tabs) => {
      if (tabs[0]) {
        try {
          await api.tabs.sendMessage(tabs[0].id, { action: 'disable' });
        } catch {
          // content.js が未注入の場合
        }
        sendResponse({ success: true });
      }
    });
    return true;
  }
});
