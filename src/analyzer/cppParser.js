(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const cppStdlib = isNode
    ? require('../data/cppStdlib.js')
    : (root.__LC_AC__ && root.__LC_AC__.cppStdlib);
  const javaParser = isNode
    ? require('./javaParser.js')
    : (root.__LC_AC__ && root.__LC_AC__.parser);

  const CPP_CONTROL = new Set([
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'try', 'catch',
    'return', 'throw', 'new', 'delete', 'class', 'struct', 'enum', 'namespace',
    'using', 'typedef', 'template', 'public', 'private', 'protected',
    'break', 'continue', 'goto', 'sizeof', 'decltype'
  ]);

  const CPP_QUALIFIERS = new Set([
    'const', 'constexpr', 'static', 'inline', 'virtual', 'explicit', 'mutable',
    'volatile', 'unsigned', 'signed', 'typename', 'struct', 'class'
  ]);

  function normalizeCppType(typeStr) {
    if (!typeStr) return 'auto';
    let s = typeStr.trim();
    s = s.replace(/\bstd::/g, '');
    s = s.replace(/\bconst\b/g, '').replace(/\s+/g, ' ').trim();
    // Strip trailing reference `&` / `&&`
    s = s.replace(/&+$/, '').trim();
    return s;
  }

  function stripPointerAndRef(typeStr) {
    return normalizeCppType(typeStr).replace(/\*+$/, '').trim();
  }

  function parseCppTypeString(typeStr) {
    const clean = stripPointerAndRef(typeStr);
    return javaParser.parseTypeString(clean);
  }

  function extractLeetCodeCppCommentClasses(comments) {
    const result = {};
    for (let i = 0; i < comments.length; i++) {
      const c = comments[i];
      if (c.kind !== 'block') continue;
      if (!/\b(struct|class)\s+[A-Za-z_]\w*/.test(c.value)) continue;
      const cleaned = c.value
        .replace(/^\/\*\*?/, '')
        .replace(/\*\/$/, '')
        .split(/\r?\n/)
        .map(function (line) { return line.replace(/^\s*\*\s?/, ''); })
        .join('\n');
      const parsed = analyzeCppRaw(javaParser.tokenize(cleaned).tokens, { isLeetCodeHelper: true });
      Object.keys(parsed.classes).forEach(function (name) {
        const cls = parsed.classes[name];
        cls.isLeetCodeHelper = true;
        cls.pkg = 'leetcode';
        result[name] = cls;
      });
    }
    return result;
  }

  function skipQualifiers(tokens, idx) {
    while (idx < tokens.length && tokens[idx].type === 'ident' && CPP_QUALIFIERS.has(tokens[idx].value)) {
      idx++;
    }
    return idx;
  }

  function parseCppTypeTokens(tokens, idx) {
    idx = skipQualifiers(tokens, idx);
    if (idx >= tokens.length) return null;
    const first = tokens[idx];
    if (first.type !== 'ident' || CPP_CONTROL.has(first.value)) return null;

    let base = first.value;
    let cur = idx + 1;

    // Handle `long long`, `long double`
    if (base === 'long' && cur < tokens.length && (tokens[cur].value === 'long' || tokens[cur].value === 'double')) {
      base += ' ' + tokens[cur].value;
      cur++;
    }

    // Namespace `std::vector`
    while (cur + 1 < tokens.length && tokens[cur].value === '::' && tokens[cur + 1].type === 'ident') {
      base += '::' + tokens[cur + 1].value;
      cur += 2;
    }

    // Template args `<...>`
    if (cur < tokens.length && tokens[cur].value === '<') {
      let depth = 1;
      let gen = '<';
      cur++;
      while (cur < tokens.length && depth > 0) {
        const v = tokens[cur].value;
        if (v === '<') depth++;
        else if (v === '>') depth--;
        else if (v === ';' || v === '{' || v === '}') return null;
        if (depth > 0) {
          gen += (v === ',' ? ', ' : v);
        } else {
          gen += '>';
        }
        cur++;
      }
      if (depth !== 0) return null;
      base += gen;
    }

    // Trailing const, *, &
    while (cur < tokens.length && (tokens[cur].value === '*' || tokens[cur].value === '&' || tokens[cur].value === '&&' || tokens[cur].value === 'const')) {
      if (tokens[cur].value !== 'const') base += tokens[cur].value;
      cur++;
    }

    return { typeStr: normalizeCppType(base), nextIdx: cur };
  }

  function findMatching(tokens, openIdx, openCh, closeCh) {
    let depth = 0;
    for (let i = openIdx; i < tokens.length; i++) {
      if (tokens[i].value === openCh) depth++;
      else if (tokens[i].value === closeCh) {
        depth--;
        if (depth === 0) return i;
      }
    }
    return tokens.length - 1;
  }

  function parseCppParams(tokens, openP, closeP) {
    const params = [];
    let i = openP + 1;
    while (i < closeP) {
      const typeRes = parseCppTypeTokens(tokens, i);
      if (!typeRes || typeRes.nextIdx >= closeP) break;
      // Optional pointer/ref before parameter name
      let cur = typeRes.nextIdx;
      let pType = typeRes.typeStr;
      while (cur < closeP && (tokens[cur].value === '*' || tokens[cur].value === '&')) {
        pType += tokens[cur].value;
        cur++;
      }
      if (cur >= closeP || tokens[cur].type !== 'ident') break;
      const nameTok = tokens[cur];
      params.push({
        name: nameTok.value,
        type: pType,
        line: nameTok.line,
        col: nameTok.col,
        offset: nameTok.start
      });
      cur++;
      // Skip default value `= ...` until `,` or `)`
      let depth = 0;
      while (cur < closeP) {
        if (tokens[cur].value === '(' || tokens[cur].value === '<' || tokens[cur].value === '[') depth++;
        else if (tokens[cur].value === ')' || tokens[cur].value === '>' || tokens[cur].value === ']') depth = Math.max(0, depth - 1);
        else if (tokens[cur].value === ',' && depth === 0) {
          cur++;
          break;
        }
        cur++;
      }
      i = cur;
    }
    return params;
  }

  function analyzeCppRaw(tokens, options) {
    const classes = {};
    const scopes = [];
    const typeAliases = {};
    const topFunctions = [];

    function createScope(kind, startOffset, endOffset, extra) {
      const s = Object.assign({ kind, startOffset, endOffset, variables: [] }, extra || {});
      scopes.push(s);
      return s;
    }

    function resolveAlias(t) {
      const clean = normalizeCppType(t);
      return typeAliases[clean] || clean;
    }

    function parseClassBody(startIdx, endIdx, classInfo) {
      let i = startIdx;
      while (i < endIdx) {
        const tok = tokens[i];
        if ((tok.value === 'public' || tok.value === 'private' || tok.value === 'protected') &&
            i + 1 < endIdx && tokens[i + 1].value === ':') {
          i += 2;
          continue;
        }
        if (tok.value === 'struct' || tok.value === 'class') {
          i = parseClassDecl(i, endIdx, classInfo.name);
          continue;
        }
        if (tok.value === 'using' && i + 3 < endIdx && tokens[i + 2].value === '=') {
          const aliasName = tokens[i + 1].value;
          const tRes = parseCppTypeTokens(tokens, i + 3);
          if (tRes) typeAliases[aliasName] = tRes.typeStr;
          while (i < endIdx && tokens[i].value !== ';') i++;
          i++;
          continue;
        }

        // Constructor: ClassName(...)
        if (tok.type === 'ident' && tok.value === classInfo.name && i + 1 < endIdx && tokens[i + 1].value === '(') {
          const closeP = findMatching(tokens, i + 1, '(', ')');
          const params = parseCppParams(tokens, i + 1, closeP);
          classInfo.constructors.push({ params, doc: 'Constructor of ' + classInfo.name });
          let b = closeP + 1;
          while (b < endIdx && tokens[b].value !== '{' && tokens[b].value !== ';') b++;
          if (b < endIdx && tokens[b].value === '{') {
            const closeB = findMatching(tokens, b, '{', '}');
            const cScope = createScope('method', tokens[b].start, tokens[Math.min(closeB, endIdx)].end, {
              className: classInfo.name,
              methodName: classInfo.name
            });
            params.forEach(function (p) {
              cScope.variables.push({ name: p.name, type: resolveAlias(p.type), kind: 'param', offset: p.offset });
            });
            parseBlock(b + 1, Math.min(closeB, endIdx), cScope, classInfo);
            i = closeB + 1;
            continue;
          }
          i = b + 1;
          continue;
        }

        const typeRes = parseCppTypeTokens(tokens, i);
        if (!typeRes || typeRes.nextIdx >= endIdx) {
          i++;
          continue;
        }
        const nameTok = tokens[typeRes.nextIdx];
        if (!nameTok || nameTok.type !== 'ident' || CPP_CONTROL.has(nameTok.value)) {
          i++;
          continue;
        }

        const after = typeRes.nextIdx + 1;
        // Method
        if (after < endIdx && tokens[after].value === '(') {
          const closeP = findMatching(tokens, after, '(', ')');
          const params = parseCppParams(tokens, after, closeP);
          const retType = resolveAlias(typeRes.typeStr);
          classInfo.methods.push({
            name: nameTok.value,
            params: params.map(function (p) { return { name: p.name, type: resolveAlias(p.type) }; }),
            returnType: retType,
            isStatic: false,
            doc: 'Method in ' + classInfo.name
          });
          let b = closeP + 1;
          while (b < endIdx && tokens[b].value !== '{' && tokens[b].value !== ';') b++;
          if (b < endIdx && tokens[b].value === '{') {
            const closeB = findMatching(tokens, b, '{', '}');
            const mScope = createScope('method', tokens[b].start, tokens[Math.min(closeB, endIdx)].end, {
              className: classInfo.name,
              methodName: nameTok.value
            });
            params.forEach(function (p) {
              mScope.variables.push({ name: p.name, type: resolveAlias(p.type), kind: 'param', offset: p.offset });
            });
            parseBlock(b + 1, Math.min(closeB, endIdx), mScope, classInfo);
            i = closeB + 1;
            continue;
          }
          i = b + 1;
          continue;
        }

        // Field
        if (after < endIdx && (tokens[after].value === ';' || tokens[after].value === '=' || tokens[after].value === ',')) {
          let scan = after;
          let curName = nameTok;
          while (scan < endIdx) {
            classInfo.fields.push({
              name: curName.value,
              type: resolveAlias(typeRes.typeStr),
              isStatic: false,
              doc: 'Field of ' + classInfo.name
            });
            while (scan < endIdx && tokens[scan].value !== ',' && tokens[scan].value !== ';') {
              if (tokens[scan].value === '(') scan = findMatching(tokens, scan, '(', ')') + 1;
              else if (tokens[scan].value === '{') scan = findMatching(tokens, scan, '{', '}') + 1;
              else scan++;
            }
            if (scan < endIdx && tokens[scan].value === ',') {
              scan++;
              while (scan < endIdx && (tokens[scan].value === '*' || tokens[scan].value === '&')) scan++;
              if (scan < endIdx && tokens[scan].type === 'ident') {
                curName = tokens[scan];
                scan++;
                continue;
              }
            }
            break;
          }
          i = scan + 1;
          continue;
        }

        i++;
      }
    }

    function parseBlock(startIdx, endIdx, parentScope, classInfo) {
      let i = startIdx;
      while (i < endIdx) {
        const tok = tokens[i];
        if (tok.value === '{') {
          const closeB = findMatching(tokens, i, '{', '}');
          const sub = createScope('block', tok.start, tokens[Math.min(closeB, endIdx)].end, {
            className: classInfo ? classInfo.name : null,
            parent: parentScope
          });
          parseBlock(i + 1, Math.min(closeB, endIdx), sub, classInfo);
          i = closeB + 1;
          continue;
        }

        if (tok.value === 'for' && i + 1 < endIdx && tokens[i + 1].value === '(') {
          const closeP = findMatching(tokens, i + 1, '(', ')');
          const bodyStart = closeP + 1;
          const bodyEndIdx = bodyStart < endIdx && tokens[bodyStart].value === '{'
            ? findMatching(tokens, bodyStart, '{', '}')
            : endIdx;
          const loopScope = createScope('block', tokens[i + 1].start, tokens[Math.min(bodyEndIdx, endIdx)].end, {
            className: classInfo ? classInfo.name : null,
            parent: parentScope
          });
          parseForHeader(i + 2, closeP, loopScope);
          if (bodyStart < endIdx && tokens[bodyStart].value === '{') {
            parseBlock(bodyStart + 1, Math.min(bodyEndIdx, endIdx), loopScope, classInfo);
            i = bodyEndIdx + 1;
            continue;
          }
          i = closeP + 1;
          continue;
        }

        const varNext = tryParseCppVar(i, endIdx, parentScope);
        if (varNext > i) {
          i = varNext;
          continue;
        }
        i++;
      }
    }

    function parseForHeader(startIdx, endIdx, loopScope) {
      let colonIdx = -1;
      let depth = 0;
      for (let k = startIdx; k < endIdx; k++) {
        if (tokens[k].value === '(') depth++;
        else if (tokens[k].value === ')') depth--;
        else if (tokens[k].value === ':' && depth === 0) {
          colonIdx = k;
          break;
        }
      }
      if (colonIdx !== -1) {
        const tRes = parseCppTypeTokens(tokens, startIdx);
        if (tRes && tRes.nextIdx < colonIdx && tokens[tRes.nextIdx].type === 'ident') {
          let vType = resolveAlias(tRes.typeStr);
          if (vType === 'auto') {
            const rhsType = inferCppTypeFromTokens(tokens, colonIdx + 1, endIdx, loopScope);
            vType = extractCppElementType(rhsType) || 'auto';
          }
          loopScope.variables.push({
            name: tokens[tRes.nextIdx].value,
            type: vType,
            kind: 'loop',
            offset: tokens[tRes.nextIdx].start
          });
        }
        return;
      }
      let semi = startIdx;
      while (semi < endIdx && tokens[semi].value !== ';') semi++;
      tryParseCppVar(startIdx, semi, loopScope);
    }

    function inferCppTypeFromTokens(tokens, startIdx, endIdx, scope) {
      if (startIdx >= endIdx) return null;
      const slice = tokens.slice(startIdx, endIdx);
      if (slice[0].type === 'string') return 'string';
      if (slice[0].type === 'char') return 'char';
      if (slice[0].type === 'number') {
        return slice[0].value.indexOf('.') !== -1 ? 'double' : 'int';
      }
      if (slice[0].value === 'true' || slice[0].value === 'false') return 'bool';
      if (slice[0].value === 'new' && slice.length >= 2) {
        const tRes = parseCppTypeTokens(slice, 1);
        if (tRes) return tRes.typeStr + '*';
      }
      const exprText = slice.map(function (t) { return t.value; }).join(' ');
      return resolveCppExpression(exprText, {
        userClasses: classes,
        scopeVariables: collectScopeVars(scope, Infinity),
        enclosingClass: scope && scope.className ? classes[scope.className] : null
      }).typeStr;
    }

    function tryParseCppVar(idx, endIdx, targetScope) {
      const tRes = parseCppTypeTokens(tokens, idx);
      if (!tRes || tRes.nextIdx >= endIdx) return -1;
      const nameTok = tokens[tRes.nextIdx];
      if (!nameTok || nameTok.type !== 'ident' || CPP_CONTROL.has(nameTok.value)) return -1;

      const after = tRes.nextIdx + 1;
      if (after < endIdx) {
        const v = tokens[after].value;
        if (v !== '=' && v !== ';' && v !== ',' && v !== '(' && v !== '{') return -1;
        // Skip function declarations
        if (v === '(' && after + 1 < endIdx && tokens[after + 1].value === ')') {
          // Could be `vector<int> v();` or `void f();` -> let constructor/init pass
        }
      }

      let scan = after;
      let curName = nameTok;
      while (scan <= endIdx) {
        let resolved = resolveAlias(tRes.typeStr);
        let rhsStart = -1;
        let rhsEnd = scan;
        if (scan < endIdx && tokens[scan].value === '=') {
          rhsStart = scan + 1;
          rhsEnd = rhsStart;
          let dP = 0, dB = 0, dA = 0;
          while (rhsEnd < endIdx) {
            const tv = tokens[rhsEnd].value;
            if (tv === '(') dP++;
            else if (tv === ')') dP = Math.max(0, dP - 1);
            else if (tv === '{') dB++;
            else if (tv === '}') dB = Math.max(0, dB - 1);
            else if (tv === '<') dA++;
            else if (tv === '>') dA = Math.max(0, dA - 1);
            else if ((tv === ';' || tv === ',') && dP === 0 && dB === 0 && dA === 0) break;
            rhsEnd++;
          }
          if (resolved === 'auto') {
            resolved = inferCppTypeFromTokens(tokens, rhsStart, rhsEnd, targetScope) || 'auto';
          }
          scan = rhsEnd;
        } else if (scan < endIdx && (tokens[scan].value === '(' || tokens[scan].value === '{')) {
          const closeC = findMatching(tokens, scan, tokens[scan].value, tokens[scan].value === '(' ? ')' : '}');
          scan = closeC + 1;
        }
        targetScope.variables.push({
          name: curName.value,
          type: resolved,
          kind: 'local',
          offset: curName.start
        });
        if (scan < endIdx && tokens[scan].value === ',') {
          scan++;
          while (scan < endIdx && (tokens[scan].value === '*' || tokens[scan].value === '&')) scan++;
          if (scan < endIdx && tokens[scan].type === 'ident') {
            curName = tokens[scan];
            scan++;
            continue;
          }
        }
        break;
      }
      if (scan < endIdx && tokens[scan].value === ';') scan++;
      return scan;
    }

    function parseClassDecl(startIdx, limitIdx, outerName) {
      const kind = tokens[startIdx].value;
      let cur = startIdx + 1;
      if (cur >= limitIdx || tokens[cur].type !== 'ident') return cur;
      const className = tokens[cur].value;
      cur++;
      while (cur < limitIdx && tokens[cur].value !== '{' && tokens[cur].value !== ';') cur++;
      const classInfo = {
        name: className,
        outerClass: outerName || null,
        kind,
        typeParams: [],
        constructors: [],
        fields: [],
        methods: [],
        doc: (options && options.isLeetCodeHelper ? 'LeetCode ' : 'User-defined ') + kind + ' ' + className
      };
      if (cur < limitIdx && tokens[cur].value === '{') {
        const closeB = findMatching(tokens, cur, '{', '}');
        classInfo.bodyStart = tokens[cur].start;
        classInfo.bodyEnd = tokens[Math.min(closeB, limitIdx)].end;
        classes[className] = classInfo;
        parseClassBody(cur + 1, Math.min(closeB, limitIdx), classInfo);
        return closeB + 1;
      }
      return cur + 1;
    }

    let i = 0;
    while (i < tokens.length) {
      const tok = tokens[i];
      if (tok.value === 'struct' || tok.value === 'class') {
        i = parseClassDecl(i, tokens.length, null);
        continue;
      }
      if (tok.value === 'using' && i + 3 < tokens.length && tokens[i + 2].value === '=') {
        const aliasName = tokens[i + 1].value;
        const tRes = parseCppTypeTokens(tokens, i + 3);
        if (tRes) typeAliases[aliasName] = tRes.typeStr;
        while (i < tokens.length && tokens[i].value !== ';') i++;
        i++;
        continue;
      }
      i++;
    }

    return { classes, scopes, typeAliases, topFunctions };
  }

  function extractCppElementType(containerType) {
    if (!containerType) return null;
    const parsed = parseCppTypeString(containerType);
    if (parsed.base === 'unordered_map' || parsed.base === 'map') {
      return 'pair<' + (parsed.args[0] || 'K') + ', ' + (parsed.args[1] || 'V') + '>';
    }
    if (parsed.base === 'string') return 'char';
    if (parsed.args.length > 0) return parsed.args[0];
    return null;
  }

  function collectScopeVars(scope, cursorOffset) {
    const vars = [];
    const seen = new Set();
    let cur = scope;
    while (cur) {
      for (let i = cur.variables.length - 1; i >= 0; i--) {
        const v = cur.variables[i];
        if (v.offset <= cursorOffset && !seen.has(v.name)) {
          seen.add(v.name);
          vars.push(v);
        }
      }
      cur = cur.parent;
    }
    return vars;
  }

  function lookupCppClass(name, userClasses) {
    if (!name) return null;
    const base = parseCppTypeString(name).base;
    if (userClasses && userClasses[base]) return userClasses[base];
    if (cppStdlib && cppStdlib.STDLIB_CLASSES[base]) return cppStdlib.STDLIB_CLASSES[base];
    if (cppStdlib && cppStdlib.LEETCODE_BUILTIN_FALLBACKS[base]) return cppStdlib.LEETCODE_BUILTIN_FALLBACKS[base];
    return null;
  }

  function getCppClassMembers(typeStr, userClasses) {
    const parsed = parseCppTypeString(typeStr);
    const cls = lookupCppClass(parsed.base, userClasses);
    if (!cls) return { classDef: null, fields: [], methods: [] };

    const paramMap = {};
    if (cls.typeParams && parsed.args) {
      for (let i = 0; i < cls.typeParams.length; i++) {
        if (parsed.args[i]) paramMap[cls.typeParams[i]] = parsed.args[i];
      }
    }

    const fields = (cls.fields || []).map(function (f) {
      return {
        name: f.name,
        type: javaParser.substituteGenerics(f.type, paramMap),
        isStatic: Boolean(f.isStatic),
        doc: f.doc || ''
      };
    });

    const methods = (cls.methods || []).map(function (m) {
      return {
        name: m.name,
        params: (m.params || []).map(function (p) {
          return { name: p.name, type: javaParser.substituteGenerics(p.type, paramMap) };
        }),
        returnType: javaParser.substituteGenerics(m.returnType, paramMap),
        isStatic: Boolean(m.isStatic),
        doc: m.doc || ''
      };
    });

    return { classDef: cls, fields, methods };
  }

  // Splits C++ chain supporting `.` and `->` and `::`
  function splitCppChain(expr) {
    const parts = [];
    let dP = 0, dB = 0, dA = 0, inStr = false;
    let start = 0;
    let lastOp = null;
    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      if (inStr) {
        if (ch === '\\') i++;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '(') dP++;
      else if (ch === ')') dP = Math.max(0, dP - 1);
      else if (ch === '[') dB++;
      else if (ch === ']') dB = Math.max(0, dB - 1);
      else if (ch === '<' && dP === 0) dA++;
      else if (ch === '>' && dP === 0 && dA > 0) dA--;
      else if (dP === 0 && dB === 0 && dA === 0) {
        if (ch === '.' || (ch === '-' && expr[i + 1] === '>') || (ch === ':' && expr[i + 1] === ':')) {
          const op = ch === '.' ? '.' : (ch === '-' ? '->' : '::');
          parts.push({ seg: expr.slice(start, i).trim(), op: lastOp });
          lastOp = op;
          if (op.length === 2) i++;
          start = i + 1;
        }
      }
    }
    const tail = expr.slice(start).trim();
    if (tail) parts.push({ seg: tail, op: lastOp });
    return parts;
  }

  function resolveCppExpression(exprText, context) {
    const clean = (exprText || '').trim();
    if (!clean) return { typeStr: null, isStatic: false };
    const userClasses = context.userClasses || {};
    const scopeVariables = context.scopeVariables || [];
    const enclosingClass = context.enclosingClass || null;

    const parts = splitCppChain(clean);
    if (parts.length === 0) return { typeStr: null, isStatic: false };

    let curType = null;
    let isStatic = false;
    let first = parts[0].seg;

    // Handle `std::...`
    if (first === 'std' && parts.length >= 2 && parts[1].op === '::') {
      first = parts[1].seg;
      parts.splice(0, 2, { seg: first, op: null });
    }

    let hadIndex = false;
    while (first.endsWith(']')) {
      const openB = first.lastIndexOf('[');
      if (openB === -1) break;
      first = first.slice(0, openB).trim();
      hadIndex = true;
    }

    if (first === 'this') {
      curType = enclosingClass ? enclosingClass.name + '*' : null;
    } else if (first.endsWith(')')) {
      const mName = first.slice(0, first.indexOf('(')).trim();
      if (enclosingClass) {
        const members = getCppClassMembers(enclosingClass.name, userClasses);
        const found = members.methods.find(function (m) { return m.name === mName; });
        if (found) curType = found.returnType;
      }
    } else {
      const vDef = scopeVariables.find(function (v) { return v.name === first; });
      if (vDef) {
        curType = vDef.type;
      } else if (enclosingClass) {
        const members = getCppClassMembers(enclosingClass.name, userClasses);
        const fDef = members.fields.find(function (f) { return f.name === first; });
        if (fDef) curType = fDef.type;
      }
      if (!curType && lookupCppClass(first, userClasses)) {
        curType = first;
        isStatic = true;
      }
    }

    if (curType && hadIndex) {
      const parsed = parseCppTypeString(curType);
      if (parsed.base === 'unordered_map' || parsed.base === 'map') {
        curType = parsed.args[1] || 'auto';
      } else if (parsed.base === 'string') {
        curType = 'char';
      } else if (parsed.args.length > 0) {
        curType = parsed.args[0];
      }
      isStatic = false;
    }

    for (let i = 1; i < parts.length && curType; i++) {
      let seg = parts[i].seg;
      const op = parts[i].op;
      // Iterator dereference via `->`: `iterator<pair<K, V>>` -> `pair<K, V>`
      if (op === '->') {
        const pCur = parseCppTypeString(curType);
        if (pCur.base === 'iterator' && pCur.args.length > 0) {
          curType = pCur.args[0];
        }
      }
      let segIdx = false;
      while (seg.endsWith(']')) {
        const ob = seg.lastIndexOf('[');
        if (ob === -1) break;
        seg = seg.slice(0, ob).trim();
        segIdx = true;
      }

      const members = getCppClassMembers(curType, userClasses);
      const paren = seg.indexOf('(');
      if (paren !== -1) {
        const mName = seg.slice(0, paren).trim();
        const found = members.methods.find(function (m) { return m.name === mName; });
        if (!found) { curType = null; break; }
        curType = found.returnType;
        isStatic = false;
      } else {
        const fld = members.fields.find(function (f) { return f.name === seg; });
        if (!fld) { curType = null; break; }
        curType = fld.type;
        isStatic = false;
      }

      if (curType && segIdx) {
        const p2 = parseCppTypeString(curType);
        curType = p2.args.length > 0 ? p2.args[0] : curType;
      }
    }

    return { typeStr: curType, isStatic };
  }

  function analyzeCppCode(source, cursorOffset) {
    const safeOffset = typeof cursorOffset === 'number' ? cursorOffset : source.length;
    const { tokens, comments } = javaParser.tokenize(source);
    const parsed = analyzeCppRaw(tokens, {});
    const commentClasses = extractLeetCodeCppCommentClasses(comments);
    const allUserClasses = Object.assign({}, commentClasses, parsed.classes);

    let activeScope = null;
    let bestSpan = Infinity;
    for (let i = 0; i < parsed.scopes.length; i++) {
      const sc = parsed.scopes[i];
      if (safeOffset >= sc.startOffset && safeOffset <= sc.endOffset) {
        const span = sc.endOffset - sc.startOffset;
        if (span < bestSpan) {
          bestSpan = span;
          activeScope = sc;
        }
      }
    }

    let enclosingClass = null;
    if (activeScope && activeScope.className) {
      enclosingClass = allUserClasses[activeScope.className] || null;
    } else {
      Object.keys(parsed.classes).forEach(function (k) {
        const cls = parsed.classes[k];
        if (cls.bodyStart != null && safeOffset >= cls.bodyStart && safeOffset <= cls.bodyEnd) {
          enclosingClass = cls;
        }
      });
    }

    return {
      userClasses: allUserClasses,
      enclosingClass,
      activeScope,
      scopeVariables: collectScopeVars(activeScope, safeOffset)
    };
  }

  const exported = {
    analyzeCppCode,
    getCppClassMembers,
    resolveCppExpression,
    lookupCppClass
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_AC__ = root.__LC_AC__ || {};
    root.__LC_AC__.cppParser = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
