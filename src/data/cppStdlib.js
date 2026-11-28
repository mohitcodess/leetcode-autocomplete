(function (root) {
  'use strict';

  const PRIMITIVE_TYPES = [
    'int', 'long', 'long long', 'short', 'char', 'bool', 'float', 'double',
    'unsigned', 'unsigned int', 'unsigned long', 'unsigned long long',
    'size_t', 'void', 'auto', 'int32_t', 'int64_t', 'uint32_t', 'uint64_t'
  ];

  const CPP_KEYWORDS = [
    'alignas', 'alignof', 'and', 'asm', 'auto', 'bool', 'break', 'case', 'catch',
    'char', 'class', 'const', 'constexpr', 'continue', 'decltype', 'default',
    'delete', 'do', 'double', 'else', 'enum', 'explicit', 'extern', 'false',
    'final', 'float', 'for', 'friend', 'goto', 'if', 'inline', 'int', 'long',
    'mutable', 'namespace', 'new', 'noexcept', 'nullptr', 'operator', 'or',
    'override', 'private', 'protected', 'public', 'return', 'short', 'signed',
    'sizeof', 'static', 'static_cast', 'dynamic_cast', 'struct', 'switch',
    'template', 'this', 'throw', 'true', 'try', 'typedef', 'typename', 'union',
    'unsigned', 'using', 'virtual', 'void', 'volatile', 'while'
  ];

  const CPP_SNIPPETS = [
    {
      label: 'fori',
      detail: 'Indexed for loop',
      insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ++${1:i}) {\n\t$0\n}',
      doc: 'Standard indexed C++ for loop'
    },
    {
      label: 'forr',
      detail: 'Reverse indexed for loop',
      insertText: 'for (int ${1:i} = ${2:n} - 1; ${1:i} >= 0; --${1:i}) {\n\t$0\n}',
      doc: 'Reverse indexed C++ for loop'
    },
    {
      label: 'foreach',
      detail: 'Range-based for loop',
      insertText: 'for (const auto& ${1:item} : ${2:container}) {\n\t$0\n}',
      doc: 'Range-based for loop over container'
    },
    {
      label: 'all',
      detail: 'v.begin(), v.end()',
      insertText: '${1:v}.begin(), ${1:v}.end()',
      doc: 'Iterator range from begin() to end()'
    },
    {
      label: 'rall',
      detail: 'v.rbegin(), v.rend()',
      insertText: '${1:v}.rbegin(), ${1:v}.rend()',
      doc: 'Reverse iterator range from rbegin() to rend()'
    },
    {
      label: 'cout',
      detail: 'std::cout << ... << endl',
      insertText: 'cout << $1 << "\\n";$0',
      doc: 'Print to standard output'
    },
    {
      label: 'ifn',
      detail: 'if (ptr == nullptr)',
      insertText: 'if (${1:ptr} == nullptr) {\n\t$0\n}',
      doc: 'Null pointer check'
    }
  ];

  function m(name, params, returnType, doc, isStatic) {
    return {
      name,
      params: params.map(function (p) { return { name: p[0], type: p[1] }; }),
      returnType,
      doc: doc || '',
      isStatic: Boolean(isStatic)
    };
  }

  function f(name, type, doc, isStatic) {
    return { name, type, doc: doc || '', isStatic: Boolean(isStatic) };
  }

  function c(params, doc) {
    return {
      params: params.map(function (p) { return { name: p[0], type: p[1] }; }),
      doc: doc || ''
    };
  }

  const STDLIB_CLASSES = {
    vector: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Dynamic contiguous array (std::vector<T>).',
      constructors: [
        c([], 'Empty vector.'),
        c([['count', 'size_t']], 'Vector with count default-initialized elements.'),
        c([['count', 'size_t'], ['value', 'const T&']], 'Vector with count copies of value.')
      ],
      fields: [],
      methods: [
        m('push_back', [['value', 'const T&']], 'void', 'Adds an element to the end.'),
        m('emplace_back', [['args', 'Args&&...']], 'T&', 'Constructs an element in-place at the end.'),
        m('pop_back', [], 'void', 'Removes the last element.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the container is empty.'),
        m('clear', [], 'void', 'Erases all elements from the container.'),
        m('resize', [['count', 'size_t']], 'void', 'Resizes the container to contain count elements.'),
        m('resize', [['count', 'size_t'], ['value', 'const T&']], 'void', 'Resizes and fills new elements with value.'),
        m('reserve', [['new_cap', 'size_t']], 'void', 'Increases capacity to at least new_cap.'),
        m('assign', [['count', 'size_t'], ['value', 'const T&']], 'void', 'Replaces contents with count copies of value.'),
        m('front', [], 'T&', 'Accesses the first element.'),
        m('back', [], 'T&', 'Accesses the last element.'),
        m('at', [['pos', 'size_t']], 'T&', 'Accesses element at pos with bounds checking.'),
        m('begin', [], 'iterator<T>', 'Returns an iterator to the beginning.'),
        m('end', [], 'iterator<T>', 'Returns an iterator to the end.'),
        m('rbegin', [], 'iterator<T>', 'Returns a reverse iterator to the beginning.'),
        m('rend', [], 'iterator<T>', 'Returns a reverse iterator to the end.'),
        m('insert', [['pos', 'iterator'], ['value', 'const T&']], 'iterator<T>', 'Inserts element before pos.'),
        m('erase', [['pos', 'iterator']], 'iterator<T>', 'Erases element at pos.'),
        m('data', [], 'T*', 'Direct access to underlying contiguous array.'),
        m('swap', [['other', 'vector<T>&']], 'void', 'Swaps the contents with other.')
      ]
    },

    string: {
      pkg: 'std',
      kind: 'class',
      typeParams: [],
      doc: 'Standard mutable character string (std::string).',
      constructors: [
        c([], 'Empty string.'),
        c([['s', 'const char*']], 'Constructs string from C-string.'),
        c([['count', 'size_t'], ['ch', 'char']], 'Constructs string of count copies of ch.')
      ],
      fields: [
        f('npos', 'size_t', 'Special value indicating not found (-1 as size_t).', true)
      ],
      methods: [
        m('length', [], 'size_t', 'Returns the number of characters.'),
        m('size', [], 'size_t', 'Returns the number of characters.'),
        m('empty', [], 'bool', 'Checks if the string is empty.'),
        m('clear', [], 'void', 'Clears the contents.'),
        m('push_back', [['ch', 'char']], 'void', 'Appends a character to the end.'),
        m('pop_back', [], 'void', 'Removes the last character.'),
        m('append', [['str', 'const string&']], 'string&', 'Appends characters to the end.'),
        m('substr', [['pos', 'size_t'], ['len', 'size_t']], 'string', 'Returns a substring starting at pos of length len.'),
        m('substr', [['pos', 'size_t']], 'string', 'Returns a substring from pos to the end.'),
        m('find', [['str', 'const string&'], ['pos', 'size_t']], 'size_t', 'Finds the first occurrence of str, or string::npos.'),
        m('rfind', [['str', 'const string&']], 'size_t', 'Finds the last occurrence of str, or string::npos.'),
        m('find_first_of', [['str', 'const string&']], 'size_t', 'Finds first character equal to any in str.'),
        m('find_last_of', [['str', 'const string&']], 'size_t', 'Finds last character equal to any in str.'),
        m('replace', [['pos', 'size_t'], ['count', 'size_t'], ['str', 'const string&']], 'string&', 'Replaces specified portion of string.'),
        m('erase', [['pos', 'size_t'], ['count', 'size_t']], 'string&', 'Removes characters from the string.'),
        m('insert', [['pos', 'size_t'], ['str', 'const string&']], 'string&', 'Inserts characters at pos.'),
        m('compare', [['str', 'const string&']], 'int', 'Compares two strings lexicographically.'),
        m('c_str', [], 'const char*', 'Returns a null-terminated C-string pointer.'),
        m('front', [], 'char&', 'Accesses the first character.'),
        m('back', [], 'char&', 'Accesses the last character.'),
        m('begin', [], 'iterator<char>', 'Returns an iterator to the beginning.'),
        m('end', [], 'iterator<char>', 'Returns an iterator to the end.'),
        m('resize', [['count', 'size_t']], 'void', 'Changes the number of characters stored.')
      ]
    },

    unordered_map: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['K', 'V'],
      doc: 'Hash-table associative container mapping keys to values (O(1) average).',
      constructors: [
        c([], 'Empty unordered_map.')
      ],
      fields: [],
      methods: [
        m('insert', [['value', 'pair<K, V>']], 'pair<iterator<pair<K, V>>, bool>', 'Inserts key-value pair.'),
        m('emplace', [['key', 'K'], ['val', 'V']], 'pair<iterator<pair<K, V>>, bool>', 'Constructs element in-place.'),
        m('erase', [['key', 'const K&']], 'size_t', 'Removes element with key.'),
        m('find', [['key', 'const K&']], 'iterator<pair<K, V>>', 'Finds element with specific key, or end().'),
        m('count', [['key', 'const K&']], 'size_t', 'Returns 1 if key exists, 0 otherwise.'),
        m('contains', [['key', 'const K&']], 'bool', 'Checks if key exists in container (C++20).'),
        m('at', [['key', 'const K&']], 'V&', 'Accesses specified element with bounds checking.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the container is empty.'),
        m('clear', [], 'void', 'Clears the contents.'),
        m('reserve', [['count', 'size_t']], 'void', 'Reserves space for at least count elements.'),
        m('begin', [], 'iterator<pair<K, V>>', 'Returns an iterator to the beginning.'),
        m('end', [], 'iterator<pair<K, V>>', 'Returns an iterator to the end.')
      ]
    },

    map: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['K', 'V'],
      doc: 'Ordered associative container (Red-Black Tree, O(log n)).',
      constructors: [c([], 'Empty ordered map.')],
      fields: [],
      methods: [
        m('insert', [['value', 'pair<K, V>']], 'pair<iterator<pair<K, V>>, bool>', 'Inserts key-value pair.'),
        m('emplace', [['key', 'K'], ['val', 'V']], 'pair<iterator<pair<K, V>>, bool>', 'Constructs element in-place.'),
        m('erase', [['key', 'const K&']], 'size_t', 'Removes element with key.'),
        m('find', [['key', 'const K&']], 'iterator<pair<K, V>>', 'Finds element with specific key, or end().'),
        m('count', [['key', 'const K&']], 'size_t', 'Returns 1 if key exists, 0 otherwise.'),
        m('contains', [['key', 'const K&']], 'bool', 'Checks if key exists (C++20).'),
        m('lower_bound', [['key', 'const K&']], 'iterator<pair<K, V>>', 'Iterator to first element with key >= given key.'),
        m('upper_bound', [['key', 'const K&']], 'iterator<pair<K, V>>', 'Iterator to first element with key > given key.'),
        m('at', [['key', 'const K&']], 'V&', 'Accesses element with bounds checking.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the container is empty.'),
        m('clear', [], 'void', 'Clears the contents.'),
        m('begin', [], 'iterator<pair<K, V>>', 'Returns an iterator to the beginning.'),
        m('end', [], 'iterator<pair<K, V>>', 'Returns an iterator to the end.'),
        m('rbegin', [], 'iterator<pair<K, V>>', 'Returns a reverse iterator to the beginning.'),
        m('rend', [], 'iterator<pair<K, V>>', 'Returns a reverse iterator to the end.')
      ]
    },

    unordered_set: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Hash-table container storing unique keys (O(1) average).',
      constructors: [c([], 'Empty unordered_set.')],
      fields: [],
      methods: [
        m('insert', [['value', 'const T&']], 'pair<iterator<T>, bool>', 'Inserts element.'),
        m('emplace', [['args', 'Args&&...']], 'pair<iterator<T>, bool>', 'Constructs element in-place.'),
        m('erase', [['key', 'const T&']], 'size_t', 'Removes element.'),
        m('find', [['key', 'const T&']], 'iterator<T>', 'Finds element, or end().'),
        m('count', [['key', 'const T&']], 'size_t', 'Returns 1 if key exists, 0 otherwise.'),
        m('contains', [['key', 'const T&']], 'bool', 'Checks if key exists (C++20).'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the container is empty.'),
        m('clear', [], 'void', 'Clears the contents.'),
        m('begin', [], 'iterator<T>', 'Returns an iterator to the beginning.'),
        m('end', [], 'iterator<T>', 'Returns an iterator to the end.')
      ]
    },

    set: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Ordered container of unique keys (Red-Black Tree, O(log n)).',
      constructors: [c([], 'Empty ordered set.')],
      fields: [],
      methods: [
        m('insert', [['value', 'const T&']], 'pair<iterator<T>, bool>', 'Inserts element.'),
        m('emplace', [['args', 'Args&&...']], 'pair<iterator<T>, bool>', 'Constructs element in-place.'),
        m('erase', [['key', 'const T&']], 'size_t', 'Removes element.'),
        m('find', [['key', 'const T&']], 'iterator<T>', 'Finds element, or end().'),
        m('count', [['key', 'const T&']], 'size_t', 'Returns 1 if key exists, 0 otherwise.'),
        m('contains', [['key', 'const T&']], 'bool', 'Checks if key exists (C++20).'),
        m('lower_bound', [['key', 'const T&']], 'iterator<T>', 'Iterator to first element >= key.'),
        m('upper_bound', [['key', 'const T&']], 'iterator<T>', 'Iterator to first element > key.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the container is empty.'),
        m('clear', [], 'void', 'Clears the contents.'),
        m('begin', [], 'iterator<T>', 'Returns an iterator to the beginning.'),
        m('end', [], 'iterator<T>', 'Returns an iterator to the end.'),
        m('rbegin', [], 'iterator<T>', 'Returns a reverse iterator to the beginning.'),
        m('rend', [], 'iterator<T>', 'Returns a reverse iterator to the end.')
      ]
    },

    queue: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'FIFO queue container adaptor.',
      constructors: [c([], 'Empty queue.')],
      fields: [],
      methods: [
        m('push', [['value', 'const T&']], 'void', 'Inserts element at the back.'),
        m('emplace', [['args', 'Args&&...']], 'void', 'Constructs element in-place at the back.'),
        m('pop', [], 'void', 'Removes the front element.'),
        m('front', [], 'T&', 'Accesses the first element.'),
        m('back', [], 'T&', 'Accesses the last element.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the container is empty.')
      ]
    },

    priority_queue: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Max-heap priority queue (top() is largest by default).',
      constructors: [
        c([], 'Empty max-heap priority_queue.')
      ],
      fields: [],
      methods: [
        m('push', [['value', 'const T&']], 'void', 'Inserts element and maintains heap property.'),
        m('emplace', [['args', 'Args&&...']], 'void', 'Constructs element in-place in heap.'),
        m('pop', [], 'void', 'Removes the top element.'),
        m('top', [], 'const T&', 'Accesses the top element without removing it.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the heap is empty.')
      ]
    },

    stack: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'LIFO stack container adaptor.',
      constructors: [c([], 'Empty stack.')],
      fields: [],
      methods: [
        m('push', [['value', 'const T&']], 'void', 'Inserts element at the top.'),
        m('emplace', [['args', 'Args&&...']], 'void', 'Constructs element in-place at the top.'),
        m('pop', [], 'void', 'Removes the top element.'),
        m('top', [], 'T&', 'Accesses the top element.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the stack is empty.')
      ]
    },

    deque: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Double-ended queue supporting O(1) push/pop at both ends.',
      constructors: [c([], 'Empty deque.')],
      fields: [],
      methods: [
        m('push_back', [['value', 'const T&']], 'void', 'Adds an element to the end.'),
        m('push_front', [['value', 'const T&']], 'void', 'Adds an element to the front.'),
        m('emplace_back', [['args', 'Args&&...']], 'T&', 'Constructs element in-place at the end.'),
        m('emplace_front', [['args', 'Args&&...']], 'T&', 'Constructs element in-place at the front.'),
        m('pop_back', [], 'void', 'Removes the last element.'),
        m('pop_front', [], 'void', 'Removes the first element.'),
        m('front', [], 'T&', 'Accesses the first element.'),
        m('back', [], 'T&', 'Accesses the last element.'),
        m('at', [['pos', 'size_t']], 'T&', 'Accesses element with bounds checking.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the deque is empty.'),
        m('clear', [], 'void', 'Clears the contents.'),
        m('begin', [], 'iterator<T>', 'Returns an iterator to the beginning.'),
        m('end', [], 'iterator<T>', 'Returns an iterator to the end.')
      ]
    },

    list: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'Doubly-linked list container (std::list<T>).',
      constructors: [c([], 'Empty list.')],
      fields: [],
      methods: [
        m('push_back', [['value', 'const T&']], 'void', 'Adds element to the end.'),
        m('push_front', [['value', 'const T&']], 'void', 'Adds element to the front.'),
        m('pop_back', [], 'void', 'Removes last element.'),
        m('pop_front', [], 'void', 'Removes first element.'),
        m('front', [], 'T&', 'Accesses first element.'),
        m('back', [], 'T&', 'Accesses last element.'),
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks whether the list is empty.'),
        m('clear', [], 'void', 'Clears contents.'),
        m('splice', [['pos', 'iterator'], ['other', 'list<T>&']], 'void', 'Transfers elements from another list.'),
        m('erase', [['pos', 'iterator']], 'iterator<T>', 'Erases element at pos.'),
        m('begin', [], 'iterator<T>', 'Returns iterator to the beginning.'),
        m('end', [], 'iterator<T>', 'Returns iterator to the end.')
      ]
    },

    pair: {
      pkg: 'std',
      kind: 'struct',
      typeParams: ['T1', 'T2'],
      doc: 'Pair of two heterogeneous values (std::pair<T1, T2>).',
      constructors: [
        c([], 'Default-initialized pair.'),
        c([['x', 'const T1&'], ['y', 'const T2&']], 'Constructs pair from first and second.')
      ],
      fields: [
        f('first', 'T1', 'First element of the pair'),
        f('second', 'T2', 'Second element of the pair')
      ],
      methods: []
    },

    bitset: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['N'],
      doc: 'Fixed-size sequence of N bits.',
      constructors: [
        c([], 'All bits set to 0.'),
        c([['val', 'unsigned long long']], 'Initializes from integer bit pattern.')
      ],
      fields: [],
      methods: [
        m('set', [['pos', 'size_t']], 'bitset<N>&', 'Sets bit at pos to true.'),
        m('reset', [['pos', 'size_t']], 'bitset<N>&', 'Resets bit at pos to false.'),
        m('flip', [['pos', 'size_t']], 'bitset<N>&', 'Flips bit at pos.'),
        m('test', [['pos', 'size_t']], 'bool', 'Returns value of bit at pos.'),
        m('count', [], 'size_t', 'Returns the number of bits set to true.'),
        m('size', [], 'size_t', 'Returns the number of bits.'),
        m('any', [], 'bool', 'Checks if any bit is set to true.'),
        m('none', [], 'bool', 'Checks if no bits are set to true.'),
        m('all', [], 'bool', 'Checks if all bits are set to true.'),
        m('to_ulong', [], 'unsigned long', 'Converts contents to unsigned long.'),
        m('to_ullong', [], 'unsigned long long', 'Converts contents to unsigned long long.'),
        m('to_string', [], 'string', 'Converts contents to a string of 0s and 1s.')
      ]
    },

    array: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T', 'N'],
      doc: 'Fixed-size stack-allocated array (std::array<T, N>).',
      constructors: [],
      fields: [],
      methods: [
        m('size', [], 'size_t', 'Returns the number of elements.'),
        m('empty', [], 'bool', 'Checks if size is 0.'),
        m('fill', [['value', 'const T&']], 'void', 'Fills the array with value.'),
        m('front', [], 'T&', 'Accesses first element.'),
        m('back', [], 'T&', 'Accesses last element.'),
        m('at', [['pos', 'size_t']], 'T&', 'Accesses element with bounds checking.'),
        m('begin', [], 'iterator<T>', 'Returns iterator to the beginning.'),
        m('end', [], 'iterator<T>', 'Returns iterator to the end.')
      ]
    },

    iterator: {
      pkg: 'std',
      kind: 'class',
      typeParams: ['T'],
      doc: 'STL container iterator.',
      constructors: [],
      fields: [],
      methods: []
    },

    ostream: {
      pkg: 'std',
      kind: 'class',
      typeParams: [],
      doc: 'Output stream (std::ostream).',
      constructors: [],
      fields: [],
      methods: [
        m('flush', [], 'ostream&', 'Flushes the output stream.')
      ]
    }
  };

  // Standard library functions & constants available in `std::` and globally on LeetCode
  const STD_FUNCTIONS = [
    m('sort', [['first', 'Iter'], ['last', 'Iter']], 'void', 'Sorts elements in [first, last) in ascending order.', true),
    m('sort', [['first', 'Iter'], ['last', 'Iter'], ['comp', 'Compare']], 'void', 'Sorts elements using custom comparator.', true),
    m('stable_sort', [['first', 'Iter'], ['last', 'Iter']], 'void', 'Sorts preserving relative order of equivalent elements.', true),
    m('nth_element', [['first', 'Iter'], ['nth', 'Iter'], ['last', 'Iter']], 'void', 'Partially sorts so nth element is in its final sorted position (O(n) average).', true),
    m('reverse', [['first', 'Iter'], ['last', 'Iter']], 'void', 'Reverses the order of elements in [first, last).', true),
    m('rotate', [['first', 'Iter'], ['n_first', 'Iter'], ['last', 'Iter']], 'Iter', 'Rotates elements so n_first becomes the new first element.', true),
    m('unique', [['first', 'Iter'], ['last', 'Iter']], 'Iter', 'Eliminates consecutive duplicate elements.', true),
    m('lower_bound', [['first', 'Iter'], ['last', 'Iter'], ['value', 'const T&']], 'Iter', 'Returns iterator to first element >= value in sorted range.', true),
    m('upper_bound', [['first', 'Iter'], ['last', 'Iter'], ['value', 'const T&']], 'Iter', 'Returns iterator to first element > value in sorted range.', true),
    m('binary_search', [['first', 'Iter'], ['last', 'Iter'], ['value', 'const T&']], 'bool', 'Checks if value exists in sorted range [first, last).', true),
    m('min', [['a', 'const T&'], ['b', 'const T&']], 'const T&', 'Returns the smaller of two values.', true),
    m('max', [['a', 'const T&'], ['b', 'const T&']], 'const T&', 'Returns the greater of two values.', true),
    m('min_element', [['first', 'Iter'], ['last', 'Iter']], 'Iter', 'Returns iterator to the smallest element in [first, last).', true),
    m('max_element', [['first', 'Iter'], ['last', 'Iter']], 'Iter', 'Returns iterator to the largest element in [first, last).', true),
    m('accumulate', [['first', 'Iter'], ['last', 'Iter'], ['init', 'T']], 'T', 'Computes the sum of init and elements in [first, last).', true),
    m('iota', [['first', 'Iter'], ['last', 'Iter'], ['value', 'T']], 'void', 'Fills range with sequentially increasing values starting at value.', true),
    m('fill', [['first', 'Iter'], ['last', 'Iter'], ['value', 'const T&']], 'void', 'Assigns value to all elements in [first, last).', true),
    m('swap', [['a', 'T&'], ['b', 'T&']], 'void', 'Swaps the values of a and b.', true),
    m('make_pair', [['t', 'T1'], ['u', 'T2']], 'pair<T1, T2>', 'Creates a std::pair deducing element types.', true),
    m('move', [['t', 'T&']], 'T&&', 'Converts argument to an rvalue reference for move semantics.', true),
    m('to_string', [['value', 'int']], 'string', 'Converts a numeric value to std::string.', true),
    m('stoi', [['str', 'const string&']], 'int', 'Parses a string into a signed int.', true),
    m('stol', [['str', 'const string&']], 'long', 'Parses a string into a long.', true),
    m('stoll', [['str', 'const string&']], 'long long', 'Parses a string into a long long.', true),
    m('stod', [['str', 'const string&']], 'double', 'Parses a string into a double.', true),
    m('abs', [['n', 'int']], 'int', 'Returns absolute value.', true),
    m('sqrt', [['arg', 'double']], 'double', 'Returns square root.', true),
    m('pow', [['base', 'double'], ['exp', 'double']], 'double', 'Computes base raised to exp.', true),
    m('ceil', [['arg', 'double']], 'double', 'Smallest integer value >= arg.', true),
    m('floor', [['arg', 'double']], 'double', 'Largest integer value <= arg.', true),
    m('round', [['arg', 'double']], 'double', 'Rounds to nearest integer.', true),
    m('log2', [['arg', 'double']], 'double', 'Base-2 logarithm.', true),
    m('log10', [['arg', 'double']], 'double', 'Base-10 logarithm.', true),
    m('gcd', [['a', 'int'], ['b', 'int']], 'int', 'Greatest common divisor (C++17).', true),
    m('lcm', [['a', 'int'], ['b', 'int']], 'int', 'Least common multiple (C++17).', true),
    m('__builtin_popcount', [['x', 'unsigned int']], 'int', 'GCC/Clang builtin: counts set bits in 32-bit int.', true),
    m('__builtin_popcountll', [['x', 'unsigned long long']], 'int', 'GCC/Clang builtin: counts set bits in 64-bit int.', true)
  ];

  const STD_CONSTANTS = [
    f('INT_MAX', 'int', 'Maximum value for 32-bit signed int (2147483647)', true),
    f('INT_MIN', 'int', 'Minimum value for 32-bit signed int (-2147483648)', true),
    f('LLONG_MAX', 'long long', 'Maximum value for 64-bit long long', true),
    f('LLONG_MIN', 'long long', 'Minimum value for 64-bit long long', true),
    f('cout', 'ostream', 'Standard output stream', true),
    f('endl', 'char', 'Newline + flush manipulator', true)
  ];

  const LEETCODE_BUILTIN_FALLBACKS = {
    ListNode: {
      pkg: 'leetcode',
      kind: 'struct',
      typeParams: [],
      doc: 'LeetCode singly-linked list node.',
      constructors: [
        c([], 'Default ListNode(0, nullptr).'),
        c([['x', 'int']], 'ListNode with value x.'),
        c([['x', 'int'], ['next', 'ListNode*']], 'ListNode with value x and next pointer.')
      ],
      fields: [
        f('val', 'int', 'Node integer value'),
        f('next', 'ListNode*', 'Pointer to the next node')
      ],
      methods: []
    },
    TreeNode: {
      pkg: 'leetcode',
      kind: 'struct',
      typeParams: [],
      doc: 'LeetCode binary tree node.',
      constructors: [
        c([], 'Default TreeNode(0, nullptr, nullptr).'),
        c([['x', 'int']], 'TreeNode with value x.'),
        c([['x', 'int'], ['left', 'TreeNode*'], ['right', 'TreeNode*']], 'TreeNode with value, left, and right children.')
      ],
      fields: [
        f('val', 'int', 'Node integer value'),
        f('left', 'TreeNode*', 'Left child pointer'),
        f('right', 'TreeNode*', 'Right child pointer')
      ],
      methods: []
    }
  };

  const exported = {
    PRIMITIVE_TYPES,
    CPP_KEYWORDS,
    CPP_SNIPPETS,
    STDLIB_CLASSES,
    STD_FUNCTIONS,
    STD_CONSTANTS,
    LEETCODE_BUILTIN_FALLBACKS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_AC__ = root.__LC_AC__ || {};
    root.__LC_AC__.cppStdlib = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
