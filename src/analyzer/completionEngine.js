(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const stdlib = isNode
    ? require('../data/javaStdlib.js')
    : (root.__LC_AC__ && root.__LC_AC__.stdlib);
  const parser = isNode
    ? require('./javaParser.js')
    : (root.__LC_AC__ && root.__LC_AC__.parser);
  const cppStdlib = isNode
    ? require('../data/cppStdlib.js')
    : (root.__LC_AC__ && root.__LC_AC__.cppStdlib);
  const cppParser = isNode
    ? require('./cppParser.js')
    : (root.__LC_AC__ && root.__LC_AC__.cppParser);
  const pyStdlib = isNode
    ? require('../data/pythonStdlib.js')
    : (root.__LC_AC__ && root.__LC_AC__.pythonStdlib);
  const pyParser = isNode
    ? require('./pythonParser.js')
    : (root.__LC_AC__ && root.__LC_AC__.pythonParser);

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

  function isInsideStringOrComment(source, cursorOffset, languageId) {
    if (languageId === 'python') {
      const lineStart = source.lastIndexOf('\n', cursorOffset - 1) + 1;
      const lineBefore = source.slice(lineStart, cursorOffset);
      let inQ = false;
      let qChar = '';
      for (let i = 0; i < lineBefore.length; i++) {
        const ch = lineBefore[i];
        if (inQ) {
          if (ch === '\\') i++;
          else if (ch === qChar) inQ = false;
        } else {
          if (ch === '"' || ch === '\'') {
            inQ = true;
            qChar = ch;
          } else if (ch === '#') {
            return true;
          }
        }
      }
      return inQ;
    }

    const { tokens, comments } = parser.tokenize(source.slice(0, cursorOffset + 1));
    for (let i = 0; i < comments.length; i++) {
      const c = comments[i];
      if (cursorOffset > c.start && cursorOffset <= c.end) {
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

  function walkBackReceiver(beforeDot) {
    let i = beforeDot.length - 1;
    while (i >= 0 && beforeDot[i] === ' ') i--;
    if (i < 0) return null;

    let depthParen = 0;
    let depthBracket = 0;
    let depthAngle = 0;
    let inString = false;
    let qChar = '';
    const end = i + 1;

    for (; i >= 0; i--) {
      const ch = beforeDot[i];
      if (inString) {
        if (ch === qChar && beforeDot[i - 1] !== '\\') inString = false;
        continue;
      }
      if (ch === '"' || ch === '\'') {
        inString = true;
        qChar = ch;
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
        if (/[A-Za-z0-9_$.:]/.test(ch)) continue;
        if (ch === '>' && beforeDot[i - 1] === '-') {
          i--;
          continue;
        }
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
    return receiver;
  }

  function extractDotReceiver(linePrefix) {
    const match = linePrefix.match(/\.([A-Za-z0-9_$]*)$/);
    if (!match) return null;
    const partial = match[1] || '';
    const beforeDot = linePrefix.slice(0, linePrefix.length - partial.length - 1);
    const receiver = walkBackReceiver(beforeDot);
    return receiver ? { receiver, partial, operator: '.' } : null;
  }

  function extractCppMemberAccess(linePrefix) {
    const match = linePrefix.match(/(->|::|\.)([A-Za-z0-9_$]*)$/);
    if (!match) return null;
    const operator = match[1];
    const partial = match[2] || '';
    const beforeOp = linePrefix.slice(0, linePrefix.length - partial.length - operator.length);
    const receiver = walkBackReceiver(beforeOp);
    return receiver ? { receiver, partial, operator } : null;
  }

  function formatParamsSignature(params) {
    return (params || []).map(function (p) {
      return p.type ? p.type + ' ' + p.name : p.name;
    }).join(', ');
  }

  function formatCompactParams(params) {
    return (params || []).map(function (p) {
      return p.name;
    }).join(', ');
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

  function isInsideTypeArguments(linePrefix) {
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

  function buildClassMap(analysis, stdlibMap, fallbacksMap, settings) {
    const map = {};
    if (settings.enableStdlib !== false && stdlibMap) {
      Object.keys(stdlibMap).forEach(function (name) {
        map[name] = stdlibMap[name];
      });
    }
    if (settings.enableLeetCodeHelpers !== false && fallbacksMap) {
      Object.keys(fallbacksMap).forEach(function (name) {
        if (!map[name]) map[name] = fallbacksMap[name];
      });
    }
    if (analysis && analysis.userClasses) {
      Object.keys(analysis.userClasses).forEach(function (name) {
        const cls = analysis.userClasses[name];
        if (cls.isLeetCodeHelper && settings.enableLeetCodeHelpers === false) return;
        map[name] = cls;
      });
    }
    return map;
  }

  function createCollector() {
    const suggestions = [];
    const seenKeys = new Set();
    return {
      suggestions,
      push: function (key, item) {
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        suggestions.push(item);
      }
    };
  }

  function pushMethodItem(push, prefix, ownerName, mth, useSnippets, sortPrefix, kindOverride) {
    const sig = formatParamsSignature(mth.params);
    const compactSig = formatCompactParams(mth.params);
    const labelKey = mth.name + '(' + sig + ')';
    const insertText = formatMethodInsertText(mth, useSnippets);
    const qualified = ownerName ? ownerName + '.' + mth.name : mth.name;
    const docSig = '`' + (mth.returnType ? mth.returnType + ' ' : '') + qualified + '(' + sig + ')`';
    push(prefix + ':' + labelKey, {
      label: mth.name + '(' + compactSig + ')',
      filterText: mth.name,
      kind: kindOverride || KIND.METHOD,
      detail: mth.returnType || '',
      documentation: mth.doc ? docSig + '\n\n' + mth.doc : docSig,
      insertText: insertText,
      isSnippet: useSnippets && (mth.params || []).length > 0,
      sortText: sortPrefix + mth.name + '_' + (mth.params || []).length
    });
  }

  function getJavaCompletions(source, cursorOffset, settings) {
    const linePrefix = extractLinePrefix(source, cursorOffset);
    const analysis = parser.analyzeJavaCode(source, cursorOffset);
    const availableClasses = buildClassMap(
      analysis,
      stdlib && stdlib.STDLIB_CLASSES,
      stdlib && stdlib.LEETCODE_BUILTIN_FALLBACKS,
      settings
    );
    const useSnippets = settings.enableSnippets !== false;
    const col = createCollector();

    // 1. Import statement context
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
          col.push('imp_cls:' + clsName, {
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
          pkgs.add(cls.pkg.slice(pkgPrefix.length + 1).split('.')[0]);
        }
      });

      pkgs.forEach(function (pkgPart) {
        col.push('imp_pkg:' + pkgPart, {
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
      return col.suggestions;
    }

    // 2. Dot member access
    const dotInfo = extractDotReceiver(linePrefix);
    if (dotInfo) {
      const resolved = parser.resolveExpressionType(dotInfo.receiver, {
        userClasses: analysis.userClasses,
        scopeVariables: analysis.scopeVariables,
        enclosingClass: analysis.enclosingClass
      });

      if (!resolved.typeStr && availableClasses[dotInfo.receiver]) {
        resolved.typeStr = dotInfo.receiver;
        resolved.isStatic = true;
      }

      if (resolved.typeStr) {
        const ownerBase = parser.parseTypeString(resolved.typeStr).base;
        const members = parser.getClassMembers(resolved.typeStr, analysis.userClasses);

        members.fields.forEach(function (fld) {
          if (resolved.isStatic && !fld.isStatic) return;
          if (!resolved.isStatic && fld.isStatic) return;
          col.push('fld:' + fld.name, {
            label: fld.name,
            filterText: fld.name,
            kind: KIND.FIELD,
            detail: fld.type,
            documentation: fld.doc || '',
            insertText: fld.name,
            isSnippet: false,
            sortText: '0_fld_' + fld.name
          });
        });

        members.methods.forEach(function (mth) {
          if (resolved.isStatic && !mth.isStatic) return;
          pushMethodItem(col.push, 'mth', ownerBase, mth, useSnippets, '0_mth_');
        });

        if (resolved.isStatic) {
          col.push('cls_lit:class', {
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
      return col.suggestions;
    }

    // 3. Constructor context
    if (/\bnew\s+([A-Za-z0-9_$]*)$/.test(linePrefix)) {
      Object.keys(availableClasses).forEach(function (clsName) {
        const cls = availableClasses[clsName];
        const pkgLabel = cls.pkg || 'leetcode';
        if (cls.kind === 'interface' && (!cls.constructors || cls.constructors.length === 0)) {
          col.push('new_iface:' + clsName, {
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
        ctors.forEach(function (ctor) {
          const sig = formatParamsSignature(ctor.params);
          const compactSig = formatCompactParams(ctor.params);
          const insertText = formatConstructorInsertText(clsName, ctor, hasGenerics, useSnippets);
          const docSig = '`new ' + clsName + (hasGenerics ? '<>' : '') + '(' + sig + ')`';
          col.push('new:' + clsName + '(' + sig + ')', {
            label: clsName + '(' + compactSig + ')',
            filterText: clsName,
            kind: KIND.CONSTRUCTOR,
            detail: pkgLabel,
            documentation: (ctor.doc || cls.doc) ? docSig + '\n\n' + (ctor.doc || cls.doc) : docSig,
            insertText: insertText,
            isSnippet: useSnippets && ctor.params.length > 0,
            sortText: (pkgLabel === 'leetcode' ? '0_' : '1_') + clsName + '_' + ctor.params.length
          });
        });
      });
      return col.suggestions;
    }

    // 4. Generic type arguments
    if (isInsideTypeArguments(linePrefix)) {
      Object.keys(availableClasses).forEach(function (clsName) {
        const cls = availableClasses[clsName];
        const genericHint = cls.typeParams && cls.typeParams.length > 0 ? '<' + cls.typeParams.join(', ') + '>' : '';
        const pkgLabel = cls.pkg || 'leetcode';
        col.push('cls:' + clsName, {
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
      return col.suggestions;
    }

    // 5. General identifier context
    analysis.scopeVariables.forEach(function (v) {
      col.push('var:' + v.name, {
        label: v.name,
        filterText: v.name,
        kind: KIND.VARIABLE,
        detail: v.type,
        documentation: '`' + v.type + ' ' + v.name + '`',
        insertText: v.name,
        isSnippet: false,
        sortText: '0_var_' + v.name
      });
    });

    if (analysis.enclosingClass) {
      const encName = analysis.enclosingClass.name;
      const encMembers = parser.getClassMembers(encName, analysis.userClasses);
      encMembers.fields.forEach(function (fld) {
        col.push('enc_fld:' + fld.name, {
          label: fld.name,
          filterText: fld.name,
          kind: KIND.FIELD,
          detail: fld.type,
          documentation: fld.doc || ('`' + fld.type + ' ' + encName + '.' + fld.name + '`'),
          insertText: fld.name,
          isSnippet: false,
          sortText: '1_fld_' + fld.name
        });
      });
      encMembers.methods.forEach(function (mth) {
        if (['getClass', 'hashCode', 'equals', 'toString'].indexOf(mth.name) !== -1 &&
            !analysis.enclosingClass.methods.some(function (um) { return um.name === mth.name; })) {
          return;
        }
        pushMethodItem(col.push, 'enc_mth', encName, mth, useSnippets, '1_mth_');
      });
    }

    Object.keys(availableClasses).forEach(function (clsName) {
      const cls = availableClasses[clsName];
      const pkgLabel = cls.pkg || 'leetcode';
      const genericHint = cls.typeParams && cls.typeParams.length > 0 ? '<' + cls.typeParams.join(', ') + '>' : '';
      col.push('cls:' + clsName, {
        label: clsName + genericHint,
        filterText: clsName,
        kind: cls.kind === 'interface' ? KIND.INTERFACE : KIND.CLASS,
        detail: pkgLabel,
        documentation: cls.doc || '',
        insertText: clsName,
        isSnippet: false,
        sortText: (pkgLabel === 'leetcode' ? '2_cls_' : '3_cls_') + clsName
      });
    });

    if (useSnippets && stdlib && stdlib.JAVA_SNIPPETS) {
      stdlib.JAVA_SNIPPETS.forEach(function (sn) {
        col.push('snp:' + sn.label, {
          label: sn.label,
          filterText: sn.label,
          kind: KIND.SNIPPET,
          detail: sn.detail,
          documentation: sn.doc,
          insertText: sn.insertText,
          isSnippet: true,
          sortText: '4_snp_' + sn.label
        });
      });
    }

    if (stdlib && stdlib.JAVA_KEYWORDS) {
      stdlib.JAVA_KEYWORDS.forEach(function (kw) {
        col.push('kw:' + kw, {
          label: kw,
          filterText: kw,
          kind: KIND.KEYWORD,
          detail: '',
          documentation: '',
          insertText: kw,
          isSnippet: false,
          sortText: '5_kw_' + kw
        });
      });
    }

    return col.suggestions;
  }

  function getCppCompletions(source, cursorOffset, settings) {
    if (!cppParser || !cppStdlib) return [];
    const linePrefix = extractLinePrefix(source, cursorOffset);
    const analysis = cppParser.analyzeCppCode(source, cursorOffset);
    const availableClasses = buildClassMap(
      analysis,
      cppStdlib.STDLIB_CLASSES,
      cppStdlib.LEETCODE_BUILTIN_FALLBACKS,
      settings
    );
    const useSnippets = settings.enableSnippets !== false;
    const col = createCollector();

    // 1. Member access: `.`, `->`, or `::`
    const access = extractCppMemberAccess(linePrefix);
    if (access) {
      if (access.operator === '::' && access.receiver === 'std') {
        if (settings.enableStdlib !== false) {
          Object.keys(cppStdlib.STDLIB_CLASSES).forEach(function (clsName) {
            const cls = cppStdlib.STDLIB_CLASSES[clsName];
            const gen = cls.typeParams && cls.typeParams.length ? '<' + cls.typeParams.join(', ') + '>' : '';
            col.push('std_cls:' + clsName, {
              label: clsName + gen,
              filterText: clsName,
              kind: KIND.CLASS,
              detail: 'std::' + clsName,
              documentation: cls.doc || '',
              insertText: clsName,
              isSnippet: false,
              sortText: '0_' + clsName
            });
          });
          cppStdlib.STD_FUNCTIONS.forEach(function (fn) {
            pushMethodItem(col.push, 'std_fn', 'std', fn, useSnippets, '1_', KIND.FUNCTION);
          });
          cppStdlib.STD_CONSTANTS.forEach(function (c) {
            col.push('std_c:' + c.name, {
              label: c.name,
              filterText: c.name,
              kind: KIND.FIELD,
              detail: c.type,
              documentation: c.doc || '',
              insertText: c.name,
              isSnippet: false,
              sortText: '1_' + c.name
            });
          });
        }
        return col.suggestions;
      }

      const resolved = cppParser.resolveCppExpression(access.receiver, {
        userClasses: analysis.userClasses,
        scopeVariables: analysis.scopeVariables,
        enclosingClass: analysis.enclosingClass
      });

      if (resolved.typeStr) {
        let targetType = resolved.typeStr;
        if (access.operator === '->') {
          const parsed = parser.parseTypeString(targetType.replace(/\*+$/, '').trim());
          if (parsed.base === 'iterator' && parsed.args.length > 0) {
            targetType = parsed.args[0];
          }
        }
        const members = cppParser.getCppClassMembers(targetType, analysis.userClasses);
        const ownerName = targetType.replace(/\*+$/, '').trim();

        members.fields.forEach(function (fld) {
          if (access.operator === '::' && !fld.isStatic) return;
          if (access.operator !== '::' && fld.isStatic) return;
          col.push('cpp_fld:' + fld.name, {
            label: fld.name,
            filterText: fld.name,
            kind: KIND.FIELD,
            detail: fld.type,
            documentation: fld.doc || '',
            insertText: fld.name,
            isSnippet: false,
            sortText: '0_fld_' + fld.name
          });
        });

        members.methods.forEach(function (mth) {
          if (access.operator === '::' && !mth.isStatic) return;
          pushMethodItem(col.push, 'cpp_mth', ownerName, mth, useSnippets, '0_mth_');
        });
      }
      return col.suggestions;
    }

    // 2. General identifier context
    analysis.scopeVariables.forEach(function (v) {
      col.push('var:' + v.name, {
        label: v.name,
        filterText: v.name,
        kind: KIND.VARIABLE,
        detail: v.type,
        documentation: '`' + v.type + ' ' + v.name + '`',
        insertText: v.name,
        isSnippet: false,
        sortText: '0_var_' + v.name
      });
    });

    if (analysis.enclosingClass) {
      const encName = analysis.enclosingClass.name;
      const encMembers = cppParser.getCppClassMembers(encName, analysis.userClasses);
      encMembers.fields.forEach(function (fld) {
        col.push('enc_fld:' + fld.name, {
          label: fld.name,
          filterText: fld.name,
          kind: KIND.FIELD,
          detail: fld.type,
          documentation: fld.doc || '',
          insertText: fld.name,
          isSnippet: false,
          sortText: '1_fld_' + fld.name
        });
      });
      encMembers.methods.forEach(function (mth) {
        pushMethodItem(col.push, 'enc_mth', encName, mth, useSnippets, '1_mth_');
      });
    }

    Object.keys(availableClasses).forEach(function (clsName) {
      const cls = availableClasses[clsName];
      const pkgLabel = cls.pkg || 'user';
      const gen = cls.typeParams && cls.typeParams.length ? '<' + cls.typeParams.join(', ') + '>' : '';
      col.push('cls:' + clsName, {
        label: clsName + gen,
        filterText: clsName,
        kind: KIND.CLASS,
        detail: pkgLabel,
        documentation: cls.doc || '',
        insertText: clsName,
        isSnippet: false,
        sortText: (pkgLabel === 'leetcode' || pkgLabel === 'user' ? '2_' : '3_') + clsName
      });
    });

    if (settings.enableStdlib !== false) {
      cppStdlib.STD_FUNCTIONS.forEach(function (fn) {
        pushMethodItem(col.push, 'fn', 'std', fn, useSnippets, '3_fn_', KIND.FUNCTION);
      });
      cppStdlib.STD_CONSTANTS.forEach(function (c) {
        col.push('const:' + c.name, {
          label: c.name,
          filterText: c.name,
          kind: KIND.FIELD,
          detail: c.type,
          documentation: c.doc || '',
          insertText: c.name,
          isSnippet: false,
          sortText: '3_c_' + c.name
        });
      });
    }

    if (useSnippets) {
      cppStdlib.CPP_SNIPPETS.forEach(function (sn) {
        col.push('snp:' + sn.label, {
          label: sn.label,
          filterText: sn.label,
          kind: KIND.SNIPPET,
          detail: sn.detail,
          documentation: sn.doc,
          insertText: sn.insertText,
          isSnippet: true,
          sortText: '4_snp_' + sn.label
        });
      });
    }

    cppStdlib.CPP_KEYWORDS.forEach(function (kw) {
      col.push('kw:' + kw, {
        label: kw,
        filterText: kw,
        kind: KIND.KEYWORD,
        detail: '',
        documentation: '',
        insertText: kw,
        isSnippet: false,
        sortText: '5_kw_' + kw
      });
    });

    return col.suggestions;
  }

  function getPythonCompletions(source, cursorOffset, settings) {
    if (!pyParser || !pyStdlib) return [];
    const linePrefix = extractLinePrefix(source, cursorOffset);
    const analysis = pyParser.analyzePythonSource(source, cursorOffset);
    const availableClasses = buildClassMap(
      analysis,
      pyStdlib.STDLIB_CLASSES,
      pyStdlib.LEETCODE_BUILTIN_FALLBACKS,
      settings
    );
    const useSnippets = settings.enableSnippets !== false;
    const col = createCollector();

    // 1. `from <mod> import ...` or `import ...`
    const fromMatch = linePrefix.match(/^\s*from\s+([A-Za-z0-9_.]*)\s+import\s+[A-Za-z0-9_, ]*$/);
    if (fromMatch) {
      const mod = pyStdlib.STDLIB_CLASSES[fromMatch[1]];
      if (mod) {
        (mod.methods || []).forEach(function (mth) {
          col.push('py_imp:' + mth.name, {
            label: mth.name,
            filterText: mth.name,
            kind: KIND.FUNCTION,
            detail: fromMatch[1],
            documentation: mth.doc || '',
            insertText: mth.name,
            isSnippet: false,
            sortText: '0_' + mth.name
          });
        });
        (mod.fields || []).forEach(function (fld) {
          col.push('py_imp_f:' + fld.name, {
            label: fld.name,
            filterText: fld.name,
            kind: KIND.FIELD,
            detail: fromMatch[1],
            documentation: fld.doc || '',
            insertText: fld.name,
            isSnippet: false,
            sortText: '0_' + fld.name
          });
        });
      }
      return col.suggestions;
    }

    const impMatch = linePrefix.match(/^\s*(?:import|from)\s+([A-Za-z0-9_]*)$/);
    if (impMatch) {
      Object.keys(pyStdlib.STDLIB_CLASSES).forEach(function (name) {
        const entry = pyStdlib.STDLIB_CLASSES[name];
        if (entry.kind === 'module') {
          col.push('py_mod:' + name, {
            label: name,
            filterText: name,
            kind: KIND.MODULE,
            detail: 'module',
            documentation: entry.doc || '',
            insertText: name,
            isSnippet: false,
            sortText: '0_' + name
          });
        }
      });
      return col.suggestions;
    }

    // 2. Dot member access
    const dotInfo = extractDotReceiver(linePrefix);
    if (dotInfo) {
      const resolved = pyParser.resolvePythonExpression(dotInfo.receiver, {
        userClasses: analysis.userClasses,
        scopeVariables: analysis.scopeVariables,
        enclosingClass: analysis.enclosingClass
      });

      if (resolved.typeStr) {
        const members = pyParser.getPythonClassMembers(resolved.typeStr, analysis.userClasses);
        members.fields.forEach(function (fld) {
          col.push('py_fld:' + fld.name, {
            label: fld.name,
            filterText: fld.name,
            kind: KIND.FIELD,
            detail: fld.type,
            documentation: fld.doc || '',
            insertText: fld.name,
            isSnippet: false,
            sortText: '0_fld_' + fld.name
          });
        });
        members.methods.forEach(function (mth) {
          pushMethodItem(col.push, 'py_mth', resolved.typeStr, mth, useSnippets, '0_mth_');
        });
      }
      return col.suggestions;
    }

    // 3. General identifier context
    analysis.scopeVariables.forEach(function (v) {
      col.push('var:' + v.name, {
        label: v.name,
        filterText: v.name,
        kind: v.kind === 'function' ? KIND.FUNCTION : KIND.VARIABLE,
        detail: v.type,
        documentation: '`' + v.name + ': ' + v.type + '`',
        insertText: v.name,
        isSnippet: false,
        sortText: '0_var_' + v.name
      });
    });

    (analysis.localFunctions || []).forEach(function (fn) {
      pushMethodItem(col.push, 'lfn', '', fn, useSnippets, '1_fn_', KIND.FUNCTION);
    });

    Object.keys(availableClasses).forEach(function (clsName) {
      const cls = availableClasses[clsName];
      const pkgLabel = cls.pkg || 'user';
      col.push('cls:' + clsName, {
        label: clsName,
        filterText: clsName,
        kind: cls.kind === 'module' ? KIND.MODULE : KIND.CLASS,
        detail: pkgLabel,
        documentation: cls.doc || '',
        insertText: clsName,
        isSnippet: false,
        sortText: (pkgLabel === 'leetcode' || pkgLabel === 'user' ? '2_' : '3_') + clsName
      });
    });

    if (settings.enableStdlib !== false) {
      pyStdlib.BUILTIN_FUNCTIONS.forEach(function (fn) {
        pushMethodItem(col.push, 'bfn', 'builtins', fn, useSnippets, '3_fn_', KIND.FUNCTION);
      });
      // Pre-imported helpers like heappush, bisect_left, etc.
      ['heapq', 'bisect', 'functools'].forEach(function (modName) {
        const mod = pyStdlib.STDLIB_CLASSES[modName];
        if (!mod) return;
        mod.methods.forEach(function (mth) {
          if (pyStdlib.LEETCODE_PREIMPORTED.indexOf(mth.name) !== -1) {
            pushMethodItem(col.push, 'pre', modName, mth, useSnippets, '3_pre_', KIND.FUNCTION);
          }
        });
      });
    }

    if (useSnippets) {
      pyStdlib.PYTHON_SNIPPETS.forEach(function (sn) {
        col.push('snp:' + sn.label, {
          label: sn.label,
          filterText: sn.label,
          kind: KIND.SNIPPET,
          detail: sn.detail,
          documentation: sn.doc,
          insertText: sn.insertText,
          isSnippet: true,
          sortText: '4_snp_' + sn.label
        });
      });
    }

    pyStdlib.PYTHON_KEYWORDS.forEach(function (kw) {
      col.push('kw:' + kw, {
        label: kw,
        filterText: kw,
        kind: KIND.KEYWORD,
        detail: '',
        documentation: '',
        insertText: kw,
        isSnippet: false,
        sortText: '5_kw_' + kw
      });
    });

    return col.suggestions;
  }

  function normalizeLanguage(languageId) {
    if (!languageId) return 'java';
    const lower = String(languageId).toLowerCase();
    if (lower === 'c++' || lower === 'cpp') return 'cpp';
    if (lower === 'python' || lower === 'python3') return 'python';
    return 'java';
  }

  function getCompletions(source, cursorOffset, userSettings, languageId) {
    const lang = normalizeLanguage(languageId);
    const settings = Object.assign({
      enabled: true,
      enableStdlib: true,
      enableLeetCodeHelpers: true,
      enableSnippets: true,
      languages: { java: true, cpp: true, python: true }
    }, userSettings || {});

    if (!settings.enabled) return [];
    if (settings.languages && settings.languages[lang] === false) return [];
    if (isInsideStringOrComment(source, cursorOffset, lang)) return [];

    if (lang === 'cpp') return getCppCompletions(source, cursorOffset, settings);
    if (lang === 'python') return getPythonCompletions(source, cursorOffset, settings);
    return getJavaCompletions(source, cursorOffset, settings);
  }

  function getHoverInfo(source, cursorOffset, word, userSettings, languageId) {
    const lang = normalizeLanguage(languageId);
    const settings = Object.assign({
      enabled: true,
      enableHover: true,
      enableStdlib: true,
      enableLeetCodeHelpers: true,
      languages: { java: true, cpp: true, python: true }
    }, userSettings || {});

    if (!settings.enabled || !settings.enableHover || !word) return null;
    if (settings.languages && settings.languages[lang] === false) return null;

    if (lang === 'cpp' && cppParser && cppStdlib) {
      const analysis = cppParser.analyzeCppCode(source, cursorOffset);
      const classes = buildClassMap(analysis, cppStdlib.STDLIB_CLASSES, cppStdlib.LEETCODE_BUILTIN_FALLBACKS, settings);
      const vDef = analysis.scopeVariables.find(function (v) { return v.name === word; });
      if (vDef) return { title: vDef.type + ' ' + vDef.name, description: 'Local `' + vDef.kind + '` variable' };
      if (classes[word]) return { title: (classes[word].pkg ? classes[word].pkg + '::' : '') + word, description: classes[word].doc || '' };
      const fn = cppStdlib.STD_FUNCTIONS.find(function (f) { return f.name === word; });
      if (fn) return { title: fn.returnType + ' std::' + fn.name + '(' + formatParamsSignature(fn.params) + ')', description: fn.doc || '' };
      return null;
    }

    if (lang === 'python' && pyParser && pyStdlib) {
      const analysis = pyParser.analyzePythonSource(source, cursorOffset);
      const classes = buildClassMap(analysis, pyStdlib.STDLIB_CLASSES, pyStdlib.LEETCODE_BUILTIN_FALLBACKS, settings);
      const vDef = analysis.scopeVariables.find(function (v) { return v.name === word; });
      if (vDef) return { title: vDef.name + ': ' + vDef.type, description: 'Local `' + vDef.kind + '`' };
      if (classes[word]) return { title: word, description: classes[word].doc || '' };
      const bfn = pyStdlib.BUILTIN_FUNCTIONS.find(function (f) { return f.name === word; });
      if (bfn) return { title: 'def ' + bfn.name + '(' + formatParamsSignature(bfn.params) + ') -> ' + bfn.returnType, description: bfn.doc || '' };
      return null;
    }

    // Java hover
    const analysis = parser.analyzeJavaCode(source, cursorOffset);
    const availableClasses = buildClassMap(
      analysis,
      stdlib && stdlib.STDLIB_CLASSES,
      stdlib && stdlib.LEETCODE_BUILTIN_FALLBACKS,
      settings
    );

    const varDef = analysis.scopeVariables.find(function (v) { return v.name === word; });
    if (varDef) {
      return { title: varDef.type + ' ' + varDef.name, description: 'Local `' + varDef.kind + '` variable' };
    }
    if (availableClasses[word]) {
      const cls = availableClasses[word];
      const gen = cls.typeParams && cls.typeParams.length ? '<' + cls.typeParams.join(', ') + '>' : '';
      return { title: (cls.pkg ? cls.pkg + '.' : '') + word + gen, description: cls.doc || '' };
    }
    if (analysis.enclosingClass) {
      const members = parser.getClassMembers(analysis.enclosingClass.name, analysis.userClasses);
      const fld = members.fields.find(function (f) { return f.name === word; });
      if (fld) return { title: fld.type + ' ' + fld.name, description: fld.doc || '' };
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
    extractCppMemberAccess,
    isInsideStringOrComment
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_AC__ = root.__LC_AC__ || {};
    root.__LC_AC__.engine = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
