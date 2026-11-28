(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const stdlib = isNode
    ? require('../data/javaStdlib.js')
    : (root.__LC_JAVA_AC__ && root.__LC_JAVA_AC__.stdlib);
  const parser = isNode
    ? require('./javaParser.js')
    : (root.__LC_JAVA_AC__ && root.__LC_JAVA_AC__.parser);

  // Normalized completion item kinds (mapped to monaco.languages.CompletionItemKind in adapter)
  const KIND = {
    METHOD: 'Method',
    FUNCTION: 'Function',
    CONSTRUCTOR: 'Constructor',
    FIELD: 'Field',
    VARIABLE: 'Variable',
    CLASS: 'Class',
    INTERFACE: 'Interface',
    KEYWORD: 'Keyword',
    SNIPPET: 'Snippet',
    MODULE: 'Module'
  };

  function isInsideStringOrComment(source, cursorOffset) {
    const { tokens, comments } = parser.tokenize(source.slice(0, cursorOffset + 1));
    for (let i = 0; i < comments.length; i++) {
      const c = comments[i];
      if (cursorOffset > c.start && cursorOffset <= c.end) {
        // If block comment isn't closed at cursorOffset, we're inside it
        if (c.kind === 'line' || !c.value.endsWith('*/') || cursorOffset < c.end) {
          return true;
        }
      }
    }
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if ((t.type === 'string' || t.type === 'char') && cursorOffset > t.start && cursorOffset < t.end) {
        return true;
      }
      // Unclosed string at end of slice
      if (t.type === 'string' && cursorOffset === t.end && !t.value.endsWith('"')) {
        return true;
      }
    }
    return false;
  }

  function extractLinePrefix(source, cursorOffset) {
    const lineStart = source.lastIndexOf('\n', cursorOffset - 1) + 1;
    return source.slice(lineStart, cursorOffset);
  }

  // Extracts receiver expression immediately preceding a '.' before the current identifier prefix
  function extractDotReceiver(linePrefix) {
    const match = linePrefix.match(/\.([A-Za-z0-9_$]*)$/);
    if (!match) return null;

    const partial = match[1] || '';
    const beforeDot = linePrefix.slice(0, linePrefix.length - partial.length - 1);

    // Walk backwards from end of beforeDot to extract the full receiver expression
    let i = beforeDot.length - 1;
    while (i >= 0 && beforeDot[i] === ' ') i--;
    if (i < 0) return null;

    let depthParen = 0;
    let depthBracket = 0;
    let depthAngle = 0;
    let inString = false;
    let end = i + 1;

    for (; i >= 0; i--) {
      const ch = beforeDot[i];
      if (inString) {
        if (ch === '"' && beforeDot[i - 1] !== '\\') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === ')') { depthParen++; continue; }
      if (ch === '(') {
        if (depthParen > 0) { depthParen--; continue; }
        break;
      }
      if (ch === ']') { depthBracket++; continue; }
      if (ch === '[') {
        if (depthBracket > 0) { depthBracket--; continue; }
        break;
      }
      if (ch === '>') { depthAngle++; continue; }
      if (ch === '<') {
        if (depthAngle > 0) { depthAngle--; continue; }
        break;
      }
      if (depthParen === 0 && depthBracket === 0 && depthAngle === 0) {
        if (/[A-Za-z0-9_$.]/.test(ch)) continue;
        // Include `new ` prefix if immediately preceding (e.g. `new StringBuilder().`)
        if (ch === ' ') {
          const prevSlice = beforeDot.slice(0, i).trimEnd();
          if (/\bnew$/.test(prevSlice)) {
            i = prevSlice.length - 3;
            continue;
          }
        }
        break;
      }
    }

    const receiver = beforeDot.slice(i + 1, end).trim();
    if (!receiver || /^\d+$/.test(receiver)) return null;
    return { receiver, partial };
  }

  function formatParamsSignature(params) {
    return (params || []).map(function (p) {
      return p.type + ' ' + p.name;
    }).join(', ');
  }

  function formatCompactParams(params) {
    return (params || []).map(function (p) {
      return p.name;
    }).join(', ');
  }

  function isInsideTypeArguments(linePrefix) {
    // Only treat `<` as generic type arguments when preceded by a Capitalized Java type name
    // (avoids false positives on comparisons like `i < n`).
    let depth = 0;
    let lastOpenIdx = -1;
    for (let i = 0; i < linePrefix.length; i++) {
      const ch = linePrefix[i];
      if (ch === '<') {
        depth++;
        lastOpenIdx = i;
      } else if (ch === '>') {
        depth = Math.max(0, depth - 1);
      }
    }
    if (depth <= 0 || lastOpenIdx === -1) return false;
    const beforeAngle = linePrefix.slice(0, lastOpenIdx);
    const afterAngle = linePrefix.slice(lastOpenIdx + 1);
    if (/[;{}()=]/.test(afterAngle)) return false;
    return /\b[A-Z][A-Za-z0-9_$]*\s*$/.test(beforeAngle);
  }

  function formatMethodInsertText(method, useSnippets) {
    if (!useSnippets) return method.name;
    const params = method.params || [];
    if (params.length === 0) {
      return method.name + '()';
    }
    const placeholders = params.map(function (p, idx) {
      return '${' + (idx + 1) + ':' + p.name + '}';
    }).join(', ');
    return method.name + '(' + placeholders + ')';
  }

  function formatConstructorInsertText(className, ctor, hasDiamond, useSnippets) {
    const genericPart = hasDiamond ? '<>' : '';
    if (!useSnippets) return className;
    const params = ctor.params || [];
    if (params.length === 0) {
      return className + genericPart + '()';
    }
    const placeholders = params.map(function (p, idx) {
      return '${' + (idx + 1) + ':' + p.name + '}';
    }).join(', ');
    return className + genericPart + '(' + placeholders + ')';
  }

  function buildClassMap(analysis, settings) {
    const map = {};
    if (settings.enableStdlib !== false && stdlib && stdlib.STDLIB_CLASSES) {
      const names = Object.keys(stdlib.STDLIB_CLASSES);
      for (let i = 0; i < names.length; i++) {
        map[names[i]] = stdlib.STDLIB_CLASSES[names[i]];
      }
    }
    if (settings.enableLeetCodeHelpers !== false && stdlib && stdlib.LEETCODE_BUILTIN_FALLBACKS) {
      const names = Object.keys(stdlib.LEETCODE_BUILTIN_FALLBACKS);
      for (let i = 0; i < names.length; i++) {
        if (!map[names[i]]) map[names[i]] = stdlib.LEETCODE_BUILTIN_FALLBACKS[names[i]];
      }
    }
    if (analysis && analysis.userClasses) {
      const names = Object.keys(analysis.userClasses);
      for (let i = 0; i < names.length; i++) {
        const cls = analysis.userClasses[names[i]];
        if (cls.isLeetCodeHelper && settings.enableLeetCodeHelpers === false) continue;
        map[names[i]] = cls;
      }
    }
    return map;
  }

  function getCompletions(source, cursorOffset, userSettings) {
    const settings = Object.assign({
      enabled: true,
      enableStdlib: true,
      enableLeetCodeHelpers: true,
      enableSnippets: true
    }, userSettings || {});

    if (!settings.enabled) return [];
    if (isInsideStringOrComment(source, cursorOffset)) return [];

    const linePrefix = extractLinePrefix(source, cursorOffset);
    const analysis = parser.analyzeJavaCode(source, cursorOffset);
    const availableClasses = buildClassMap(analysis, settings);
    const useSnippets = settings.enableSnippets !== false;
    const suggestions = [];
    const seenKeys = new Set();

    function pushUnique(key, item) {
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      suggestions.push(item);
    }

    // 1. Import statement context: `import java.util.`
    const importMatch = linePrefix.match(/^\s*import\s+(?:static\s+)?([A-Za-z0-9_.]*)$/);
    if (importMatch) {
      const typed = importMatch[1];
      const lastDot = typed.lastIndexOf('.');
      const pkgPrefix = lastDot !== -1 ? typed.slice(0, lastDot) : '';
      const pkgs = new Set();

      Object.keys(availableClasses).forEach(function (clsName) {
        const cls = availableClasses[clsName];
        if (!cls.pkg || cls.pkg === 'leetcode') return;
        if (!pkgPrefix) {
          pkgs.add(cls.pkg.split('.')[0]);
        } else if (cls.pkg === pkgPrefix) {
          pushUnique('imp_cls:' + clsName, {
            label: clsName,
            filterText: clsName,
            kind: cls.kind === 'interface' ? KIND.INTERFACE : KIND.CLASS,
            detail: cls.pkg,
            documentation: cls.doc || '',
            insertText: clsName + ';',
            isSnippet: false,
            sortText: '1_' + clsName
          });
        } else if (cls.pkg.startsWith(pkgPrefix + '.')) {
          const rest = cls.pkg.slice(pkgPrefix.length + 1).split('.')[0];
          pkgs.add(rest);
        }
      });

      pkgs.forEach(function (pkgPart) {
        pushUnique('imp_pkg:' + pkgPart, {
          label: pkgPart,
          filterText: pkgPart,
          kind: KIND.MODULE,
          detail: 'package',
          documentation: '',
          insertText: pkgPart,
          isSnippet: false,
          sortText: '0_' + pkgPart
        });
      });
      return suggestions;
    }

    // 2. Dot member access context: `expr.prefix`
    const dotInfo = extractDotReceiver(linePrefix);
    if (dotInfo) {
      const resolved = parser.resolveExpressionType(dotInfo.receiver, {
        userClasses: analysis.userClasses,
        scopeVariables: analysis.scopeVariables,
        enclosingClass: analysis.enclosingClass
      });

      if (!resolved.typeStr) {
        // Fallback: check package-qualified static access like `java.util.Collections` or `Map.Entry`
        if (availableClasses[dotInfo.receiver]) {
          resolved.typeStr = dotInfo.receiver;
          resolved.isStatic = true;
        }
      }

      if (resolved.typeStr) {
        const ownerBase = parser.parseTypeString(resolved.typeStr).base;
        const members = parser.getClassMembers(resolved.typeStr, analysis.userClasses);

        // Suggest fields
        for (let i = 0; i < members.fields.length; i++) {
          const fld = members.fields[i];
          if (resolved.isStatic && !fld.isStatic) continue;
          if (!resolved.isStatic && fld.isStatic) continue;
          pushUnique('fld:' + fld.name, {
            label: fld.name,
            filterText: fld.name,
            kind: KIND.FIELD,
            detail: fld.type,
            documentation: fld.doc || '',
            insertText: fld.name,
            isSnippet: false,
            sortText: '0_fld_' + fld.name
          });
        }

        // Suggest methods
        for (let i = 0; i < members.methods.length; i++) {
          const mth = members.methods[i];
          if (resolved.isStatic && !mth.isStatic) continue;
          const sig = formatParamsSignature(mth.params);
          const compactSig = formatCompactParams(mth.params);
          const labelKey = mth.name + '(' + sig + ')';
          const insertText = formatMethodInsertText(mth, useSnippets);
          const docSig = '`' + mth.returnType + ' ' + ownerBase + '.' + mth.name + '(' + sig + ')`';
          pushUnique('mth:' + labelKey, {
            label: mth.name + '(' + compactSig + ')',
            filterText: mth.name,
            kind: KIND.METHOD,
            detail: mth.returnType,
            documentation: mth.doc ? docSig + '\n\n' + mth.doc : docSig,
            insertText: insertText,
            isSnippet: useSnippets && mth.params.length > 0,
            sortText: '0_mth_' + mth.name + '_' + mth.params.length
          });
        }

        // Static `.class` literal on types
        if (resolved.isStatic) {
          pushUnique('cls_lit:class', {
            label: 'class',
            filterText: 'class',
            kind: KIND.KEYWORD,
            detail: 'Class<' + ownerBase + '>',
            documentation: '',
            insertText: 'class',
            isSnippet: false,
            sortText: '2_class'
          });
        }
      }
      return suggestions;
    }

    // 3. Constructor context: `new <Prefix>`
    const newMatch = linePrefix.match(/\bnew\s+([A-Za-z0-9_$]*)$/);
    if (newMatch) {
      Object.keys(availableClasses).forEach(function (clsName) {
        const cls = availableClasses[clsName];
        const pkgLabel = cls.pkg || 'leetcode';
        if (cls.kind === 'interface' && (!cls.constructors || cls.constructors.length === 0)) {
          pushUnique('new_iface:' + clsName, {
            label: clsName,
            filterText: clsName,
            kind: KIND.INTERFACE,
            detail: pkgLabel,
            documentation: cls.doc || '',
            insertText: clsName,
            isSnippet: false,
            sortText: '2_' + clsName
          });
          return;
        }
        const hasGenerics = cls.typeParams && cls.typeParams.length > 0;
        const ctors = cls.constructors && cls.constructors.length > 0
          ? cls.constructors
          : [{ params: [], doc: cls.doc || '' }];
        for (let c = 0; c < ctors.length; c++) {
          const ctor = ctors[c];
          const sig = formatParamsSignature(ctor.params);
          const compactSig = formatCompactParams(ctor.params);
          const insertText = formatConstructorInsertText(clsName, ctor, hasGenerics, useSnippets);
          const docSig = '`new ' + clsName + (hasGenerics ? '<>' : '') + '(' + sig + ')`';
          pushUnique('new:' + clsName + '(' + sig + ')', {
            label: clsName + '(' + compactSig + ')',
            filterText: clsName,
            kind: KIND.CONSTRUCTOR,
            detail: pkgLabel,
            documentation: (ctor.doc || cls.doc) ? docSig + '\n\n' + (ctor.doc || cls.doc) : docSig,
            insertText: insertText,
            isSnippet: useSnippets && ctor.params.length > 0,
            sortText: (pkgLabel === 'leetcode' ? '0_' : '1_') + clsName + '_' + ctor.params.length
          });
        }
      });
      return suggestions;
    }

    // 4. Inside generic type argument e.g. `List<Str`, `Map<String, Int`: classes & interfaces only
    if (isInsideTypeArguments(linePrefix)) {
      Object.keys(availableClasses).forEach(function (clsName) {
        const cls = availableClasses[clsName];
        const genericHint = cls.typeParams && cls.typeParams.length > 0
          ? '<' + cls.typeParams.join(', ') + '>'
          : '';
        const pkgLabel = cls.pkg || 'leetcode';
        pushUnique('cls:' + clsName, {
          label: clsName + genericHint,
          filterText: clsName,
          kind: cls.kind === 'interface' ? KIND.INTERFACE : KIND.CLASS,
          detail: pkgLabel,
          documentation: cls.doc || '',
          insertText: clsName,
          isSnippet: false,
          sortText: (pkgLabel === 'leetcode' ? '0_' : '1_') + clsName
        });
      });
      return suggestions;
    }

    // 5. General identifier context:
    // 5a. Local variables & parameters in scope (highest priority)
    for (let i = 0; i < analysis.scopeVariables.length; i++) {
      const v = analysis.scopeVariables[i];
      pushUnique('var:' + v.name, {
        label: v.name,
        filterText: v.name,
        kind: KIND.VARIABLE,
        detail: v.type,
        documentation: '`' + v.type + ' ' + v.name + '`',
        insertText: v.name,
        isSnippet: false,
        sortText: '0_var_' + v.name
      });
    }

    // 5b. Enclosing class fields & methods (including inherited)
    if (analysis.enclosingClass) {
      const encName = analysis.enclosingClass.name;
      const encMembers = parser.getClassMembers(encName, analysis.userClasses);
      for (let i = 0; i < encMembers.fields.length; i++) {
        const fld = encMembers.fields[i];
        pushUnique('enc_fld:' + fld.name, {
          label: fld.name,
          filterText: fld.name,
          kind: KIND.FIELD,
          detail: fld.type,
          documentation: fld.doc || ('`' + fld.type + ' ' + encName + '.' + fld.name + '`'),
          insertText: fld.name,
          isSnippet: false,
          sortText: '1_fld_' + fld.name
        });
      }
      for (let i = 0; i < encMembers.methods.length; i++) {
        const mth = encMembers.methods[i];
        if (['getClass', 'hashCode', 'equals', 'toString'].indexOf(mth.name) !== -1 &&
            !analysis.enclosingClass.methods.some(function (um) { return um.name === mth.name; })) {
          continue;
        }
        const sig = formatParamsSignature(mth.params);
        const compactSig = formatCompactParams(mth.params);
        const insertText = formatMethodInsertText(mth, useSnippets);
        const docSig = '`' + mth.returnType + ' ' + encName + '.' + mth.name + '(' + sig + ')`';
        pushUnique('enc_mth:' + mth.name + '(' + sig + ')', {
          label: mth.name + '(' + compactSig + ')',
          filterText: mth.name,
          kind: KIND.METHOD,
          detail: mth.returnType,
          documentation: mth.doc ? docSig + '\n\n' + mth.doc : docSig,
          insertText: insertText,
          isSnippet: useSnippets && mth.params.length > 0,
          sortText: '1_mth_' + mth.name + '_' + mth.params.length
        });
      }
    }

    // 5c. User-defined classes, LeetCode helper classes, & Java standard library classes
    Object.keys(availableClasses).forEach(function (clsName) {
      const cls = availableClasses[clsName];
      const pkgLabel = cls.pkg || 'leetcode';
      const isUserOrLc = pkgLabel === 'leetcode';
      const genericHint = cls.typeParams && cls.typeParams.length > 0
        ? '<' + cls.typeParams.join(', ') + '>'
        : '';
      pushUnique('cls:' + clsName, {
        label: clsName + genericHint,
        filterText: clsName,
        kind: cls.kind === 'interface' ? KIND.INTERFACE : KIND.CLASS,
        detail: pkgLabel,
        documentation: cls.doc || '',
        insertText: clsName,
        isSnippet: false,
        sortText: (isUserOrLc ? '2_cls_' : '3_cls_') + clsName
      });
    });

    // 5d. Snippets
    if (useSnippets && stdlib && stdlib.JAVA_SNIPPETS) {
      for (let i = 0; i < stdlib.JAVA_SNIPPETS.length; i++) {
        const sn = stdlib.JAVA_SNIPPETS[i];
        pushUnique('snp:' + sn.label, {
          label: sn.label,
          filterText: sn.label,
          kind: KIND.SNIPPET,
          detail: sn.detail,
          documentation: sn.doc,
          insertText: sn.insertText,
          isSnippet: true,
          sortText: '4_snp_' + sn.label
        });
      }
    }

    // 5e. Java keywords & primitives
    if (stdlib && stdlib.JAVA_KEYWORDS) {
      for (let i = 0; i < stdlib.JAVA_KEYWORDS.length; i++) {
        const kw = stdlib.JAVA_KEYWORDS[i];
        pushUnique('kw:' + kw, {
          label: kw,
          filterText: kw,
          kind: KIND.KEYWORD,
          detail: '',
          documentation: '',
          insertText: kw,
          isSnippet: false,
          sortText: '5_kw_' + kw
        });
      }
    }

    return suggestions;
  }

  function getHoverInfo(source, cursorOffset, word, userSettings) {
    const settings = Object.assign({
      enabled: true,
      enableHover: true,
      enableStdlib: true,
      enableLeetCodeHelpers: true
    }, userSettings || {});

    if (!settings.enabled || !settings.enableHover || !word) return null;

    const analysis = parser.analyzeJavaCode(source, cursorOffset);
    const availableClasses = buildClassMap(analysis, settings);

    // 1. Variable in scope
    const varDef = analysis.scopeVariables.find(function (v) { return v.name === word; });
    if (varDef) {
      return {
        title: varDef.type + ' ' + varDef.name,
        description: 'Local `' + varDef.kind + '` variable'
      };
    }

    // 2. Class / interface name
    if (availableClasses[word]) {
      const cls = availableClasses[word];
      const gen = cls.typeParams && cls.typeParams.length ? '<' + cls.typeParams.join(', ') + '>' : '';
      return {
        title: (cls.pkg ? cls.pkg + '.' : '') + word + gen,
        description: cls.doc || ''
      };
    }

    // 3. Field or method in enclosing class
    if (analysis.enclosingClass) {
      const members = parser.getClassMembers(analysis.enclosingClass.name, analysis.userClasses);
      const fld = members.fields.find(function (f) { return f.name === word; });
      if (fld) {
        return {
          title: fld.type + ' ' + fld.name,
          description: fld.doc || ''
        };
      }
      const mths = members.methods.filter(function (m) { return m.name === word; });
      if (mths.length > 0) {
        return {
          title: mths.map(function (m) {
            return m.returnType + ' ' + m.name + '(' + formatParamsSignature(m.params) + ')';
          }).join('\n'),
          description: mths[0].doc || ''
        };
      }
    }

    return null;
  }

  const exported = {
    KIND,
    getCompletions,
    getHoverInfo,
    extractDotReceiver,
    isInsideStringOrComment
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_JAVA_AC__ = root.__LC_JAVA_AC__ || {};
    root.__LC_JAVA_AC__.engine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
