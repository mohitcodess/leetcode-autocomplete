(function () {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    enableStdlib: true,
    enableLeetCodeHelpers: true,
    enableSnippets: true,
    enableHover: true
  };

  function postSettings(settings) {
    window.postMessage({
      source: 'lc-java-ac-bridge',
      type: 'SETTINGS',
      payload: Object.assign({}, DEFAULT_SETTINGS, settings || {})
    }, '*');
  }

  function loadAndSendSettings() {
    if (!chrome || !chrome.storage || !chrome.storage.sync) {
      postSettings(DEFAULT_SETTINGS);
      return;
    }
    chrome.storage.sync.get(DEFAULT_SETTINGS, function (items) {
      postSettings(items);
    });
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window || !event.data) return;
    if (event.data.source === 'lc-java-ac-main' && event.data.type === 'REQUEST_SETTINGS') {
      loadAndSendSettings();
    }
  });

  if (chrome && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(function (changes, areaName) {
      if (areaName !== 'sync') return;
      loadAndSendSettings();
    });
  }

  loadAndSendSettings();
})();
