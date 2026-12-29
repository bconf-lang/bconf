# bconf

## Introduction

bconf is a configuration language. A bconf document resolves unambiguously to a hash map.

This specification is split into the following files:

- **spec.md** (this file) defines the core language: its syntax, its values, and how a document is evaluated.
- **[builtins.md](./builtins.md)** defines the directives and modifiers that every implementation provides.
- **[types.md](./types.md)** defines `@type`, `@schema`, and `@declare`, the built-in directives for describing the structure of a document, checking it, and describing the custom modifiers and directives that the document can use.
- **[type-structure.md](./type-structure.md)** defines the structure of types and declarations as plain data.
- **[meta-schema.bconf](./meta-schema.bconf)** is a supporting description of that structure, written with bconf types. If it conflicts with the other files, the other files take precedence.
- **[bconf.abnf](./bconf.abnf)** is a supporting description of the syntax in ABNF. If it conflicts with the other files, the other files take precedence.

---

## Conventions

### Requirements

The key words "MUST", "MUST NOT", "SHOULD", "SHOULD NOT", and "MAY" in this specification are to be interpreted as described in [BCP 14](https://www.rfc-editor.org/info/bcp14) when, and only when, they appear in all capitals.

A requirement on a document, such as "a key MUST NOT be empty", means that a document that breaks it is invalid. Where this specification calls something invalid, an error, or a failure, the meaning is the same: the document cannot be resolved, and the implementation MUST report an error instead of producing output.

This specification defines the result of a document, not how an implementation arrives at it. Descriptions of steps, such as "is evaluated first" or "is copied", only define the result. An implementation MAY work in any other way that has the same result, including the same errors and the same effects of [directives](#directives). In particular, reading the syntax of a document and evaluating it MAY be separate stages or a single one.

Examples illustrate the text around them and do not add requirements. In an example, a comment that starts with `INVALID` describes an error in the statements that follow it, some of which can be valid and only set up the error. Each error is meant to be read as if the others were not there.

### Terminology

The following terms have the same meaning in every file of this specification:

- **Implementation**: software that resolves bconf documents.
- **Application**: software that uses an implementation, and can configure it.
- **Document**: the bconf text being resolved, which is usually the content of a file.
- **Output**: the hash map that a document resolves to.
- **Statement**: one entry of a [block](#blocks), such as a key-value pair or a spread.
- **Expression**: anything that can be written where a [value](#values) is expected.
- **Literal**: a primitive, block, or array that is written out directly, instead of coming from a [dynamic value](#values).
- **Evaluate**: to determine the value of an expression, or to carry out a statement. This says nothing about when or how an implementation does it.
- **Resolve**: to evaluate an expression to its value. An expression **resolves to** the value that evaluating it gives.
- **Call**: one use of a [modifier](#modifiers) or [directive](#directives) in a document.
- **Declare**: to create a [variable](#variables) by assigning to it for the first time in a block.
- **Copy**: a value that is independent of the original at every depth, so a later change to one has no effect on the other.
- **Whitespace**: spaces (U+0020) and tabs (U+0009). Newlines are not whitespace.
- **Newline**: either LF (`\n`) or CRLF (`\r\n`).
- **Trivia**: any mix of whitespace, newlines, and [comments](#comments).
- **Printable character**: any Unicode scalar value that is not a control character (U+0000 to U+001F and U+007F to U+009F).

---

## Documents

A document MUST be UTF-8 encoded. A single byte order mark (U+FEFF) at the very start of a document is discarded. Elsewhere, U+FEFF is only allowed inside strings and comments.

bconf is case-sensitive: `key` and `Key` are distinct identifiers.

Documents are evaluated strictly top to bottom. No values are hoisted. The order of the keys in a block is up to the implementation.

The whole document MUST have valid syntax, but only expressions that are evaluated can fail evaluation. For example, an unrecognized modifier or an undeclared variable in a [resolver](#resolvers) branch that is never reached is not an error.

What a [number](#numbers), [string](#strings), or [quoted key](#keys) can contain is part of the syntax. For example, a number that is out of [range](#range-and-precision) or a quoted key written as `""` is an error even in a branch that is never reached. A number written as a [word](#words) has its own rule.

The root of every document is implicitly a [block](#blocks).

---

## Comments

A comment begins with `//` and extends to the end of the line. Inside a [string](#strings) or a [word](#words), `//` is part of the text instead. A comment MAY contain any printable Unicode character and tabs. Other control characters MUST NOT appear in a comment. Comments are ignored during evaluation and have no effect on the output.

```bconf
key = "value"  // This is an inline comment.
url = "// This is not a comment because it is inside a string."
```

C-style block comments (`/* ... */`) are not supported.

### Trivia

Trivia MAY appear inside blocks, index brackets, arrays, modifier argument lists, resolvers, and embedded values (`${...}`).

```bconf
foo = ["first", "second"]

// The same as: foo[0] = "1st"
foo[ // This is a comment.
    0
] = "1st"
```

Directive arguments are the exception: only whitespace can separate them, so a newline or comment ends the arguments of a directive. They also end at `,`, `;`, `)`, `]`, `}`, `|`, or `=>`, which belong to whatever contains the directive. An individual argument, such as a block, an array, or a multi-line string, can still span several lines.

---

## Identifiers

An identifier is the name of a key, variable, modifier, or directive. It is a sequence of one or more printable Unicode characters, excluding:

- any character with the Unicode `White_Space` property;
- any character with the Unicode `Default_Ignorable_Code_Point` property, such as U+200B (zero width space) and U+FEFF (the byte order mark);
- the following reserved characters:

```
"  #  $  '  (  )  ,  .  /  :  ;  <  =  >  ?  @  [  \  ]  `  {  |  }
```

Identifiers are always interpreted as strings. An identifier made entirely of digits (e.g. `1234`) is the string `"1234"`, not the integer `1234`.

```bconf
key = "value"
bare-key = "value"       // The key is the string "bare-key"
1234 = "value"           // The key is the string "1234", not an integer
サーバー設定 = "value"    // Unicode characters are valid in identifiers

// INVALID: Reserved characters are only allowed in a quoted key.
#port = 8080
```

---

## Key-Value Pairs

A key-value pair consists of a [key](#keys) on the left, an [operator](#assignment-operators) in the middle, and a [value](#values) on the right. Everything in the output comes from a key-value pair, whether it is written directly or merged in by a [spread](#spreads). Pairs whose key path includes a variable key set [variables](#variables), which never appear in the output.

A standalone key with no operator and no value is shorthand for assigning `true` to that key. Every other value requires an operator.

```bconf
// Shorthand for: enabled = true
enabled

config = { host = "localhost"; port = 8080 }

// INVALID: There is no operator.
config { host = "localhost"; port = 8080 }
```

The key, the operator (if any), and the start of the value MUST be on the same line, separated only by optional whitespace. The value itself MAY span several lines. Newlines MAY also appear inside a key's index brackets and embedded values.

Assigning a key that already has a value is valid. The new value replaces the old one. This is referred to as the **last-assign-wins** rule.

See [Evaluation Order](#evaluation-order) for what can be read while a key is being assigned.

### Keys

A key is one of the following:

- A **bare key**: any [identifier](#identifiers).
- A **quoted key**: a [single-line string](#strings) or a [single-line raw string](#raw-strings). A quoted key MUST NOT resolve to an empty string. Multi-line strings are not valid as keys.
- A **variable key**: a [variable identifier](#variables), prefixed with `$`.

```bconf
$prefix = "app"
"${$prefix}_name" = "value"  // The key is "app_name"
'example.com' = "value"      // The same key as "example.com"

// INVALID: Empty string as a key.
"" = "value"

// INVALID: Quoted key resolves to an empty string.
$empty = ""
"${$empty}" = "value"

// No conflict: $env is a variable and is not in the output, while "$env" is a regular key.
$env = "prod"
"$env" = "staging"

null = null  // VALID: `null` as a key and as its value
```

Bare and quoted keys are equivalent in the output. `example` and `"example"` refer to the same key and follow the last-assign-wins rule. A variable key is never equivalent to a quoted key.

The identifiers `true`, `false`, and `null` are valid bare keys. When used as a key they are always treated as an identifier, never as a value.

#### Dotted Keys

Bare and quoted keys can be chained with dots (`.`) to create **dotted keys**. The value is assigned at the depth of the final key. Every segment before it refers to a block, which is created if the key has no value yet. If the key already has a value that is not a block, including `null`, the assignment is an error.

```bconf
// Equivalent to: a = { b = { c = "value" } }
a.b.c = "value"

// Quoted and bare keys can be mixed in a chain.
a."b".c = "value"

// INVALID: `name` holds a string, not a block.
name = "demo"
name.first = "value"
```

Variable keys MAY also appear at any position in a key path. See [Variable Paths](#variable-paths).

#### Array Indexes

An **array index** can follow any key segment to assign to an existing item of an array. The syntax is the key followed by an integer wrapped in square brackets (`[0]`). Indexes can be chained for multi-dimensional access.

Indexes are zero-based. Positive indexes count from the start of the array; negative indexes count from the end, so `-1` is the last item. The `+` prefix is allowed on positive indexes.

An index MUST refer to an item that exists. It is an error if the key does not hold an array, or if the array has no item at that position. The same applies when an index is read.

```bconf
foo = ["first", "second", "third"]
foo[1] = "2nd"   // ["first", "2nd", "third"]
foo[-1] = "3rd"  // ["first", "2nd", "3rd"]

// Multi-dimensional access: [[1, 2], [0, 4]]
multi = [[1, 2], [3, 4]]
multi[1][0] = 0

// Dotted keys can follow an index: [{ host = "localhost"; port = 8080 }]
servers = [{ host = "localhost" }]
servers[0].port = 8080

// INVALID: The last item of foo is at index 2.
foo[3] = "4th"

// INVALID: bar does not hold an array.
bar[0] = "first"
```

### Assignment Operators

The **assignment** operator (`=`) assigns the value to the key, replacing any existing value.

The **conditional assignment** operator (`?=`) assigns the value to the key only if the key has not already been assigned a value. If the key already has a value, including `null`, the statement is a no-op and the value on the right is not evaluated.

```bconf
key = "first"
key = "second"       // key is now "second"
mode ?= "default"    // mode has no prior value, so it is "default"
mode ?= "ignored"    // mode remains "default"
empty = null
empty ?= "ignored"   // empty remains null

// VALID: port already has a value, so env() is never called, even if PORT is not set.
port = 8080
port ?= int(env("PORT"))
```

### Evaluation Order

A value is fully evaluated before it is assigned. Until then, the key or [variable](#variables) being assigned keeps its previous value. If it has none, reading it is an error, and [defined()](./builtins.md#defined) returns `false`. This applies to every kind of value and every key path.

```bconf
ports = [80]
ports = [...ref("ports"), 443]  // [80, 443]

$name = "DEMO"
$name = lower($name)            // "demo"

$x = { host = "localhost" }
$x = { ...$x; port = 80 }       // { host = "localhost"; port = 80 }

// INVALID: $y and $list have no value until the whole block or array has been evaluated.
$y = { a = 1; b = $y.a }
$list = [1, $list[0]]
```

The statements of a block are evaluated in order, in the [scope](#scopes) of that block. A block or array becomes part of the document when it is assigned, and [ref()](./builtins.md#ref) and [defined()](./builtins.md#defined) cannot read it before then.

```bconf
app = {
    $name = "demo"
    name = $name            // "demo"
    server = { id = $name }

    // INVALID: app has no value until the whole block has been evaluated.
    title = ref("app.name")
}

// VALID: app has been assigned.
title = ref("app.name")     // "demo"
app.server = {
    title = ref("app.name") // "demo"
    previous = ref("app.server.id")  // "demo", app.server is still the block from above
}
```

---

## Values

A value is one of the following: a **primitive**, a [block](#blocks), an [array](#arrays), or a **dynamic value**. Primitives are [strings](#strings), [numbers](#numbers), [booleans](#booleans), and [null](#null). Dynamic values are [variables](#variables), [modifiers](#modifiers), [directives](#directives), and [resolvers](#resolvers).

### Blocks

A **block** is a collection of statements enclosed in curly braces (`{}`). Valid statements inside a block are [key-value pairs](#key-value-pairs), [variable declarations](#variables), [directives](#directives), [spread expressions](#spreads), and empty statements.

Statements are separated by newlines or semicolons. The closing `}` of a block, or the end of the file at the top level, also ends the final statement. A semicolon MAY also appear on its own, any number of times in a row. This is an **empty statement**, which is valid anywhere a statement is and has no effect.

```bconf
config = {
    host = "localhost"           // Newline-delimited statement.
    port = 8080; debug = false   // Semicolon-delimited on one line.
    ;;;;                         // Empty statements produce no output.
}
```

#### Scopes

Every block creates a new **scope**. Variables declared inside a block are accessible only within that block and any blocks nested inside it. They are not visible to the parent block by name, but a variable path can still read and write them (see [Variable Paths](#variable-paths)). Key-value assignments and anything merged in by a spread are also local to the block's scope.

```bconf
$env = "prod"

server = {
    $timeout = 30
    timeout = $timeout  // VALID: Declared in this block.
    active = $env       // VALID: Inherited from the parent scope.
}

// INVALID: $timeout is not in scope here.
default_timeout = $timeout
```

An assignment to a variable from an inner block declares a new variable in that block when the same name is visible from an outer block (shadowing). The outer variable is unchanged. The new variable starts with no value, and nothing is copied from the outer one. Until it is declared, including in the value being assigned to it, the name still refers to the outer variable. This applies to every assignment operator and to nested paths such as `$x.a = 1`.

```bconf
$ports = [80]

inner = {
    before = $ports            // [80], $ports is not declared in this block yet
    $ports = [...$ports, 443]  // Declares a new $ports, using the value of the outer one
    after = $ports             // [80, 443]
}

outer = $ports                 // [80]
```

### Arrays

An **array** is an ordered list of values enclosed in square brackets (`[]`). Items MUST be separated by commas. A trailing comma is allowed. An array can contain any mix of value types, including nested arrays and blocks.

Arrays do not create a new scope.

```bconf
colors = ["red", "yellow", "green"]

// A mixed-type array spanning multiple lines.
mixed = [
    1.2,
    "hello",
    true,
    null,
    ["a", "nested", "array"],
    { foo = "bar" },
]
```

### Strings

There are two string types: **single-line** and **multi-line**.

A **single-line string** is enclosed in double quotes (`"`). It MAY contain any Unicode character except literal control characters, a standalone backslash (`\`), double quote (`"`), or an unescaped dollar sign (`$`) followed immediately by `{` (which begins an [embedded value](#embedded-values)).

A **multi-line string** is enclosed in three double quotes (`"""`). It follows the same rules as a single-line string, but literal newlines and tab characters are also permitted. A double quote inside the string MUST still be escaped (`\"`), even a single one. See [Newlines and Whitespace](#newlines-and-whitespace) for how its text becomes the value of the string.

```bconf
greeting = "Hello, world!"
message = """
    This is a multi-line string.

    Escape sequences such as \t and \" are also valid here.
    """
```

#### Escape Sequences

The following escape sequences are valid in both single-line and multi-line strings. Any other escape sequence is invalid.

```
\"          quotation mark
\$          dollar sign
\\          backslash
\b          backspace
\f          form feed
\n          newline
\r          carriage return
\t          tab
\uXXXX      Unicode scalar value (U+XXXX)
\UXXXXXXXX  Unicode scalar value (U+XXXXXXXX)
```

The codepoint provided to `\uXXXX` or `\UXXXXXXXX` MUST be a valid [Unicode scalar value](https://unicode.org/glossary/#unicode_scalar_value).

#### Embedded Values

A value can be embedded in a string by writing it between `${` and `}`. It can be a dynamic value, but it MUST resolve to a [string](#strings), [number](#numbers), [boolean](#booleans), or [null](#null), and is converted to text using the same rules as [string()](./builtins.md#string). Trivia MAY appear between the braces, even in a single-line string, and is not part of the resulting string.

A bare `$` not immediately followed by `{` is treated as a literal dollar sign character and does not require escaping.

```bconf
$name = "world"

// Resolves to: "Hello, world!"
greeting = "Hello, ${$name}!"

// The $ here is a literal character, not an embedded sequence.
price = "The total is $10.99"

// INVALID: $config resolves to a block, which is not allowed in an embedded value.
$config = { host = "localhost" }
invalid = "Value: ${$config}"

// Resolves to "Name is 'world'"; trivia in the embedded value has no effect.
with_trivia = "Name is '${
    // Comments, additional newlines, and whitespace are allowed here.
    $name

}'"
```

#### Newlines and Whitespace

The following rules apply to every multi-line string and [multi-line raw string](#raw-strings):

- Spaces, tabs, and newlines directly after the opening quotes or directly before the closing quotes are not part of the value. All other whitespace is, including the indentation of every line after the first.
- Each newline that is part of the value, whether written as LF or CRLF, is a single LF.

These rules only apply to the text as it is written. Escape sequences and embedded values are kept as they are, including any whitespace they produce.

```bconf
// "Hello\n      world"
message = """
    Hello
      world
    """

// The same as above.
compact = """Hello
      world"""

// "Hello\n": The escape sequence is kept.
escaped = """
    Hello\n
    """
```

### Raw Strings

A **raw string** is a [string](#strings) without [escape sequences](#escape-sequences) or [embedded values](#embedded-values). Every character in it is part of the text, including `\`, `"`, and `$`.

A **single-line raw string** is enclosed in single quotes (`'`). It MAY contain any Unicode character except literal control characters and `'`.

A **multi-line raw string** is enclosed in three single quotes (`'''`). It MAY also contain literal newlines, tab characters, and `'`, and ends at the first `'''`. It follows the rules in [Newlines and Whitespace](#newlines-and-whitespace).

```bconf
path = 'C:\Users\me'
pattern = '^"\d+"$'
template = 'Hello, ${name}!'  // The text is "Hello, ${name}!"

script = '''
    #!/bin/sh
    echo "It's ${HOME}"
    '''
```

### Numbers

Numbers are either **integers** or **floats**. A leading `-` indicates a negative number. A leading `+` is also accepted for positive numbers. If neither prefix is present, the number is positive. Leading zeros are not allowed in the integer part (e.g. `07` is invalid). They are allowed in the fractional part of a float (e.g. `0.05`) and in its exponent (e.g. `1e-07`).

Underscores (`_`) MAY be used as digit separators for readability. An underscore is only allowed directly between two digits, so it MUST NOT appear at the start or end of a number, next to a sign, decimal point, or exponent marker, or beside another underscore.

Floats support scientific notation using `e` or `E` followed by an exponent, which is an optional sign and one or more digits. A number with an exponent is always a float, even if its value is whole, so `8e3` is the float `8000.0` and not the integer `8000`. When both a fractional part and an exponent are present, the exponent MUST come after the fraction.

The integer and fractional parts of a float MUST each have at least one digit on their respective sides of the decimal point.

```bconf
negative = -17
plus = +17
small = 0.05
readable_int = 1_000_000
readable_float = 5_349.123_456
sci = 1.2E10
small_exp = 1e-07

// INVALID: Consecutive underscores.
invalid1 = 1__000

// INVALID: Leading underscore.
invalid2 = _1000

// INVALID: Trailing underscore.
invalid3 = 1000_

// INVALID: Exponent with no digits.
invalid4 = 4e

// INVALID: Fraction after the exponent.
invalid5 = 4e1.2

// INVALID: Leading decimal point.
invalid6 = .4

// INVALID: Trailing decimal point.
invalid7 = 4.

// INVALID: Trailing decimal point before an exponent.
invalid8 = 4.e10
```

#### Range and Precision

The following rules apply to every number, whether it comes from a literal, a conversion, or a custom [modifier](#modifiers) or [directive](#directives).

Integers are signed 64-bit, from `-9223372036854775808` to `9223372036854775807`. An integer outside this range is an error. Every integer inside it MUST keep its exact value, and is never rounded.

Floats are IEEE 754 double-precision (64-bit). A float that cannot be represented exactly is rounded to the nearest value that can, with ties going to the even one. A float too large to represent is an error, and one that is too small rounds to `0.0`. `NaN` and `Infinity` are not supported.

Zero has no sign. `-0` and `+0` are valid and equal to `0`, and `-0.0` and `+0.0` are valid and equal to `0.0`. A negative float that rounds to zero also becomes `0.0`.

```bconf
largest   = 9223372036854775807
zero      = -0.0    // 0.0
underflow = -1e-400 // 0.0

// INVALID: Outside the range of an integer.
invalid1 = 9223372036854775808

// INVALID: Too large for a float.
invalid2 = 1e400
```

#### Integers and Floats

Integers and floats are different types. `1` is an integer and `1.0` is a float. A number keeps its type unless it is explicitly converted, such as with [int()](./builtins.md#int) or [float()](./builtins.md#float).

The type of a number MUST be kept throughout evaluation. Implementations SHOULD also keep it in the output, using the separate integer and float types of their language. Where a language cannot tell the two apart, the output can lose the distinction, so `5.0` can become `5`. Such an implementation MUST document which type it gives to a number returned by a custom modifier or directive.

How an integer is represented in the output is up to the implementation, but its value MUST never change. For example, a JavaScript implementation can use a `number` when the integer can be held safely and a `BigInt` when it cannot.

### Booleans

Boolean values are the lowercase tokens `true` and `false`.

```bconf
flag_on  = true
flag_off = false
```

### Null

`null` is a valid value used to represent the intentional absence of a value. It MUST be lowercase.

```bconf
nothing = null
```

An implementation where `null` has no natural equivalent MAY choose its own representation. For example, keys with a `null` value MAY be omitted from the output, or a zero value MAY be substituted.

### Variables

A **variable** is an [identifier](#identifiers) prefixed with `$`. Variables are declared using the same syntax as [key-value pairs](#key-value-pairs) but are **not** included in the output. Using a variable as a value always produces a [copy](#terminology) of its value.

A variable MUST be declared before it is used, and follows the rules in [Scopes](#scopes). Variable declarations accept the same [assignment operators](#assignment-operators) as keys. The value of a variable MAY be reassigned any number of times after it is declared.

```bconf
$domain = "localhost"
$domain = "example.com"  // VALID: Variables can be reassigned.

// INVALID: $host is used before it is declared.
server.host = $host
$host = "localhost"
```

Copying an existing block only copies its values. Variables declared in the block, or in blocks nested inside it, are left out. This applies however the block is read, including through a variable or [ref()](./builtins.md#ref). It also applies to every [spread](#spreads), even one of an inline block or a directive. Such a variable is only available elsewhere if it is assigned there explicitly.

```bconf
$base = { $name = "base"; host = "localhost" }
$copy = $base
a = $base.$name  // "base", read directly from the original block

// INVALID: $copy only has `host`.
b = $copy.$name

server = {
    ...$base             // Only adds `host`.
    $name = $base.$name  // Brings the variable into this block.
}
```

#### Variable Paths

A path used as a value MUST begin with a variable, so `config.$subkey` is invalid as a value.

After the leading variable, a path used as a value MAY use any key type at any position, including variable keys. A variable key refers to a variable declared in the block the path leads to, not in the scope that contains it. For example, `$cfg.$host` reads `$host` from the block that `$cfg` holds (such as an imported block), and `$c.a.$b` reads `$b` from the block `a` inside `$c`. If the block does not declare that variable, it is an error. A bare key in the same position reads from the block's output instead.

A path that is assigned to MAY also contain variable keys at any position. A variable key after the first segment assigns the variable of that name in the block before it, and declares it there if that block does not declare it yet. As with any [dotted key](#dotted-keys), the blocks before it are created if they do not exist, and a block created for a bare or quoted key is part of the output even if it only has variables.

Reading a key or index that does not exist, such as `$cfg.missing` or `$arr[10]`, is an error. A path that is assigned to follows the same rules as [dotted keys](#dotted-keys) and [array indexes](#array-indexes).

```bconf
$config = { $subkey = 123; host = "localhost" }

// VALID: A bare key reads the block's output, and a variable key reads a variable declared in the block.
host = $config.host
key = $config.$subkey

// INVALID: Path begins with a bare key, not a variable.
host = config.$subkey

// INVALID: Reading a key that does not exist.
port = $config.port

// VALID: Variable keys and regular keys can both be written through the path.
$config.$subkey = 456
$config.port = 8080

// Creates `server`, which is an empty block in the output: server = {}
server.$name = "api"
```

### Modifiers

A **modifier** is an expression that calls a named function with arguments and produces a value. Modifiers MUST resolve to a [string](#strings), [number](#numbers), [boolean](#booleans), [null](#null), [block](#blocks), or [array](#arrays). A block that a modifier returns is used as it is and not as a copy, so variables declared in it are kept. If a modifier is unrecognized or fails to resolve, the call is invalid. Implementations SHOULD allow applications to register custom modifiers.

The syntax is a modifier name (an [identifier](#identifiers) other than `true`, `false`, or `null`) followed immediately by parentheses enclosing zero or more comma-separated arguments. Parentheses without a name directly before them are a [resolver](#resolvers). Trailing commas are allowed. An argument can be any [value](#values) or a [spread expression](#spreads). Every argument is resolved before the modifier is evaluated, so if any argument fails, the call fails.

If a spread is used as an argument, it MUST resolve to an array before the modifier is called. The elements of that array are then passed as individual arguments at the position of the spread, as if they had been written inline.

The modifiers in this example are custom, not built in.

```bconf
// A modifier with multiple arguments. A trailing comma is allowed.
timestamp = date("2025-10-09", "UTC",)

// A modifier with no arguments.
connections = getNumActiveConnections()

// Using a spread to expand an array into arguments.
$hosts = ["localhost", "test.com"]

// Equivalent to: getHost("localhost", "test.com", "example.com")
host = getHost(...$hosts, "example.com")

// $hosts is evaluated first, so the argument is the array and not the variable identifier.
default_hosts = getHost($hosts)
```

### Directives

A **directive** is an [identifier](#identifiers) prefixed with `@`, followed by any number of whitespace-separated arguments. An argument is either a [word](#words), or a string, [block](#blocks), [array](#arrays), or [dynamic value](#values). An unrecognized directive is invalid.

Directive arguments are not evaluated before the call. How they are represented to the directive is up to the implementation. Implementations SHOULD let a directive evaluate its arguments on demand, in the scope where the directive was called. A variable, modifier, or resolver written as an argument is not resolved at the point of the call.

A directive MAY produce a result, which MUST be a primitive, a [block](#blocks), or an [array](#arrays). A directive that produces no result is distinct from one that produces `null`: the former has no output at all, while the latter produces an explicit [null](#null) value. A directive does not know whether it is used as a statement or as a value, so it produces the same result in both. The result is not added to the document or the current scope by itself. A result is used by assigning it to a key or variable, or by inserting its contents with a [spread](#spreads).

A result MUST NOT itself be a dynamic value, such as a variable or modifier, but it MAY contain them. For example, it can be a string with an embedded value, or a block whose values use variables. These are resolved in the scope where the directive was called. To produce the value of a dynamic value, the directive MUST resolve it first.

When a directive is used as a **value**, its result is the value of the expression. A produced block is used as it is and not as a copy, so variables declared in it are kept. If the directive produces no result, the value is `null`.

```bconf
// Assuming @exec returns the stdout of the command.
$working_dir = @exec pwd

// Assuming @emit produces no result, this is the same as: result = null
result = @emit "ok"
array = [@emit "first"]  // A directive is a regular value, so this item is null.

// An inner directive takes the arguments that follow it, so `pwd` belongs to `@exec`.
// Parentheses make a resolver, limiting an inner directive's arguments to those inside: `@directive 123 (@exec) pwd`.
@directive 123 @exec pwd
```

When a directive is used as a **statement**, it is evaluated only for its effect, such as recording which variables a file [exports](./builtins.md#export). Producing a result of any kind as a statement is an error, including a block or an explicit `null`, because nothing would use it.

```bconf
// VALID: Assuming @deny produces no result.
@deny ssh

// Assuming a custom @retry directive returns a block such as { limit = 3 }.
// INVALID: Nothing uses the block.
@retry 3

// VALID: The block is used as a value.
retry = @retry 3

// VALID: The contents of the block are added to this one.
http = { ...@retry 3 }
```

#### Words

A **word** is a directive argument that is written without quotes, including a number, boolean, or null. It is a sequence of one or more printable characters, excluding:

- any character with the Unicode `White_Space` or `Default_Ignorable_Code_Point` property;
- the sequence `=>`;
- the following reserved characters:

```
"  $  '  (  )  ,  ;  [  \  ]  `  {  |  }
```

A word continues until the first of these, and can only be followed directly by whitespace, a newline, the end of the document, `,`, `;`, `)`, `]`, `}`, `|`, or `=>`. Anything else directly after a word is an error. The one exception is an [identifier](#identifiers) followed by `(`, which is a [modifier](#modifiers).

A word MUST NOT start with `=`, `?=`, or `...`. An argument that starts with `@` is a nested directive, and `//` at the start of an argument begins a [comment](#comments).

If all of a word is a valid [number](#numbers), [boolean](#booleans), or [null](#null), it also has that value. Any other word has no value, including a malformed number such as `007`. It is not a [string](#strings) either, so using it where a value is required is an error. Implementations MUST let a directive read both the text of a word, exactly as it was written, and its value. A number that is out of [range](#range-and-precision) is only an error if the directive reads its value.

The directives in this example are custom and produce no result.

```bconf
@run docker run -p 8080:80 nginx:latest
@fetch https://example.com/a?b=1#top  // `//` is part of the word

// The text of the last word is "1.10", and its value is the float 1.1.
@run git tag 1.10

// Strings as arguments.
$dir = "dist"
@run npm install "@types/node" "--prefix=${$dir}"

// INVALID: A word cannot contain `$`.
@run npm install --prefix=$dir

// INVALID: @import needs a string, and a word is not one.
$base = @import ./base.bconf
```

#### Discardable Results

Some directives are evaluated for their effect and also produce a result that is often not needed. Such a directive MAY be defined as **discardable**. When a discardable directive is used as a statement, the result it produces is dropped without being resolved, instead of being an error. Used as a value, it behaves like any other directive.

Whether a directive is discardable is part of its definition, so it is the same for every call. An implementation that supports custom directives SHOULD allow them to be defined as discardable. A directive is not discardable unless it is defined as such, and none of the [built-in directives](./builtins.md#directives) are.

### Resolvers

A **resolver** is an expression containing one or more alternative **branches**. Branches are evaluated strictly left to right. The resolver produces the value of the first branch whose condition is met, and later branches are not evaluated. It fails if no branch produces a value. Resolvers are enclosed in parentheses (`()`), with branches separated by a pipe (`|`). A pipe before the first branch is also allowed. Branches can be on the same line or on separate lines.

```bconf
// A resolver with a single branch, which always resolves to "value".
result = ("value")

// A resolver with multiple branches. A leading pipe is allowed.
result = (
    | "branch_a"
    | "branch_b"
    | "branch_c"
)

// Multi-line formatting is still possible without a leading pipe.
result = ("branch_a"
    | "branch_b"
    | "branch_c"
)
```

#### Conditional Branches

A branch can be made conditional by prefixing it with a **condition** followed by `=>`. The condition MUST be an expression that produces a boolean: a [boolean literal](#booleans), a [variable](#variables) or [variable path](#variable-paths) holding a boolean, or a [modifier](#modifiers), [directive](#directives), or another [resolver](#resolvers) that produces a boolean. Conditions that resolve to any other type (string, number, null, etc.) are invalid. Conditions are never truthy or falsy.

A branch with no condition is evaluated as if its condition had been met, so it can be used as a fallback.

```bconf
$env = "prod"
$is_prod = eq($env, "prod")

// A conditional branch with a boolean variable as the condition, then a fallback.
port = ($is_prod => 443 | 8080)

// An unconditional branch, which always resolves to 80.
port = (80)

// eq($env, "staging") => 3000 is unreachable, because the branch before it has no condition.
port = ($is_prod => 443 | 8080 | eq($env, "staging") => 3000)

// INVALID: $env contains a string, not a boolean.
port = ($env => 3000 | 8080)

// Without a fallback, evaluation fails if $env is neither "prod" nor "staging".
port = (eq($env, "prod") => 443 | eq($env, "staging") => 3000)
```

#### Nested Resolvers

A branch value can itself be a resolver, allowing conditions to be chained to any depth. If a nested resolver fails, its parent fails too, and does not continue to its remaining branches.

```bconf
// If $env is "prod" but $region is not "us-east", evaluation fails.
// The "localhost" fallback in the outer resolver is never reached.
result = (
    | eq($env, "prod") => (eq($region, "us-east") => "us-east.example.com")
    | "localhost"
)
```

Once a resolver used as a branch value produces a value, that value is also the result of the enclosing resolver. A resolver used as a condition only decides whether its branch is taken.

This specification does not limit how deeply resolvers can be nested. An implementation MAY have a configurable limit, which SHOULD have a default.

---

## Spreads

A **spread expression** inserts the contents of a value into the array, block, or modifier argument list that contains it. The syntax is three dots (`...`) followed immediately by a **spread source**. A spread source MUST be one of the following:

- A [variable](#variables) or [variable path](#variable-paths), [modifier](#modifiers), [directive](#directives), or [resolver](#resolvers) that produces an array or block.
- An inline [array](#arrays) literal (`[...]`).
- An inline [block](#blocks) literal (`{ ... }`).

The type of the spread source MUST match the context it is spread into: a block for a block, and an array for an array or [modifier](#modifiers) argument list. There is no implicit coercion. Spreads are not valid as an argument to a [directive](#directives).

```bconf
$ports  = [8080, 8443]
$config = { host = "localhost"; timeout = 30 }
$label  = "main"

// VALID: Variable, modifier, and inline literal sources into arrays.
all_ports = [...$ports, 9000]         // [8080, 8443, 9000]
dynamic = [...getPorts(), 9000]
more_ports = [...[8080, 8443], 9000]  // [8080, 8443, 9000]

// VALID: Block spread into a block, including an inline block literal.
server = {
    ...$config
    ...{ port = 8080 }
}

// VALID: A spread inside an array argument is not a direct directive argument.
@allow [...$ports, "extra.com"]

// INVALID: Array spread into a block.
server = { ...$ports }

// INVALID: Block spread into an array.
all = [...$config, "extra"]

// INVALID: A string is not a valid spread source.
invalid = [...$label]

// INVALID: Spread directly as a directive argument.
@allow ...$ports
```

Only values are spread into blocks, never the variables declared in the source block (see [Variables](#variables)).

### Ordering

Spread expressions are evaluated in the order they appear. Multiple spread expressions are allowed in the same array or block. Inside a block, the [last-assign-wins](#key-value-pairs) rule applies across all spreads and explicit assignments together, so position relative to other statements determines which value wins.

For arrays, spread elements are inserted at the position of the expression, preserving their internal order.

```bconf
$base = { host = "localhost"; port = 8080 }
$override = { port = 9000 }

server = { ...$base; ...$override }  // port is 9000, from $override
server = { ...$base; port = 443 }    // port is 443
server = { port = 443; ...$base }    // port is 8080, from $base

$extras = [4, 5, 6]
result = [1, 2, 3, ...$extras, 7]  // [1, 2, 3, 4, 5, 6, 7]
```

