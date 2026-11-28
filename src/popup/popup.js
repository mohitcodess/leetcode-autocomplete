(function () {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    enableStdlib: true,
    enableLeetCodeHelpers: true,
    enableSnippets: true,
    enableHover: true,
    languages: {
      java: true,
      cpp: true,
      python: true
    }
  };

  const BOOL_KEYS = ['enabled', 'enableStdlib', 'enableLeetCodeHelpers', 'enableSnippets', 'enableHover'];
  const LANG_KEYS = ['java', 'cpp', 'python'];
  const settingsPanel = document.getElementById('settingsPanel');
  const statusText = document.getElementById('statusText');

  function updateUiState(settings) {
    BOOL_KEYS.forEach(function (key) {
      const el = document.getElementById(key);
      if (el) el.checked = Boolean(settings[key]);
    });
    const langs = Object.assign({}, DEFAULT_SETTINGS.languages, settings.languages || {});
    LANG_KEYS.forEach(function (lang) {
      const el = document.getElementById('lang_' + lang);
      if (el) el.checked = Boolean(langs[lang]);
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

  chrome.storage.sync.get(DEFAULT_SETTINGS, function (items) {
    updateUiState(items);
  });

  BOOL_KEYS.forEach(function (key) {
    const el = document.getElementById(key);
    if (!el) return;
    el.addEventListener('change', function () {
      const patch = {};
      patch[key] = el.checked;
      chrome.storage.sync.set(patch);
      if (key === 'enabled') {
        chrome.storage.sync.get(DEFAULT_SETTINGS, updateUiState);
      }
    });
  });

  LANG_KEYS.forEach(function (lang) {
    const el = document.getElementById('lang_' + lang);
    if (!el) return;
    el.addEventListener('change', function () {
      chrome.storage.sync.get(DEFAULT_SETTINGS, function (items) {
        const nextLangs = Object.assign({}, DEFAULT_SETTINGS.languages, items.languages || {});
        nextLangs[lang] = el.checked;
        chrome.storage.sync.set({ languages: nextLangs });
      });
    });
  });
})();
