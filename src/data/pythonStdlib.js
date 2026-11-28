(function (root) {
  'use strict';

  const PYTHON_KEYWORDS = [
    'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await',
    'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except',
    'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda',
    'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while',
    'with', 'yield', 'match', 'case'
  ];

  const PYTHON_SNIPPETS = [
    {
      label: 'fori',
      detail: 'for i in range(n)',
      insertText: 'for ${1:i} in range(${2:n}):\n\t$0',
      doc: 'Indexed loop using range(n)'
    },
    {
      label: 'forr',
      detail: 'for i in range(n - 1, -1, -1)',
      insertText: 'for ${1:i} in range(${2:n} - 1, -1, -1):\n\t$0',
      doc: 'Reverse indexed loop'
    },
    {
      label: 'fore',
      detail: 'for idx, val in enumerate(arr)',
      insertText: 'for ${1:i}, ${2:val} in enumerate(${3:nums}):\n\t$0',
      doc: 'Loop with index and value via enumerate()'
    },
    {
      label: 'def',
      detail: 'Define helper function',
      insertText: 'def ${1:helper}(${2:args}):\n\t$0',
      doc: 'Define a nested or top-level function'
    },
    {
      label: 'inf',
      detail: "float('inf')",
      insertText: "float('inf')",
      doc: 'Positive infinity float'
    },
    {
      label: 'ninf',
      detail: "float('-inf')",
      insertText: "float('-inf')",
      doc: 'Negative infinity float'
    }
  ];

  function m(name, params, returnType, doc) {
    return {
      name,
      params: params.map(function (p) { return { name: p[0], type: p[1] }; }),
      returnType,
      doc: doc || ''
    };
  }

  function f(name, type, doc) {
    return { name, type, doc: doc || '' };
  }

  const BUILTIN_FUNCTIONS = [
    m('len', [['s', 'Sized']], 'int', 'Return the number of items in a container.'),
    m('range', [['stop', 'int']], 'range', 'Return an immutable sequence of integers from 0 to stop-1.'),
    m('range', [['start', 'int'], ['stop', 'int'], ['step', 'int']], 'range', 'Return integers from start to stop-1 stepping by step.'),
    m('enumerate', [['iterable', 'Iterable']], 'enumerate', 'Yield pairs (index, value) from an iterable.'),
    m('zip', [['iterables', '*Iterable']], 'zip', 'Iterate over several iterables in parallel.'),
    m('sorted', [['iterable', 'Iterable']], 'list', 'Return a new sorted list from the items in iterable.'),
    m('reversed', [['seq', 'Sequence']], 'iterator', 'Return a reverse iterator.'),
    m('min', [['iterable', 'Iterable']], 'Any', 'Return the smallest item in an iterable or arguments.'),
    m('max', [['iterable', 'Iterable']], 'Any', 'Return the largest item in an iterable or arguments.'),
    m('sum', [['iterable', 'Iterable']], 'int', 'Sum the items of an iterable from left to right.'),
    m('abs', [['x', 'number']], 'number', 'Return the absolute value of a number.'),
    m('all', [['iterable', 'Iterable']], 'bool', 'Return True if all elements of the iterable are true.'),
    m('any', [['iterable', 'Iterable']], 'bool', 'Return True if any element of the iterable is true.'),
    m('map', [['func', 'Callable'], ['iterable', 'Iterable']], 'iterator', 'Apply func to every item of iterable.'),
    m('filter', [['func', 'Callable'], ['iterable', 'Iterable']], 'iterator', 'Construct an iterator from elements where func returns true.'),
    m('isinstance', [['obj', 'object'], ['class_or_tuple', 'type']], 'bool', 'Return whether an object is an instance of a class.'),
    m('ord', [['c', 'str']], 'int', 'Return the Unicode code point for a one-character string.'),
    m('chr', [['i', 'int']], 'str', 'Return the string representing a character with Unicode code point i.'),
    m('bin', [['x', 'int']], 'str', 'Convert an integer number to a binary string prefixed with 0b.'),
    m('hex', [['x', 'int']], 'str', 'Convert an integer number to a lowercase hexadecimal string.'),
    m('oct', [['x', 'int']], 'str', 'Convert an integer number to an octal string.'),
    m('pow', [['base', 'int'], ['exp', 'int'], ['mod', 'int']], 'int', 'Return base to the power exp (optionally modulo mod).'),
    m('divmod', [['a', 'int'], ['b', 'int']], 'tuple', 'Return the pair (a // b, a % b).'),
    m('round', [['number', 'float'], ['ndigits', 'int']], 'float', 'Round a number to a given precision in decimal digits.'),
    m('print', [['objects', '*Any']], 'None', 'Print objects to the text stream.'),
    m('int', [['x', 'Any']], 'int', 'Convert a number or string to an integer.'),
    m('float', [['x', 'Any']], 'float', 'Convert a number or string to a floating point number.'),
    m('str', [['x', 'Any']], 'str', 'Return a string version of object.'),
    m('bool', [['x', 'Any']], 'bool', 'Convert a value to a Boolean.'),
    m('list', [['iterable', 'Iterable']], 'list', 'Create a list from an iterable.'),
    m('dict', [['kwargs', '**Any']], 'dict', 'Create a new dictionary.'),
    m('set', [['iterable', 'Iterable']], 'set', 'Create a new set object.'),
    m('tuple', [['iterable', 'Iterable']], 'tuple', 'Create an immutable tuple.'),
    m('iter', [['obj', 'Iterable']], 'iterator', 'Return an iterator object.'),
    m('next', [['iterator', 'Iterator']], 'Any', 'Retrieve the next item from the iterator.')
  ];

  const STDLIB_CLASSES = {
    list: {
      pkg: 'builtins',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Mutable sequence (Python list).',
      fields: [],
      methods: [
        m('append', [['x', 'T']], 'None', 'Add an item to the end of the list.'),
        m('extend', [['iterable', 'Iterable[T]']], 'None', 'Extend the list by appending all items from iterable.'),
        m('insert', [['i', 'int'], ['x', 'T']], 'None', 'Insert an item at a given position.'),
        m('remove', [['x', 'T']], 'None', 'Remove the first item from the list whose value equals x.'),
        m('pop', [['i', 'int']], 'T', 'Remove the item at the given position (default last) and return it.'),
        m('clear', [], 'None', 'Remove all items from the list.'),
        m('index', [['x', 'T']], 'int', 'Return zero-based index of the first item equal to x.'),
        m('count', [['x', 'T']], 'int', 'Return the number of times x appears in the list.'),
        m('sort', [['key', 'Callable'], ['reverse', 'bool']], 'None', 'Sort the items of the list in place.'),
        m('reverse', [], 'None', 'Reverse the elements of the list in place.'),
        m('copy', [], 'list[T]', 'Return a shallow copy of the list.')
      ]
    },

    dict: {
      pkg: 'builtins',
      kind: 'class',
      typeParams: ['K', 'V'],
      doc: 'Hash map mapping keys to values (Python dict).',
      fields: [],
      methods: [
        m('get', [['key', 'K'], ['default', 'V']], 'V', 'Return the value for key if in dictionary, else default.'),
        m('keys', [], 'list[K]', 'Return a new view of the dictionary\'s keys.'),
        m('values', [], 'list[V]', 'Return a new view of the dictionary\'s values.'),
        m('items', [], 'list[tuple]', 'Return a new view of (key, value) pairs.'),
        m('pop', [['key', 'K']], 'V', 'Remove specified key and return its value.'),
        m('popitem', [], 'tuple', 'Remove and return a (key, value) pair as a 2-tuple.'),
        m('setdefault', [['key', 'K'], ['default', 'V']], 'V', 'Insert key with value default if key is not in the dict.'),
        m('update', [['other', 'dict']], 'None', 'Update the dictionary with key/value pairs from other.'),
        m('clear', [], 'None', 'Remove all items from the dictionary.'),
        m('copy', [], 'dict[K, V]', 'Return a shallow copy of the dictionary.')
      ]
    },

    set: {
      pkg: 'builtins',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Unordered collection of unique hashable elements.',
      fields: [],
      methods: [
        m('add', [['elem', 'T']], 'None', 'Add element elem to the set.'),
        m('remove', [['elem', 'T']], 'None', 'Remove elem from set; raises KeyError if missing.'),
        m('discard', [['elem', 'T']], 'None', 'Remove elem from set if present (no error if missing).'),
        m('pop', [], 'T', 'Remove and return an arbitrary element from the set.'),
        m('clear', [], 'None', 'Remove all elements from the set.'),
        m('union', [['other', 'set[T]']], 'set[T]', 'Return a new set with elements from this set and all others.'),
        m('intersection', [['other', 'set[T]']], 'set[T]', 'Return a new set with elements common to this set and others.'),
        m('difference', [['other', 'set[T]']], 'set[T]', 'Return elements in this set that are not in others.'),
        m('symmetric_difference', [['other', 'set[T]']], 'set[T]', 'Return elements in either set but not both.'),
        m('issubset', [['other', 'set[T]']], 'bool', 'Test whether every element in the set is in other.'),
        m('issuperset', [['other', 'set[T]']], 'bool', 'Test whether every element in other is in the set.'),
        m('isdisjoint', [['other', 'set[T]']], 'bool', 'Return True if the set has no elements in common with other.'),
        m('update', [['other', 'Iterable[T]']], 'None', 'Update the set adding elements from other.'),
        m('copy', [], 'set[T]', 'Return a shallow copy of the set.')
      ]
    },

    str: {
      pkg: 'builtins',
      kind: 'class',
      typeParams: [],
      doc: 'Immutable sequence of Unicode characters.',
      fields: [],
      methods: [
        m('split', [['sep', 'str']], 'list[str]', 'Return a list of words in the string using sep as delimiter.'),
        m('rsplit', [['sep', 'str']], 'list[str]', 'Split from the right.'),
        m('splitlines', [], 'list[str]', 'Return a list of the lines in the string.'),
        m('join', [['iterable', 'Iterable[str]']], 'str', 'Concatenate strings in iterable separated by this string.'),
        m('strip', [['chars', 'str']], 'str', 'Return copy with leading and trailing characters removed.'),
        m('lstrip', [['chars', 'str']], 'str', 'Return copy with leading characters removed.'),
        m('rstrip', [['chars', 'str']], 'str', 'Return copy with trailing characters removed.'),
        m('replace', [['old', 'str'], ['new', 'str']], 'str', 'Return copy with all occurrences of old replaced by new.'),
        m('find', [['sub', 'str']], 'int', 'Return lowest index where substring sub is found, or -1.'),
        m('rfind', [['sub', 'str']], 'int', 'Return highest index where substring sub is found, or -1.'),
        m('index', [['sub', 'str']], 'int', 'Like find(), but raises ValueError when not found.'),
        m('count', [['sub', 'str']], 'int', 'Return number of non-overlapping occurrences of sub.'),
        m('startswith', [['prefix', 'str']], 'bool', 'Return True if string starts with prefix.'),
        m('endswith', [['suffix', 'str']], 'bool', 'Return True if string ends with suffix.'),
        m('lower', [], 'str', 'Return copy converted to lowercase.'),
        m('upper', [], 'str', 'Return copy converted to uppercase.'),
        m('title', [], 'str', 'Return titlecased version of the string.'),
        m('capitalize', [], 'str', 'Return copy with first character capitalized.'),
        m('swapcase', [], 'str', 'Return copy with uppercase converted to lowercase and vice versa.'),
        m('isalpha', [], 'bool', 'Return True if all characters are alphabetic and non-empty.'),
        m('isdigit', [], 'bool', 'Return True if all characters are digits and non-empty.'),
        m('isalnum', [], 'bool', 'Return True if all characters are alphanumeric and non-empty.'),
        m('isspace', [], 'bool', 'Return True if all characters are whitespace and non-empty.'),
        m('isupper', [], 'bool', 'Return True if all cased characters are uppercase.'),
        m('islower', [], 'bool', 'Return True if all cased characters are lowercase.'),
        m('zfill', [['width', 'int']], 'str', 'Pad a numeric string on the left with zeros to fill width.'),
        m('format', [['args', '*Any']], 'str', 'Perform a string formatting operation.')
      ]
    },

    tuple: {
      pkg: 'builtins',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Immutable sequence (Python tuple).',
      fields: [],
      methods: [
        m('count', [['value', 'T']], 'int', 'Return number of occurrences of value.'),
        m('index', [['value', 'T']], 'int', 'Return first index of value.')
      ]
    },

    int: {
      pkg: 'builtins',
      kind: 'class',
      typeParams: [],
      doc: 'Arbitrary-precision integer.',
      fields: [],
      methods: [
        m('bit_length', [], 'int', 'Number of bits necessary to represent this int in binary.'),
        m('bit_count', [], 'int', 'Number of ones in the binary representation (Python 3.10+).')
      ]
    },

    deque: {
      pkg: 'collections',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Double-ended queue with O(1) appends and pops from either side.',
      fields: [],
      methods: [
        m('append', [['x', 'T']], 'None', 'Add x to the right side of the deque.'),
        m('appendleft', [['x', 'T']], 'None', 'Add x to the left side of the deque.'),
        m('pop', [], 'T', 'Remove and return an element from the right side.'),
        m('popleft', [], 'T', 'Remove and return an element from the left side.'),
        m('extend', [['iterable', 'Iterable[T]']], 'None', 'Extend the right side with elements from iterable.'),
        m('extendleft', [['iterable', 'Iterable[T]']], 'None', 'Extend the left side by prepending elements.'),
        m('rotate', [['n', 'int']], 'None', 'Rotate the deque n steps to the right (left if negative).'),
        m('clear', [], 'None', 'Remove all elements from the deque.'),
        m('count', [['x', 'T']], 'int', 'Count number of elements equal to x.'),
        m('reverse', [], 'None', 'Reverse elements of the deque in-place.')
      ]
    },

    Counter: {
      pkg: 'collections',
      kind: 'class',
      typeParams: ['T'],
      extends: 'dict<T, int>',
      doc: 'Dict subclass for counting hashable objects.',
      fields: [],
      methods: [
        m('most_common', [['n', 'int']], 'list[tuple]', 'Return a list of the n most common elements and their counts.'),
        m('elements', [], 'iterator', 'Return an iterator over elements repeating each as many times as its count.'),
        m('subtract', [['iterable_or_mapping', 'Iterable']], 'None', 'Subtract counts from another iterable or mapping.'),
        m('total', [], 'int', 'Sum of the counts (Python 3.10+).')
      ]
    },

    defaultdict: {
      pkg: 'collections',
      kind: 'class',
      typeParams: ['K', 'V'],
      extends: 'dict<K, V>',
      doc: 'Dict subclass that calls a factory function to supply missing values.',
      fields: [
        f('default_factory', 'Callable', 'Factory function for missing keys')
      ],
      methods: []
    },

    OrderedDict: {
      pkg: 'collections',
      kind: 'class',
      typeParams: ['K', 'V'],
      extends: 'dict<K, V>',
      doc: 'Dictionary that remembers insertion order with move_to_end().',
      fields: [],
      methods: [
        m('move_to_end', [['key', 'K'], ['last', 'bool']], 'None', 'Move an existing key to either end (last=True for right end).'),
        m('popitem', [['last', 'bool']], 'tuple', 'Remove and return a (key, value) pair (LIFO if last=True, FIFO if False).')
      ]
    },

    // Standard library modules (accessed as `module.member`)
    collections: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Specialized container datatypes.',
      fields: [],
      methods: [
        m('deque', [['iterable', 'Iterable']], 'deque', 'Create a double-ended queue.'),
        m('Counter', [['iterable', 'Iterable']], 'Counter', 'Create a frequency counter dict.'),
        m('defaultdict', [['default_factory', 'Callable']], 'defaultdict', 'Create a dict with a default value factory.'),
        m('OrderedDict', [], 'OrderedDict', 'Create an ordered dictionary.')
      ]
    },

    heapq: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Min-heap queue algorithm operating on Python lists.',
      fields: [],
      methods: [
        m('heappush', [['heap', 'list'], ['item', 'Any']], 'None', 'Push item onto heap, maintaining the heap invariant.'),
        m('heappop', [['heap', 'list']], 'Any', 'Pop and return the smallest item from the heap.'),
        m('heappushpop', [['heap', 'list'], ['item', 'Any']], 'Any', 'Push item on heap, then pop and return smallest item.'),
        m('heapreplace', [['heap', 'list'], ['item', 'Any']], 'Any', 'Pop and return smallest item, then push new item.'),
        m('heapify', [['x', 'list']], 'None', 'Transform list x into a min-heap, in-place, in O(n) time.'),
        m('nlargest', [['n', 'int'], ['iterable', 'Iterable']], 'list', 'Return a list with the n largest elements.'),
        m('nsmallest', [['n', 'int'], ['iterable', 'Iterable']], 'list', 'Return a list with the n smallest elements.')
      ]
    },

    bisect: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Array bisection (binary search) algorithms.',
      fields: [],
      methods: [
        m('bisect_left', [['a', 'list'], ['x', 'Any']], 'int', 'Locate insertion point for x in sorted list a to maintain order (leftmost).'),
        m('bisect_right', [['a', 'list'], ['x', 'Any']], 'int', 'Locate insertion point for x in sorted list a after existing entries.'),
        m('bisect', [['a', 'list'], ['x', 'Any']], 'int', 'Alias for bisect_right.'),
        m('insort_left', [['a', 'list'], ['x', 'Any']], 'None', 'Insert x in sorted list a (leftmost).'),
        m('insort_right', [['a', 'list'], ['x', 'Any']], 'None', 'Insert x in sorted list a (rightmost).')
      ]
    },

    math: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Mathematical functions.',
      fields: [
        f('inf', 'float', 'Floating-point positive infinity'),
        f('nan', 'float', 'Floating-point Not-a-Number'),
        f('pi', 'float', 'Mathematical constant pi (3.14159...)'),
        f('e', 'float', 'Mathematical constant e (2.71828...)')
      ],
      methods: [
        m('gcd', [['integers', '*int']], 'int', 'Greatest common divisor of integer arguments.'),
        m('lcm', [['integers', '*int']], 'int', 'Least common multiple of integer arguments (Python 3.9+).'),
        m('sqrt', [['x', 'float']], 'float', 'Return the square root of x.'),
        m('isqrt', [['n', 'int']], 'int', 'Return the integer square root of nonnegative integer n.'),
        m('ceil', [['x', 'float']], 'int', 'Return ceiling of x as an int.'),
        m('floor', [['x', 'float']], 'int', 'Return floor of x as an int.'),
        m('comb', [['n', 'int'], ['k', 'int']], 'int', 'Number of ways to choose k items from n items without order (nCk).'),
        m('perm', [['n', 'int'], ['k', 'int']], 'int', 'Number of ways to choose k items from n items with order (nPk).'),
        m('factorial', [['n', 'int']], 'int', 'Return n factorial as an integer.'),
        m('log', [['x', 'float'], ['base', 'float']], 'float', 'Return logarithm of x to the given base (default e).'),
        m('log2', [['x', 'float']], 'float', 'Return base-2 logarithm of x.'),
        m('log10', [['x', 'float']], 'float', 'Return base-10 logarithm of x.'),
        m('pow', [['x', 'float'], ['y', 'float']], 'float', 'Return x raised to power y.'),
        m('dist', [['p', 'Iterable'], ['q', 'Iterable']], 'float', 'Return Euclidean distance between two points p and q.'),
        m('prod', [['iterable', 'Iterable']], 'int', 'Calculate product of all elements in iterable.')
      ]
    },

    itertools: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Functions creating iterators for efficient looping.',
      fields: [],
      methods: [
        m('accumulate', [['iterable', 'Iterable']], 'iterator', 'Make an iterator that returns accumulated sums or binary function results.'),
        m('chain', [['iterables', '*Iterable']], 'iterator', 'Chain multiple iterables consecutively.'),
        m('combinations', [['iterable', 'Iterable'], ['r', 'int']], 'iterator', 'Return r-length subsequences of elements from input iterable.'),
        m('permutations', [['iterable', 'Iterable'], ['r', 'int']], 'iterator', 'Return successive r-length permutations of elements.'),
        m('product', [['iterables', '*Iterable']], 'iterator', 'Cartesian product of input iterables.'),
        m('groupby', [['iterable', 'Iterable']], 'iterator', 'Group consecutive equal keys.'),
        m('zip_longest', [['iterables', '*Iterable']], 'iterator', 'Zip iterables filling missing values with fillvalue.')
      ]
    },

    functools: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Higher-order functions and operations on callable objects.',
      fields: [],
      methods: [
        m('cache', [['user_function', 'Callable']], 'Callable', 'Simple lightweight unbounded memoization cache (Python 3.9+).'),
        m('lru_cache', [['maxsize', 'int']], 'Callable', 'Decorator to wrap a function with a memoizing callable.'),
        m('cmp_to_key', [['func', 'Callable']], 'Callable', 'Transform an old-style comparison function to a key function.'),
        m('reduce', [['function', 'Callable'], ['iterable', 'Iterable']], 'Any', 'Apply function cumulatively to items of iterable.')
      ]
    },

    re: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Regular expression operations.',
      fields: [],
      methods: [
        m('match', [['pattern', 'str'], ['string', 'str']], 'Match', 'Match pattern at the start of string.'),
        m('search', [['pattern', 'str'], ['string', 'str']], 'Match', 'Scan through string looking for first match.'),
        m('findall', [['pattern', 'str'], ['string', 'str']], 'list[str]', 'Return all non-overlapping matches in string.'),
        m('sub', [['pattern', 'str'], ['repl', 'str'], ['string', 'str']], 'str', 'Replace occurrences of pattern in string with repl.'),
        m('split', [['pattern', 'str'], ['string', 'str']], 'list[str]', 'Split string by occurrences of pattern.')
      ]
    },

    string: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'Common string constants.',
      fields: [
        f('ascii_lowercase', 'str', 'The lowercase letters abcdefghijklmnopqrstuvwxyz'),
        f('ascii_uppercase', 'str', 'The uppercase letters ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
        f('ascii_letters', 'str', 'Concatenation of ascii_lowercase and ascii_uppercase'),
        f('digits', 'str', 'The string 0123456789')
      ],
      methods: []
    },

    sys: {
      pkg: 'stdlib',
      kind: 'module',
      typeParams: [],
      doc: 'System-specific parameters and functions.',
      fields: [
        f('maxsize', 'int', 'Largest positive integer supported by platform\'s Py_ssize_t')
      ],
      methods: [
        m('setrecursionlimit', [['limit', 'int']], 'None', 'Set the maximum depth of the Python interpreter stack.')
      ]
    }
  };

  // Globals LeetCode pre-imports in Python 3 environments
  const LEETCODE_PREIMPORTED = [
    'deque', 'Counter', 'defaultdict', 'OrderedDict',
    'heappush', 'heappop', 'heapify', 'nlargest', 'nsmallest',
    'bisect_left', 'bisect_right', 'bisect', 'insort_left', 'insort_right',
    'cache', 'lru_cache', 'cmp_to_key', 'reduce',
    'collections', 'heapq', 'bisect', 'math', 'itertools', 'functools', 're', 'string', 'sys'
  ];

  const LEETCODE_BUILTIN_FALLBACKS = {
    ListNode: {
      pkg: 'leetcode',
      kind: 'class',
      typeParams: [],
      doc: 'LeetCode singly-linked list node.',
      fields: [
        f('val', 'int', 'Node integer value'),
        f('next', 'ListNode', 'Next ListNode or None')
      ],
      methods: []
    },
    TreeNode: {
      pkg: 'leetcode',
      kind: 'class',
      typeParams: [],
      doc: 'LeetCode binary tree node.',
      fields: [
        f('val', 'int', 'Node integer value'),
        f('left', 'TreeNode', 'Left TreeNode child or None'),
        f('right', 'TreeNode', 'Right TreeNode child or None')
      ],
      methods: []
    }
  };

  const exported = {
    PYTHON_KEYWORDS,
    PYTHON_SNIPPETS,
    BUILTIN_FUNCTIONS,
    STDLIB_CLASSES,
    LEETCODE_PREIMPORTED,
    LEETCODE_BUILTIN_FALLBACKS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_AC__ = root.__LC_AC__ || {};
    root.__LC_AC__.pythonStdlib = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
