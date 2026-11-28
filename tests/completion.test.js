'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const engine = require('../src/analyzer/completionEngine.js');
const parser = require('../src/analyzer/javaParser.js');

function labelsOf(items) {
  return items.map((i) => i.filterText || i.label);
}

test('suggests local variables, parameters, and enclosing class methods/fields', () => {
  const code = `
class Solution {
    private int globalCount = 0;

    private int helper(int idx) {
        return idx * 2;
    }

    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int complement = target - nums[i];
            
        }
        return new int[0];
    }
}
`;
  const cursor = code.indexOf('            \n        }');
  const items = engine.getCompletions(code, cursor);
  const labels = labelsOf(items);

  assert.ok(labels.includes('nums'));
  assert.ok(labels.includes('target'));
  assert.ok(labels.includes('seen'));
  assert.ok(labels.includes('i'));
  assert.ok(labels.includes('complement'));
  assert.ok(labels.includes('globalCount'));
  assert.ok(labels.includes('helper'));
});

test('resolves generic chained calls and stdlib methods', () => {
  const code = `
class Solution {
    public void solve(Map<String, List<String>> groups) {
        groups.get("key").
    }
}
`;
  const cursor = code.indexOf('groups.get("key").') + 'groups.get("key").'.length;
  const items = engine.getCompletions(code, cursor);
  const labels = labelsOf(items);

  assert.ok(labels.includes('add'));
  assert.ok(labels.includes('size'));
  assert.ok(labels.includes('isEmpty'));
  assert.ok(labels.includes('stream'));

  // Chain one level deeper: groups.get("key").get(0). -> String
  const code2 = `
class Solution {
    public void solve(Map<String, List<String>> groups) {
        groups.get("key").get(0).
    }
}
`;
  const cursor2 = code2.indexOf('groups.get("key").get(0).') + 'groups.get("key").get(0).'.length;
  const items2 = engine.getCompletions(code2, cursor2);
  const labels2 = labelsOf(items2);

  assert.ok(labels2.includes('charAt'));
  assert.ok(labels2.includes('substring'));
  assert.ok(labels2.includes('toCharArray'));
  assert.ok(!labels2.includes('put'));
});

test('resolves static library fields and methods', () => {
  const code = `
class Solution {
    public void test() {
        int m = Integer.
    }
}
`;
  const cursor = code.indexOf('Integer.') + 'Integer.'.length;
  const items = engine.getCompletions(code, cursor);
  const labels = labelsOf(items);

  assert.ok(labels.includes('MAX_VALUE'));
  assert.ok(labels.includes('MIN_VALUE'));
  assert.ok(labels.includes('parseInt'));
  assert.ok(labels.includes('bitCount'));
  assert.ok(!labels.includes('intValue')); // instance method must not appear on static access

  const sysCode = `
class Solution {
    public void test() {
        System.out.
    }
}
`;
  const sysCursor = sysCode.indexOf('System.out.') + 'System.out.'.length;
  const sysItems = engine.getCompletions(sysCode, sysCursor);
  assert.ok(labelsOf(sysItems).includes('println'));
});

test('extracts LeetCode helper classes from block comments including custom Node', () => {
  const code = `
/**
 * Definition for a Node.
 * class Node {
 *     public int val;
 *     public List<Node> neighbors;
 *     public Node() {
 *         val = 0;
 *         neighbors = new ArrayList<Node>();
 *     }
 *     public Node(int _val) {
 *         val = _val;
 *     }
 * }
 */
class Solution {
    public Node cloneGraph(Node node) {
        node.neighbors.get(0).
        return node;
    }
}
`;
  const cursor = code.indexOf('node.neighbors.get(0).') + 'node.neighbors.get(0).'.length;
  const items = engine.getCompletions(code, cursor);
  const labels = labelsOf(items);

  assert.ok(labels.includes('val'));
  assert.ok(labels.includes('neighbors'));
});

test('resolves user-defined inner classes, records, array indexing, and var inference', () => {
  const code = `
class Solution {
    static class Pair {
        int first;
        String label;
        Pair(int first, String label) {
            this.first = first;
            this.label = label;
        }
        String describe() { return label; }
    }

    public void run(int[][] grid) {
        var sb = new StringBuilder();
        var arr = new int[10];
        Pair[] pairs = new Pair[3];
        pairs[0].describe().
    }
}
`;
  const cursor = code.indexOf('pairs[0].describe().') + 'pairs[0].describe().'.length;
  const items = engine.getCompletions(code, cursor);
  assert.ok(labelsOf(items).includes('length'));
  assert.ok(labelsOf(items).includes('toUpperCase'));

  // Test var inference for sb and arr
  const analysis = parser.analyzeJavaCode(code, cursor);
  const sbVar = analysis.scopeVariables.find((v) => v.name === 'sb');
  const arrVar = analysis.scopeVariables.find((v) => v.name === 'arr');
  assert.equal(sbVar.type, 'StringBuilder');
  assert.equal(arrVar.type, 'int[]');

  // Test array .length on grid[0].
  const gridCode = code.replace('pairs[0].describe().', 'grid[0].');
  const gridCursor = gridCode.indexOf('grid[0].') + 'grid[0].'.length;
  const gridItems = engine.getCompletions(gridCode, gridCursor);
  assert.ok(labelsOf(gridItems).includes('length'));
});

test('supports expressions with operators inside parentheses before dot', () => {
  const code = `
class Solution {
    public void run(List<String> words, int i) {
        words.get(i + 1).
    }
}
`;
  const cursor = code.indexOf('words.get(i + 1).') + 'words.get(i + 1).'.length;
  const items = engine.getCompletions(code, cursor);
  assert.ok(labelsOf(items).includes('charAt'));
});

test('suggests constructors after new, imports after import, and suppresses inside strings/comments', () => {
  const ctorCode = `
class Solution {
    public void run() {
        var q = new Priority
    }
}
`;
  const ctorCursor = ctorCode.indexOf('new Priority') + 'new Priority'.length;
  const ctorItems = engine.getCompletions(ctorCode, ctorCursor);
  assert.ok(ctorItems.some((i) => i.filterText === 'PriorityQueue' && i.label.startsWith('PriorityQueue(')));

  const impCode = `import java.util.\nclass Solution {}`;
  const impCursor = 'import java.util.'.length;
  const impItems = engine.getCompletions(impCode, impCursor);
  assert.ok(labelsOf(impItems).includes('HashMap'));
  assert.ok(labelsOf(impItems).includes('stream'));

  const genericCode = `class Solution { List<Str`;
  const genericItems = engine.getCompletions(genericCode, genericCode.length);
  assert.ok(labelsOf(genericItems).includes('String'));
  assert.ok(!labelsOf(genericItems).includes('fori'));
  assert.ok(!labelsOf(genericItems).includes('return'));

  const strCode = `class Solution { String s = "hello.`;
  assert.equal(engine.getCompletions(strCode, strCode.length).length, 0);

  const cmtCode = `class Solution { // hello.`;
  assert.equal(engine.getCompletions(cmtCode, cmtCode.length).length, 0);
});

test('respects settings toggles and provides hover info', () => {
  const code = `
class Solution {
    public void run() {
        HashMap<String, Integer> map = new HashMap<>();
        map.
    }
}
`;
  const dotCursor = code.indexOf('map.') + 'map.'.length;
  assert.equal(engine.getCompletions(code, dotCursor, { enabled: false }).length, 0);

  const mapWordOffset = code.indexOf('map.') + 1;
  const hover = engine.getHoverInfo(code, mapWordOffset, 'map');
  assert.ok(hover);
  assert.equal(hover.title, 'HashMap<String, Integer> map');
});

test('monacoAdapter registers completion and hover providers for java, cpp, and python', () => {
  const providers = { completion: {}, hover: {} };
  const fakeWindow = {
    addEventListener: () => {},
    postMessage: () => {},
    monaco: {
      languages: {
        CompletionItemKind: {
          Method: 0, Function: 1, Constructor: 2, Field: 3, Variable: 4,
          Class: 5, Interface: 7, Module: 8, Keyword: 17, Snippet: 27, Text: 18
        },
        CompletionItemInsertTextRule: { InsertAsSnippet: 4 },
        registerCompletionItemProvider: (lang, prov) => {
          providers.completion[lang] = prov;
        },
        registerHoverProvider: (lang, prov) => {
          providers.hover[lang] = prov;
        }
      }
    }
  };
  fakeWindow.globalThis = fakeWindow;

  const files = [
    path.join(__dirname, '../src/data/javaStdlib.js'),
    path.join(__dirname, '../src/data/cppStdlib.js'),
    path.join(__dirname, '../src/data/pythonStdlib.js'),
    path.join(__dirname, '../src/analyzer/javaParser.js'),
    path.join(__dirname, '../src/analyzer/cppParser.js'),
    path.join(__dirname, '../src/analyzer/pythonParser.js'),
    path.join(__dirname, '../src/analyzer/completionEngine.js'),
    path.join(__dirname, '../src/content/monacoAdapter.js')
  ];

  const context = vm.createContext(fakeWindow);
  for (const file of files) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  }

  assert.ok(providers.completion.java);
  assert.ok(providers.completion.cpp);
  assert.ok(providers.completion.python);
  assert.ok(providers.hover.java);
  assert.ok(providers.hover.cpp);
  assert.ok(providers.hover.python);

  const src = 'class Solution {\n    public void f() {\n        String s = "abc";\n        s.\n    }\n}';
  const offset = src.indexOf('s.') + 2;
  const model = {
    getValue: () => src,
    getOffsetAt: () => offset,
    getWordUntilPosition: () => ({ startColumn: 11, endColumn: 11 }),
    getWordAtPosition: () => ({ word: 's', startColumn: 9, endColumn: 10 })
  };
  const pos = { lineNumber: 4, column: 11 };

  const compRes = providers.completion.java.provideCompletionItems(model, pos);
  assert.ok(compRes.suggestions.some((s) => (s.filterText || s.label) === 'substring'));

  const hoverRes = providers.hover.java.provideHover(model, { lineNumber: 4, column: 9 });
  assert.ok(hoverRes);
  assert.ok(hoverRes.contents[0].value.includes('String s'));
});

test('C++ completions: STL containers, -> pointer/iterator deref, std::, auto, and LeetCode helpers', () => {
  const code = `
/**
 * Definition for a binary tree node.
 * struct TreeNode {
 *     int val;
 *     TreeNode *left;
 *     TreeNode *right;
 *     TreeNode() : val(0), left(nullptr), right(nullptr) {}
 * };
 */
class Solution {
public:
    vector<int> solve(TreeNode* root, vector<int>& nums) {
        unordered_map<int, string> mp;
        auto it = mp.find(root->val);
        
    }
};
`;
  // Local vars & STL functions in general scope
  const genCursor = code.indexOf('        \n    }') + 8;
  const genItems = engine.getCompletions(code, genCursor, {}, 'cpp');
  assert.ok(labelsOf(genItems).includes('root'));
  assert.ok(labelsOf(genItems).includes('nums'));
  assert.ok(labelsOf(genItems).includes('mp'));
  assert.ok(labelsOf(genItems).includes('it'));
  assert.ok(labelsOf(genItems).includes('sort'));

  // Pointer member access: root->
  const ptrCode = code.replace('        \n    }', '        root->\n    }');
  const ptrCursor = ptrCode.indexOf('root->') + 'root->'.length;
  const ptrItems = engine.getCompletions(ptrCode, ptrCursor, {}, 'cpp');
  assert.ok(labelsOf(ptrItems).includes('val'));
  assert.ok(labelsOf(ptrItems).includes('left'));
  assert.ok(labelsOf(ptrItems).includes('right'));

  // Iterator dereference via auto: it->
  const itCode = code.replace('        \n    }', '        it->\n    }');
  const itCursor = itCode.indexOf('it->') + 'it->'.length;
  const itItems = engine.getCompletions(itCode, itCursor, {}, 'cpp');
  assert.ok(labelsOf(itItems).includes('first'));
  assert.ok(labelsOf(itItems).includes('second'));

  // Vector dot access: nums.
  const vecCode = code.replace('        \n    }', '        nums.\n    }');
  const vecCursor = vecCode.indexOf('nums.') + 'nums.'.length;
  const vecItems = engine.getCompletions(vecCode, vecCursor, {}, 'cpp');
  assert.ok(labelsOf(vecItems).includes('push_back'));
  assert.ok(labelsOf(vecItems).includes('size'));

  // std:: namespace access
  const stdCode = code.replace('        \n    }', '        std::\n    }');
  const stdCursor = stdCode.indexOf('std::') + 'std::'.length;
  const stdItems = engine.getCompletions(stdCode, stdCursor, {}, 'cpp');
  assert.ok(labelsOf(stdItems).includes('unordered_map'));
  assert.ok(labelsOf(stdItems).includes('lower_bound'));
});

test('Python completions: scopes, self attributes, type hints, stdlib modules, and LeetCode comments', () => {
  const code = `
# Definition for singly-linked list.
# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next
class Solution:
    def helper(self, x: int) -> int:
        return x * 2

    def reverseList(self, head: Optional[ListNode], nums: List[int]) -> Optional[ListNode]:
        seen = {}
        q = deque()
        for idx, num in enumerate(nums):
            
        return head
`;
  const genCursor = code.indexOf('            \n        return head') + 12;
  const genItems = engine.getCompletions(code, genCursor, {}, 'python');
  assert.ok(labelsOf(genItems).includes('head'));
  assert.ok(labelsOf(genItems).includes('nums'));
  assert.ok(labelsOf(genItems).includes('seen'));
  assert.ok(labelsOf(genItems).includes('q'));
  assert.ok(labelsOf(genItems).includes('idx'));
  assert.ok(labelsOf(genItems).includes('num'));
  assert.ok(labelsOf(genItems).includes('len'));
  assert.ok(labelsOf(genItems).includes('heappush'));

  // self. helper method
  const selfCode = code.replace('            \n        return head', '            self.\n        return head');
  const selfCursor = selfCode.lastIndexOf('self.') + 'self.'.length;
  const selfItems = engine.getCompletions(selfCode, selfCursor, {}, 'python');
  assert.ok(labelsOf(selfItems).includes('helper'));

  // Chained ListNode from comment: head.next.
  const nodeCode = code.replace('            \n        return head', '            head.next.\n        return head');
  const nodeCursor = nodeCode.indexOf('head.next.') + 'head.next.'.length;
  const nodeItems = engine.getCompletions(nodeCode, nodeCursor, {}, 'python');
  assert.ok(labelsOf(nodeItems).includes('val'));
  assert.ok(labelsOf(nodeItems).includes('next'));

  // deque method: q.
  const qCode = code.replace('            \n        return head', '            q.\n        return head');
  const qCursor = qCode.indexOf('q.') + 'q.'.length;
  const qItems = engine.getCompletions(qCode, qCursor, {}, 'python');
  assert.ok(labelsOf(qItems).includes('popleft'));
  assert.ok(labelsOf(qItems).includes('appendleft'));

  // Language toggle disabled check
  assert.equal(engine.getCompletions(qCode, qCursor, { languages: { python: false } }, 'python').length, 0);
});
