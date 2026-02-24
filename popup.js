// Right Click + Copy Enabler — Popup
const api = typeof browser !== 'undefined' ? browser : chrome;

const globalToggle = document.getElementById('globalEnabled');
const rightClickToggle = document.getElementById('rightClick');
const imageExtractToggle = document.getElementById('imageExtract');
const textCopyToggle = document.getElementById('textCopy');
const siteHostEl = document.getElementById('siteHost');
const featureToggles = document.getElementById('featureToggles');

let currentHost = null;

// 現在のタブのホスト名を取得
const getCurrentHost = async () => {
  const tabs = await api.tabs.query({ active: true, currentWindow: true });
  if (tabs[0]?.url) {
    try {
      return new URL(tabs[0].url).hostname;
    } catch {
      return null;
    }
  }
  return null;
};

// 設定を読み込んで UI に反映
const loadSettings = async () => {
  currentHost = await getCurrentHost();
  siteHostEl.textContent = currentHost || '-';

  const data = await api.storage.local.get(['sites', 'globalEnabled']);
  const globalEnabled = data.globalEnabled !== false;
  globalToggle.checked = globalEnabled;

  const siteSettings = data.sites?.[currentHost] || {};
  rightClickToggle.checked = siteSettings.rightClick || false;
  imageExtractToggle.checked = siteSettings.imageExtract || false;
  textCopyToggle.checked = siteSettings.textCopy || false;

  updateFeatureToggleState(globalEnabled);
};

// グローバル無効時に機能トグルを無効化
const updateFeatureToggleState = (globalEnabled) => {
  if (globalEnabled) {
    featureToggles.classList.remove('disabled-overlay');
  } else {
    featureToggles.classList.add('disabled-overlay');
  }
  rightClickToggle.disabled = !globalEnabled;
  imageExtractToggle.disabled = !globalEnabled;
  textCopyToggle.disabled = !globalEnabled;
};

// サイト設定を保存
const saveSiteSettings = async () => {
  if (!currentHost) return;

  const data = await api.storage.local.get(['sites']);
  const sites = data.sites || {};

  sites[currentHost] = {
    rightClick: rightClickToggle.checked,
    imageExtract: imageExtractToggle.checked,
    textCopy: textCopyToggle.checked
  };

  await api.storage.local.set({ sites });

  // アクティブタブに即時反映
  const hasAnyFeature = rightClickToggle.checked || imageExtractToggle.checked || textCopyToggle.checked;
  if (hasAnyFeature) {
    api.runtime.sendMessage({ action: 'applyToActiveTab' });
  } else {
    api.runtime.sendMessage({ action: 'disableActiveTab' });
  }
};

// グローバル設定を保存
const saveGlobalSetting = async () => {
  const globalEnabled = globalToggle.checked;
  await api.storage.local.set({ globalEnabled });
  updateFeatureToggleState(globalEnabled);

  if (globalEnabled) {
    api.runtime.sendMessage({ action: 'applyToActiveTab' });
  } else {
    api.runtime.sendMessage({ action: 'disableActiveTab' });
  }
};

// イベントリスナー
globalToggle.addEventListener('change', saveGlobalSetting);
rightClickToggle.addEventListener('change', saveSiteSettings);
imageExtractToggle.addEventListener('change', saveSiteSettings);
textCopyToggle.addEventListener('change', saveSiteSettings);

// 初期化
loadSettings();
