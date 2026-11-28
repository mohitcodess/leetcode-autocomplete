(function (root) {
  'use strict';

  const ns = root.__LC_JAVA_AC__ = root.__LC_JAVA_AC__ || {};
  const engine = ns.engine;
  if (!engine) return;

  ns.diagnostics = {
    attached: false,
    calls: 0,
    lastItemCount: 0,
    lastError: null,
    lastLanguageId: null
  };

  let currentSettings = {
    enabled: true,
    enableStdlib: true,
    enableLeetCodeHelpers: true,
    enableSnippets: true,
    enableHover: true
  };

  function getModelLanguageId(model) {
    if (!model) return '';
    if (typeof model.getLanguageId === 'function') return model.getLanguageId();
    if (typeof model.getModeId === 'function') return model.getModeId();
    return '';
  }

  function applyEditorOptions(editor) {
    try {
      if (!editor || typeof editor.getModel !== 'function') return;
      const model = editor.getModel();
      const langId = getModelLanguageId(model);
      if (langId !== 'java') return;

      if (currentSettings.enabled) {
        editor.updateOptions({
          quickSuggestions: { other: true, comments: false, strings: false },
          suggestOnTriggerCharacters: true,
          snippetSuggestions: currentSettings.enableSnippets ? 'inline' : 'none'
        });
        try {
          editor.updateOptions({ wordBasedSuggestions: 'off' });
        } catch (_e1) {
          try {
            editor.updateOptions({ wordBasedSuggestions: false });
          } catch (_e2) {}
        }
        try {
          editor.updateOptions({
            suggest: {
              showInlineDetails: true,
              showMethods: true,
              showFunctions: true,
              showConstructors: true,
              showFields: true,
              showVariables: true,
              showClasses: true,
              showInterfaces: true,
              showKeywords: true,
              showSnippets: currentSettings.enableSnippets
            }
          });
        } catch (_e3) {}
      } else {
        try {
          editor.updateOptions({ wordBasedSuggestions: 'matchingDocuments' });
        } catch (_e4) {}
      }
    } catch (err) {
      ns.diagnostics.lastError = String(err);
    }
  }

  function bindEditor(editor) {
    if (!editor || editor.__lcJavaAcBound) return;
    editor.__lcJavaAcBound = true;
    applyEditorOptions(editor);
    if (typeof editor.onDidChangeModelLanguage === 'function') {
      editor.onDidChangeModelLanguage(function () {
        applyEditorOptions(editor);
      });
    }
    if (typeof editor.onDidChangeModel === 'function') {
      editor.onDidChangeModel(function () {
        applyEditorOptions(editor);
      });
    }
    if (typeof editor.onDidFocusEditorText === 'function') {
      editor.onDidFocusEditorText(function () {
        applyEditorOptions(editor);
      });
    }
  }

  function syncEditorWordSuggestions(monaco) {
    if (!monaco || !monaco.editor || typeof monaco.editor.getEditors !== 'function') return;
    const editors = monaco.editor.getEditors();
    for (let i = 0; i < editors.length; i++) {
      bindEditor(editors[i]);
      applyEditorOptions(editors[i]);
    }
  }

  root.addEventListener('message', function (event) {
    if (event.source !== root || !event.data) return;
    if (event.data.source === 'lc-java-ac-bridge' && event.data.type === 'SETTINGS') {
      currentSettings = Object.assign({}, currentSettings, event.data.payload || {});
      if (root.monaco) syncEditorWordSuggestions(root.monaco);
    }
  });

  // Request latest settings from isolated bridge script
  root.postMessage({ source: 'lc-java-ac-main', type: 'REQUEST_SETTINGS' }, '*');

  function mapKind(monaco, kindName) {
    const K = monaco.languages.CompletionItemKind;
    switch (kindName) {
      case engine.KIND.METHOD: return K.Method;
      case engine.KIND.FUNCTION: return K.Function;
      case engine.KIND.CONSTRUCTOR: return K.Constructor;
      case engine.KIND.FIELD: return K.Field;
      case engine.KIND.VARIABLE: return K.Variable;
      case engine.KIND.CLASS: return K.Class;
      case engine.KIND.INTERFACE: return K.Interface;
      case engine.KIND.KEYWORD: return K.Keyword;
      case engine.KIND.SNIPPET: return K.Snippet;
      case engine.KIND.MODULE: return K.Module;
      default: return K.Text;
    }
  }

  function registerWithMonaco(monaco) {
    if (!monaco || !monaco.languages || monaco.__lcJavaAcRegistered) return false;
    monaco.__lcJavaAcRegistered = true;
    ns.diagnostics.attached = true;

    monaco.languages.registerCompletionItemProvider('java', {
      triggerCharacters: ['.'],
      provideCompletionItems: function (model, position) {
        ns.diagnostics.calls++;
        ns.diagnostics.lastLanguageId = getModelLanguageId(model);
        if (!currentSettings.enabled) {
          return { suggestions: [] };
        }
        try {
          const source = model.getValue();
          const offset = model.getOffsetAt(position);
          const word = model.getWordUntilPosition(position);
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn
          };

          const items = engine.getCompletions(source, offset, currentSettings);
          const snippetRule = monaco.languages.CompletionItemInsertTextRule
            ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
            : undefined;

          const suggestions = items.map(function (item) {
            const mapped = {
              label: item.label,
              kind: mapKind(monaco, item.kind),
              filterText: item.filterText || item.label,
              insertText: item.insertText,
              range: range,
              sortText: item.sortText || ('9_' + item.label)
            };
            if (item.detail) {
              mapped.detail = item.detail;
            }
            if (item.isSnippet && snippetRule !== undefined) {
              mapped.insertTextRules = snippetRule;
            }
            if (item.documentation) {
              mapped.documentation = { value: item.documentation };
            }
            return mapped;
          });

          ns.diagnostics.lastItemCount = suggestions.length;
          return { suggestions: suggestions };
        } catch (err) {
          ns.diagnostics.lastError = String(err);
          return { suggestions: [] };
        }
      }
    });

    monaco.languages.registerHoverProvider('java', {
      provideHover: function (model, position) {
        if (!currentSettings.enabled || !currentSettings.enableHover) return null;
        try {
          const wordInfo = model.getWordAtPosition(position);
          if (!wordInfo || !wordInfo.word) return null;
          const source = model.getValue();
          const offset = model.getOffsetAt(position);
          const hover = engine.getHoverInfo(source, offset, wordInfo.word, currentSettings);
          if (!hover) return null;

          const contents = [{ value: '```java\n' + hover.title + '\n```' }];
          if (hover.description) {
            contents.push({ value: hover.description });
          }

          return {
            range: {
              startLineNumber: position.lineNumber,
              endLineNumber: position.lineNumber,
              startColumn: wordInfo.startColumn,
              endColumn: wordInfo.endColumn
            },
            contents: contents
          };
        } catch (_err) {
          return null;
        }
      }
    });

    syncEditorWordSuggestions(monaco);
    if (monaco.editor) {
      if (typeof monaco.editor.onDidCreateEditor === 'function') {
        monaco.editor.onDidCreateEditor(function () {
          setTimeout(function () { syncEditorWordSuggestions(monaco); }, 50);
          setTimeout(function () { syncEditorWordSuggestions(monaco); }, 500);
        });
      }
      if (typeof monaco.editor.onDidCreateModel === 'function') {
        monaco.editor.onDidCreateModel(function () {
          setTimeout(function () { syncEditorWordSuggestions(monaco); }, 50);
        });
      }
    }

    return true;
  }

  function tryAttach() {
    if (root.monaco && root.monaco.languages) {
      return registerWithMonaco(root.monaco);
    }
    return false;
  }

  if (!tryAttach()) {
    const timer = setInterval(function () {
      if (tryAttach()) {
        clearInterval(timer);
      }
    }, 400);

    // Stop polling only if page unloads; keep active across SPA route transitions until Monaco mounts
    root.addEventListener('beforeunload', function () {
      clearInterval(timer);
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
