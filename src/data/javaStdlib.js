(function (root) {
  'use strict';

  const PRIMITIVE_TYPES = [
    'int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void'
  ];

  const PRIMITIVE_BOXED = {
    int: 'Integer',
    long: 'Long',
    double: 'Double',
    float: 'Float',
    boolean: 'Boolean',
    char: 'Character',
    byte: 'Byte',
    short: 'Short',
    void: 'Void'
  };

  const JAVA_KEYWORDS = [
    'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char',
    'class', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum',
    'extends', 'false', 'final', 'finally', 'float', 'for', 'if', 'implements',
    'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'null',
    'package', 'private', 'protected', 'public', 'record', 'return', 'short',
    'static', 'strictfp', 'super', 'switch', 'synchronized', 'this', 'throw',
    'throws', 'transient', 'true', 'try', 'var', 'void', 'volatile', 'while'
  ];

  const JAVA_SNIPPETS = [
    {
      label: 'fori',
      detail: 'Indexed for loop',
      insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}',
      doc: 'Standard indexed for loop: for (int i = 0; i < n; i++)'
    },
    {
      label: 'forr',
      detail: 'Reverse indexed for loop',
      insertText: 'for (int ${1:i} = ${2:n} - 1; ${1:i} >= 0; ${1:i}--) {\n\t$0\n}',
      doc: 'Reverse indexed for loop: for (int i = n - 1; i >= 0; i--)'
    },
    {
      label: 'foreach',
      detail: 'Enhanced for-each loop',
      insertText: 'for (${1:var} ${2:item} : ${3:collection}) {\n\t$0\n}',
      doc: 'Enhanced for-each loop over an Iterable or array'
    },
    {
      label: 'sout',
      detail: 'System.out.println()',
      insertText: 'System.out.println($1);$0',
      doc: 'Prints a line to standard output'
    },
    {
      label: 'souf',
      detail: 'System.out.printf()',
      insertText: 'System.out.printf("${1:%s\\n}", $2);$0',
      doc: 'Prints formatted output to standard output'
    },
    {
      label: 'ifn',
      detail: 'if (expr == null)',
      insertText: 'if (${1:obj} == null) {\n\t$0\n}',
      doc: 'Null check conditional block'
    },
    {
      label: 'inn',
      detail: 'if (expr != null)',
      insertText: 'if (${1:obj} != null) {\n\t$0\n}',
      doc: 'Non-null check conditional block'
    },
    {
      label: 'tryc',
      detail: 'try-catch block',
      insertText: 'try {\n\t$1\n} catch (${2:Exception} ${3:e}) {\n\t$0\n}',
      doc: 'Try-catch exception handling block'
    }
  ];

  const LEETCODE_DEFAULT_PACKAGES = [
    'java.lang',
    'java.util',
    'java.math',
    'java.io',
    'java.util.stream',
    'java.util.function',
    'java.util.regex'
  ];

  // Compact method builder: [name, params, returnType, doc, isStatic?]
  function m(name, params, returnType, doc, isStatic) {
    return {
      name,
      params: params.map(function (p) { return { name: p[0], type: p[1] }; }),
      returnType,
      doc: doc || '',
      isStatic: Boolean(isStatic)
    };
  }

  function c(params, doc) {
    return {
      params: params.map(function (p) { return { name: p[0], type: p[1] }; }),
      doc: doc || ''
    };
  }

  function f(name, type, doc, isStatic) {
    return { name, type, doc: doc || '', isStatic: Boolean(isStatic) };
  }

  const STDLIB_CLASSES = {
    Object: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: null,
      implements: [],
      doc: 'Root of the Java class hierarchy.',
      constructors: [c([], 'Constructs an Object.')],
      fields: [],
      methods: [
        m('equals', [['obj', 'Object']], 'boolean', 'Indicates whether some other object is equal to this one.'),
        m('hashCode', [], 'int', 'Returns a hash code value for the object.'),
        m('toString', [], 'String', 'Returns a string representation of the object.'),
        m('getClass', [], 'Class<?>', 'Returns the runtime class of this Object.')
      ]
    },

    Class: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: ['T'],
      extends: 'Object',
      implements: [],
      doc: 'Instances represent classes and interfaces in a running Java application.',
      constructors: [],
      fields: [],
      methods: [
        m('getName', [], 'String', 'Returns the name of the entity represented by this Class object.'),
        m('getSimpleName', [], 'String', 'Returns the simple name of the underlying class.'),
        m('isInstance', [['obj', 'Object']], 'boolean', 'Determines if the specified Object is assignment-compatible.')
      ]
    },

    CharSequence: {
      pkg: 'java.lang',
      kind: 'interface',
      typeParams: [],
      extends: null,
      implements: [],
      doc: 'A readable sequence of char values.',
      constructors: [],
      fields: [],
      methods: [
        m('length', [], 'int', 'Returns the length of this character sequence.'),
        m('charAt', [['index', 'int']], 'char', 'Returns the char value at the specified index.'),
        m('isEmpty', [], 'boolean', 'Returns true if this character sequence is empty.'),
        m('subSequence', [['start', 'int'], ['end', 'int']], 'CharSequence', 'Returns a subsequence of this sequence.'),
        m('chars', [], 'IntStream', 'Returns a stream of int zero-extending the char values.')
      ]
    },

    Comparable: {
      pkg: 'java.lang',
      kind: 'interface',
      typeParams: ['T'],
      extends: null,
      implements: [],
      doc: 'Imposes a total ordering on the objects of each class that implements it.',
      constructors: [],
      fields: [],
      methods: [
        m('compareTo', [['o', 'T']], 'int', 'Compares this object with the specified object for order.')
      ]
    },

    Iterable: {
      pkg: 'java.lang',
      kind: 'interface',
      typeParams: ['T'],
      extends: null,
      implements: [],
      doc: 'Implementing this interface allows an object to be the target of the enhanced for statement.',
      constructors: [],
      fields: [],
      methods: [
        m('iterator', [], 'Iterator<T>', 'Returns an iterator over elements of type T.'),
        m('forEach', [['action', 'Consumer<? super T>']], 'void', 'Performs the given action for each element.')
      ]
    },

    String: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['CharSequence', 'Comparable<String>'],
      doc: 'Immutable sequence of UTF-16 characters.',
      constructors: [
        c([], 'Initializes a newly created empty String.'),
        c([['original', 'String']], 'Initializes a copy of the argument string.'),
        c([['value', 'char[]']], 'Allocates a new String from a char array.'),
        c([['value', 'char[]'], ['offset', 'int'], ['count', 'int']], 'Allocates a String from a subarray of characters.')
      ],
      fields: [],
      methods: [
        m('length', [], 'int', 'Returns the length of this string.'),
        m('isEmpty', [], 'boolean', 'Returns true if length() is 0.'),
        m('isBlank', [], 'boolean', 'Returns true if empty or contains only white space.'),
        m('charAt', [['index', 'int']], 'char', 'Returns the char value at the specified index.'),
        m('codePointAt', [['index', 'int']], 'int', 'Returns the Unicode code point at the specified index.'),
        m('substring', [['beginIndex', 'int']], 'String', 'Returns a substring starting at beginIndex.'),
        m('substring', [['beginIndex', 'int'], ['endIndex', 'int']], 'String', 'Returns a substring from beginIndex (inclusive) to endIndex (exclusive).'),
        m('indexOf', [['str', 'String']], 'int', 'Returns the index of the first occurrence of str, or -1.'),
        m('indexOf', [['str', 'String'], ['fromIndex', 'int']], 'int', 'Returns the index of str starting from fromIndex, or -1.'),
        m('indexOf', [['ch', 'int']], 'int', 'Returns the index of the first occurrence of character ch, or -1.'),
        m('lastIndexOf', [['str', 'String']], 'int', 'Returns the index of the last occurrence of str, or -1.'),
        m('lastIndexOf', [['ch', 'int']], 'int', 'Returns the index of the last occurrence of character ch, or -1.'),
        m('contains', [['s', 'CharSequence']], 'boolean', 'Returns true if this string contains the specified sequence.'),
        m('startsWith', [['prefix', 'String']], 'boolean', 'Tests if this string starts with the specified prefix.'),
        m('startsWith', [['prefix', 'String'], ['toffset', 'int']], 'boolean', 'Tests if substring beginning at toffset starts with prefix.'),
        m('endsWith', [['suffix', 'String']], 'boolean', 'Tests if this string ends with the specified suffix.'),
        m('equalsIgnoreCase', [['anotherString', 'String']], 'boolean', 'Compares this String to another String ignoring case.'),
        m('compareTo', [['anotherString', 'String']], 'int', 'Compares two strings lexicographically.'),
        m('compareToIgnoreCase', [['str', 'String']], 'int', 'Compares two strings lexicographically ignoring case.'),
        m('toLowerCase', [], 'String', 'Converts all characters in this String to lower case.'),
        m('toUpperCase', [], 'String', 'Converts all characters in this String to upper case.'),
        m('trim', [], 'String', 'Removes leading and trailing ASCII whitespace.'),
        m('strip', [], 'String', 'Removes all leading and trailing Unicode white space.'),
        m('stripLeading', [], 'String', 'Removes all leading white space.'),
        m('stripTrailing', [], 'String', 'Removes all trailing white space.'),
        m('replace', [['oldChar', 'char'], ['newChar', 'char']], 'String', 'Replaces all occurrences of oldChar with newChar.'),
        m('replace', [['target', 'CharSequence'], ['replacement', 'CharSequence']], 'String', 'Replaces each literal target substring with replacement.'),
        m('replaceAll', [['regex', 'String'], ['replacement', 'String']], 'String', 'Replaces each substring matching regex with replacement.'),
        m('replaceFirst', [['regex', 'String'], ['replacement', 'String']], 'String', 'Replaces the first substring matching regex.'),
        m('split', [['regex', 'String']], 'String[]', 'Splits this string around matches of the given regex.'),
        m('split', [['regex', 'String'], ['limit', 'int']], 'String[]', 'Splits this string around matches of regex up to limit.'),
        m('toCharArray', [], 'char[]', 'Converts this string to a new character array.'),
        m('getBytes', [], 'byte[]', 'Encodes this String into a sequence of bytes.'),
        m('matches', [['regex', 'String']], 'boolean', 'Tells whether this string matches the given regex.'),
        m('concat', [['str', 'String']], 'String', 'Concatenates the specified string to the end of this string.'),
        m('repeat', [['count', 'int']], 'String', 'Returns a string concatenated with itself count times.'),
        m('chars', [], 'IntStream', 'Returns a stream of int char values from this sequence.'),
        m('valueOf', [['obj', 'Object']], 'String', 'Returns the string representation of the argument.', true),
        m('format', [['format', 'String'], ['args', 'Object...']], 'String', 'Returns a formatted string using the specified format.', true),
        m('join', [['delimiter', 'CharSequence'], ['elements', 'CharSequence...']], 'String', 'Joins elements with the given delimiter.', true)
      ]
    },

    StringBuilder: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['CharSequence'],
      doc: 'A mutable sequence of characters.',
      constructors: [
        c([], 'Constructs a string builder with no characters.'),
        c([['capacity', 'int']], 'Constructs a string builder with initial capacity.'),
        c([['str', 'String']], 'Constructs a string builder initialized to str.')
      ],
      fields: [],
      methods: [
        m('append', [['val', 'Object']], 'StringBuilder', 'Appends the string representation of the argument.'),
        m('insert', [['offset', 'int'], ['val', 'Object']], 'StringBuilder', 'Inserts the argument into this sequence at offset.'),
        m('delete', [['start', 'int'], ['end', 'int']], 'StringBuilder', 'Removes the characters in a substring of this sequence.'),
        m('deleteCharAt', [['index', 'int']], 'StringBuilder', 'Removes the char at the specified position.'),
        m('replace', [['start', 'int'], ['end', 'int'], ['str', 'String']], 'StringBuilder', 'Replaces characters in [start, end) with str.'),
        m('reverse', [], 'StringBuilder', 'Reverses the sequence of characters in place.'),
        m('setCharAt', [['index', 'int'], ['ch', 'char']], 'void', 'Sets the character at the specified index to ch.'),
        m('charAt', [['index', 'int']], 'char', 'Returns the char value at the specified index.'),
        m('length', [], 'int', 'Returns the length (character count).'),
        m('setLength', [['newLength', 'int']], 'void', 'Sets the length of the character sequence.'),
        m('substring', [['start', 'int']], 'String', 'Returns a new String from start to end.'),
        m('substring', [['start', 'int'], ['end', 'int']], 'String', 'Returns a new String from start to end.'),
        m('indexOf', [['str', 'String']], 'int', 'Returns the index of the first occurrence of str.'),
        m('lastIndexOf', [['str', 'String']], 'int', 'Returns the index of the last occurrence of str.'),
        m('isEmpty', [], 'boolean', 'Returns true if length() is 0.'),
        m('toString', [], 'String', 'Returns a String representing the data in this sequence.')
      ]
    },

    StringBuffer: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'StringBuilder',
      implements: ['CharSequence'],
      doc: 'Thread-safe mutable sequence of characters.',
      constructors: [
        c([], 'Constructs a string buffer with no characters.'),
        c([['str', 'String']], 'Constructs a string buffer initialized to str.')
      ],
      fields: [],
      methods: []
    },

    Integer: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Integer>'],
      doc: 'Wrapper class for the primitive type int.',
      constructors: [],
      fields: [
        f('MAX_VALUE', 'int', '2^31 - 1 (2147483647)', true),
        f('MIN_VALUE', 'int', '-2^31 (-2147483648)', true),
        f('SIZE', 'int', 'Number of bits used to represent an int (32)', true),
        f('BYTES', 'int', 'Number of bytes used to represent an int (4)', true)
      ],
      methods: [
        m('intValue', [], 'int', 'Returns the value of this Integer as an int.'),
        m('longValue', [], 'long', 'Returns the value of this Integer as a long.'),
        m('doubleValue', [], 'double', 'Returns the value of this Integer as a double.'),
        m('compareTo', [['anotherInteger', 'Integer']], 'int', 'Compares two Integer objects numerically.'),
        m('parseInt', [['s', 'String']], 'int', 'Parses the string argument as a signed decimal integer.', true),
        m('parseInt', [['s', 'String'], ['radix', 'int']], 'int', 'Parses the string argument in the specified radix.', true),
        m('valueOf', [['i', 'int']], 'Integer', 'Returns an Integer instance representing the int value.', true),
        m('valueOf', [['s', 'String']], 'Integer', 'Returns an Integer holding the value of the specified String.', true),
        m('toString', [['i', 'int']], 'String', 'Returns a String representing the specified integer.', true),
        m('toBinaryString', [['i', 'int']], 'String', 'Returns a binary string representation (base 2).', true),
        m('toHexString', [['i', 'int']], 'String', 'Returns a hexadecimal string representation (base 16).', true),
        m('toOctalString', [['i', 'int']], 'String', 'Returns an octal string representation (base 8).', true),
        m('bitCount', [['i', 'int']], 'int', 'Returns the number of 1-bits in two\'s complement binary.', true),
        m('highestOneBit', [['i', 'int']], 'int', 'Returns an int with at most a single 1-bit at highest position.', true),
        m('lowestOneBit', [['i', 'int']], 'int', 'Returns an int with at most a single 1-bit at lowest position.', true),
        m('numberOfLeadingZeros', [['i', 'int']], 'int', 'Returns the number of zero bits preceding the highest 1-bit.', true),
        m('numberOfTrailingZeros', [['i', 'int']], 'int', 'Returns the number of zero bits following the lowest 1-bit.', true),
        m('reverse', [['i', 'int']], 'int', 'Returns the value obtained by reversing the order of the bits.', true),
        m('signum', [['i', 'int']], 'int', 'Returns the signum function (-1, 0, or 1).', true),
        m('compare', [['x', 'int'], ['y', 'int']], 'int', 'Compares two int values numerically.', true),
        m('max', [['a', 'int'], ['b', 'int']], 'int', 'Returns the greater of two int values.', true),
        m('min', [['a', 'int'], ['b', 'int']], 'int', 'Returns the smaller of two int values.', true),
        m('sum', [['a', 'int'], ['b', 'int']], 'int', 'Adds two integers together.', true)
      ]
    },

    Long: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Long>'],
      doc: 'Wrapper class for the primitive type long.',
      constructors: [],
      fields: [
        f('MAX_VALUE', 'long', '2^63 - 1', true),
        f('MIN_VALUE', 'long', '-2^63', true),
        f('SIZE', 'int', '64 bits', true),
        f('BYTES', 'int', '8 bytes', true)
      ],
      methods: [
        m('longValue', [], 'long', 'Returns the value of this Long as a long.'),
        m('intValue', [], 'int', 'Returns the value of this Long as an int.'),
        m('doubleValue', [], 'double', 'Returns the value of this Long as a double.'),
        m('compareTo', [['anotherLong', 'Long']], 'int', 'Compares two Long objects numerically.'),
        m('parseLong', [['s', 'String']], 'long', 'Parses the string argument as a signed decimal long.', true),
        m('parseLong', [['s', 'String'], ['radix', 'int']], 'long', 'Parses the string argument in the specified radix.', true),
        m('valueOf', [['l', 'long']], 'Long', 'Returns a Long instance representing the specified long.', true),
        m('valueOf', [['s', 'String']], 'Long', 'Returns a Long holding the value of the specified String.', true),
        m('toString', [['l', 'long']], 'String', 'Returns a String representing the specified long.', true),
        m('toBinaryString', [['i', 'long']], 'String', 'Returns a binary string representation of the long.', true),
        m('bitCount', [['i', 'long']], 'int', 'Returns the number of 1-bits in two\'s complement binary.', true),
        m('numberOfLeadingZeros', [['i', 'long']], 'int', 'Returns the number of zero bits preceding the highest 1-bit.', true),
        m('numberOfTrailingZeros', [['i', 'long']], 'int', 'Returns the number of zero bits following the lowest 1-bit.', true),
        m('compare', [['x', 'long'], ['y', 'long']], 'int', 'Compares two long values numerically.', true),
        m('max', [['a', 'long'], ['b', 'long']], 'long', 'Returns the greater of two long values.', true),
        m('min', [['a', 'long'], ['b', 'long']], 'long', 'Returns the smaller of two long values.', true),
        m('sum', [['a', 'long'], ['b', 'long']], 'long', 'Adds two longs together.', true)
      ]
    },

    Double: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Double>'],
      doc: 'Wrapper class for the primitive type double.',
      constructors: [],
      fields: [
        f('MAX_VALUE', 'double', 'Largest positive finite value of type double', true),
        f('MIN_VALUE', 'double', 'Smallest positive nonzero value of type double', true),
        f('POSITIVE_INFINITY', 'double', 'Positive infinity of type double', true),
        f('NEGATIVE_INFINITY', 'double', 'Negative infinity of type double', true),
        f('NaN', 'double', 'Not-a-Number value of type double', true)
      ],
      methods: [
        m('doubleValue', [], 'double', 'Returns the double value of this Double.'),
        m('intValue', [], 'int', 'Returns the value as an int after narrowing.'),
        m('longValue', [], 'long', 'Returns the value as a long after narrowing.'),
        m('parseDouble', [['s', 'String']], 'double', 'Parses a String as a double value.', true),
        m('valueOf', [['d', 'double']], 'Double', 'Returns a Double instance.', true),
        m('isNaN', [['v', 'double']], 'boolean', 'Returns true if the specified number is NaN.', true),
        m('isInfinite', [['v', 'double']], 'boolean', 'Returns true if infinitely large in magnitude.', true),
        m('compare', [['d1', 'double'], ['d2', 'double']], 'int', 'Compares two double values.', true),
        m('max', [['a', 'double'], ['b', 'double']], 'double', 'Returns the greater of two double values.', true),
        m('min', [['a', 'double'], ['b', 'double']], 'double', 'Returns the smaller of two double values.', true)
      ]
    },

    Float: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Float>'],
      doc: 'Wrapper class for the primitive type float.',
      constructors: [],
      fields: [
        f('MAX_VALUE', 'float', 'Largest positive finite float', true),
        f('MIN_VALUE', 'float', 'Smallest positive nonzero float', true),
        f('POSITIVE_INFINITY', 'float', 'Positive infinity', true),
        f('NEGATIVE_INFINITY', 'float', 'Negative infinity', true)
      ],
      methods: [
        m('floatValue', [], 'float', 'Returns the float value.'),
        m('parseFloat', [['s', 'String']], 'float', 'Parses a String as a float.', true),
        m('valueOf', [['f', 'float']], 'Float', 'Returns a Float instance.', true),
        m('compare', [['f1', 'float'], ['f2', 'float']], 'int', 'Compares two float values.', true)
      ]
    },

    Character: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Character>'],
      doc: 'Wrapper class for the primitive type char.',
      constructors: [],
      fields: [
        f('MAX_VALUE', 'char', 'Largest value of type char (\\uFFFF)', true),
        f('MIN_VALUE', 'char', 'Smallest value of type char (\\u0000)', true)
      ],
      methods: [
        m('charValue', [], 'char', 'Returns the value of this Character object.'),
        m('isDigit', [['ch', 'char']], 'boolean', 'Determines if the specified character is a digit.', true),
        m('isLetter', [['ch', 'char']], 'boolean', 'Determines if the specified character is a letter.', true),
        m('isLetterOrDigit', [['ch', 'char']], 'boolean', 'Determines if the character is a letter or digit.', true),
        m('isWhitespace', [['ch', 'char']], 'boolean', 'Determines if the character is white space.', true),
        m('isUpperCase', [['ch', 'char']], 'boolean', 'Determines if the character is uppercase.', true),
        m('isLowerCase', [['ch', 'char']], 'boolean', 'Determines if the character is lowercase.', true),
        m('toUpperCase', [['ch', 'char']], 'char', 'Converts the character argument to uppercase.', true),
        m('toLowerCase', [['ch', 'char']], 'char', 'Converts the character argument to lowercase.', true),
        m('getNumericValue', [['ch', 'char']], 'int', 'Returns the int value that the Unicode character represents.', true),
        m('digit', [['ch', 'char'], ['radix', 'int']], 'int', 'Returns the numeric value of ch in the specified radix.', true),
        m('valueOf', [['c', 'char']], 'Character', 'Returns a Character instance.', true),
        m('compare', [['x', 'char'], ['y', 'char']], 'int', 'Compares two char values numerically.', true)
      ]
    },

    Boolean: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Boolean>'],
      doc: 'Wrapper class for the primitive type boolean.',
      constructors: [],
      fields: [
        f('TRUE', 'Boolean', 'The Boolean object corresponding to true', true),
        f('FALSE', 'Boolean', 'The Boolean object corresponding to false', true)
      ],
      methods: [
        m('booleanValue', [], 'boolean', 'Returns the value of this Boolean object as a boolean.'),
        m('parseBoolean', [['s', 'String']], 'boolean', 'Parses the string argument as a boolean.', true),
        m('valueOf', [['b', 'boolean']], 'Boolean', 'Returns a Boolean instance.', true),
        m('compare', [['x', 'boolean'], ['y', 'boolean']], 'int', 'Compares two boolean values.', true)
      ]
    },

    Byte: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Byte>'],
      doc: 'Wrapper class for byte.',
      constructors: [],
      fields: [
        f('MAX_VALUE', 'byte', '127', true),
        f('MIN_VALUE', 'byte', '-128', true)
      ],
      methods: [
        m('byteValue', [], 'byte', 'Returns the value as a byte.'),
        m('parseByte', [['s', 'String']], 'byte', 'Parses a String as a signed decimal byte.', true),
        m('valueOf', [['b', 'byte']], 'Byte', 'Returns a Byte instance.', true)
      ]
    },

    Short: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<Short>'],
      doc: 'Wrapper class for short.',
      constructors: [],
      fields: [
        f('MAX_VALUE', 'short', '32767', true),
        f('MIN_VALUE', 'short', '-32768', true)
      ],
      methods: [
        m('shortValue', [], 'short', 'Returns the value as a short.'),
        m('parseShort', [['s', 'String']], 'short', 'Parses a String as a signed decimal short.', true),
        m('valueOf', [['s', 'short']], 'Short', 'Returns a Short instance.', true)
      ]
    },

    Math: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Mathematical utility functions.',
      constructors: [],
      fields: [
        f('PI', 'double', 'Ratio of circumference of a circle to its diameter (3.14159...)', true),
        f('E', 'double', 'Base of natural logarithms (2.71828...)', true)
      ],
      methods: [
        m('abs', [['a', 'int']], 'int', 'Returns the absolute value.', true),
        m('max', [['a', 'int'], ['b', 'int']], 'int', 'Returns the greater of two values.', true),
        m('min', [['a', 'int'], ['b', 'int']], 'int', 'Returns the smaller of two values.', true),
        m('pow', [['a', 'double'], ['b', 'double']], 'double', 'Returns a raised to the power of b.', true),
        m('sqrt', [['a', 'double']], 'double', 'Returns the square root of a.', true),
        m('cbrt', [['a', 'double']], 'double', 'Returns the cube root of a.', true),
        m('ceil', [['a', 'double']], 'double', 'Returns the smallest integer >= a.', true),
        m('floor', [['a', 'double']], 'double', 'Returns the largest integer <= a.', true),
        m('round', [['a', 'double']], 'long', 'Returns the closest long to the argument.', true),
        m('log', [['a', 'double']], 'double', 'Returns the natural logarithm (base e).', true),
        m('log10', [['a', 'double']], 'double', 'Returns the base 10 logarithm.', true),
        m('exp', [['a', 'double']], 'double', 'Returns Euler\'s number e raised to the power of a.', true),
        m('sin', [['a', 'double']], 'double', 'Returns the trigonometric sine of an angle.', true),
        m('cos', [['a', 'double']], 'double', 'Returns the trigonometric cosine of an angle.', true),
        m('tan', [['a', 'double']], 'double', 'Returns the trigonometric tangent of an angle.', true),
        m('atan2', [['y', 'double'], ['x', 'double']], 'double', 'Returns angle theta from rectangular coordinates (x, y).', true),
        m('hypot', [['x', 'double'], ['y', 'double']], 'double', 'Returns sqrt(x^2 + y^2) without intermediate overflow.', true),
        m('signum', [['d', 'double']], 'double', 'Returns the signum function of the argument.', true),
        m('random', [], 'double', 'Returns a double >= 0.0 and < 1.0.', true),
        m('floorDiv', [['x', 'int'], ['y', 'int']], 'int', 'Returns largest int <= algebraic quotient.', true),
        m('floorMod', [['x', 'int'], ['y', 'int']], 'int', 'Returns the floor modulus of the int arguments.', true),
        m('clamp', [['value', 'int'], ['min', 'int'], ['max', 'int']], 'int', 'Clamps value to fit between min and max.', true)
      ]
    },

    System: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'System class containing standard I/O streams and utilities.',
      constructors: [],
      fields: [
        f('out', 'PrintStream', 'The standard output stream.', true),
        f('err', 'PrintStream', 'The standard error output stream.', true),
        f('in', 'InputStream', 'The standard input stream.', true)
      ],
      methods: [
        m('arraycopy', [['src', 'Object'], ['srcPos', 'int'], ['dest', 'Object'], ['destPos', 'int'], ['length', 'int']], 'void', 'Copies an array from src to dest.', true),
        m('currentTimeMillis', [], 'long', 'Returns the current time in milliseconds.', true),
        m('nanoTime', [], 'long', 'Returns the current value of the high-resolution time source in nanoseconds.', true),
        m('exit', [['status', 'int']], 'void', 'Terminates the currently running JVM.', true)
      ]
    },

    PrintStream: {
      pkg: 'java.io',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Output stream with convenient print methods.',
      constructors: [],
      fields: [],
      methods: [
        m('println', [['x', 'Object']], 'void', 'Prints an Object and terminates the line.'),
        m('println', [], 'void', 'Terminates the current line.'),
        m('print', [['x', 'Object']], 'void', 'Prints an Object without a newline.'),
        m('printf', [['format', 'String'], ['args', 'Object...']], 'PrintStream', 'Writes a formatted string to this output stream.'),
        m('flush', [], 'void', 'Flushes the stream.')
      ]
    },

    Iterator: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['E'],
      extends: null,
      implements: [],
      doc: 'An iterator over a collection.',
      constructors: [],
      fields: [],
      methods: [
        m('hasNext', [], 'boolean', 'Returns true if the iteration has more elements.'),
        m('next', [], 'E', 'Returns the next element in the iteration.'),
        m('remove', [], 'void', 'Removes the last element returned by this iterator.')
      ]
    },

    ListIterator: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['E'],
      extends: null,
      implements: ['Iterator<E>'],
      doc: 'An iterator for lists allowing bidirectional traversal.',
      constructors: [],
      fields: [],
      methods: [
        m('hasPrevious', [], 'boolean', 'Returns true if there are more elements when traversing backwards.'),
        m('previous', [], 'E', 'Returns the previous element in the list.'),
        m('nextIndex', [], 'int', 'Returns the index of the element that would be returned by next().'),
        m('previousIndex', [], 'int', 'Returns the index of the element that would be returned by previous().'),
        m('set', [['e', 'E']], 'void', 'Replaces the last element returned by next() or previous().'),
        m('add', [['e', 'E']], 'void', 'Inserts the specified element into the list.')
      ]
    },

    Collection: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['E'],
      extends: null,
      implements: ['Iterable<E>'],
      doc: 'Root interface in the collection hierarchy.',
      constructors: [],
      fields: [],
      methods: [
        m('size', [], 'int', 'Returns the number of elements in this collection.'),
        m('isEmpty', [], 'boolean', 'Returns true if this collection contains no elements.'),
        m('contains', [['o', 'Object']], 'boolean', 'Returns true if this collection contains the specified element.'),
        m('containsAll', [['c', 'Collection<?>']], 'boolean', 'Returns true if this collection contains all elements in c.'),
        m('add', [['e', 'E']], 'boolean', 'Ensures that this collection contains the specified element.'),
        m('addAll', [['c', 'Collection<? extends E>']], 'boolean', 'Adds all elements in the specified collection.'),
        m('remove', [['o', 'Object']], 'boolean', 'Removes a single instance of the specified element.'),
        m('removeAll', [['c', 'Collection<?>']], 'boolean', 'Removes all elements contained in the specified collection.'),
        m('retainAll', [['c', 'Collection<?>']], 'boolean', 'Retains only the elements contained in c.'),
        m('removeIf', [['filter', 'Predicate<? super E>']], 'boolean', 'Removes all elements satisfying the given predicate.'),
        m('clear', [], 'void', 'Removes all of the elements from this collection.'),
        m('toArray', [], 'Object[]', 'Returns an array containing all elements in this collection.'),
        m('toArray', [['a', 'E[]']], 'E[]', 'Returns a typed array containing all elements.'),
        m('stream', [], 'Stream<E>', 'Returns a sequential Stream with this collection as its source.'),
        m('parallelStream', [], 'Stream<E>', 'Returns a possibly parallel Stream.')
      ]
    },

    List: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['E'],
      extends: null,
      implements: ['Collection<E>'],
      doc: 'An ordered collection (also known as a sequence).',
      constructors: [],
      fields: [],
      methods: [
        m('get', [['index', 'int']], 'E', 'Returns the element at the specified position in this list.'),
        m('set', [['index', 'int'], ['element', 'E']], 'E', 'Replaces the element at the specified position.'),
        m('add', [['e', 'E']], 'boolean', 'Appends the specified element to the end of this list.'),
        m('add', [['index', 'int'], ['element', 'E']], 'void', 'Inserts the specified element at the specified position.'),
        m('remove', [['index', 'int']], 'E', 'Removes the element at the specified position.'),
        m('remove', [['o', 'Object']], 'boolean', 'Removes the first occurrence of the specified element.'),
        m('indexOf', [['o', 'Object']], 'int', 'Returns the index of the first occurrence of o, or -1.'),
        m('lastIndexOf', [['o', 'Object']], 'int', 'Returns the index of the last occurrence of o, or -1.'),
        m('subList', [['fromIndex', 'int'], ['toIndex', 'int']], 'List<E>', 'Returns a view of the portion between fromIndex and toIndex.'),
        m('sort', [['c', 'Comparator<? super E>']], 'void', 'Sorts this list according to the order induced by comparator.'),
        m('listIterator', [], 'ListIterator<E>', 'Returns a list iterator over the elements in this list.'),
        m('getFirst', [], 'E', 'Gets the first element of this collection (Java 21).'),
        m('getLast', [], 'E', 'Gets the last element of this collection (Java 21).'),
        m('of', [['elements', 'E...']], 'List<E>', 'Returns an unmodifiable list containing the elements.', true),
        m('copyOf', [['coll', 'Collection<? extends E>']], 'List<E>', 'Returns an unmodifiable List copy.', true)
      ]
    },

    ArrayList: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'Object',
      implements: ['List<E>'],
      doc: 'Resizable-array implementation of the List interface.',
      constructors: [
        c([], 'Constructs an empty list with an initial capacity of ten.'),
        c([['initialCapacity', 'int']], 'Constructs an empty list with the specified initial capacity.'),
        c([['c', 'Collection<? extends E>']], 'Constructs a list containing the elements of the specified collection.')
      ],
      fields: [],
      methods: [
        m('ensureCapacity', [['minCapacity', 'int']], 'void', 'Increases capacity if necessary.'),
        m('trimToSize', [], 'void', 'Trims capacity to the list\'s current size.')
      ]
    },

    LinkedList: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'Object',
      implements: ['List<E>', 'Deque<E>'],
      doc: 'Doubly-linked list implementation of the List and Deque interfaces.',
      constructors: [
        c([], 'Constructs an empty list.'),
        c([['c', 'Collection<? extends E>']], 'Constructs a list containing the elements of c.')
      ],
      fields: [],
      methods: []
    },

    Stack: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'Object',
      implements: ['List<E>'],
      doc: 'Last-in-first-out (LIFO) stack of objects. (Consider ArrayDeque for faster non-synchronized stack.)',
      constructors: [
        c([], 'Creates an empty Stack.')
      ],
      fields: [],
      methods: [
        m('push', [['item', 'E']], 'E', 'Pushes an item onto the top of this stack.'),
        m('pop', [], 'E', 'Removes the object at the top of this stack and returns it.'),
        m('peek', [], 'E', 'Looks at the object at the top without removing it.'),
        m('empty', [], 'boolean', 'Tests if this stack is empty.'),
        m('search', [['o', 'Object']], 'int', 'Returns the 1-based position from the top, or -1.')
      ]
    },

    Set: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['E'],
      extends: null,
      implements: ['Collection<E>'],
      doc: 'A collection that contains no duplicate elements.',
      constructors: [],
      fields: [],
      methods: [
        m('of', [['elements', 'E...']], 'Set<E>', 'Returns an unmodifiable set containing the elements.', true),
        m('copyOf', [['coll', 'Collection<? extends E>']], 'Set<E>', 'Returns an unmodifiable Set copy.', true)
      ]
    },

    HashSet: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'Object',
      implements: ['Set<E>'],
      doc: 'Hash table backed Set implementation (O(1) average add/remove/contains).',
      constructors: [
        c([], 'Constructs a new, empty set.'),
        c([['initialCapacity', 'int']], 'Constructs a new, empty set with specified initial capacity.'),
        c([['c', 'Collection<? extends E>']], 'Constructs a new set containing the elements in c.')
      ],
      fields: [],
      methods: []
    },

    LinkedHashSet: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'HashSet<E>',
      implements: ['Set<E>'],
      doc: 'Hash table and linked list implementation of Set with predictable insertion order.',
      constructors: [
        c([], 'Constructs a new, empty linked hash set.'),
        c([['c', 'Collection<? extends E>']], 'Constructs a new linked hash set with the elements of c.')
      ],
      fields: [],
      methods: []
    },

    TreeSet: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'Object',
      implements: ['Set<E>'],
      doc: 'NavigableSet implementation based on a Red-Black Tree (O(log n)).',
      constructors: [
        c([], 'Constructs a new, empty tree set sorted by natural ordering.'),
        c([['comparator', 'Comparator<? super E>']], 'Constructs a tree set sorted by the specified comparator.'),
        c([['c', 'Collection<? extends E>']], 'Constructs a tree set containing the elements in c.')
      ],
      fields: [],
      methods: [
        m('first', [], 'E', 'Returns the first (lowest) element currently in this set.'),
        m('last', [], 'E', 'Returns the last (highest) element currently in this set.'),
        m('lower', [['e', 'E']], 'E', 'Returns the greatest element strictly less than e, or null.'),
        m('floor', [['e', 'E']], 'E', 'Returns the greatest element less than or equal to e, or null.'),
        m('ceiling', [['e', 'E']], 'E', 'Returns the least element greater than or equal to e, or null.'),
        m('higher', [['e', 'E']], 'E', 'Returns the least element strictly greater than e, or null.'),
        m('pollFirst', [], 'E', 'Retrieves and removes the first (lowest) element, or null.'),
        m('pollLast', [], 'E', 'Retrieves and removes the last (highest) element, or null.'),
        m('subSet', [['fromElement', 'E'], ['toElement', 'E']], 'TreeSet<E>', 'Returns a view of elements from fromElement to toElement.'),
        m('headSet', [['toElement', 'E']], 'TreeSet<E>', 'Returns a view of elements strictly less than toElement.'),
        m('tailSet', [['fromElement', 'E']], 'TreeSet<E>', 'Returns a view of elements >= fromElement.'),
        m('descendingSet', [], 'TreeSet<E>', 'Returns a reverse order view of the elements.'),
        m('comparator', [], 'Comparator<? super E>', 'Returns the comparator used to order the elements.')
      ]
    },

    Queue: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['E'],
      extends: null,
      implements: ['Collection<E>'],
      doc: 'A collection designed for holding elements prior to processing (typically FIFO).',
      constructors: [],
      fields: [],
      methods: [
        m('offer', [['e', 'E']], 'boolean', 'Inserts the specified element into this queue if possible.'),
        m('poll', [], 'E', 'Retrieves and removes the head of this queue, or returns null if empty.'),
        m('peek', [], 'E', 'Retrieves, but does not remove, the head of this queue, or returns null.'),
        m('element', [], 'E', 'Retrieves, but does not remove, the head; throws if empty.'),
        m('remove', [], 'E', 'Retrieves and removes the head; throws if empty.')
      ]
    },

    Deque: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['E'],
      extends: null,
      implements: ['Queue<E>'],
      doc: 'A linear collection supporting element insertion and removal at both ends.',
      constructors: [],
      fields: [],
      methods: [
        m('addFirst', [['e', 'E']], 'void', 'Inserts the specified element at the front of this deque.'),
        m('addLast', [['e', 'E']], 'void', 'Inserts the specified element at the end of this deque.'),
        m('offerFirst', [['e', 'E']], 'boolean', 'Inserts the specified element at the front unless capacity-restricted.'),
        m('offerLast', [['e', 'E']], 'boolean', 'Inserts the specified element at the end unless capacity-restricted.'),
        m('removeFirst', [], 'E', 'Retrieves and removes the first element; throws if empty.'),
        m('removeLast', [], 'E', 'Retrieves and removes the last element; throws if empty.'),
        m('pollFirst', [], 'E', 'Retrieves and removes the first element, or returns null.'),
        m('pollLast', [], 'E', 'Retrieves and removes the last element, or returns null.'),
        m('getFirst', [], 'E', 'Retrieves, but does not remove, the first element.'),
        m('getLast', [], 'E', 'Retrieves, but does not remove, the last element.'),
        m('peekFirst', [], 'E', 'Retrieves, but does not remove, the first element, or null.'),
        m('peekLast', [], 'E', 'Retrieves, but does not remove, the last element, or null.'),
        m('push', [['e', 'E']], 'void', 'Pushes an element onto the stack represented by this deque.'),
        m('pop', [], 'E', 'Pops an element from the stack represented by this deque.'),
        m('descendingIterator', [], 'Iterator<E>', 'Returns an iterator over elements in reverse sequential order.')
      ]
    },

    ArrayDeque: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'Object',
      implements: ['Deque<E>'],
      doc: 'Resizable-array implementation of Deque. Faster than Stack and LinkedList for queues/stacks.',
      constructors: [
        c([], 'Constructs an empty array deque.'),
        c([['numElements', 'int']], 'Constructs an empty array deque with initial capacity.'),
        c([['c', 'Collection<? extends E>']], 'Constructs a deque containing the elements of c.')
      ],
      fields: [],
      methods: []
    },

    PriorityQueue: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['E'],
      extends: 'Object',
      implements: ['Queue<E>'],
      doc: 'Unbounded priority heap based on a binary heap (min-heap by default).',
      constructors: [
        c([], 'Creates a PriorityQueue with natural ordering (min-heap).'),
        c([['comparator', 'Comparator<? super E>']], 'Creates a PriorityQueue ordered by the specified comparator.'),
        c([['initialCapacity', 'int']], 'Creates a PriorityQueue with the specified initial capacity.'),
        c([['initialCapacity', 'int'], ['comparator', 'Comparator<? super E>']], 'Creates a PriorityQueue with capacity and comparator.'),
        c([['c', 'Collection<? extends E>']], 'Creates a PriorityQueue containing the elements in c.')
      ],
      fields: [],
      methods: [
        m('comparator', [], 'Comparator<? super E>', 'Returns the comparator used to order the elements, or null.')
      ]
    },

    Map: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['K', 'V'],
      extends: null,
      implements: [],
      doc: 'An object that maps keys to values.',
      constructors: [],
      fields: [],
      methods: [
        m('size', [], 'int', 'Returns the number of key-value mappings in this map.'),
        m('isEmpty', [], 'boolean', 'Returns true if this map contains no key-value mappings.'),
        m('containsKey', [['key', 'Object']], 'boolean', 'Returns true if this map contains a mapping for the key.'),
        m('containsValue', [['value', 'Object']], 'boolean', 'Returns true if this map maps one or more keys to value.'),
        m('get', [['key', 'Object']], 'V', 'Returns the value to which the specified key is mapped, or null.'),
        m('getOrDefault', [['key', 'Object'], ['defaultValue', 'V']], 'V', 'Returns the value for key, or defaultValue if not mapped.'),
        m('put', [['key', 'K'], ['value', 'V']], 'V', 'Associates the specified value with the specified key.'),
        m('putIfAbsent', [['key', 'K'], ['value', 'V']], 'V', 'Associates key with value only if key is not already mapped.'),
        m('remove', [['key', 'Object']], 'V', 'Removes the mapping for a key if present.'),
        m('remove', [['key', 'Object'], ['value', 'Object']], 'boolean', 'Removes entry only if currently mapped to value.'),
        m('putAll', [['m', 'Map<? extends K, ? extends V>']], 'void', 'Copies all mappings from the specified map.'),
        m('clear', [], 'void', 'Removes all of the mappings from this map.'),
        m('keySet', [], 'Set<K>', 'Returns a Set view of the keys contained in this map.'),
        m('values', [], 'Collection<V>', 'Returns a Collection view of the values contained in this map.'),
        m('entrySet', [], 'Set<Map.Entry<K, V>>', 'Returns a Set view of the mappings contained in this map.'),
        m('replace', [['key', 'K'], ['value', 'V']], 'V', 'Replaces the entry for key only if currently mapped.'),
        m('computeIfAbsent', [['key', 'K'], ['mappingFunction', 'Function<? super K, ? extends V>']], 'V', 'Computes and inserts value if key is absent.'),
        m('computeIfPresent', [['key', 'K'], ['remappingFunction', 'BiFunction<? super K, ? super V, ? extends V>']], 'V', 'Computes a new mapping given key and current value.'),
        m('compute', [['key', 'K'], ['remappingFunction', 'BiFunction<? super K, ? super V, ? extends V>']], 'V', 'Attempts to compute a mapping for key.'),
        m('merge', [['key', 'K'], ['value', 'V'], ['remappingFunction', 'BiFunction<? super V, ? super V, ? extends V>']], 'V', 'Merges value with existing mapping using remappingFunction.'),
        m('forEach', [['action', 'BiConsumer<? super K, ? super V>']], 'void', 'Performs the given action for each entry.'),
        m('of', [['k1', 'K'], ['v1', 'V']], 'Map<K, V>', 'Returns an unmodifiable map containing mappings.', true),
        m('entry', [['k', 'K'], ['v', 'V']], 'Map.Entry<K, V>', 'Returns an unmodifiable Map.Entry.', true)
      ]
    },

    'Map.Entry': {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['K', 'V'],
      extends: null,
      implements: [],
      doc: 'A map entry (key-value pair).',
      constructors: [],
      fields: [],
      methods: [
        m('getKey', [], 'K', 'Returns the key corresponding to this entry.'),
        m('getValue', [], 'V', 'Returns the value corresponding to this entry.'),
        m('setValue', [['value', 'V']], 'V', 'Replaces the value corresponding to this entry.')
      ]
    },

    HashMap: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['K', 'V'],
      extends: 'Object',
      implements: ['Map<K, V>'],
      doc: 'Hash table based implementation of the Map interface (O(1) average lookup/insert).',
      constructors: [
        c([], 'Constructs an empty HashMap.'),
        c([['initialCapacity', 'int']], 'Constructs an empty HashMap with the specified initial capacity.'),
        c([['m', 'Map<? extends K, ? extends V>']], 'Constructs a new HashMap with the same mappings as m.')
      ],
      fields: [],
      methods: []
    },

    LinkedHashMap: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['K', 'V'],
      extends: 'HashMap<K, V>',
      implements: ['Map<K, V>'],
      doc: 'Hash table and linked list implementation of Map with predictable iteration order.',
      constructors: [
        c([], 'Constructs an empty insertion-ordered LinkedHashMap.'),
        c([['initialCapacity', 'int']], 'Constructs an empty LinkedHashMap with initial capacity.'),
        c([['initialCapacity', 'int'], ['loadFactor', 'float'], ['accessOrder', 'boolean']], 'Constructs a LinkedHashMap (accessOrder=true for LRU cache).'),
        c([['m', 'Map<? extends K, ? extends V>']], 'Constructs a LinkedHashMap with the same mappings as m.')
      ],
      fields: [],
      methods: []
    },

    TreeMap: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['K', 'V'],
      extends: 'Object',
      implements: ['Map<K, V>'],
      doc: 'Red-Black tree based NavigableMap implementation (O(log n)).',
      constructors: [
        c([], 'Constructs a new, empty tree map using natural ordering of keys.'),
        c([['comparator', 'Comparator<? super K>']], 'Constructs a tree map ordered by comparator.'),
        c([['m', 'Map<? extends K, ? extends V>']], 'Constructs a tree map containing the mappings in m.')
      ],
      fields: [],
      methods: [
        m('firstKey', [], 'K', 'Returns the first (lowest) key currently in this map.'),
        m('lastKey', [], 'K', 'Returns the last (highest) key currently in this map.'),
        m('firstEntry', [], 'Map.Entry<K, V>', 'Returns a key-value mapping for the least key, or null.'),
        m('lastEntry', [], 'Map.Entry<K, V>', 'Returns a key-value mapping for the greatest key, or null.'),
        m('lowerKey', [['key', 'K']], 'K', 'Returns the greatest key strictly less than key, or null.'),
        m('floorKey', [['key', 'K']], 'K', 'Returns the greatest key less than or equal to key, or null.'),
        m('ceilingKey', [['key', 'K']], 'K', 'Returns the least key greater than or equal to key, or null.'),
        m('higherKey', [['key', 'K']], 'K', 'Returns the least key strictly greater than key, or null.'),
        m('lowerEntry', [['key', 'K']], 'Map.Entry<K, V>', 'Returns entry with greatest key strictly less than key.'),
        m('floorEntry', [['key', 'K']], 'Map.Entry<K, V>', 'Returns entry with greatest key <= key.'),
        m('ceilingEntry', [['key', 'K']], 'Map.Entry<K, V>', 'Returns entry with least key >= key.'),
        m('higherEntry', [['key', 'K']], 'Map.Entry<K, V>', 'Returns entry with least key strictly greater than key.'),
        m('pollFirstEntry', [], 'Map.Entry<K, V>', 'Removes and returns a mapping for the least key.'),
        m('pollLastEntry', [], 'Map.Entry<K, V>', 'Removes and returns a mapping for the greatest key.'),
        m('descendingMap', [], 'TreeMap<K, V>', 'Returns a reverse order view of the mappings.'),
        m('comparator', [], 'Comparator<? super K>', 'Returns the comparator used to order the keys.')
      ]
    },

    Arrays: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Static utility methods for manipulating arrays (sorting, searching, copying).',
      constructors: [],
      fields: [],
      methods: [
        m('sort', [['a', 'int[]']], 'void', 'Sorts the specified array into ascending numerical order.', true),
        m('sort', [['a', 'int[]'], ['fromIndex', 'int'], ['toIndex', 'int']], 'void', 'Sorts the specified range of the array.', true),
        m('sort', [['a', 'T[]'], ['c', 'Comparator<? super T>']], 'void', 'Sorts the array according to the comparator.', true),
        m('parallelSort', [['a', 'int[]']], 'void', 'Sorts the specified array using parallel sort.', true),
        m('binarySearch', [['a', 'int[]'], ['key', 'int']], 'int', 'Searches the sorted array for key using binary search.', true),
        m('binarySearch', [['a', 'int[]'], ['fromIndex', 'int'], ['toIndex', 'int'], ['key', 'int']], 'int', 'Searches a range of the sorted array for key.', true),
        m('fill', [['a', 'int[]'], ['val', 'int']], 'void', 'Assigns the specified value to each element of the array.', true),
        m('fill', [['a', 'int[]'], ['fromIndex', 'int'], ['toIndex', 'int'], ['val', 'int']], 'void', 'Assigns val to each element in [fromIndex, toIndex).', true),
        m('copyOf', [['original', 'int[]'], ['newLength', 'int']], 'int[]', 'Copies the specified array, truncating or padding.', true),
        m('copyOfRange', [['original', 'int[]'], ['from', 'int'], ['to', 'int']], 'int[]', 'Copies the specified range [from, to) into a new array.', true),
        m('equals', [['a', 'int[]'], ['a2', 'int[]']], 'boolean', 'Returns true if the two arrays are equal.', true),
        m('deepEquals', [['a1', 'Object[]'], ['a2', 'Object[]']], 'boolean', 'Returns true if the two nested arrays are deeply equal.', true),
        m('toString', [['a', 'int[]']], 'String', 'Returns a string representation of the contents of the array.', true),
        m('deepToString', [['a', 'Object[]']], 'String', 'Returns a string representation of deep contents.', true),
        m('asList', [['a', 'T...']], 'List<T>', 'Returns a fixed-size list backed by the specified array.', true),
        m('stream', [['array', 'int[]']], 'IntStream', 'Returns a sequential IntStream over the array.', true),
        m('mismatch', [['a', 'int[]'], ['b', 'int[]']], 'int', 'Finds the index of the first mismatch between two arrays.', true)
      ]
    },

    Collections: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Static utility methods that operate on or return collections.',
      constructors: [],
      fields: [
        f('EMPTY_LIST', 'List', 'The empty list (immutable).', true),
        f('EMPTY_SET', 'Set', 'The empty set (immutable).', true),
        f('EMPTY_MAP', 'Map', 'The empty map (immutable).', true)
      ],
      methods: [
        m('sort', [['list', 'List<T>']], 'void', 'Sorts the specified list into ascending natural order.', true),
        m('sort', [['list', 'List<T>'], ['c', 'Comparator<? super T>']], 'void', 'Sorts the specified list according to comparator.', true),
        m('reverse', [['list', 'List<?>']], 'void', 'Reverses the order of the elements in the specified list.', true),
        m('reverseOrder', [], 'Comparator<T>', 'Returns a comparator that imposes reverse natural ordering.', true),
        m('shuffle', [['list', 'List<?>']], 'void', 'Randomly permutes the specified list.', true),
        m('swap', [['list', 'List<?>'], ['i', 'int'], ['j', 'int']], 'void', 'Swaps the elements at the specified positions.', true),
        m('rotate', [['list', 'List<?>'], ['distance', 'int']], 'void', 'Rotates the elements in the specified list by distance.', true),
        m('binarySearch', [['list', 'List<? extends Comparable<? super T>>'], ['key', 'T']], 'int', 'Searches the sorted list for key using binary search.', true),
        m('min', [['coll', 'Collection<? extends T>']], 'T', 'Returns the minimum element of the collection.', true),
        m('max', [['coll', 'Collection<? extends T>']], 'T', 'Returns the maximum element of the collection.', true),
        m('frequency', [['c', 'Collection<?>'], ['o', 'Object']], 'int', 'Returns the number of elements equal to o.', true),
        m('disjoint', [['c1', 'Collection<?>'], ['c2', 'Collection<?>']], 'boolean', 'Returns true if the two collections have no elements in common.', true),
        m('fill', [['list', 'List<? super T>'], ['obj', 'T']], 'void', 'Replaces all elements of the list with obj.', true),
        m('nCopies', [['n', 'int'], ['o', 'T']], 'List<T>', 'Returns an immutable list consisting of n copies of o.', true),
        m('emptyList', [], 'List<T>', 'Returns an empty immutable list.', true),
        m('emptySet', [], 'Set<T>', 'Returns an empty immutable set.', true),
        m('emptyMap', [], 'Map<K, V>', 'Returns an empty immutable map.', true),
        m('singletonList', [['o', 'T']], 'List<T>', 'Returns an immutable list containing only o.', true),
        m('addAll', [['c', 'Collection<? super T>'], ['elements', 'T...']], 'boolean', 'Adds all specified elements to the collection.', true)
      ]
    },

    Comparator: {
      pkg: 'java.util',
      kind: 'interface',
      typeParams: ['T'],
      extends: null,
      implements: [],
      doc: 'A comparison function imposing a total ordering on a collection of objects.',
      constructors: [],
      fields: [],
      methods: [
        m('compare', [['o1', 'T'], ['o2', 'T']], 'int', 'Compares its two arguments for order.'),
        m('reversed', [], 'Comparator<T>', 'Returns a comparator imposing the reverse ordering.'),
        m('thenComparing', [['other', 'Comparator<? super T>']], 'Comparator<T>', 'Returns a lexicographic-order comparator with another comparator.'),
        m('comparing', [['keyExtractor', 'Function<? super T, ? extends U>']], 'Comparator<T>', 'Accepts a key extractor and returns a Comparator.', true),
        m('comparingInt', [['keyExtractor', 'ToIntFunction<? super T>']], 'Comparator<T>', 'Returns a Comparator comparing by an int sort key.', true),
        m('comparingLong', [['keyExtractor', 'ToLongFunction<? super T>']], 'Comparator<T>', 'Returns a Comparator comparing by a long sort key.', true),
        m('comparingDouble', [['keyExtractor', 'ToDoubleFunction<? super T>']], 'Comparator<T>', 'Returns a Comparator comparing by a double sort key.', true),
        m('naturalOrder', [], 'Comparator<T>', 'Returns a comparator comparing Comparable objects in natural order.', true),
        m('reverseOrder', [], 'Comparator<T>', 'Returns a comparator imposing reverse natural ordering.', true)
      ]
    },

    Objects: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Null-safe utility methods for operating on objects.',
      constructors: [],
      fields: [],
      methods: [
        m('equals', [['a', 'Object'], ['b', 'Object']], 'boolean', 'Returns true if arguments are equal, null-safe.', true),
        m('deepEquals', [['a', 'Object'], ['b', 'Object']], 'boolean', 'Returns true if deeply equal.', true),
        m('hash', [['values', 'Object...']], 'int', 'Generates a hash code for a sequence of input values.', true),
        m('hashCode', [['o', 'Object']], 'int', 'Returns hashCode of o or 0 if null.', true),
        m('toString', [['o', 'Object']], 'String', 'Returns String.valueOf(o).', true),
        m('isNull', [['obj', 'Object']], 'boolean', 'Returns true if reference is null.', true),
        m('nonNull', [['obj', 'Object']], 'boolean', 'Returns true if reference is non-null.', true),
        m('requireNonNull', [['obj', 'T']], 'T', 'Checks that the specified object reference is not null.', true)
      ]
    },

    Optional: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['T'],
      extends: 'Object',
      implements: [],
      doc: 'A container object which may or may not contain a non-null value.',
      constructors: [],
      fields: [],
      methods: [
        m('of', [['value', 'T']], 'Optional<T>', 'Returns an Optional with the non-null value.', true),
        m('ofNullable', [['value', 'T']], 'Optional<T>', 'Returns an Optional describing the value, or empty if null.', true),
        m('empty', [], 'Optional<T>', 'Returns an empty Optional instance.', true),
        m('isPresent', [], 'boolean', 'Returns true if a value is present.'),
        m('isEmpty', [], 'boolean', 'Returns true if a value is not present.'),
        m('get', [], 'T', 'If a value is present, returns the value; otherwise throws.'),
        m('orElse', [['other', 'T']], 'T', 'Returns the value if present, otherwise returns other.'),
        m('orElseGet', [['supplier', 'Supplier<? extends T>']], 'T', 'Returns the value if present, otherwise invokes supplier.'),
        m('orElseThrow', [], 'T', 'Returns the value if present, otherwise throws NoSuchElementException.'),
        m('ifPresent', [['action', 'Consumer<? super T>']], 'void', 'If a value is present, performs the given action.'),
        m('map', [['mapper', 'Function<? super T, ? extends U>']], 'Optional<U>', 'If present, applies mapping function.'),
        m('filter', [['predicate', 'Predicate<? super T>']], 'Optional<T>', 'If present and matches predicate, returns Optional.')
      ]
    },

    BitSet: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'A vector of bits that grows as needed.',
      constructors: [
        c([], 'Creates a new bit set.'),
        c([['nbits', 'int']], 'Creates a bit set large enough to hold nbits.')
      ],
      fields: [],
      methods: [
        m('set', [['bitIndex', 'int']], 'void', 'Sets the bit at bitIndex to true.'),
        m('set', [['bitIndex', 'int'], ['value', 'boolean']], 'void', 'Sets the bit at bitIndex to value.'),
        m('clear', [['bitIndex', 'int']], 'void', 'Sets the bit at bitIndex to false.'),
        m('flip', [['bitIndex', 'int']], 'void', 'Flips the bit at bitIndex.'),
        m('get', [['bitIndex', 'int']], 'boolean', 'Returns the value of the bit at bitIndex.'),
        m('cardinality', [], 'int', 'Returns the number of bits set to true.'),
        m('length', [], 'int', 'Returns the logical size (index of highest set bit + 1).'),
        m('nextSetBit', [['fromIndex', 'int']], 'int', 'Returns index of first set bit on or after fromIndex, or -1.'),
        m('nextClearBit', [['fromIndex', 'int']], 'int', 'Returns index of first clear bit on or after fromIndex.'),
        m('and', [['set', 'BitSet']], 'void', 'Performs a logical AND of this bit set with set.'),
        m('or', [['set', 'BitSet']], 'void', 'Performs a logical OR of this bit set with set.'),
        m('xor', [['set', 'BitSet']], 'void', 'Performs a logical XOR of this bit set with set.')
      ]
    },

    Random: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Pseudorandom number generator.',
      constructors: [
        c([], 'Creates a new random number generator.'),
        c([['seed', 'long']], 'Creates a new random number generator using a single long seed.')
      ],
      fields: [],
      methods: [
        m('nextInt', [], 'int', 'Returns the next pseudorandom int value.'),
        m('nextInt', [['bound', 'int']], 'int', 'Returns a pseudorandom int in [0, bound).'),
        m('nextLong', [], 'long', 'Returns the next pseudorandom long value.'),
        m('nextDouble', [], 'double', 'Returns the next pseudorandom double in [0.0, 1.0).'),
        m('nextBoolean', [], 'boolean', 'Returns the next pseudorandom boolean value.')
      ]
    },

    Scanner: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'A simple text scanner which can parse primitive types and strings.',
      constructors: [
        c([['source', 'InputStream']], 'Constructs a Scanner scanning values from an input stream.'),
        c([['source', 'String']], 'Constructs a Scanner scanning values from a String.')
      ],
      fields: [],
      methods: [
        m('hasNext', [], 'boolean', 'Returns true if this scanner has another token.'),
        m('next', [], 'String', 'Finds and returns the next complete token.'),
        m('nextLine', [], 'String', 'Advances past the current line and returns skipped input.'),
        m('hasNextInt', [], 'boolean', 'Returns true if the next token is an int.'),
        m('nextInt', [], 'int', 'Scans the next token of the input as an int.'),
        m('nextLong', [], 'long', 'Scans the next token of the input as a long.'),
        m('nextDouble', [], 'double', 'Scans the next token of the input as a double.'),
        m('close', [], 'void', 'Closes this scanner.')
      ]
    },

    StringTokenizer: {
      pkg: 'java.util',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Breaks a string into tokens.',
      constructors: [
        c([['str', 'String']], 'Constructs a string tokenizer using default delimiters.'),
        c([['str', 'String'], ['delim', 'String']], 'Constructs a string tokenizer with custom delimiters.')
      ],
      fields: [],
      methods: [
        m('hasMoreTokens', [], 'boolean', 'Tests if there are more tokens available.'),
        m('nextToken', [], 'String', 'Returns the next token from this string tokenizer.'),
        m('countTokens', [], 'int', 'Calculates the number of times nextToken can be called.')
      ]
    },

    Stream: {
      pkg: 'java.util.stream',
      kind: 'interface',
      typeParams: ['T'],
      extends: null,
      implements: [],
      doc: 'A sequence of elements supporting sequential and parallel aggregate operations.',
      constructors: [],
      fields: [],
      methods: [
        m('filter', [['predicate', 'Predicate<? super T>']], 'Stream<T>', 'Returns a stream consisting of elements matching predicate.'),
        m('map', [['mapper', 'Function<? super T, ? extends R>']], 'Stream<R>', 'Returns a stream consisting of the results of applying mapper.'),
        m('mapToInt', [['mapper', 'ToIntFunction<? super T>']], 'IntStream', 'Returns an IntStream consisting of the results of applying mapper.'),
        m('flatMap', [['mapper', 'Function<? super T, ? extends Stream<? extends R>>']], 'Stream<R>', 'Flattens nested streams into a single stream.'),
        m('distinct', [], 'Stream<T>', 'Returns a stream consisting of distinct elements.'),
        m('sorted', [], 'Stream<T>', 'Returns a stream sorted according to natural order.'),
        m('sorted', [['comparator', 'Comparator<? super T>']], 'Stream<T>', 'Returns a stream sorted according to comparator.'),
        m('limit', [['maxSize', 'long']], 'Stream<T>', 'Returns a stream truncated to be no longer than maxSize.'),
        m('skip', [['n', 'long']], 'Stream<T>', 'Returns a stream discarding the first n elements.'),
        m('forEach', [['action', 'Consumer<? super T>']], 'void', 'Performs an action for each element of this stream.'),
        m('toList', [], 'List<T>', 'Accumulates the elements into an unmodifiable List (Java 16+).'),
        m('toArray', [], 'Object[]', 'Returns an array containing the elements of this stream.'),
        m('collect', [['collector', 'Collector<? super T, A, R>']], 'R', 'Performs a mutable reduction operation using a Collector.'),
        m('reduce', [['identity', 'T'], ['accumulator', 'BinaryOperator<T>']], 'T', 'Performs a reduction on the elements of this stream.'),
        m('count', [], 'long', 'Returns the count of elements in this stream.'),
        m('anyMatch', [['predicate', 'Predicate<? super T>']], 'boolean', 'Returns true if any element matches the predicate.'),
        m('allMatch', [['predicate', 'Predicate<? super T>']], 'boolean', 'Returns true if all elements match the predicate.'),
        m('noneMatch', [['predicate', 'Predicate<? super T>']], 'boolean', 'Returns true if no elements match the predicate.'),
        m('findFirst', [], 'Optional<T>', 'Returns an Optional describing the first element.'),
        m('min', [['comparator', 'Comparator<? super T>']], 'Optional<T>', 'Returns the minimum element according to comparator.'),
        m('max', [['comparator', 'Comparator<? super T>']], 'Optional<T>', 'Returns the maximum element according to comparator.'),
        m('of', [['values', 'T...']], 'Stream<T>', 'Returns a sequential ordered stream of values.', true)
      ]
    },

    IntStream: {
      pkg: 'java.util.stream',
      kind: 'interface',
      typeParams: [],
      extends: null,
      implements: [],
      doc: 'A sequence of primitive int-valued elements supporting aggregate operations.',
      constructors: [],
      fields: [],
      methods: [
        m('filter', [['predicate', 'IntPredicate']], 'IntStream', 'Returns elements matching predicate.'),
        m('map', [['mapper', 'IntUnaryOperator']], 'IntStream', 'Applies mapper to each int.'),
        m('boxed', [], 'Stream<Integer>', 'Returns a Stream consisting of boxed Integer elements.'),
        m('distinct', [], 'IntStream', 'Returns a stream of distinct elements.'),
        m('sorted', [], 'IntStream', 'Returns a stream in sorted order.'),
        m('sum', [], 'int', 'Returns the sum of elements in this stream.'),
        m('min', [], 'OptionalInt', 'Returns an OptionalInt describing the minimum element.'),
        m('max', [], 'OptionalInt', 'Returns an OptionalInt describing the maximum element.'),
        m('average', [], 'OptionalDouble', 'Returns an OptionalDouble describing the arithmetic mean.'),
        m('count', [], 'long', 'Returns the count of elements.'),
        m('toArray', [], 'int[]', 'Returns an int array containing the elements.'),
        m('range', [['startInclusive', 'int'], ['endExclusive', 'int']], 'IntStream', 'Returns a sequential ordered IntStream from start to end-1.', true),
        m('rangeClosed', [['startInclusive', 'int'], ['endInclusive', 'int']], 'IntStream', 'Returns a sequential ordered IntStream from start to end.', true)
      ]
    },

    Collectors: {
      pkg: 'java.util.stream',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Implementations of Collector providing useful reduction operations.',
      constructors: [],
      fields: [],
      methods: [
        m('toList', [], 'Collector<T, ?, List<T>>', 'Collects elements into a List.', true),
        m('toSet', [], 'Collector<T, ?, Set<T>>', 'Collects elements into a Set.', true),
        m('joining', [], 'Collector<CharSequence, ?, String>', 'Concatenates input elements into a String.', true),
        m('joining', [['delimiter', 'CharSequence']], 'Collector<CharSequence, ?, String>', 'Concatenates input elements separated by delimiter.', true),
        m('groupingBy', [['classifier', 'Function<? super T, ? extends K>']], 'Collector<T, ?, Map<K, List<T>>>', 'Groups elements by classifier function.', true),
        m('counting', [], 'Collector<T, ?, Long>', 'Counts the number of input elements.', true),
        m('toMap', [['keyMapper', 'Function<? super T, ? extends K>'], ['valueMapper', 'Function<? super T, ? extends U>']], 'Collector<T, ?, Map<K, U>>', 'Collects elements into a Map.', true)
      ]
    },

    BigInteger: {
      pkg: 'java.math',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<BigInteger>'],
      doc: 'Immutable arbitrary-precision integers.',
      constructors: [
        c([['val', 'String']], 'Translates decimal String into a BigInteger.'),
        c([['val', 'String'], ['radix', 'int']], 'Translates String in specified radix into a BigInteger.')
      ],
      fields: [
        f('ZERO', 'BigInteger', 'The BigInteger constant zero.', true),
        f('ONE', 'BigInteger', 'The BigInteger constant one.', true),
        f('TEN', 'BigInteger', 'The BigInteger constant ten.', true)
      ],
      methods: [
        m('add', [['val', 'BigInteger']], 'BigInteger', 'Returns (this + val).'),
        m('subtract', [['val', 'BigInteger']], 'BigInteger', 'Returns (this - val).'),
        m('multiply', [['val', 'BigInteger']], 'BigInteger', 'Returns (this * val).'),
        m('divide', [['val', 'BigInteger']], 'BigInteger', 'Returns (this / val).'),
        m('mod', [['m', 'BigInteger']], 'BigInteger', 'Returns (this mod m).'),
        m('remainder', [['val', 'BigInteger']], 'BigInteger', 'Returns (this % val).'),
        m('pow', [['exponent', 'int']], 'BigInteger', 'Returns (this^exponent).'),
        m('modPow', [['exponent', 'BigInteger'], ['m', 'BigInteger']], 'BigInteger', 'Returns (this^exponent mod m).'),
        m('modInverse', [['m', 'BigInteger']], 'BigInteger', 'Returns (this^-1 mod m).'),
        m('gcd', [['val', 'BigInteger']], 'BigInteger', 'Returns the greatest common divisor of abs(this) and abs(val).'),
        m('abs', [], 'BigInteger', 'Returns a BigInteger whose value is the absolute value.'),
        m('negate', [], 'BigInteger', 'Returns (-this).'),
        m('bitCount', [], 'int', 'Returns the number of bits differing from sign bit.'),
        m('bitLength', [], 'int', 'Returns the number of bits in the minimal representation.'),
        m('isProbablePrime', [['certainty', 'int']], 'boolean', 'Returns true if probably prime.'),
        m('intValue', [], 'int', 'Converts this BigInteger to an int.'),
        m('longValue', [], 'long', 'Converts this BigInteger to a long.'),
        m('toString', [], 'String', 'Returns the decimal String representation.'),
        m('toString', [['radix', 'int']], 'String', 'Returns the String representation in the given radix.'),
        m('valueOf', [['val', 'long']], 'BigInteger', 'Returns a BigInteger equal to the specified long.', true)
      ]
    },

    BigDecimal: {
      pkg: 'java.math',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: ['Comparable<BigDecimal>'],
      doc: 'Immutable, arbitrary-precision signed decimal numbers.',
      constructors: [
        c([['val', 'String']], 'Translates String representation into a BigDecimal.'),
        c([['val', 'double']], 'Translates a double into a BigDecimal.')
      ],
      fields: [
        f('ZERO', 'BigDecimal', 'The value 0.', true),
        f('ONE', 'BigDecimal', 'The value 1.', true),
        f('TEN', 'BigDecimal', 'The value 10.', true)
      ],
      methods: [
        m('add', [['augend', 'BigDecimal']], 'BigDecimal', 'Returns (this + augend).'),
        m('subtract', [['subtrahend', 'BigDecimal']], 'BigDecimal', 'Returns (this - subtrahend).'),
        m('multiply', [['multiplicand', 'BigDecimal']], 'BigDecimal', 'Returns (this * multiplicand).'),
        m('divide', [['divisor', 'BigDecimal']], 'BigDecimal', 'Returns (this / divisor).'),
        m('doubleValue', [], 'double', 'Converts this BigDecimal to a double.'),
        m('intValue', [], 'int', 'Converts this BigDecimal to an int.'),
        m('toPlainString', [], 'String', 'Returns a string representation without an exponent field.'),
        m('valueOf', [['val', 'double']], 'BigDecimal', 'Translates a double into a BigDecimal.', true)
      ]
    },

    Pattern: {
      pkg: 'java.util.regex',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'A compiled representation of a regular expression.',
      constructors: [],
      fields: [],
      methods: [
        m('compile', [['regex', 'String']], 'Pattern', 'Compiles the given regular expression into a pattern.', true),
        m('matcher', [['input', 'CharSequence']], 'Matcher', 'Creates a matcher that will match the given input.'),
        m('split', [['input', 'CharSequence']], 'String[]', 'Splits the given input sequence around matches of this pattern.'),
        m('matches', [['regex', 'String'], ['input', 'CharSequence']], 'boolean', 'Compiles regex and matches input against it.', true)
      ]
    },

    Matcher: {
      pkg: 'java.util.regex',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'An engine that performs match operations on a character sequence.',
      constructors: [],
      fields: [],
      methods: [
        m('matches', [], 'boolean', 'Attempts to match the entire region against the pattern.'),
        m('find', [], 'boolean', 'Attempts to find the next subsequence matching the pattern.'),
        m('group', [], 'String', 'Returns the input subsequence matched by the previous match.'),
        m('group', [['group', 'int']], 'String', 'Returns the subsequence captured by the given group.'),
        m('start', [], 'int', 'Returns the start index of the previous match.'),
        m('end', [], 'int', 'Returns the offset after the last character matched.'),
        m('replaceAll', [['replacement', 'String']], 'String', 'Replaces every subsequence matching the pattern.')
      ]
    },

    ConcurrentHashMap: {
      pkg: 'java.util.concurrent',
      kind: 'class',
      typeParams: ['K', 'V'],
      extends: 'Object',
      implements: ['Map<K, V>'],
      doc: 'A hash table supporting full concurrency of retrievals and updates.',
      constructors: [
        c([], 'Creates a new, empty map.'),
        c([['initialCapacity', 'int']], 'Creates a new, empty map with specified initial capacity.')
      ],
      fields: [],
      methods: []
    },

    AtomicInteger: {
      pkg: 'java.util.concurrent.atomic',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'An int value that may be updated atomically.',
      constructors: [
        c([], 'Creates a new AtomicInteger with initial value 0.'),
        c([['initialValue', 'int']], 'Creates a new AtomicInteger with the given initial value.')
      ],
      fields: [],
      methods: [
        m('get', [], 'int', 'Returns the current value.'),
        m('set', [['newValue', 'int']], 'void', 'Sets the value to newValue.'),
        m('getAndIncrement', [], 'int', 'Atomically increments by one and returns previous value.'),
        m('incrementAndGet', [], 'int', 'Atomically increments by one and returns updated value.'),
        m('getAndDecrement', [], 'int', 'Atomically decrements by one and returns previous value.'),
        m('decrementAndGet', [], 'int', 'Atomically decrements by one and returns updated value.'),
        m('addAndGet', [['delta', 'int']], 'int', 'Atomically adds delta and returns updated value.'),
        m('compareAndSet', [['expectedValue', 'int'], ['newValue', 'int']], 'boolean', 'Atomically sets value if current equals expectedValue.')
      ]
    },

    AtomicLong: {
      pkg: 'java.util.concurrent.atomic',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'A long value that may be updated atomically.',
      constructors: [
        c([], 'Creates a new AtomicLong with initial value 0.'),
        c([['initialValue', 'long']], 'Creates a new AtomicLong with the given initial value.')
      ],
      fields: [],
      methods: [
        m('get', [], 'long', 'Returns the current value.'),
        m('set', [['newValue', 'long']], 'void', 'Sets the value to newValue.'),
        m('getAndIncrement', [], 'long', 'Atomically increments and returns previous value.'),
        m('incrementAndGet', [], 'long', 'Atomically increments and returns updated value.'),
        m('addAndGet', [['delta', 'long']], 'long', 'Atomically adds delta and returns updated value.'),
        m('compareAndSet', [['expectedValue', 'long'], ['newValue', 'long']], 'boolean', 'Atomically sets value if current equals expectedValue.')
      ]
    },

    BufferedReader: {
      pkg: 'java.io',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Reads text from a character-input stream, buffering characters.',
      constructors: [
        c([['in', 'Reader']], 'Creates a buffering character-input stream.')
      ],
      fields: [],
      methods: [
        m('readLine', [], 'String', 'Reads a line of text.'),
        m('read', [], 'int', 'Reads a single character.'),
        m('ready', [], 'boolean', 'Tells whether this stream is ready to be read.'),
        m('close', [], 'void', 'Closes the stream.')
      ]
    },

    InputStreamReader: {
      pkg: 'java.io',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Bridge from byte streams to character streams.',
      constructors: [
        c([['in', 'InputStream']], 'Creates an InputStreamReader that uses the default charset.')
      ],
      fields: [],
      methods: [
        m('read', [], 'int', 'Reads a single character.'),
        m('close', [], 'void', 'Closes the stream.')
      ]
    },

    PrintWriter: {
      pkg: 'java.io',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Prints formatted representations of objects to a text-output stream.',
      constructors: [
        c([['out', 'OutputStream']], 'Creates a new PrintWriter from an existing OutputStream.')
      ],
      fields: [],
      methods: [
        m('println', [['x', 'Object']], 'void', 'Prints an Object and terminates the line.'),
        m('print', [['x', 'Object']], 'void', 'Prints an Object.'),
        m('printf', [['format', 'String'], ['args', 'Object...']], 'PrintWriter', 'Writes a formatted string.'),
        m('flush', [], 'void', 'Flushes the stream.'),
        m('close', [], 'void', 'Closes the stream.')
      ]
    },

    Exception: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'Base class for checked exceptions.',
      constructors: [
        c([], 'Constructs a new exception with null detail message.'),
        c([['message', 'String']], 'Constructs a new exception with the specified detail message.')
      ],
      fields: [],
      methods: [
        m('getMessage', [], 'String', 'Returns the detail message string.'),
        m('printStackTrace', [], 'void', 'Prints this throwable and its backtrace.')
      ]
    },

    RuntimeException: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'Exception',
      implements: [],
      doc: 'Superclass of exceptions thrown during normal JVM operation.',
      constructors: [
        c([], 'Constructs a new runtime exception.'),
        c([['message', 'String']], 'Constructs a new runtime exception with message.')
      ],
      fields: [],
      methods: []
    },

    IllegalArgumentException: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'RuntimeException',
      implements: [],
      doc: 'Thrown to indicate an illegal or inappropriate argument.',
      constructors: [c([['s', 'String']], 'Constructs an IllegalArgumentException with message.')],
      fields: [],
      methods: []
    },

    IllegalStateException: {
      pkg: 'java.lang',
      kind: 'class',
      typeParams: [],
      extends: 'RuntimeException',
      implements: [],
      doc: 'Signals that a method has been invoked at an illegal or inappropriate time.',
      constructors: [c([['s', 'String']], 'Constructs an IllegalStateException with message.')],
      fields: [],
      methods: []
    },

    'AbstractMap.SimpleEntry': {
      pkg: 'java.util',
      kind: 'class',
      typeParams: ['K', 'V'],
      extends: 'Object',
      implements: ['Map.Entry<K, V>'],
      doc: 'An Entry maintaining a key and a value.',
      constructors: [
        c([['key', 'K'], ['value', 'V']], 'Creates an entry representing a mapping from key to value.')
      ],
      fields: [],
      methods: []
    },

    Function: {
      pkg: 'java.util.function',
      kind: 'interface',
      typeParams: ['T', 'R'],
      extends: null,
      implements: [],
      doc: 'Represents a function that accepts one argument and produces a result.',
      constructors: [],
      fields: [],
      methods: [
        m('apply', [['t', 'T']], 'R', 'Applies this function to the given argument.'),
        m('identity', [], 'Function<T, T>', 'Returns a function that always returns its input argument.', true)
      ]
    },

    BiFunction: {
      pkg: 'java.util.function',
      kind: 'interface',
      typeParams: ['T', 'U', 'R'],
      extends: null,
      implements: [],
      doc: 'Represents a function that accepts two arguments and produces a result.',
      constructors: [],
      fields: [],
      methods: [
        m('apply', [['t', 'T'], ['u', 'U']], 'R', 'Applies this function to the given arguments.')
      ]
    },

    Predicate: {
      pkg: 'java.util.function',
      kind: 'interface',
      typeParams: ['T'],
      extends: null,
      implements: [],
      doc: 'Represents a predicate (boolean-valued function) of one argument.',
      constructors: [],
      fields: [],
      methods: [
        m('test', [['t', 'T']], 'boolean', 'Evaluates this predicate on the given argument.'),
        m('negate', [], 'Predicate<T>', 'Returns a predicate representing the logical negation.')
      ]
    },

    Consumer: {
      pkg: 'java.util.function',
      kind: 'interface',
      typeParams: ['T'],
      extends: null,
      implements: [],
      doc: 'Represents an operation that accepts a single input argument and returns no result.',
      constructors: [],
      fields: [],
      methods: [
        m('accept', [['t', 'T']], 'void', 'Performs this operation on the given argument.')
      ]
    },

    Supplier: {
      pkg: 'java.util.function',
      kind: 'interface',
      typeParams: ['T'],
      extends: null,
      implements: [],
      doc: 'Represents a supplier of results.',
      constructors: [],
      fields: [],
      methods: [
        m('get', [], 'T', 'Gets a result.')
      ]
    }
  };

  // Fallback built-in LeetCode data structures if not explicitly in comments
  const LEETCODE_BUILTIN_FALLBACKS = {
    ListNode: {
      pkg: 'leetcode',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'LeetCode singly-linked list node.',
      constructors: [
        c([], 'Empty ListNode.'),
        c([['val', 'int']], 'ListNode with value.'),
        c([['val', 'int'], ['next', 'ListNode']], 'ListNode with value and next pointer.')
      ],
      fields: [
        f('val', 'int', 'Node integer value'),
        f('next', 'ListNode', 'Pointer to the next node')
      ],
      methods: []
    },
    TreeNode: {
      pkg: 'leetcode',
      kind: 'class',
      typeParams: [],
      extends: 'Object',
      implements: [],
      doc: 'LeetCode binary tree node.',
      constructors: [
        c([], 'Empty TreeNode.'),
        c([['val', 'int']], 'TreeNode with value.'),
        c([['val', 'int'], ['left', 'TreeNode'], ['right', 'TreeNode']], 'TreeNode with value, left, and right children.')
      ],
      fields: [
        f('val', 'int', 'Node integer value'),
        f('left', 'TreeNode', 'Left child node'),
        f('right', 'TreeNode', 'Right child node')
      ],
      methods: []
    }
  };

  const exported = {
    PRIMITIVE_TYPES,
    PRIMITIVE_BOXED,
    JAVA_KEYWORDS,
    JAVA_SNIPPETS,
    LEETCODE_DEFAULT_PACKAGES,
    STDLIB_CLASSES,
    LEETCODE_BUILTIN_FALLBACKS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.__LC_JAVA_AC__ = root.__LC_JAVA_AC__ || {};
    root.__LC_JAVA_AC__.stdlib = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
