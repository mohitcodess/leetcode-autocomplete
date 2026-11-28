# {} leetcode-autocomplete

**IDE-grade autocomplete, chained type inference, and hover documentation for Java, C++, and Python directly inside [LeetCode](https://leetcode.com)'s editor.**

Zero external servers, zero background RAM when LeetCode isn't open, and native Monaco Editor integration.

---

## 🚀 Installation Steps

### 1. Download the Extension
Clone this repository (or download & unzip it from GitHub):
```bash
git clone https://github.com/mohitcodess/leetcode-autocomplete.git
```

### 2. Load into Chrome / Edge / Brave
1. Open `chrome://extensions/` in your browser (`edge://extensions/` for Edge, `brave://extensions/` for Brave).
2. Enable **Developer mode** using the toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select the cloned `leetcode-autocomplete` folder (the folder containing `manifest.json`).
5. Pin **leetcode-autocomplete** to your toolbar if you want quick access to settings.

### 3. Start Coding on LeetCode
1. Open any problem on [leetcode.com](https://leetcode.com) (or `leetcode.cn`).
2. Select **Java**, **C++**, or **Python / Python3** in the editor language dropdown.
3. Start typing or press `.` (`->` / `::` in C++) to get instant IDE suggestions.

---

## ✨ What It Does

### ☕ Java
- **Scope-aware variables & types**: Local variables, parameters, `for` / `for-each` loop variables, `catch` / `try`-with-resources, and Java `var` inference.
- **Chained & generic type resolution**: `Map<String, List<String>>` → `groups.get("key").get(0).charAt(...)`, `new StringBuilder().append(...)`, array `.length`.
- **Standard library**: `java.lang`, `java.util` (`List`, `ArrayList`, `HashMap`, `TreeMap`, `HashSet`, `TreeSet`, `ArrayDeque`, `PriorityQueue`, `Arrays`, `Collections`, `Objects`, `Optional`), `java.util.stream`, `java.math`, `java.util.regex`, `java.util.concurrent`, `java.io`.
- **User classes & LeetCode helpers**: Inner classes, `record`s, constructors (`new `), `import` paths, plus `ListNode`, `TreeNode`, and problem-specific `Node` parsed from comments.
- **Snippets**: `fori`, `forr`, `foreach`, `sout`, `souf`, `ifn`, `inn`, `tryc`.

### ⚡ C++
- **Member operators**: Supports `.` (value access), `->` (pointer & iterator dereference like `head->next->val` or `it->first`), and `::` (`std::vector`, `std::sort`, `string::npos`).
- **STL containers & algorithms**: `vector`, `string`, `unordered_map`, `map`, `unordered_set`, `set`, `queue`, `priority_queue`, `stack`, `deque`, `list`, `pair`, `bitset`, `array`, plus `sort`, `lower_bound`, `upper_bound`, `min`, `max`, `accumulate`, `INT_MAX`, `__builtin_popcount`, etc.
- **Type aliases & `auto` inference**: Resolves `using ll = long long;`, `auto it = mp.find(k);`, range-based `for (const auto& x : nums)`, and `struct`/`class` helpers.
- **Snippets**: `fori`, `forr`, `foreach`, `all`, `rall`, `cout`, `ifn`.

### 🐍 Python 3
- **Indentation-aware scopes**: Tracks `class`, `def`, nested helper functions (`dfs`, `backtrack`), `self.` attributes, `for i, val in enumerate(...)`, and type hints (`nums: List[int]`, `Optional[TreeNode]`).
- **Builtins & stdlib modules**: `list`, `dict`, `set`, `str`, `tuple`, `int`, `collections` (`deque`, `Counter`, `defaultdict`, `OrderedDict`), `heapq`, `bisect`, `math`, `itertools`, `functools`, `re`, `string`, `sys`, plus built-in functions (`len`, `range`, `enumerate`, `sorted`, `zip`, etc.).
- **LeetCode comment parsing**: Parses `# class ListNode:`, `# class TreeNode:`, and `# class Node:` from LeetCode's header comments.
- **Snippets**: `fori`, `forr`, `fore`, `def`, `inf`, `ninf`.

---

## 🧠 Architecture & Resource Usage

- **Sleeps completely outside LeetCode**: No background service worker in [manifest.json](manifest.json). When no LeetCode tab is open, memory and CPU usage is **0**.
- **Isolated settings bridge**: [src/content/bridge.js](src/content/bridge.js) syncs `chrome.storage.sync` toggles to the page.
- **In-browser analyzers**: Language catalogs (`src/data/`) and parsers (`src/analyzer/`) route through [src/analyzer/completionEngine.js](src/analyzer/completionEngine.js) and [src/content/monacoAdapter.js](src/content/monacoAdapter.js).

```text
leetcode-autocomplete/
├── manifest.json                     # Chrome Extension Manifest V3
├── docs/
│   └── index.html                    # Static showcase page (GitHub Pages ready)
├── icons/                            # 16x16, 48x48, 128x128 extension icons
├── src/
│   ├── data/
│   │   ├── javaStdlib.js             # Java stdlib, keywords & snippets
│   │   ├── cppStdlib.js              # C++ STL, algorithms & snippets
│   │   └── pythonStdlib.js           # Python builtins, stdlib & snippets
│   ├── analyzer/
│   │   ├── javaParser.js             # Java tokenizer, scopes & generic type resolver
│   │   ├── cppParser.js              # C++ parser (., ->, ::, auto, aliases)
│   │   ├── pythonParser.js           # Python indentation & type hint parser
│   │   └── completionEngine.js       # Unified multi-language completion & hover engine
│   ├── content/
│   │   ├── bridge.js                 # ISOLATED world settings bridge
│   │   └── monacoAdapter.js          # MAIN world Monaco Completion & Hover provider
│   └── popup/                        # Extension popup UI (per-language & feature toggles)
└── tests/
    └── completion.test.js            # Automated test suite
```

---

## 🌐 Hosting the Static Page on GitHub Pages

A static showcase site is included in [`docs/index.html`](docs/index.html). To publish it:
1. Open your repository **Settings → Pages** on GitHub.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch **`main`** and folder **`/docs`**, then click **Save**.

---

## 🧪 Running Tests

Requires Node.js (tested on Node v24):

```bash
node --test tests/completion.test.js
```
