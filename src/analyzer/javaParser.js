(function (root) {
  'use strict';

  const stdlib = (typeof module !== 'undefined' && module.exports)
    ? require('../data/javaStdlib.js')
    : (root.__LC_JAVA_AC__ && root.__LC_JAVA_AC__.stdlib);

  const MODIFIERS = new Set([
    'public', 'private', 'protected', 'static', 'final', 'abstract',
    'synchronized', 'volatile', 'transient', 'native', 'strictfp', 'default'
  ]);

  const CONTROL_KEYWORDS = new Set([
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'try', 'catch',
    'finally', 'return', 'throw', 'throws', 'new', 'import', 'package',
    'class', 'interface', 'enum', 'record', 'extends', 'implements',
    'break', 'continue', 'assert', 'instanceof', 'synchronized'
  ]);

  const PRIMITIVE_SET = new Set(stdlib ? stdlib.PRIMITIVE_TYPES : [
    'int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void'
  ]);

  function tokenize(source) {
    const tokens = [];
    const comments = [];
    const len = source.length;
    let i = 0;
    let line = 1;
    let col = 1;

    function advance(count) {
      for (let k = 0; k < count; k++) {
        if (source[i] === '\n') {
          line++;
          col = 1;
        } else {
          col++;
        }
        i++;
      }
    }

    while (i < len) {
      const ch = source[i];
      const next = source[i + 1];

      // Whitespace
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        advance(1);
        continue;
      }

      const start = i;
      const startLine = line;
      const startCol = col;

      // Line comment
      if (ch === '/' && next === '/') {
        while (i < len && source[i] !== '\n') advance(1);
        comments.push({ kind: 'line', value: source.slice(start, i), start, end: i, line: startLine });
        continue;
      }

      // Block comment
      if (ch === '/' && next === '*') {
        advance(2);
        while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
          advance(1);
        }
        if (i < len) advance(2);
        comments.push({ kind: 'block', value: source.slice(start, i), start, end: i, line: startLine });
        continue;
      }

      // String literal or text block
      if (ch === '"') {
        if (source.slice(i, i + 3) === '"""') {
          advance(3);
          while (i < len && source.slice(i, i + 3) !== '"""') {
            if (source[i] === '\\' && i + 1 < len) advance(2);
            else advance(1);
          }
          if (i < len) advance(3);
        } else {
          advance(1);
          while (i < len && source[i] !== '"' && source[i] !== '\n') {
            if (source[i] === '\\' && i + 1 < len) advance(2);
            else advance(1);
          }
          if (i < len && source[i] === '"') advance(1);
        }
        tokens.push({ type: 'string', value: source.slice(start, i), start, end: i, line: startLine, col: startCol });
        continue;
      }

      // Char literal
      if (ch === '\'') {
        advance(1);
        while (i < len && source[i] !== '\'' && source[i] !== '\n') {
          if (source[i] === '\\' && i + 1 < len) advance(2);
          else advance(1);
        }
        if (i < len && source[i] === '\'') advance(1);
        tokens.push({ type: 'char', value: source.slice(start, i), start, end: i, line: startLine, col: startCol });
        continue;
      }

      // Number literal
      if ((ch >= '0' && ch <= '9') || (ch === '.' && next >= '0' && next <= '9')) {
        while (i < len && /[0-9a-zA-Z_.]/.test(source[i])) {
          if (source[i] === '.' && source[i + 1] === '.') break;
          advance(1);
        }
        tokens.push({ type: 'number', value: source.slice(start, i), start, end: i, line: startLine, col: startCol });
        continue;
      }

      // Identifier / keyword
      if (/[a-zA-Z_$]/.test(ch)) {
        while (i < len && /[a-zA-Z0-9_$]/.test(source[i])) advance(1);
        tokens.push({ type: 'ident', value: source.slice(start, i), start, end: i, line: startLine, col: startCol });
        continue;
      }

      // Multi-char symbols
      if (source.slice(i, i + 3) === '...') {
        advance(3);
        tokens.push({ type: 'symbol', value: '...', start, end: i, line: startLine, col: startCol });
        continue;
      }
      if (ch === '-' && next === '>') {
        advance(2);
        tokens.push({ type: 'symbol', value: '->', start, end: i, line: startLine, col: startCol });
        continue;
      }
      if (ch === ':' && next === ':') {
        advance(2);
        tokens.push({ type: 'symbol', value: '::', start, end: i, line: startLine, col: startCol });
        continue;
      }
      if ((ch === '=' || ch === '!' || ch === '<' || ch === '>') && next === '=') {
        advance(2);
        tokens.push({ type: 'symbol', value: ch + '=', start, end: i, line: startLine, col: startCol });
        continue;
      }
      if ((ch === '&' && next === '&') || (ch === '|' && next === '|') ||
          (ch === '+' && next === '+') || (ch === '-' && next === '-')) {
        advance(2);
        tokens.push({ type: 'symbol', value: ch + ch, start, end: i, line: startLine, col: startCol });
        continue;
      }

      advance(1);
      tokens.push({ type: 'symbol', value: ch, start, end: i, line: startLine, col: startCol });
    }

    return { tokens, comments };
  }

  function splitTopLevelCommas(str) {
    const parts = [];
    let depthAngle = 0;
    let depthParen = 0;
    let depthBracket = 0;
    let start = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '<') depthAngle++;
      else if (ch === '>') depthAngle = Math.max(0, depthAngle - 1);
      else if (ch === '(') depthParen++;
      else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
      else if (ch === '[') depthBracket++;
      else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
      else if (ch === ',' && depthAngle === 0 && depthParen === 0 && depthBracket === 0) {
        parts.push(str.slice(start, i).trim());
        start = i + 1;
      }
    }
    const last = str.slice(start).trim();
    if (last) parts.push(last);
    return parts;
  }

  function parseTypeString(typeStr) {
    if (!typeStr || typeof typeStr !== 'string') {
      return { raw: 'Object', base: 'Object', args: [], arrayDims: 0 };
    }
    let clean = typeStr.trim().replace(/\s+/g, ' ');
    if (clean.endsWith('...')) {
      clean = clean.slice(0, -3).trim() + '[]';
    }
    let arrayDims = 0;
    while (clean.endsWith('[]')) {
      arrayDims++;
      clean = clean.slice(0, -2).trim();
    }
    const ltIdx = clean.indexOf('<');
    if (ltIdx === -1) {
      return { raw: typeStr.trim(), base: clean, args: [], arrayDims };
    }
    const gtIdx = clean.lastIndexOf('>');
    const base = clean.slice(0, ltIdx).trim();
    const inner = gtIdx > ltIdx ? clean.slice(ltIdx + 1, gtIdx).trim() : '';
    const args = inner ? splitTopLevelCommas(inner) : [];
    return { raw: typeStr.trim(), base, args, arrayDims };
  }

  function substituteGenerics(typeStr, typeParamMap) {
    if (!typeStr || !typeParamMap || Object.keys(typeParamMap).length === 0) {
      return typeStr;
    }
    const parsed = parseTypeString(typeStr);
    const suffix = '[]'.repeat(parsed.arrayDims);

    if (parsed.args.length === 0 && Object.prototype.hasOwnProperty.call(typeParamMap, parsed.base)) {
      const mapped = typeParamMap[parsed.base];
      if (!mapped) return typeStr;
      return mapped + suffix;
    }

    if (parsed.args.length > 0) {
      const mappedArgs = parsed.args.map(function (arg) {
        const trimmed = arg.trim();
        if (trimmed.startsWith('? extends ')) {
          return '? extends ' + substituteGenerics(trimmed.slice(10), typeParamMap);
        }
        if (trimmed.startsWith('? super ')) {
          return '? super ' + substituteGenerics(trimmed.slice(8), typeParamMap);
        }
        return substituteGenerics(trimmed, typeParamMap);
      });
      return parsed.base + '<' + mappedArgs.join(', ') + '>' + suffix;
    }

    return parsed.base + suffix;
  }

  function skipAnnotations(tokens, idx) {
    while (idx < tokens.length && tokens[idx].value === '@') {
      idx++;
      if (idx < tokens.length && tokens[idx].type === 'ident') {
        idx++;
        while (idx + 1 < tokens.length && tokens[idx].value === '.' && tokens[idx + 1].type === 'ident') {
          idx += 2;
        }
        if (idx < tokens.length && tokens[idx].value === '(') {
          let depth = 1;
          idx++;
          while (idx < tokens.length && depth > 0) {
            if (tokens[idx].value === '(') depth++;
            else if (tokens[idx].value === ')') depth--;
            idx++;
          }
        }
      }
    }
    return idx;
  }

  function skipModifiers(tokens, idx) {
    while (idx < tokens.length) {
      idx = skipAnnotations(tokens, idx);
      if (idx < tokens.length && tokens[idx].type === 'ident' && MODIFIERS.has(tokens[idx].value)) {
        idx++;
      } else {
        break;
      }
    }
    return idx;
  }

  // Parses a type starting at tokens[idx]; returns { typeStr, nextIdx } or null
  function parseTypeTokens(tokens, idx) {
    if (idx >= tokens.length) return null;
    const first = tokens[idx];
    if (first.type !== 'ident' || CONTROL_KEYWORDS.has(first.value)) return null;

    let typeStr = first.value;
    let cur = idx + 1;

    // Qualified name e.g. Map.Entry or java.util.List
    while (cur + 1 < tokens.length && tokens[cur].value === '.' && tokens[cur + 1].type === 'ident') {
      typeStr += '.' + tokens[cur + 1].value;
      cur += 2;
    }

    // Generics <...>
    if (cur < tokens.length && tokens[cur].value === '<') {
      let depth = 1;
      let genStr = '<';
      cur++;
      while (cur < tokens.length && depth > 0) {
        const val = tokens[cur].value;
        if (val === '<') depth++;
        else if (val === '>') depth--;
        else if (val === ';' || val === '{' || val === '}') {
          return null; // Not a valid type, probably a comparison like a < b
        }
        if (depth > 0) {
          genStr += (val === ',' ? ', ' : val === 'extends' || val === 'super' ? ' ' + val + ' ' : val);
        } else {
          genStr += '>';
        }
        cur++;
      }
      if (depth !== 0) return null;
      typeStr += genStr.replace(/\s+/g, ' ');
    }

    // Array dimensions [][]
    while (cur + 1 < tokens.length && tokens[cur].value === '[' && tokens[cur + 1].value === ']') {
      typeStr += '[]';
      cur += 2;
    }

    // Varargs ...
    if (cur < tokens.length && tokens[cur].value === '...') {
      typeStr += '[]';
      cur++;
    }

    return { typeStr, nextIdx: cur };
  }

  function findMatchingParen(tokens, openIdx) {
    let depth = 0;
    for (let i = openIdx; i < tokens.length; i++) {
      if (tokens[i].value === '(') depth++;
      else if (tokens[i].value === ')') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function findMatchingBrace(tokens, openIdx) {
    let depth = 0;
    for (let i = openIdx; i < tokens.length; i++) {
      if (tokens[i].value === '{') depth++;
      else if (tokens[i].value === '}') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return tokens.length - 1;
  }

  function parseParameterList(tokens, openParenIdx, closeParenIdx) {
    const params = [];
    let i = openParenIdx + 1;
    while (i < closeParenIdx) {
      i = skipModifiers(tokens, i);
      if (i >= closeParenIdx) break;
      const typeRes = parseTypeTokens(tokens, i);
      if (!typeRes || typeRes.nextIdx >= closeParenIdx) break;
      const nameTok = tokens[typeRes.nextIdx];
      if (nameTok.type !== 'ident') break;
      let paramType = typeRes.typeStr;
      let next = typeRes.nextIdx + 1;
      while (next + 1 < closeParenIdx && tokens[next].value === '[' && tokens[next + 1].value === ']') {
        paramType += '[]';
        next += 2;
      }
      params.push({
        name: nameTok.value,
        type: paramType,
        line: nameTok.line,
        col: nameTok.col,
        offset: nameTok.start
      });
      i = next;
      if (i < closeParenIdx && tokens[i].value === ',') i++;
    }
    return params;
  }

  function parseGenericTypeParams(tokens, idx) {
    if (idx >= tokens.length || tokens[idx].value !== '<') {
      return { typeParams: [], nextIdx: idx };
    }
    let depth = 1;
    let cur = idx + 1;
    const raw = [];
    while (cur < tokens.length && depth > 0) {
      if (tokens[cur].value === '<') depth++;
      else if (tokens[cur].value === '>') depth--;
      if (depth > 0) raw.push(tokens[cur].value);
      cur++;
    }
    const parts = splitTopLevelCommas(raw.join(' '));
    const typeParams = parts.map(function (p) { return p.split(/\s+/)[0]; }).filter(Boolean);
    return { typeParams, nextIdx: cur };
  }

  function extractLeetCodeCommentClasses(comments) {
    const commentClasses = {};
    for (let i = 0; i < comments.length; i++) {
      const c = comments[i];
      if (c.kind !== 'block') continue;
      if (!/\b(class|interface)\s+[A-Za-z_]\w*/.test(c.value)) continue;
      // Strip /*, */, and leading * on each line
      const cleaned = c.value
        .replace(/^\/\*\*?/, '')
        .replace(/\*\/$/, '')
        .split(/\r?\n/)
        .map(function (line) { return line.replace(/^\s*\*\s?/, ''); })
        .join('\n');
      const parsed = analyzeRawTokens(tokenize(cleaned).tokens, cleaned, { isLeetCodeHelper: true });
      const names = Object.keys(parsed.classes);
      for (let j = 0; j < names.length; j++) {
        const cls = parsed.classes[names[j]];
        cls.isLeetCodeHelper = true;
        cls.pkg = 'leetcode';
        commentClasses[names[j]] = cls;
      }
    }
    return commentClasses;
  }

  function analyzeRawTokens(tokens, source, options) {
    const imports = [];
    const classes = {};
    const scopes = [];

    function createScope(kind, startOffset, endOffset, extra) {
      const scope = Object.assign({
        kind,
        startOffset,
        endOffset,
        variables: []
      }, extra || {});
      scopes.push(scope);
      return scope;
    }

    function parseClassMemberList(startIdx, endIdx, classInfo) {
      let i = startIdx;
      while (i < endIdx) {
        const modStart = i;
        let isStatic = false;
        let hasModifier = false;
        let cur = i;
        while (cur < endIdx) {
          cur = skipAnnotations(tokens, cur);
          if (cur < endIdx && tokens[cur].type === 'ident' && MODIFIERS.has(tokens[cur].value)) {
            if (tokens[cur].value === 'static') isStatic = true;
            hasModifier = true;
            cur++;
          } else {
            break;
          }
        }
        i = cur;
        if (i >= endIdx) break;

        // Static initializer block: static { ... }
        if (tokens[i].value === '{') {
          const closeB = findMatchingBrace(tokens, i);
          const bodyScope = createScope('block', tokens[i].start, tokens[Math.min(closeB, endIdx)].end, {
            className: classInfo.name
          });
          parseBlockStatements(i + 1, Math.min(closeB, endIdx), bodyScope, classInfo);
          i = closeB + 1;
          continue;
        }

        // Nested class/interface/enum/record
        if (tokens[i].type === 'ident' &&
            (tokens[i].value === 'class' || tokens[i].value === 'interface' ||
             tokens[i].value === 'enum' || tokens[i].value === 'record')) {
          i = parseClassDeclaration(i, endIdx, classInfo.name);
          continue;
        }

        // Method-level generic params: <T> ReturnType name(...)
        if (tokens[i].value === '<') {
          const gp = parseGenericTypeParams(tokens, i);
          i = gp.nextIdx;
        }

        // Constructor: ClassName(...)
        if (tokens[i] && tokens[i].type === 'ident' && tokens[i].value === classInfo.name &&
            i + 1 < endIdx && tokens[i + 1].value === '(') {
          const openP = i + 1;
          const closeP = findMatchingParen(tokens, openP);
          if (closeP !== -1) {
            const params = parseParameterList(tokens, openP, closeP);
            classInfo.constructors.push({ params, doc: 'Constructor of ' + classInfo.name });
            let bodyStartIdx = closeP + 1;
            while (bodyStartIdx < endIdx && tokens[bodyStartIdx].value !== '{' && tokens[bodyStartIdx].value !== ';') {
              bodyStartIdx++;
            }
            if (bodyStartIdx < endIdx && tokens[bodyStartIdx].value === '{') {
              const closeB = findMatchingBrace(tokens, bodyStartIdx);
              const ctorScope = createScope('method', tokens[bodyStartIdx].start, tokens[Math.min(closeB, endIdx)].end, {
                className: classInfo.name,
                methodName: classInfo.name
              });
              for (let p = 0; p < params.length; p++) {
                ctorScope.variables.push({
                  name: params[p].name,
                  type: params[p].type,
                  kind: 'param',
                  line: params[p].line,
                  col: params[p].col,
                  offset: params[p].offset
                });
              }
              parseBlockStatements(bodyStartIdx + 1, Math.min(closeB, endIdx), ctorScope, classInfo);
              i = closeB + 1;
              continue;
            }
          }
        }

        // Field or Method: Type name ...
        const typeRes = parseTypeTokens(tokens, i);
        if (!typeRes || typeRes.nextIdx >= endIdx) {
          i++;
          continue;
        }
        const nameTok = tokens[typeRes.nextIdx];
        if (!nameTok || nameTok.type !== 'ident' || CONTROL_KEYWORDS.has(nameTok.value)) {
          i++;
          continue;
        }

        let afterName = typeRes.nextIdx + 1;
        // Handle C-style array brackets on field/method name: int nums[]
        let resolvedType = typeRes.typeStr;
        while (afterName + 1 < endIdx && tokens[afterName].value === '[' && tokens[afterName + 1].value === ']') {
          resolvedType += '[]';
          afterName += 2;
        }

        // Method declaration: Type name(...)
        if (afterName < endIdx && tokens[afterName].value === '(') {
          const closeP = findMatchingParen(tokens, afterName);
          if (closeP !== -1) {
            const params = parseParameterList(tokens, afterName, closeP);
            const methodInfo = {
              name: nameTok.value,
              params,
              returnType: resolvedType,
              isStatic,
              line: nameTok.line,
              doc: 'Method in ' + classInfo.name
            };
            classInfo.methods.push(methodInfo);

            let bodyStartIdx = closeP + 1;
            while (bodyStartIdx < endIdx && tokens[bodyStartIdx].value !== '{' && tokens[bodyStartIdx].value !== ';') {
              bodyStartIdx++;
            }
            if (bodyStartIdx < endIdx && tokens[bodyStartIdx].value === '{') {
              const closeB = findMatchingBrace(tokens, bodyStartIdx);
              const methodScope = createScope('method', tokens[bodyStartIdx].start, tokens[Math.min(closeB, endIdx)].end, {
                className: classInfo.name,
                methodName: nameTok.value
              });
              for (let p = 0; p < params.length; p++) {
                methodScope.variables.push({
                  name: params[p].name,
                  type: params[p].type,
                  kind: 'param',
                  line: params[p].line,
                  col: params[p].col,
                  offset: params[p].offset
                });
              }
              parseBlockStatements(bodyStartIdx + 1, Math.min(closeB, endIdx), methodScope, classInfo);
              i = closeB + 1;
              continue;
            } else {
              i = bodyStartIdx + 1;
              continue;
            }
          }
        }

        // Field declaration: Type name [= ...], name2 [= ...];
        if (afterName < endIdx && (tokens[afterName].value === ';' || tokens[afterName].value === '=' || tokens[afterName].value === ',')) {
          let curVarTok = nameTok;
          let curType = resolvedType;
          let scan = afterName;
          while (scan < endIdx) {
            let inferredType = curType;
            if (tokens[scan] && tokens[scan].value === '=') {
              const rhsStart = scan + 1;
              const rhsEnd = findStatementExprEnd(tokens, rhsStart, endIdx);
              if (inferredType === 'var') {
                inferredType = inferTypeFromTokens(tokens, rhsStart, rhsEnd, null, classes) || 'Object';
              }
              scan = rhsEnd;
            }
            classInfo.fields.push({
              name: curVarTok.value,
              type: inferredType,
              isStatic,
              line: curVarTok.line,
              doc: 'Field of ' + classInfo.name
            });
            if (scan < endIdx && tokens[scan].value === ',') {
              scan++;
              if (scan < endIdx && tokens[scan].type === 'ident') {
                curVarTok = tokens[scan];
                curType = typeRes.typeStr;
                scan++;
                while (scan + 1 < endIdx && tokens[scan].value === '[' && tokens[scan + 1].value === ']') {
                  curType += '[]';
                  scan += 2;
                }
                continue;
              }
            }
            break;
          }
          while (scan < endIdx && tokens[scan].value !== ';') {
            if (tokens[scan].value === '{') {
              scan = findMatchingBrace(tokens, scan) + 1;
            } else {
              scan++;
            }
          }
          i = scan + 1;
          continue;
        }

        i = hasModifier ? modStart + 1 : i + 1;
      }
    }

    function findStatementExprEnd(tokens, startIdx, limitIdx) {
      let depthParen = 0;
      let depthBrace = 0;
      let depthBracket = 0;
      let i = startIdx;
      while (i < limitIdx) {
        const v = tokens[i].value;
        if (v === '(') depthParen++;
        else if (v === ')') {
          if (depthParen === 0) break;
          depthParen--;
        } else if (v === '{') depthBrace++;
        else if (v === '}') {
          if (depthBrace === 0) break;
          depthBrace--;
        } else if (v === '[') depthBracket++;
        else if (v === ']') {
          if (depthBracket === 0) break;
          depthBracket--;
        } else if ((v === ';' || v === ',') && depthParen === 0 && depthBrace === 0 && depthBracket === 0) {
          break;
        }
        i++;
      }
      return i;
    }

    function parseBlockStatements(startIdx, endIdx, parentScope, classInfo) {
      let i = startIdx;
      while (i < endIdx) {
        const tok = tokens[i];

        // Nested block
        if (tok.value === '{') {
          const closeB = findMatchingBrace(tokens, i);
          const subScope = createScope('block', tok.start, tokens[Math.min(closeB, endIdx)].end, {
            className: classInfo.name,
            parent: parentScope
          });
          parseBlockStatements(i + 1, Math.min(closeB, endIdx), subScope, classInfo);
          i = closeB + 1;
          continue;
        }

        // Local class
        if (tok.type === 'ident' && (tok.value === 'class' || tok.value === 'record')) {
          i = parseClassDeclaration(i, endIdx, classInfo.name);
          continue;
        }

        // for (...) { ... } or for (...) stmt
        if (tok.type === 'ident' && tok.value === 'for' && i + 1 < endIdx && tokens[i + 1].value === '(') {
          const openP = i + 1;
          const closeP = findMatchingParen(tokens, openP);
          if (closeP !== -1) {
            let bodyStart = closeP + 1;
            let bodyEndOffset = parentScope.endOffset;
            let bodyCloseIdx = endIdx;
            if (bodyStart < endIdx && tokens[bodyStart].value === '{') {
              bodyCloseIdx = findMatchingBrace(tokens, bodyStart);
              bodyEndOffset = tokens[Math.min(bodyCloseIdx, endIdx)].end;
            }
            const loopScope = createScope('block', tokens[openP].start, bodyEndOffset, {
              className: classInfo.name,
              parent: parentScope
            });
            parseForHeader(openP + 1, closeP, loopScope);
            if (bodyStart < endIdx && tokens[bodyStart].value === '{') {
              parseBlockStatements(bodyStart + 1, Math.min(bodyCloseIdx, endIdx), loopScope, classInfo);
              i = bodyCloseIdx + 1;
              continue;
            } else {
              // Single statement loop without braces: parse up to ;
              let stmtEnd = bodyStart;
              while (stmtEnd < endIdx && tokens[stmtEnd].value !== ';') stmtEnd++;
              if (stmtEnd < endIdx) loopScope.endOffset = tokens[stmtEnd].end;
              parseBlockStatements(bodyStart, Math.min(stmtEnd + 1, endIdx), loopScope, classInfo);
              i = stmtEnd + 1;
              continue;
            }
          }
        }

        // catch (Exception e) { ... }
        if (tok.type === 'ident' && tok.value === 'catch' && i + 1 < endIdx && tokens[i + 1].value === '(') {
          const openP = i + 1;
          const closeP = findMatchingParen(tokens, openP);
          if (closeP !== -1) {
            const bodyStart = closeP + 1;
            if (bodyStart < endIdx && tokens[bodyStart].value === '{') {
              const closeB = findMatchingBrace(tokens, bodyStart);
              const catchScope = createScope('block', tokens[openP].start, tokens[Math.min(closeB, endIdx)].end, {
                className: classInfo.name,
                parent: parentScope
              });
              const params = parseParameterList(tokens, openP, closeP);
              for (let p = 0; p < params.length; p++) {
                catchScope.variables.push({
                  name: params[p].name,
                  type: params[p].type,
                  kind: 'catch',
                  line: params[p].line,
                  col: params[p].col,
                  offset: params[p].offset
                });
              }
              parseBlockStatements(bodyStart + 1, Math.min(closeB, endIdx), catchScope, classInfo);
              i = closeB + 1;
              continue;
            }
          }
        }

        // try (Resource r = ...) { ... }
        if (tok.type === 'ident' && tok.value === 'try' && i + 1 < endIdx && tokens[i + 1].value === '(') {
          const openP = i + 1;
          const closeP = findMatchingParen(tokens, openP);
          if (closeP !== -1) {
            const bodyStart = closeP + 1;
            const closeB = bodyStart < endIdx && tokens[bodyStart].value === '{'
              ? findMatchingBrace(tokens, bodyStart)
              : endIdx;
            const tryScope = createScope('block', tokens[openP].start, tokens[Math.min(closeB, endIdx)].end, {
              className: classInfo.name,
              parent: parentScope
            });
            parseVariableDeclarationsInRange(openP + 1, closeP, tryScope);
            if (bodyStart < endIdx && tokens[bodyStart].value === '{') {
              parseBlockStatements(bodyStart + 1, Math.min(closeB, endIdx), tryScope, classInfo);
              i = closeB + 1;
              continue;
            }
          }
        }

        // Local variable declaration: [final] Type var1 [= ...], var2 [= ...];
        const varParsed = tryParseLocalVar(i, endIdx, parentScope);
        if (varParsed > i) {
          i = varParsed;
          continue;
        }

        i++;
      }
    }

    function parseForHeader(startIdx, endIdx, loopScope) {
      // Check for enhanced for: Type var : iterableExpr
      let colonIdx = -1;
      let depthParen = 0;
      for (let k = startIdx; k < endIdx; k++) {
        if (tokens[k].value === '(') depthParen++;
        else if (tokens[k].value === ')') depthParen--;
        else if (tokens[k].value === ':' && depthParen === 0) {
          colonIdx = k;
          break;
        }
      }
      if (colonIdx !== -1) {
        let cur = skipModifiers(tokens, startIdx);
        const typeRes = parseTypeTokens(tokens, cur);
        if (typeRes && typeRes.nextIdx < colonIdx) {
          const varTok = tokens[typeRes.nextIdx];
          if (varTok && varTok.type === 'ident') {
            let varType = typeRes.typeStr;
            if (varType === 'var') {
              const iterableType = inferTypeFromTokens(tokens, colonIdx + 1, endIdx, loopScope, classes);
              varType = extractElementType(iterableType) || 'Object';
            }
            loopScope.variables.push({
              name: varTok.value,
              type: varType,
              kind: 'loop',
              line: varTok.line,
              col: varTok.col,
              offset: varTok.start
            });
          }
        }
        return;
      }

      // Standard for (int i = 0, j = n - 1; ...; ...)
      let semiIdx = startIdx;
      while (semiIdx < endIdx && tokens[semiIdx].value !== ';') semiIdx++;
      parseVariableDeclarationsInRange(startIdx, semiIdx, loopScope);
    }

    function parseVariableDeclarationsInRange(startIdx, endIdx, targetScope) {
      let i = startIdx;
      while (i < endIdx) {
        const next = tryParseLocalVar(i, endIdx, targetScope);
        if (next > i) i = next;
        else i++;
      }
    }

    function tryParseLocalVar(idx, endIdx, targetScope) {
      let cur = skipModifiers(tokens, idx);
      if (cur >= endIdx) return -1;
      const first = tokens[cur];
      if (first.type !== 'ident' || CONTROL_KEYWORDS.has(first.value)) return -1;

      // Avoid misidentifying method calls or assignments like `x = 1;` or `foo(a);`
      const typeRes = parseTypeTokens(tokens, cur);
      if (!typeRes || typeRes.nextIdx >= endIdx) return -1;
      const nameTok = tokens[typeRes.nextIdx];
      if (!nameTok || nameTok.type !== 'ident' || CONTROL_KEYWORDS.has(nameTok.value)) return -1;

      let afterName = typeRes.nextIdx + 1;
      let baseType = typeRes.typeStr;
      while (afterName + 1 < endIdx && tokens[afterName].value === '[' && tokens[afterName + 1].value === ']') {
        baseType += '[]';
        afterName += 2;
      }

      // Must be followed by '=', ';', ',', or ')' (in incomplete/for-each/try) or EOF
      if (afterName < endIdx) {
        const nextVal = tokens[afterName].value;
        if (nextVal !== '=' && nextVal !== ';' && nextVal !== ',') {
          return -1;
        }
      }

      let scan = afterName;
      let curVarTok = nameTok;
      let curType = baseType;
      while (scan <= endIdx) {
        let resolved = curType;
        if (scan < endIdx && tokens[scan].value === '=') {
          const rhsStart = scan + 1;
          const rhsEnd = findStatementExprEnd(tokens, rhsStart, endIdx);
          if (resolved === 'var') {
            resolved = inferTypeFromTokens(tokens, rhsStart, rhsEnd, targetScope, classes) || 'Object';
          }
          scan = rhsEnd;
        }
        targetScope.variables.push({
          name: curVarTok.value,
          type: resolved,
          kind: 'local',
          line: curVarTok.line,
          col: curVarTok.col,
          offset: curVarTok.start
        });
        if (scan < endIdx && tokens[scan].value === ',') {
          scan++;
          if (scan < endIdx && tokens[scan].type === 'ident') {
            curVarTok = tokens[scan];
            curType = typeRes.typeStr;
            scan++;
            while (scan + 1 < endIdx && tokens[scan].value === '[' && tokens[scan + 1].value === ']') {
              curType += '[]';
              scan += 2;
            }
            continue;
          }
        }
        break;
      }

      if (scan < endIdx && tokens[scan].value === ';') scan++;
      return scan;
    }

    function parseClassDeclaration(startIdx, limitIdx, outerClassName) {
      const kindTok = tokens[startIdx];
      const kind = kindTok ? kindTok.value : 'class';
      let cur = startIdx + 1;
      if (cur >= limitIdx || tokens[cur].type !== 'ident') return cur;
      const nameTok = tokens[cur];
      const className = nameTok.value;
      cur++;

      const gp = parseGenericTypeParams(tokens, cur);
      cur = gp.nextIdx;

      const classInfo = {
        name: className,
        outerClass: outerClassName || null,
        kind,
        typeParams: gp.typeParams,
        extends: 'Object',
        implements: [],
        constructors: [],
        fields: [],
        methods: [],
        line: nameTok.line,
        doc: (options && options.isLeetCodeHelper ? 'LeetCode ' : 'User-defined ') + kind + ' ' + className
      };

      // Record header: record Point(int x, int y) { ... }
      if (kind === 'record' && cur < limitIdx && tokens[cur].value === '(') {
        const closeP = findMatchingParen(tokens, cur);
        if (closeP !== -1) {
          const components = parseParameterList(tokens, cur, closeP);
          classInfo.constructors.push({ params: components, doc: 'Canonical constructor of ' + className });
          for (let c = 0; c < components.length; c++) {
            classInfo.fields.push({
              name: components[c].name,
              type: components[c].type,
              isStatic: false,
              doc: 'Record component'
            });
            classInfo.methods.push({
              name: components[c].name,
              params: [],
              returnType: components[c].type,
              isStatic: false,
              doc: 'Record accessor for ' + components[c].name
            });
          }
          cur = closeP + 1;
        }
      }

      // extends / implements
      while (cur < limitIdx && tokens[cur].value !== '{') {
        if (tokens[cur].value === 'extends') {
          cur++;
          const extType = parseTypeTokens(tokens, cur);
          if (extType) {
            classInfo.extends = extType.typeStr;
            cur = extType.nextIdx;
            continue;
          }
        } else if (tokens[cur].value === 'implements') {
          cur++;
          while (cur < limitIdx && tokens[cur].value !== '{') {
            const implType = parseTypeTokens(tokens, cur);
            if (implType) {
              classInfo.implements.push(implType.typeStr);
              cur = implType.nextIdx;
              if (cur < limitIdx && tokens[cur].value === ',') cur++;
            } else {
              cur++;
            }
          }
          continue;
        }
        cur++;
      }

      if (cur < limitIdx && tokens[cur].value === '{') {
        const closeB = findMatchingBrace(tokens, cur);
        classInfo.bodyStart = tokens[cur].start;
        classInfo.bodyEnd = tokens[Math.min(closeB, limitIdx)].end;
        classes[className] = classInfo;
        parseClassMemberList(cur + 1, Math.min(closeB, limitIdx), classInfo);
        return closeB + 1;
      }

      classes[className] = classInfo;
      return cur;
    }

    // Top-level scan
    let idx = 0;
    while (idx < tokens.length) {
      const tok = tokens[idx];
      if (tok.type === 'ident' && tok.value === 'import') {
        let j = idx + 1;
        let isStaticImport = false;
        if (j < tokens.length && tokens[j].value === 'static') {
          isStaticImport = true;
          j++;
        }
        let imp = '';
        while (j < tokens.length && tokens[j].value !== ';') {
          imp += tokens[j].value;
          j++;
        }
        if (imp) imports.push({ path: imp, isStatic: isStaticImport });
        idx = j + 1;
        continue;
      }

      idx = skipModifiers(tokens, idx);
      if (idx >= tokens.length) break;
      const curTok = tokens[idx];
      if (curTok.type === 'ident' &&
          (curTok.value === 'class' || curTok.value === 'interface' ||
           curTok.value === 'enum' || curTok.value === 'record')) {
        idx = parseClassDeclaration(idx, tokens.length, null);
        continue;
      }
      idx++;
    }

    return { imports, classes, scopes };
  }

  function extractElementType(iterableTypeStr) {
    if (!iterableTypeStr) return null;
    const parsed = parseTypeString(iterableTypeStr);
    if (parsed.arrayDims > 0) {
      const suffix = '[]'.repeat(parsed.arrayDims - 1);
      const argsPart = parsed.args.length ? '<' + parsed.args.join(', ') + '>' : '';
      return parsed.base + argsPart + suffix;
    }
    if (parsed.args.length > 0) {
      return parsed.args[0];
    }
    return null;
  }

  function inferTypeFromTokens(tokens, startIdx, endIdx, scope, userClasses) {
    if (startIdx >= endIdx) return null;
    const slice = tokens.slice(startIdx, endIdx);
    const exprText = slice.map(function (t) { return t.value; }).join(' ');
    // Basic literal & constructor inference
    if (slice[0].type === 'string') return 'String';
    if (slice[0].type === 'char') return 'char';
    if (slice[0].type === 'number') {
      const v = slice[0].value;
      if (v.endsWith('L') || v.endsWith('l')) return 'long';
      if (v.endsWith('f') || v.endsWith('F')) return 'float';
      if (v.indexOf('.') !== -1) return 'double';
      return 'int';
    }
    if (slice[0].value === 'true' || slice[0].value === 'false') return 'boolean';
    if (slice[0].value === 'new' && slice.length >= 2) {
      const typeRes = parseTypeTokens(slice, 1);
      if (typeRes) {
        let inferred = typeRes.typeStr.replace(/<>$/, '');
        let k = typeRes.nextIdx;
        while (k < slice.length && slice[k].value === '[') {
          let depth = 1;
          k++;
          while (k < slice.length && depth > 0) {
            if (slice[k].value === '[') depth++;
            else if (slice[k].value === ']') depth--;
            k++;
          }
          inferred += '[]';
        }
        return inferred;
      }
    }
    // Fallback to expression resolver if it's a chain
    return resolveExpressionType(exprText, {
      userClasses: userClasses || {},
      scopeVariables: collectScopeVariablesFromChain(scope, Infinity),
      enclosingClass: scope && scope.className ? (userClasses || {})[scope.className] : null
    }).typeStr;
  }

  function collectScopeVariablesFromChain(scope, cursorOffset) {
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

  function lookupClassDef(className, userClasses) {
    if (!className) return null;
    const clean = parseTypeString(className).base;
    if (userClasses && userClasses[clean]) return userClasses[clean];
    if (stdlib && stdlib.STDLIB_CLASSES[clean]) return stdlib.STDLIB_CLASSES[clean];
    if (stdlib && stdlib.LEETCODE_BUILTIN_FALLBACKS[clean]) return stdlib.LEETCODE_BUILTIN_FALLBACKS[clean];
    // Handle nested static stdlib classes like Map.Entry or AbstractMap.SimpleEntry
    return null;
  }

  function buildTypeParamMap(classDef, typeArgs) {
    const map = {};
    if (!classDef || !classDef.typeParams || !typeArgs) return map;
    for (let i = 0; i < classDef.typeParams.length; i++) {
      if (typeArgs[i]) {
        map[classDef.typeParams[i]] = typeArgs[i].trim();
      }
    }
    return map;
  }

  // Collects all fields & methods of a class (including inherited ones), with generic types substituted
  function getClassMembers(typeStr, userClasses, visited) {
    visited = visited || new Set();
    const parsed = parseTypeString(typeStr);

    // Array pseudo-members
    if (parsed.arrayDims > 0) {
      return {
        classDef: null,
        fields: [
          { name: 'length', type: 'int', isStatic: false, doc: 'Length of the array' }
        ],
        methods: [
          { name: 'clone', params: [], returnType: typeStr, isStatic: false, doc: 'Creates a shallow copy of this array.' }
        ]
      };
    }

    if (PRIMITIVE_SET.has(parsed.base)) {
      return { classDef: null, fields: [], methods: [] };
    }

    const classDef = lookupClassDef(parsed.base, userClasses);
    if (!classDef) {
      return { classDef: null, fields: [], methods: [] };
    }

    const typeParamMap = buildTypeParamMap(classDef, parsed.args);
    const fields = [];
    const methods = [];
    const seenFields = new Set();
    const seenMethods = new Set();

    function addMembersFrom(clsName, def, paramMap) {
      if (!def) return;
      const key = (def.pkg || '') + '.' + clsName;
      if (visited.has(key)) return;
      visited.add(key);

      if (def.fields) {
        for (let i = 0; i < def.fields.length; i++) {
          const fld = def.fields[i];
          if (!seenFields.has(fld.name)) {
            seenFields.add(fld.name);
            fields.push({
              name: fld.name,
              type: substituteGenerics(fld.type, paramMap),
              isStatic: Boolean(fld.isStatic),
              doc: fld.doc || ''
            });
          }
        }
      }

      if (def.methods) {
        for (let i = 0; i < def.methods.length; i++) {
          const mth = def.methods[i];
          const subParams = (mth.params || []).map(function (p) {
            return { name: p.name, type: substituteGenerics(p.type, paramMap) };
          });
          const sigKey = mth.name + '(' + subParams.map(function (p) { return p.type; }).join(',') + ')';
          if (!seenMethods.has(sigKey)) {
            seenMethods.add(sigKey);
            methods.push({
              name: mth.name,
              params: subParams,
              returnType: substituteGenerics(mth.returnType, paramMap),
              isStatic: Boolean(mth.isStatic),
              doc: mth.doc || ''
            });
          }
        }
      }

      // Traverse superclass & interfaces
      const parents = [];
      if (def.extends) parents.push(def.extends);
      if (def.implements) {
        for (let i = 0; i < def.implements.length; i++) parents.push(def.implements[i]);
      }
      for (let i = 0; i < parents.length; i++) {
        const subParent = substituteGenerics(parents[i], paramMap);
        const parentParsed = parseTypeString(subParent);
        const parentDef = lookupClassDef(parentParsed.base, userClasses);
        if (parentDef) {
          addMembersFrom(parentParsed.base, parentDef, buildTypeParamMap(parentDef, parentParsed.args));
        }
      }
      // Every class inherits Object
      if (def.kind === 'class' && clsName !== 'Object' && def.extends !== null) {
        const objDef = lookupClassDef('Object', userClasses);
        if (objDef) addMembersFrom('Object', objDef, {});
      }
    }

    addMembersFrom(parsed.base, classDef, typeParamMap);
    return { classDef, fields, methods };
  }

  // Splits chained expression like `map.get(a.b()).get(0)` at top-level dots
  function splitExpressionChain(expr) {
    const segments = [];
    let depthParen = 0;
    let depthBracket = 0;
    let depthAngle = 0;
    let inString = false;
    let inChar = false;
    let start = 0;

    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      if (inString) {
        if (ch === '\\') i++;
        else if (ch === '"') inString = false;
        continue;
      }
      if (inChar) {
        if (ch === '\\') i++;
        else if (ch === '\'') inChar = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '\'') inChar = true;
      else if (ch === '(') depthParen++;
      else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
      else if (ch === '[') depthBracket++;
      else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
      else if (ch === '<' && depthParen === 0) depthAngle++;
      else if (ch === '>' && depthParen === 0 && depthAngle > 0) depthAngle--;
      else if (ch === '.' && depthParen === 0 && depthBracket === 0 && depthAngle === 0) {
        segments.push(expr.slice(start, i).trim());
        start = i + 1;
      }
    }
    const last = expr.slice(start).trim();
    if (last) segments.push(last);
    return segments;
  }

  function unwrapArrayAccess(typeStr, bracketCount) {
    let cur = typeStr;
    for (let i = 0; i < bracketCount; i++) {
      const parsed = parseTypeString(cur);
      if (parsed.arrayDims > 0) {
        const suffix = '[]'.repeat(parsed.arrayDims - 1);
        const argsPart = parsed.args.length ? '<' + parsed.args.join(', ') + '>' : '';
        cur = parsed.base + argsPart + suffix;
      } else {
        return null;
      }
    }
    return cur;
  }

  function resolveExpressionType(exprText, context) {
    const clean = (exprText || '').trim();
    if (!clean) return { typeStr: null, isStatic: false };

    const userClasses = context.userClasses || {};
    const scopeVariables = context.scopeVariables || [];
    const enclosingClass = context.enclosingClass || null;

    // Handle parenthesized cast: ((TreeNode) obj) or (TreeNode) obj
    const castMatch = clean.match(/^\(\s*([A-Za-z_][\w.<>\[\]\s,]*)\s*\)\s*(.+)$/);
    if (castMatch && !clean.startsWith('(new ')) {
      return { typeStr: castMatch[1].trim(), isStatic: false };
    }

    const segments = splitExpressionChain(clean);
    if (segments.length === 0) return { typeStr: null, isStatic: false };

    let curType = null;
    let isStatic = false;

    // Resolve first segment
    let first = segments[0];
    // Strip trailing array indexing `[...]`
    let bracketCount = 0;
    while (first.endsWith(']')) {
      const openB = first.lastIndexOf('[');
      if (openB === -1) break;
      first = first.slice(0, openB).trim();
      bracketCount++;
    }

    if (first.startsWith('"') && first.endsWith('"')) {
      curType = 'String';
    } else if (/^new\s+/.test(first)) {
      const newMatch = first.match(/^new\s+([A-Za-z_][\w.]*(?:<[^>]*>)?)/);
      if (newMatch) {
        curType = newMatch[1].replace(/<>$/, '');
        // Array creation `new int[5]` has trailing `[...]` stripped into bracketCount above,
        // so re-attach array dimensions when not immediately indexed.
        if (bracketCount > 0 && !segments[0].includes('] [')) {
          curType += '[]'.repeat(bracketCount);
          bracketCount = 0;
        }
      }
    } else if (first === 'this') {
      curType = enclosingClass ? enclosingClass.name : null;
    } else if (first === 'super') {
      curType = enclosingClass ? enclosingClass.extends : null;
    } else if (first.endsWith(')')) {
      // Method call on `this` or static method in scope
      const parenIdx = first.indexOf('(');
      const methodName = parenIdx !== -1 ? first.slice(0, parenIdx).trim() : first;
      if (enclosingClass) {
        const members = getClassMembers(enclosingClass.name, userClasses);
        const found = members.methods.find(function (m) { return m.name === methodName; });
        if (found) curType = found.returnType;
      }
    } else {
      // 1. Local/param variable
      const varDef = scopeVariables.find(function (v) { return v.name === first; });
      if (varDef) {
        curType = varDef.type;
      } else if (enclosingClass) {
        // 2. Field on enclosing class
        const encMembers = getClassMembers(enclosingClass.name, userClasses);
        const fld = encMembers.fields.find(function (f) { return f.name === first; });
        if (fld) curType = fld.type;
      }
      // 3. Class name (for static member access like `Math.max` or `Collections.sort` or `Map.Entry`)
      if (!curType) {
        if (segments.length >= 2 && lookupClassDef(first + '.' + segments[1], userClasses)) {
          curType = first + '.' + segments[1];
          isStatic = true;
          segments.splice(0, 2, curType);
        } else if (lookupClassDef(first, userClasses)) {
          curType = first;
          isStatic = true;
        }
      }
    }

    if (curType && bracketCount > 0) {
      curType = unwrapArrayAccess(curType, bracketCount);
      isStatic = false;
    }

    // Resolve remaining chained segments
    for (let s = 1; s < segments.length && curType; s++) {
      let seg = segments[s];
      let segBrackets = 0;
      while (seg.endsWith(']')) {
        const openB = seg.lastIndexOf('[');
        if (openB === -1) break;
        seg = seg.slice(0, openB).trim();
        segBrackets++;
      }

      const members = getClassMembers(curType, userClasses);
      const parenIdx = seg.indexOf('(');
      if (parenIdx !== -1) {
        const methodName = seg.slice(0, parenIdx).trim();
        const argStr = seg.slice(parenIdx + 1, seg.lastIndexOf(')'));
        const argCount = argStr.trim() ? splitTopLevelCommas(argStr).length : 0;
        // Prefer overload matching argument count
        const candidates = members.methods.filter(function (m) {
          return m.name === methodName && (!isStatic || m.isStatic);
        });
        const exact = candidates.find(function (m) { return m.params.length === argCount; });
        const chosen = exact || candidates[0];
        if (!chosen) {
          curType = null;
          break;
        }
        curType = chosen.returnType;
        isStatic = false;
      } else {
        const fld = members.fields.find(function (f) {
          return f.name === seg && (!isStatic || f.isStatic);
        });
        if (!fld) {
          curType = null;
          break;
        }
        curType = fld.type;
        isStatic = false;
      }

      if (curType && segBrackets > 0) {
        curType = unwrapArrayAccess(curType, segBrackets);
      }
    }

    return { typeStr: curType, isStatic };
  }

  function analyzeJavaCode(source, cursorOffset) {
    const safeOffset = typeof cursorOffset === 'number' ? cursorOffset : source.length;
    const { tokens, comments } = tokenize(source);
    const parsed = analyzeRawTokens(tokens, source, {});
    const commentClasses = extractLeetCodeCommentClasses(comments);

    // Merge: user classes override comment helper classes if redefined explicitly
    const allUserClasses = Object.assign({}, commentClasses, parsed.classes);

    // Find tightest enclosing scope containing cursorOffset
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

    // Determine enclosing class (even if cursor is inside class body outside a method)
    let enclosingClass = null;
    if (activeScope && activeScope.className) {
      enclosingClass = allUserClasses[activeScope.className] || null;
    } else {
      const classNames = Object.keys(parsed.classes);
      let bestClassSpan = Infinity;
      for (let i = 0; i < classNames.length; i++) {
        const cls = parsed.classes[classNames[i]];
        if (cls.bodyStart != null && safeOffset >= cls.bodyStart && safeOffset <= cls.bodyEnd) {
          const span = cls.bodyEnd - cls.bodyStart;
          if (span < bestClassSpan) {
            bestClassSpan = span;
            enclosingClass = cls;
          }
        }
      }
    }

    const scopeVariables = collectScopeVariablesFromChain(activeScope, safeOffset);

    return {
      imports: parsed.imports,
      userClasses: allUserClasses,
      commentClasses,
      definedClasses: parsed.classes,
      enclosingClass,
      activeScope,
      scopeVariables,
      tokens,
      comments
    };
  }

  const exported = {
    tokenize,
    parseTypeString,
    substituteGenerics,
    analyzeJavaCode,
    getClassMembers,
    resolveExpressionType,
    lookupClassDef
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_JAVA_AC__ = root.__LC_JAVA_AC__ || {};
    root.__LC_JAVA_AC__.parser = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
