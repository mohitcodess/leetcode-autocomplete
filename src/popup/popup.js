(function () {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    enableStdlib: true,
    enableLeetCodeHelpers: true,
    enableSnippets: true,
    enableHover: true
  };

  const KEYS = Object.keys(DEFAULT_SETTINGS);
  const settingsPanel = document.getElementById('settingsPanel');
  const statusText = document.getElementById('statusText');

  function updateUiState(settings) {
    KEYS.forEach(function (key) {
      const el = document.getElementById(key);
      if (el) el.checked = Boolean(settings[key]);
    });
    if (settings.enabled) {
      settingsPanel.classList.remove('disabled');
      statusText.textContent = 'Active';
      statusText.classList.remove('paused');
    } else {
      settingsPanel.classList.add('disabled');
      statusText.textContent = 'Paused';
      statusText.classList.add('paused');
    }
  }

  function saveSetting(key, value) {
    const patch = {};
    patch[key] = value;
    chrome.storage.sync.set(patch);
  }

  chrome.storage.sync.get(DEFAULT_SETTINGS, function (items) {
    updateUiState(items);
  });

  KEYS.forEach(function (key) {
    const el = document.getElementById(key);
    if (!el) return;
    el.addEventListener('change', function () {
      saveSetting(key, el.checked);
      if (key === 'enabled') {
        chrome.storage.sync.get(DEFAULT_SETTINGS, updateUiState);
      }
    });
  });
})();
