(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const pyStdlib = isNode
    ? require('../data/pythonStdlib.js')
    : (root.__LC_AC__ && root.__LC_AC__.pythonStdlib);
  const javaParser = isNode
    ? require('./javaParser.js')
    : (root.__LC_AC__ && root.__LC_AC__.parser);

  function normalizePythonType(typeStr) {
    if (!typeStr) return 'Any';
    let s = typeStr.trim();
    // Handle Optional[X] -> X
    const optMatch = s.match(/^Optional\[(.+)\]$/);
    if (optMatch) s = optMatch[1].trim();
    // Map typing aliases to lowercase builtin equivalents
    s = s.replace(/\bList\[/g, 'list[')
      .replace(/\bDict\[/g, 'dict[')
      .replace(/\bSet\[/g, 'set[')
      .replace(/\bTuple\[/g, 'tuple[')
      .replace(/\bDeque\[/g, 'deque[')
      .replace(/\bDefaultDict\[/g, 'defaultdict[');
    if (s === 'List') s = 'list';
    else if (s === 'Dict') s = 'dict';
    else if (s === 'Set') s = 'set';
    else if (s === 'Tuple') s = 'tuple';
    else if (s === 'Deque') s = 'deque';
    else if (s === 'DefaultDict') s = 'defaultdict';
    return s;
  }

  function parsePyTypeString(typeStr) {
    const clean = normalizePythonType(typeStr).replace(/\[/g, '<').replace(/\]/g, '>');
    return javaParser.parseTypeString(clean);
  }

  function extractPythonCommentClasses(source) {
    const lines = source.split(/\r?\n/);
    const commentLines = [];
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^\s*#\s?(.*)$/);
      if (m) {
        commentLines.push(m[1]);
      } else if (commentLines.length > 0 && lines[i].trim() !== '') {
        break;
      }
    }
    const block = commentLines.join('\n');
    if (!/\bclass\s+[A-Za-z_]\w*/.test(block)) return {};
    const parsed = analyzePythonSource(block, block.length, { isLeetCodeHelper: true, skipCommentExtraction: true });
    Object.keys(parsed.userClasses).forEach(function (name) {
      parsed.userClasses[name].isLeetCodeHelper = true;
      parsed.userClasses[name].pkg = 'leetcode';
    });
    return parsed.userClasses;
  }

  function splitTopLevelParams(paramStr) {
    const parts = [];
    let dP = 0, dB = 0;
    let start = 0;
    for (let i = 0; i < paramStr.length; i++) {
      const ch = paramStr[i];
      if (ch === '(') dP++;
      else if (ch === ')') dP = Math.max(0, dP - 1);
      else if (ch === '[') dB++;
      else if (ch === ']') dB = Math.max(0, dB - 1);
      else if (ch === ',' && dP === 0 && dB === 0) {
        parts.push(paramStr.slice(start, i).trim());
        start = i + 1;
      }
    }
    const tail = paramStr.slice(start).trim();
    if (tail) parts.push(tail);
    return parts;
  }

  function inferPythonRhsType(rhs, scopeVars, userClasses, enclosingClass) {
    const clean = (rhs || '').trim();
    if (!clean) return 'Any';
    if (clean.startsWith('"') || clean.startsWith("'") || clean.startsWith('f"') || clean.startsWith("f'")) return 'str';
    if (clean.startsWith('[')) return 'list';
    if (clean.startsWith('{')) {
      if (clean === '{}' || /:/.test(clean)) return 'dict';
      return 'set';
    }
    if (clean.startsWith('(')) return 'tuple';
    if (clean === 'True' || clean === 'False') return 'bool';
    if (/^-?\d+$/.test(clean)) return 'int';
    if (/^-?\d+\.\d+$/.test(clean)) return 'float';
    if (/^(?:collections\.)?deque\b/.test(clean)) return 'deque';
    if (/^(?:collections\.)?Counter\b/.test(clean)) return 'Counter';
    if (/^(?:collections\.)?defaultdict\b/.test(clean)) return 'defaultdict';
    if (/^(?:collections\.)?OrderedDict\b/.test(clean)) return 'OrderedDict';
    if (/^list\(/.test(clean)) return 'list';
    if (/^dict\(/.test(clean)) return 'dict';
    if (/^set\(/.test(clean)) return 'set';
    if (/^tuple\(/.test(clean)) return 'tuple';
    if (/^str\(/.test(clean)) return 'str';
    if (/^int\(/.test(clean)) return 'int';
    if (/^float\(/.test(clean)) return 'float';
    if (/^sorted\(/.test(clean)) return 'list';

    const callMatch = clean.match(/^([A-Za-z_]\w*)\s*\(/);
    if (callMatch && userClasses && userClasses[callMatch[1]]) {
      return callMatch[1];
    }

    return resolvePythonExpression(clean, {
      userClasses: userClasses || {},
      scopeVariables: scopeVars || [],
      enclosingClass: enclosingClass || null
    }).typeStr || 'Any';
  }

  function analyzePythonSource(source, cursorOffset, options) {
    const safeOffset = typeof cursorOffset === 'number' ? cursorOffset : source.length;
    const lines = source.split(/\r?\n/);

    const userClasses = {};
    const imports = [];
    const scopes = [];

    // Compute line start offsets
    const lineOffsets = [0];
    for (let i = 0; i < lines.length - 1; i++) {
      lineOffsets.push(lineOffsets[i] + lines[i].length + 1);
    }

    // Scope stack entries: { indent, kind, startOffset, endOffset, className, methodName, variables }
    const rootScope = {
      indent: -1,
      kind: 'module',
      startOffset: 0,
      endOffset: source.length,
      className: null,
      methodName: null,
      variables: []
    };
    scopes.push(rootScope);
    const stack = [rootScope];

    function activeClass() {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].className && userClasses[stack[i].className]) {
          return userClasses[stack[i].className];
        }
      }
      return null;
    }

    function addVar(scope, name, type, kind, offset) {
      if (!name || name === '_' || name === 'self' || name === 'cls') return;
      scope.variables.push({
        name,
        type: normalizePythonType(type),
        kind,
        offset
      });
    }

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const offset = lineOffsets[i];
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      // Strip inline comment outside strings
      const codeOnly = trimmed.replace(/\s+#.*$/, '');
      const indent = rawLine.search(/\S/);

      // Pop scopes with indent >= current indent
      while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
        const popped = stack.pop();
        popped.endOffset = offset;
      }

      const curScope = stack[stack.length - 1];

      // `import x`, `from x import y`
      const fromMatch = codeOnly.match(/^from\s+([A-Za-z0-9_.]+)\s+import\s+(.+)$/);
      if (fromMatch) {
        fromMatch[2].split(',').forEach(function (part) {
          const item = part.trim().split(/\s+as\s+/);
          const orig = item[0].trim();
          const alias = (item[1] || orig).trim();
          imports.push({ module: fromMatch[1], name: orig, alias });
        });
        continue;
      }
      const impMatch = codeOnly.match(/^import\s+(.+)$/);
      if (impMatch) {
        impMatch[1].split(',').forEach(function (part) {
          const item = part.trim().split(/\s+as\s+/);
          imports.push({ module: item[0].trim(), name: null, alias: (item[1] || item[0]).trim() });
        });
        continue;
      }

      // `class Foo:` or `class Foo(Bar):`
      const classMatch = codeOnly.match(/^class\s+([A-Za-z_]\w*)(?:\(([^)]*)\))?\s*:/);
      if (classMatch) {
        const clsName = classMatch[1];
        const clsInfo = {
          name: clsName,
          pkg: options && options.isLeetCodeHelper ? 'leetcode' : '',
          kind: 'class',
          typeParams: [],
          fields: [],
          methods: [],
          doc: (options && options.isLeetCodeHelper ? 'LeetCode ' : 'User-defined ') + 'class ' + clsName
        };
        userClasses[clsName] = clsInfo;
        const clsScope = {
          indent,
          kind: 'class',
          startOffset: offset,
          endOffset: source.length,
          className: clsName,
          methodName: null,
          variables: []
        };
        scopes.push(clsScope);
        stack.push(clsScope);
        continue;
      }

      // `def method(self, nums: List[int]) -> int:`
      const defMatch = codeOnly.match(/^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*([^:]+))?:/);
      if (defMatch) {
        const fnName = defMatch[1];
        const rawParams = defMatch[2].trim();
        const retType = defMatch[3] ? normalizePythonType(defMatch[3]) : 'Any';
        const parsedParams = [];

        if (rawParams) {
          splitTopLevelParams(rawParams).forEach(function (pStr) {
            const cleanP = pStr.replace(/^\*+/, '').trim();
            if (!cleanP || cleanP === 'self' || cleanP === 'cls') return;
            const eqIdx = cleanP.indexOf('=');
            const noDefault = eqIdx !== -1 ? cleanP.slice(0, eqIdx).trim() : cleanP;
            const defaultVal = eqIdx !== -1 ? cleanP.slice(eqIdx + 1).trim() : '';
            const colonIdx = noDefault.indexOf(':');
            const pName = (colonIdx !== -1 ? noDefault.slice(0, colonIdx) : noDefault).trim();
            let pType = colonIdx !== -1 ? normalizePythonType(noDefault.slice(colonIdx + 1)) : 'Any';
            if (pType === 'Any' && defaultVal && defaultVal !== 'None') {
              pType = inferPythonRhsType(defaultVal, [], userClasses, null);
            }
            if (pName) {
              parsedParams.push({ name: pName, type: pType });
            }
          });
        }

        const encCls = activeClass();
        if (encCls && curScope.kind === 'class') {
          encCls.methods.push({
            name: fnName,
            params: parsedParams,
            returnType: retType,
            doc: 'Method of ' + encCls.name
          });
        } else {
          // Nested function or top-level function visible in enclosing scope
          addVar(curScope, fnName, 'Callable', 'function', offset);
          if (curScope.methods === undefined) curScope.methods = [];
          curScope.methods.push({
            name: fnName,
            params: parsedParams,
            returnType: retType,
            doc: 'Function ' + fnName
          });
        }

        const fnScope = {
          indent,
          kind: 'function',
          startOffset: offset,
          endOffset: source.length,
          className: encCls ? encCls.name : null,
          methodName: fnName,
          variables: []
        };
        parsedParams.forEach(function (p) {
          addVar(fnScope, p.name, p.type, 'param', offset);
        });
        scopes.push(fnScope);
        stack.push(fnScope);
        continue;
      }

      // `for idx, val in enumerate(nums):` or `for x in items:`
      const forMatch = codeOnly.match(/^for\s+(.+?)\s+in\s+(.+?)\s*:/);
      if (forMatch) {
        const targets = forMatch[1].replace(/[()]/g, '').split(',').map(function (s) { return s.trim(); });
        const iterExpr = forMatch[2].trim();
        const scopeVarsNow = collectPyScopeVars(curScope, offset);
        const enc = activeClass();

        if (/^enumerate\s*\(/.test(iterExpr) && targets.length >= 2) {
          addVar(curScope, targets[0], 'int', 'loop', offset);
          const innerExpr = iterExpr.slice(iterExpr.indexOf('(') + 1, iterExpr.lastIndexOf(')')).split(',')[0].trim();
          const innerType = inferPythonRhsType(innerExpr, scopeVarsNow, userClasses, enc);
          addVar(curScope, targets[1], extractPyElementType(innerType) || 'Any', 'loop', offset);
        } else {
          const iterType = inferPythonRhsType(iterExpr, scopeVarsNow, userClasses, enc);
          const elemType = targets.length === 1 ? (extractPyElementType(iterType) || 'Any') : 'Any';
          targets.forEach(function (t) {
            if (/^[A-Za-z_]\w*$/.test(t)) addVar(curScope, t, elemType, 'loop', offset);
          });
        }
        continue;
      }

      // `with expr as var:` / `except Err as e:`
      const asMatch = codeOnly.match(/^(?:with|except)\s+.+\s+as\s+([A-Za-z_]\w*)\s*:/);
      if (asMatch) {
        addVar(curScope, asMatch[1], 'Any', 'local', offset);
        continue;
      }

      // `self.attr = expr` or `self.attr: Type = expr`
      const selfAssign = codeOnly.match(/^self\.([A-Za-z_]\w*)(?:\s*:\s*([^=]+))?\s*=\s*(.+)$/);
      if (selfAssign) {
        const enc = activeClass();
        if (enc) {
          const scopeVarsNow = collectPyScopeVars(curScope, offset);
          let fType = selfAssign[2]
            ? normalizePythonType(selfAssign[2])
            : inferPythonRhsType(selfAssign[3], scopeVarsNow, userClasses, enc);
          if (fType === 'Any') {
            const attrName = selfAssign[1];
            if (attrName === 'next' || attrName === 'prev' || attrName === 'left' ||
                attrName === 'right' || attrName === 'random' || attrName === 'parent') {
              fType = enc.name;
            } else if (attrName === 'neighbors' || attrName === 'children') {
              fType = 'list[' + enc.name + ']';
            }
          }
          if (!enc.fields.some(function (f) { return f.name === selfAssign[1]; })) {
            enc.fields.push({ name: selfAssign[1], type: fType, doc: 'Attribute of ' + enc.name });
          }
        }
        continue;
      }

      // Local variable assignment: `x: Type = expr` or `x = expr` or `a, b = 0, n`
      const assignMatch = codeOnly.match(/^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)(?:\s*:\s*([^=]+))?\s*=\s*(.+)$/);
      if (assignMatch && !codeOnly.startsWith('if ') && !codeOnly.startsWith('elif ') && !codeOnly.startsWith('while ')) {
        const lhsNames = assignMatch[1].split(',').map(function (s) { return s.trim(); });
        const annotType = assignMatch[2] ? normalizePythonType(assignMatch[2]) : null;
        const rhsExpr = assignMatch[3];
        const scopeVarsNow = collectPyScopeVars(curScope, offset);
        const enc = activeClass();
        const inferred = annotType || (lhsNames.length === 1
          ? inferPythonRhsType(rhsExpr, scopeVarsNow, userClasses, enc)
          : 'Any');
        lhsNames.forEach(function (nm) {
          if (/^[A-Za-z_]\w*$/.test(nm)) addVar(curScope, nm, inferred, 'local', offset);
        });
      }
    }

    // Merge comment-extracted LeetCode helper classes unless skipCommentExtraction
    let commentClasses = {};
    if (!(options && options.skipCommentExtraction)) {
      commentClasses = extractPythonCommentClasses(source);
    }
    const mergedClasses = Object.assign({}, commentClasses, userClasses);

    // Find tightest scope containing safeOffset
    let activeScope = rootScope;
    let bestSpan = Infinity;
    for (let i = 0; i < scopes.length; i++) {
      const sc = scopes[i];
      if (safeOffset >= sc.startOffset && safeOffset <= sc.endOffset) {
        const span = sc.endOffset - sc.startOffset;
        if (span <= bestSpan) {
          bestSpan = span;
          activeScope = sc;
        }
      }
    }

    // Collect parent chain scopes by indentation/span
    const visibleVars = [];
    const visibleFns = [];
    const seenVars = new Set();
    for (let i = scopes.length - 1; i >= 0; i--) {
      const sc = scopes[i];
      if (safeOffset >= sc.startOffset && safeOffset <= sc.endOffset) {
        for (let v = sc.variables.length - 1; v >= 0; v--) {
          const item = sc.variables[v];
          if (item.offset <= safeOffset && !seenVars.has(item.name)) {
            seenVars.add(item.name);
            visibleVars.push(item);
          }
        }
        if (sc.methods) {
          sc.methods.forEach(function (fn) { visibleFns.push(fn); });
        }
      }
    }

    const enclosingClass = activeScope.className ? (mergedClasses[activeScope.className] || null) : null;

    return {
      imports,
      userClasses: mergedClasses,
      enclosingClass,
      activeScope,
      scopeVariables: visibleVars,
      localFunctions: visibleFns
    };
  }

  function collectPyScopeVars(scope, offset) {
    if (!scope) return [];
    return (scope.variables || []).filter(function (v) { return v.offset <= offset; });
  }

  function extractPyElementType(typeStr) {
    if (!typeStr) return null;
    const parsed = parsePyTypeString(typeStr);
    if (parsed.base === 'str') return 'str';
    if (parsed.base === 'dict' || parsed.base === 'defaultdict' || parsed.base === 'Counter') {
      return parsed.args[0] || 'Any';
    }
    if (parsed.args.length > 0) return parsed.args[0];
    return null;
  }

  function lookupPythonClass(name, userClasses) {
    if (!name) return null;
    const base = parsePyTypeString(name).base;
    if (userClasses && userClasses[base]) return userClasses[base];
    if (pyStdlib && pyStdlib.STDLIB_CLASSES[base]) return pyStdlib.STDLIB_CLASSES[base];
    if (pyStdlib && pyStdlib.LEETCODE_BUILTIN_FALLBACKS[base]) return pyStdlib.LEETCODE_BUILTIN_FALLBACKS[base];
    return null;
  }

  function getPythonClassMembers(typeStr, userClasses, visited) {
    visited = visited || new Set();
    const parsed = parsePyTypeString(typeStr);
    const cls = lookupPythonClass(parsed.base, userClasses);
    if (!cls) return { classDef: null, fields: [], methods: [] };

    const paramMap = {};
    if (cls.typeParams && parsed.args) {
      for (let i = 0; i < cls.typeParams.length; i++) {
        if (parsed.args[i]) paramMap[cls.typeParams[i]] = parsed.args[i];
      }
    }

    const fields = [];
    const methods = [];
    const seenF = new Set();
    const seenM = new Set();

    function collectFrom(cName, def, pMap) {
      if (!def || visited.has(cName)) return;
      visited.add(cName);
      (def.fields || []).forEach(function (f) {
        if (!seenF.has(f.name)) {
          seenF.add(f.name);
          fields.push({
            name: f.name,
            type: javaParser.substituteGenerics(f.type, pMap),
            doc: f.doc || ''
          });
        }
      });
      (def.methods || []).forEach(function (m) {
        if (!seenM.has(m.name)) {
          seenM.add(m.name);
          methods.push({
            name: m.name,
            params: (m.params || []).map(function (p) {
              return { name: p.name, type: javaParser.substituteGenerics(p.type, pMap) };
            }),
            returnType: javaParser.substituteGenerics(m.returnType, pMap),
            doc: m.doc || ''
          });
        }
      });
      if (def.extends) {
        const sub = javaParser.substituteGenerics(def.extends, pMap);
        const pp = parsePyTypeString(sub);
        const pDef = lookupPythonClass(pp.base, userClasses);
        if (pDef) {
          const nextMap = {};
          (pDef.typeParams || []).forEach(function (tp, idx) {
            if (pp.args[idx]) nextMap[tp] = pp.args[idx];
          });
          collectFrom(pp.base, pDef, nextMap);
        }
      }
    }

    collectFrom(parsed.base, cls, paramMap);
    return { classDef: cls, fields, methods };
  }

  function resolvePythonExpression(exprText, context) {
    const clean = (exprText || '').trim();
    if (!clean) return { typeStr: null };
    const userClasses = context.userClasses || {};
    const scopeVariables = context.scopeVariables || [];
    const enclosingClass = context.enclosingClass || null;

    // Split by `.` at top-level
    const segs = [];
    let dP = 0, dB = 0, inS = false, q = '';
    let start = 0;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inS) {
        if (ch === '\\') i++;
        else if (ch === q) inS = false;
        continue;
      }
      if (ch === '"' || ch === "'") { inS = true; q = ch; continue; }
      if (ch === '(') dP++;
      else if (ch === ')') dP = Math.max(0, dP - 1);
      else if (ch === '[') dB++;
      else if (ch === ']') dB = Math.max(0, dB - 1);
      else if (ch === '.' && dP === 0 && dB === 0) {
        segs.push(clean.slice(start, i).trim());
        start = i + 1;
      }
    }
    const last = clean.slice(start).trim();
    if (last) segs.push(last);
    if (segs.length === 0) return { typeStr: null };

    let curType = null;
    let first = segs[0];
    let hadIndex = false;
    while (first.endsWith(']')) {
      const ob = first.lastIndexOf('[');
      if (ob === -1) break;
      first = first.slice(0, ob).trim();
      hadIndex = true;
    }

    if ((first.startsWith('"') && first.endsWith('"')) || (first.startsWith("'") && first.endsWith("'"))) {
      curType = 'str';
    } else if (first === 'self') {
      curType = enclosingClass ? enclosingClass.name : null;
    } else if (first.endsWith(')')) {
      const callName = first.slice(0, first.indexOf('(')).trim();
      if (lookupPythonClass(callName, userClasses)) {
        curType = callName;
      } else if (enclosingClass) {
        const mems = getPythonClassMembers(enclosingClass.name, userClasses);
        const found = mems.methods.find(function (m) { return m.name === callName; });
        if (found) curType = found.returnType;
      }
    } else {
      const vDef = scopeVariables.find(function (v) { return v.name === first; });
      if (vDef) {
        curType = vDef.type;
      } else if (lookupPythonClass(first, userClasses)) {
        curType = first;
      }
    }

    if (curType && hadIndex) {
      const p = parsePyTypeString(curType);
      if (p.base === 'dict' || p.base === 'defaultdict' || p.base === 'Counter') {
        curType = p.args[1] || 'Any';
      } else if (p.base === 'str') {
        curType = 'str';
      } else if (p.args.length > 0) {
        curType = p.args[0];
      }
    }

    for (let s = 1; s < segs.length && curType; s++) {
      let seg = segs[s];
      let segIdx = false;
      while (seg.endsWith(']')) {
        const ob = seg.lastIndexOf('[');
        if (ob === -1) break;
        seg = seg.slice(0, ob).trim();
        segIdx = true;
      }
      const mems = getPythonClassMembers(curType, userClasses);
      const pIdx = seg.indexOf('(');
      if (pIdx !== -1) {
        const mName = seg.slice(0, pIdx).trim();
        const found = mems.methods.find(function (m) { return m.name === mName; });
        if (!found) { curType = null; break; }
        curType = found.returnType;
      } else {
        const fld = mems.fields.find(function (f) { return f.name === seg; });
        if (!fld) { curType = null; break; }
        curType = fld.type;
      }
      if (curType && segIdx) {
        const p2 = parsePyTypeString(curType);
        curType = p2.args.length > 0 ? (p2.base === 'dict' ? p2.args[1] : p2.args[0]) : curType;
      }
    }

    return { typeStr: curType };
  }

  const exported = {
    analyzePythonSource,
    getPythonClassMembers,
    resolvePythonExpression,
    lookupPythonClass
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_AC__ = root.__LC_AC__ || {};
    root.__LC_AC__.pythonParser = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
