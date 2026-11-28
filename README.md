# {J} LeetCode Java IntelliSense

**IDE-grade Java autocomplete, chained type inference, and hover documentation directly inside [LeetCode](https://leetcode.com)'s code editor.**

** THIS EXTENSION IS COMPLETELY VIBE CODED **

Built as a lightweight, zero-backend **Chrome Extension (Manifest V3)** that hooks natively into LeetCode's Monaco Editor—giving you IntelliJ / VS Code style Java suggestions without external servers or background processes.

---

## ✨ What It Does

### 1. Scope-Aware Variable & Parameter Suggestions
Tracks brace scopes across your Java code—even while lines are incomplete as you type—and prioritizes variables visible at your cursor:
- **Local variables** (`int n`, `StringBuilder sb`, multi-declarations `int l = 0, r = n - 1`)
- **Method & constructor parameters**
- **Loop variables** (`for (int i = 0; ...)` and enhanced `for (Map.Entry<String, Integer> e : map.entrySet())`)
- **`catch` & `try`-with-resources variables**
- **Java `var` type inference** (`var map = new HashMap<String, Integer>();`, `var arr = new int[n];`, `for (var item : list)`)

### 2. Chained Calls & Generic Type Resolution
Resolves generic type parameters (`E`, `K`, `V`, `T`, `R`) through inheritance hierarchies and chained expressions:
```java
Map<String, List<String>> groups = new HashMap<>();
groups.get("key").              // suggests List<String> methods: add, get, size, stream, ...
groups.get("key").get(0).       // suggests String methods: charAt, substring, toCharArray, ...
new StringBuilder().append(1).  // suggests StringBuilder methods
grid[0].                        // suggests .length and .clone() for arrays
```

### 3. Java Standard Library Catalog
Includes method signatures, return types, constructors, static fields, and Javadoc descriptions for the packages LeetCode pre-imports and commonly uses:
- **`java.lang`**: `String`, `StringBuilder`, `StringBuffer`, `Integer`, `Long`, `Double`, `Float`, `Character`, `Boolean`, `Byte`, `Short`, `Math`, `System`, `Object`, `CharSequence`, `Comparable`, `Iterable`, `Exception`, `RuntimeException`, `IllegalArgumentException`, `IllegalStateException`
- **`java.util`**: `List`, `ArrayList`, `LinkedList`, `Map`, `HashMap`, `LinkedHashMap`, `TreeMap`, `Map.Entry`, `AbstractMap.SimpleEntry`, `Set`, `HashSet`, `LinkedHashSet`, `TreeSet`, `Queue`, `Deque`, `ArrayDeque`, `PriorityQueue`, `Stack`, `Collection`, `Iterator`, `ListIterator`, `Arrays`, `Collections`, `Comparator`, `Objects`, `Optional`, `BitSet`, `Random`, `Scanner`, `StringTokenizer`
- **`java.util.stream` & `java.util.function`**: `Stream`, `IntStream`, `Collectors`, `Function`, `BiFunction`, `Predicate`, `Consumer`, `Supplier`
- **`java.math`**: `BigInteger`, `BigDecimal`
- **`java.util.regex`**: `Pattern`, `Matcher`
- **`java.util.concurrent`**: `ConcurrentHashMap`, `AtomicInteger`, `AtomicLong`
- **`java.io`**: `PrintStream`, `BufferedReader`, `InputStreamReader`, `PrintWriter`

Static vs. instance access is separated automatically: typing `Integer.` suggests `MAX_VALUE`, `MIN_VALUE`, `parseInt(...)`, and `bitCount(...)`, while hiding instance-only methods like `intValue()`.

### 4. User-Defined Classes, Records & Helper Methods
Parses classes, interfaces, enums, and Java `record` declarations written in your editor:
- Enclosing class fields & helper methods (`this.`, `super.`, or unqualified calls inside `Solution`)
- Custom inner classes (e.g. `static class Pair { int first; String label; ... }`)
- Record components & auto-generated accessor methods (`record Point(int x, int y) {}`)
- Constructor suggestions with diamond `<>` and parameter placeholders after `new `

### 5. Problem-Specific LeetCode Data Structures
Automatically parses the `/** Definition for ... */` block comments at the top of LeetCode starter code—so even problem-specific structures like `Node` (Graph `neighbors`, N-ary tree `children`, Random-pointer `random`, etc.), `ListNode`, and `TreeNode` resolve accurately:
```java
node.neighbors.get(0).   // suggests val, neighbors, ...
root.left.right.         // suggests val, left, right, ...
```

### 6. IDE Snippets, Constructors, Imports & Hover Docs
- **Method parameter tabstops**: Accepting `substring` inserts `substring(${1:beginIndex}, ${2:endIndex})` so you can tab directly through arguments.
- **Live template snippets**: `fori`, `forr`, `foreach`, `sout`, `souf`, `ifn`, `inn`, `tryc`.
- **Import autocomplete**: Typing `import java.util.` suggests matching packages and classes.
- **Hover tooltips**: Hovering over a variable, class, field, or method displays its type signature and description.
- **Context-aware suppression**: Automatically stays quiet inside string literals (`"..."`) and comments (`// ...`, `/* ... */`).

---

## 🧠 Architecture & Resource Usage

The extension runs **100% locally in your browser** with **no background service worker**:
- **Idle on non-LeetCode tabs**: Consumes **0 MB RAM** and **0% CPU** when no `leetcode.com` / `leetcode.cn` tab is open.
- **Active only on LeetCode**: Scripts inject only into LeetCode tabs; the popup UI loads only when clicked.

```mermaid
flowchart LR
    Popup["Popup UI (popup.html / popup.js)"] -->|chrome.storage.sync| Bridge["ISOLATED World Bridge (bridge.js)"]
    Bridge -->|window.postMessage| Adapter["MAIN World Monaco Adapter (monacoAdapter.js)"]
    Adapter -->|analyze & query| Engine["Completion Engine (completionEngine.js)"]
    Engine --> Parser["Java Tokenizer & Type Resolver (javaParser.js)"]
    Engine --> Stdlib["Java Stdlib & Snippets (javaStdlib.js)"]
    Adapter -->|registerCompletionItemProvider & registerHoverProvider| Monaco["LeetCode Monaco Editor"]
```

### Project Structure

```text
leetcode-autocomplete/
├── manifest.json                     # Chrome Extension Manifest V3 configuration
├── icons/                            # Extension icons (16x16, 48x48, 128x128)
├── src/
│   ├── data/
│   │   └── javaStdlib.js             # Java stdlib classes, keywords, snippets & LeetCode fallbacks
│   ├── analyzer/
│   │   ├── javaParser.js             # Tokenizer, scope parser, comment class extractor & type resolver
│   │   └── completionEngine.js       # Context detection, completion ranking & hover info
│   ├── content/
│   │   ├── bridge.js                 # ISOLATED world settings sync via chrome.storage.sync
│   │   └── monacoAdapter.js          # MAIN world integration with Monaco's Java editor
│   └── popup/
│       ├── popup.html                # Extension settings popup
│       ├── popup.css                 # Dark theme UI styling
│       └── popup.js                  # Settings persistence handlers
└── tests/
    └── completion.test.js            # Automated unit tests (Node test runner)
```

---

## 🚀 Installation (Chrome / Edge / Brave)

1. Clone or download this folder (`leetcode-autocomplete`).
2. Open `chrome://extensions/` in your browser.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `leetcode-autocomplete` directory.
5. Open any problem on [leetcode.com](https://leetcode.com), set the editor language to **Java**, and start typing (or type `.` after any variable, expression, or class name).

---

## ⚙️ Popup Settings

Click the extension icon in your browser toolbar to toggle features on the fly (changes apply immediately without refreshing):
- **Master Toggle**: Enable or pause Java IntelliSense.
- **Standard Java Libraries**: Toggle `java.util`, `java.lang`, Streams, `Math`, `Arrays`, etc.
- **LeetCode Data Structures**: Toggle `ListNode`, `TreeNode`, and comment-parsed `Node` definitions.
- **Snippets & Method Placeholders**: Toggle `fori`/`sout` templates and parameter tabstops.
- **Hover Type & Javadoc**: Toggle signature and documentation popups on hover.

---

## 🧪 Running Tests

Requires Node.js (tested on Node v24):

```bash
node --test tests/completion.test.js
```
