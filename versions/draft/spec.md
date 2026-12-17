# bconf

## Introduction

bconf is a configuration language. A bconf document resolves unambiguously to a hash map.

This specification is split into the following files:

- **spec.md** (this file) defines the core language: its syntax, its values, and how a document is evaluated.
- **[builtins.md](./builtins.md)** defines the directives and modifiers that every implementation provides.
- **[types.md](./types.md)** defines `@type` and `@schema`, the built-in directives that describe and check the structure of a document.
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
- **Evaluate**: to determine the value of an expression, or to carry out a statement. This is the only term used for this, and says nothing about when or how an implementation does it.
- **Resolve to**: an expression resolves to the value that evaluating it gives.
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

The root of every document is implicitly a [block](#blocks).

---

## Comments

A comment begins with `//` and extends to the end of the line. A comment MAY contain any printable Unicode character and tabs. Other control characters MUST NOT appear in a comment. Comments are ignored during evaluation and have no effect on the output.

```bconf
// This is a full-line comment.
key = "value"  // This is an inline comment.
another = "// This is not a comment because it is inside a string."
```

C-style block comments (`/* ... */`) are not supported.

### Trivia

Trivia MAY appear inside blocks, index brackets, arrays, modifier argument lists, resolvers, and embedded values (`${...}`).

```bconf
// The same as: foo[0] = "first"
foo[ // This is a comment.
    0
] = "first"
```

Directive arguments are the exception: only whitespace can separate them, so a newline or comment ends the arguments of a directive. An individual argument, such as a block or array, can still span several lines.

---

## Identifiers

An identifier is a sequence of one or more printable Unicode characters, excluding U+FEFF (the byte order mark), any character with the Unicode `White_Space` property, and the following reserved characters:

```
"  $  '  (  )  ,  .  /  ;  <  =  >  ?  @  [  ]  `  {  |  }
```

Identifiers are always interpreted as strings. An identifier made entirely of digits (e.g. `1234`) is the string `"1234"`, not the integer `1234`.

```bconf
key = "value"
bare-key = "value"       // The key is the string "bare-key"
1234 = "value"           // The key is the string "1234", not an integer
サーバー設定 = "value"    // Unicode characters are valid in identifiers
```

---

## Key-Value Pairs

A key-value pair consists of a [key](#keys) on the left, an [operator](#assignment-operators) in the middle, and a [value](#values) on the right. Everything in the output comes from a key-value pair, whether it is written directly or merged in by a [spread](#spreads). Pairs whose key path includes a variable key set [variables](#variables) and never appear in the output.

```bconf
key = "value"
```

There are two shorthands. The assignment operator MAY be omitted when the value is a [block](#blocks): the block follows the key directly. A standalone key with no operator at all is shorthand for assigning `true` to that key.

```bconf
// Shorthand for: enabled = true
enabled

// Shorthand for: config = { host = "localhost"; port = 8080 }
config {
    host = "localhost"
    port = 8080
}
```

In every form, the key, the operator (if any), and the start of the value MUST be on the same line, separated only by optional whitespace. The value itself MAY span several lines. Newlines MAY also appear inside a key's index brackets and embedded values.

Assigning a key that already has a value is valid. The new value replaces the old one. This is referred to as the **last-assign-wins** rule.

```bconf
foo = "bar"       // foo is "bar"
foo = "replaced"  // foo is now "replaced"
```

See [Evaluation Order](#evaluation-order) for what can be read while a key is being assigned.

### Keys

A key is one of the following:

- A **bare key**: any [identifier](#identifiers).
- A **quoted key**: a [single-line string](#strings). A quoted key MUST NOT resolve to an empty string. Multi-line strings are not valid as keys.
- A **variable key**: a [variable identifier](#variables), prefixed with `$` or `$$`.

```bconf
key = "value"                  // Bare key
"another key" = "value"        // Quoted key with a space
"${$prefix}_name" = "value"    // Quoted key with an embedded value

// INVALID: Empty string as a key.
"" = "value"

// INVALID: Quoted key resolves to an empty string.
$empty = ""
"${$empty}" = "value"
```

Bare and quoted keys are equivalent in the output. `example` and `"example"` refer to the same key and follow the last-assign-wins rule. Variable keys are never equivalent to quoted keys because they do not appear in the output.

```bconf
// Equivalent keys: the second overwrites the first.
example = "first"
"example" = "second"

// No conflict. $env is a variable and is not in the output.
// The quoted key "$env" is a regular key and is included in the output.
$env = "prod"
"$env" = "staging"
```

The identifiers `true`, `false`, and `null` are valid bare keys. When used as a key they are always treated as an identifier, never as a value.

```bconf
true = "value"   // VALID: `true` used as a key
false = false    // VALID: `false` as a key and as its value
null = null      // VALID: `null` as a key and as its value
```

#### Dotted Keys

Bare and quoted keys can be chained with dots (`.`) to create **dotted keys**. Each segment separated by a dot creates a nested block at that level if one does not already exist. If the existing value at that level is not a block, it is replaced with a new block. The value is assigned at the depth of the final key.

```bconf
// Equivalent to: a = { b = { c = "value" } }
a.b.c = "value"

// Quoted and bare keys can be mixed in a chain.
a."b".c = "value"
```

Variable keys MAY appear at any position in a key path, for both reads and writes. For example, `$x.a = 1` is valid, and so is `$x.$y = 1` if the block held by `$x` already declares `$y`. Variables never appear in the output (see [Variables](#variables)).

#### Array Indexes

An **array index** can follow any key segment to assign a value at a specific position in an array. The syntax is the key followed by an integer wrapped in square brackets (`[0]`). Indexes can be chained for multi-dimensional access.

Indexes are zero-based. Positive indexes count from the start of the array; negative indexes count from the end. The `+` prefix is allowed on positive indexes. If the key does not already hold an array, one is created. If the index is beyond the current length of the array, the array is extended and padded with `null` as needed. This applies to both positive and negative out-of-bounds indexes.

Negative indexes can also be read, so `$arr[-1]` is the last item of `$arr`. Unlike assigning, reading never extends the array. Reading a position that has no item, such as `$arr[-2]` when `$arr` has one item, is an error.

```bconf
// Creates an array and assigns at index 0: ["first"]
foo[0] = "first"

// Appends to the existing array: ["first", "second"]
foo[1] = "second"
foo[+1] = "second"  // The + prefix is allowed.

// Index 4 is out of bounds, so the array is padded:
// ["first", "second", null, null, "third"]
foo[4] = "third"

// Negative index: counts from the end, so -2 replaces position 3 here.
// ["first", "second", null, "fourth", "third"]
foo[-2] = "fourth"

// Negative index out of bounds: array is padded at the front.
// ["fifth", null, "first", "second", null, "fourth", "third"]
foo[-7] = "fifth"

// Multi-dimensional access: [null, [null, "nested"]]
multi[1][1] = "nested"
```

### Assignment Operators

There are three assignment operators.

The **assignment** operator (`=`) assigns the value to the key, replacing any existing value.

```bconf
key = "value"
```

The **push** operator (`<<`) appends a value to the end of an array held at the key. If the key does not already hold an array, a new one is created first, replacing any existing value if needed.

```bconf
key << "first"   // key is ["first"]
key << "second"  // key is ["first", "second"]
```

The **conditional assignment** operator (`?=`) assigns the value to the key only if the key has not already been assigned a value. If the key already has a value, including `null`, the statement is a no-op and the value on the right is not evaluated.

```bconf
// key has no prior value, so this assigns "default".
key ?= "default"

// assigned already has a value, so this is ignored.
assigned = "original"
assigned ?= "ignored"  // assigned remains "original"

// null is a value, so this is ignored too.
empty = null
empty ?= "ignored"  // empty remains null

// VALID: port already has a value, so env() is never called, even if PORT is not set.
port = 8080
port ?= int(env("PORT"))
```

### Evaluation Order

Regular keys and [variables](#variables) differ in what can be read while a new value is being assigned.

**Regular keys are places in the document.** When a block or array literal is written directly as the value of a regular key, the key is set to an empty block or array first, and is then filled in as each statement or item is evaluated. [ref()](./builtins.md#ref) and [defined()](./builtins.md#defined) see the document exactly as it is at that moment, including the part filled in so far. The key's previous value is already gone.

```bconf
config { a = 1; b = 2 }

config {
    b = 3
    c = ref("config.b")     // 3
    copy = ref("config")    // { b = 3; c = 3 }, the block so far

    // INVALID: The block that held a was replaced.
    d = ref("config.a")
}
```

Only the key being assigned is emptied. Blocks around it are unchanged.

```bconf
app { name = "demo"; server { port = 80 } }

app.server {
    title = ref("app.name")        // "demo"

    // INVALID: app.server was replaced, so it has no port.
    port = ref("app.server.port")
}
```

Assigning to an array index works the same way. Only the item at that index is emptied and filled in.

```bconf
servers[0] = {
    host = "localhost"
    url = "http://${ref("servers[0].host")}"  // "http://localhost"
}
```

An item written in an array literal or pushed with `<<` is different: it is fully evaluated before it is added to the array. It can therefore read the items before it, but not itself.

```bconf
list = [1, 2, ref("list[0]")]  // [1, 2, 1]

jobs = [
    { id = 1 },
    { id = 2; needs = ref("jobs[-1].id") },  // needs is 1, from the item before it
]

ports = [80]

// The old array is already gone, so this is [443]. `ports << 443` appends instead.
ports = [...ref("ports"), 443]
```

Every other kind of value, such as a modifier, directive, or resolver, is fully evaluated before it is assigned. It can read the key's previous value, but not itself. The same is true of any blocks or arrays inside it.

```bconf
config { host = "localhost" }
config = ref("config.host")  // config is now "localhost"
```

**Variables are values.** A variable only changes once its new value has been fully evaluated, even when that value is a block or array. Until then, reading the variable gives the value it had before the statement. If the statement [shadows](#scopes) a variable from an outer block, that is the outer variable's value. If there is no earlier value, reading the variable is an error, and [defined()](./builtins.md#defined) returns `false`.

The same rules apply when a variable is read with [ref()](./builtins.md#ref), and when assigning to any key path that includes a variable key, such as `$x.a`.

```bconf
$name = "DEMO"
$name = lower($name)          // "demo"

$ports = [80]
$ports = [...$ports, 443]     // [80, 443]

$x = { host = "localhost" }
$x = { ...$x; port = 80 }     // { host = "localhost"; port = 80 }

inner {
    $x = { host = "example.com"; previous = $x.host }
    previous = $x.previous    // "localhost", read from the outer $x
}

// INVALID: $y and $list have no value until the whole block or array has been evaluated.
$y = { a = 1; b = $y.a }
$list = [1, $list[0]]

// VALID: A variable inside the block can be used instead.
$z = { $a = 1; a = $a; b = $a }
```

---

## Values

A value is one of the following: a **primitive**, a [block](#blocks), an [array](#arrays), or a **dynamic value**. Primitives are [strings](#strings), [numbers](#numbers), [booleans](#booleans), and [null](#null). Dynamic values are [variables](#variables), [modifiers](#modifiers), [directives](#directives), and [resolvers](#resolvers).

### Blocks

A **block** is a collection of statements enclosed in curly braces (`{}`). Valid statements inside a block are [key-value pairs](#key-value-pairs), [variable declarations](#variables), [directives](#directives), [spread expressions](#spreads), and [comments](#comments). Only key-value pairs appear in the output, including those merged in by a spread. Variable declarations are excluded.

Statements are separated by newlines or semicolons. Semicolons can also be used to place multiple statements on the same line. The closing `}` of a block also ends the block's final statement, so `{ host = "localhost" }` is valid. The `}` is not part of the statement. At the top level, the end of the file does the same job.

```bconf
config {
    host = "localhost"
    port = 8080          // newline-delimited
    tls = true; debug = false  // semicolon-delimited on one line
}
```

A semicolon MAY appear on its own with no preceding content, forming an **empty statement**. Empty statements are valid anywhere a statement is allowed and produce no output. Any number of consecutive semicolons is valid and has no effect.

```bconf
config {
    host = "localhost";;;  // Trailing semicolons after a statement are valid.
    ;;;;                   // Standalone semicolons with no content are also valid.
    port = 8080
}
```

#### Scopes

Every block creates a new **scope**. Variables declared inside a block are accessible only within that block and any blocks nested inside it. They are not visible to the parent block by name, but a variable path can still read or write them (see [Variables](#variables)). Key-value assignments and anything merged in by a spread are also local to the block's scope.

A block inherits the scope of its parent, so variables declared in an outer block are accessible in inner blocks.

```bconf
$env = "prod"

server {
    $timeout = 30

    // VALID: $env is accessible from the parent scope.
    active = (eq($env, "prod") => true | false)

    // VALID: $timeout is declared in this block.
    timeout = $timeout
}

// INVALID: $timeout is not in scope here.
default_timeout = $timeout
```

An assignment to a variable from an inner block declares a new variable in that block when the same name is visible from an outer block (shadowing). The outer variable is unchanged. The new variable starts with no value, and nothing is copied from the outer one. Until it is declared, including in the value being assigned to it, the name still refers to the outer variable. This applies to every assignment operator and to nested paths such as `$x.a = 1`. It applies to constants too: the first assignment in the inner block declares a new constant, and any later change to it is an error.

```bconf
$ports = [80]

inner {
    before = $ports  // [80], $ports is not declared in this block yet
    $ports << 443    // declares a new $ports in this block
    after = $ports   // [443]
}

outer = $ports       // [80]
```

### Arrays

An **array** is an ordered list of values enclosed in square brackets (`[]`). Items MUST be separated by commas. A trailing comma is allowed. An array can contain any mix of value types, including nested arrays and blocks.

Arrays do not create a new scope.

```bconf
// An array of strings.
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

```bconf
greeting = "Hello, world!"
escaped = "A quote: \" and a backslash: \\"
```

A **multi-line string** is enclosed in three double quotes (`"""`). It follows the same rules as a single-line string, but literal newlines and tab characters are also permitted. A double quote inside the string MUST still be escaped (`\"`), even a single one. Each newline, whether LF or CRLF, is normalized as a single LF in the string's value. Every newline is preserved, including one directly after the opening quotes or directly before the closing quotes.

```bconf
message = """
    This is a multi-line string.
    Indentation and newlines are preserved as written.

    Escape sequences such as \n and \" are also valid here.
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

A value can be embedded directly inside a string using the syntax `${...}`. The sequence begins with `${` and ends with `}`. Dynamic values can be used inside the embedded expression, but the value MUST resolve to a [string](#strings), [number](#numbers), [boolean](#booleans), or [null](#null). The result is converted to text using the same rules as [string()](./builtins.md#string). Blocks and arrays are not valid inside an embedded sequence. An embedded sequence MAY contain trivia, even inside a single-line string. Trivia inside an embedded value has no effect on the string itself. Only the content of the value is evaluated and inserted.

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

// Spanning multiple lines: the resolved value is just "Name is 'world'", and trivia in the embedded value is irrelevant.
with_trivia = "Name is '${
    // Comments can appear in embedded values, as can additional newlines and whitespace.
    $name

}'"
```

### Numbers

Numbers are either **integers** or **floats**. A leading `-` indicates a negative number. A leading `+` is also accepted for positive numbers. If neither prefix is present, the number is positive. Leading zeros are not allowed in the integer part (e.g. `07` is invalid). They are allowed in the fractional part of a float (e.g. `0.05`) and in its exponent (e.g. `1e-07`).

```bconf
int1 = 42
int2 = 0
int3 = -17
int4 = +17

float1 = 3.14
float2 = -1.0
float3 = +1.0
float4 = 0.05
```

Underscores (`_`) MAY be used as digit separators for readability. An underscore is only allowed directly between two digits, so it MUST NOT appear at the start or end of a number, next to a sign, decimal point, or exponent marker, or beside another underscore.

```bconf
readable_int   = 1_000_000
readable_float = 5_349.123_456

// INVALID: Consecutive underscores.
invalid1 = 1__000

// INVALID: Leading underscore (this is an identifier, not a number).
invalid2 = _1000

// INVALID: Trailing underscore.
invalid3 = 1000_
```

Floats support scientific notation using `e` or `E` followed by an exponent, which is an optional sign and one or more digits. A number with an exponent is always a float, even if its value is whole, so `8e3` is the float `8000.0` and not the integer `8000`. When both a fractional part and an exponent are present, the exponent MUST come after the fraction.

```bconf
sci1 = 1.2e10
sci2 = 1.2E10
sci3 = -2e-2
sci4 = 2e+2
sci5 = -5.43e2
sci6 = 1e-07  // Leading zeros are allowed in the exponent.

// INVALID: Exponent with no digits.
invalid1 = 4e

// INVALID: Fraction after the exponent.
invalid2 = 4e1.2
```

The integer and fractional parts of a float MUST each have at least one digit on their respective sides of the decimal point. Leading and trailing decimal points are not allowed.

```bconf
// INVALID: Leading decimal point.
invalid3 = .4

// INVALID: Trailing decimal point.
invalid4 = 4.

// INVALID: Trailing decimal point before an exponent.
invalid5 = 4.e10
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

A **variable** is an [identifier](#identifiers) prefixed with `$` or `$$`. The prefix is part of the name, so `$x` and `$$x` are different variables. Variables are declared using the same syntax as [key-value pairs](#key-value-pairs) but are **not** included in the output. Using a variable as a value always produces a [copy](#terminology) of its value.

Copying an existing block only copies its values. Variables declared in the block, or in blocks nested inside it, are left out. This applies however the block is read, including through a variable, a [spread](#spreads), or [ref()](./builtins.md#ref). Such a variable is only available elsewhere if it is assigned there explicitly.

```bconf
$base = { $name = "base"; host = "localhost" }
$copy = $base

a = $base.$name  // "base", read directly from the original block

// INVALID: $copy only has `host`.
b = $copy.$name

server {
    ...$base
    $name = $base.$name  // Brings the variable into this block.
}
```

A variable MUST be declared before it is used.

There are two kinds of variables:

A **mutable variable** is prefixed with a single `$`. Its value MAY be reassigned any number of times after the initial declaration.

A **constant** is prefixed with `$$`. Its first assignment declares it, whichever operator or path is used, so `$$LIST << 1` and `$$CONFIG.port = 8080` are both valid declarations. Once declared, its value MUST NOT be changed. This restriction applies to the variable itself as well as any nested values accessed via dotted keys or array indexes. A `?=` that is a no-op changes nothing, so it is not an error.

```bconf
// Declaring and using a constant.
$$CONFIG = { port = 8080 }
server.port = $$CONFIG.port  // 8080

// INVALID: Cannot reassign a constant.
$$CONFIG = { port = 443 }

// INVALID: Cannot modify a constant's nested values.
$$CONFIG.port = 443

// Declaring and reassigning a mutable variable.
$domain = "localhost"
$domain = "example.com"  // VALID: mutable variables can be reassigned.

// INVALID: $host is used before it is declared.
server.host = $host
$host = "localhost"

// VALID: $name already has a value, so it can be used in its own reassignment.
$name = "SOME NAME"
$name = lower($name)  // $name is now "some name"

// INVALID: $other is only now being declared, so it has no value to read yet.
$other = $other

// The push and conditional assignment operators also apply to variable declarations.
$ports << 8080    // $ports is [8080]
$ports << 443     // $ports is [8080, 443]

$env ?= "dev"     // $env is "dev" if not already set

// Variables can be assigned to other variables.
$mutable_config = $$CONFIG
$mutable_config.port = 443 // VALID: $$CONFIG was deeply copied to a mutable variable
```

Variables are declared in the scope of their block and follow the same scoping rules as other block declarations. See [Scopes](#scopes).

When using a variable as a value, the path MUST always begin with a variable identifier. A path that starts with a bare key is always invalid as a value, even if it later references a variable.

After the leading variable, a variable path MAY use any key type at any position, including variable keys. A variable key refers to a variable declared in the block the path leads to, not in the scope that contains it. For example, `$cfg.$host` reads `$host` from the block that `$cfg` holds (such as an imported block), and `$c.a.$b` reads `$b` from the block `a` inside `$c`. If the block does not declare that variable, it is an error. A bare key in the same position reads from the block's output instead.

Variable keys can also be written. The same assignment operators apply at any position: `$cfg.$host = "example.com"`, `$cfg.$ports << 443`, and `$cfg.$timeout ?= 30` are all valid. Writing to a variable that the block does not declare is an error, so `$cfg.$new = 1` fails when `$cfg` does not declare `$new`. Constants still cannot be reassigned or have their nested values changed.

Reading a key or index that does not exist, such as `$cfg.missing` or `$arr[10]`, is an error. When a path is assigned to instead, missing bare keys, quoted keys, and indexes are created following the same rules as [dotted keys](#dotted-keys) and [array indexes](#array-indexes).

```bconf
$config = { $subkey = 123; host = "localhost" }

// VALID: Path begins with a variable, and a bare key reads the block's output.
host = $config.host

// VALID: A variable key reads a variable declared in the block.
key = $config.$subkey

// INVALID: Path begins with a bare key, not a variable.
host = config.$subkey

// VALID: A variable key can be written through the path.
$config.$subkey = 456

// INVALID: Reading a key that does not exist.
port = $config.port

// VALID: Assigning to a key that does not exist creates it.
$config.port = 8080
```

### Modifiers

A **modifier** is an expression that calls a named function with arguments and produces a value. Modifiers MUST resolve to a [string](#strings), [number](#numbers), [boolean](#booleans), [null](#null), [block](#blocks), or [array](#arrays). If a modifier is unrecognized or fails to resolve, the call is invalid. Implementations SHOULD allow applications to register custom modifiers.

The syntax is a modifier name (an [identifier](#identifiers) other than `true`, `false`, or `null`) followed immediately by parentheses enclosing zero or more comma-separated arguments. Trailing commas are allowed. An argument can be any [value](#values) or a [spread expression](#spreads). Every argument is resolved before the modifier is evaluated, so if any argument fails, the call fails.

If a spread is used as an argument, it MUST resolve to an array before the modifier is called. The elements of that array are then passed as individual arguments at the position of the spread, as if they had been written inline.

Except for [ref()](./builtins.md#ref), the modifiers in this example are custom, not built in.

```bconf
// A modifier with a single argument.
default_port = ref("server.port")

// A modifier with multiple arguments. A trailing comma is allowed.
timestamp = date("2025-10-09", "UTC",)

// A modifier with no arguments.
connections = getNumActiveConnections()

// Using a spread to expand an array into arguments.
$hosts = ["localhost", "test.com"]
// Equivalent to: getHost("localhost", "test.com", "example.com")
host = getHost(...$hosts, "example.com")

// $hosts is evaluated first, so the argument provided
// is the array and not the variable identifier
default_hosts = getHost($hosts)
```

A modifier is only recognized as such when an identifier appears immediately before the opening parenthesis. Parentheses without a preceding identifier are a [resolver](#resolvers), not a modifier.

### Directives

A **directive** is an [identifier](#identifiers) prefixed with `@`, followed by any number of whitespace-separated arguments. Unlike modifier arguments, directive arguments are not limited to values and can include bare [identifiers](#identifiers) as well. An argument that could be read as either is always a value, so `123` is a number and `true` is a boolean. Anything else that is a valid identifier is an identifier, including a malformed number such as `007`. An unrecognized directive is invalid.

```bconf
@allow "192.168.1.1" "192.168.1.2"
@deny ssh
```

Directive arguments are not evaluated before the call. How they are represented to the directive is up to the implementation. Implementations SHOULD let a directive evaluate its arguments on demand, in the scope where the directive was called. A variable, modifier, or resolver written as an argument is not resolved at the point of the call.

```bconf
$ports = [80, 443]

// The argument of @allow is the variable $ports, not its value.
@allow $ports
```

A directive MAY produce a result, which MUST be a primitive, a [block](#blocks), or an [array](#arrays). A directive that produces no result is distinct from one that produces `null`: the former has no output at all, while the latter produces an explicit [null](#null) value.

A directive does not know whether it is used as a statement or as a value, so it produces the same result in both. The result is not added to the document or the current scope by itself. A result is used by assigning it to a key or variable, or by inserting its contents with a [spread](#spreads).

A result MUST NOT itself be a dynamic value, such as a variable or modifier, but it MAY contain them. For example, it can be a string with an embedded value, or a block whose values use variables. These are resolved in the scope where the directive was called. To produce the value of a dynamic value, the directive MUST resolve it first.

When a directive is used as a **value**, its result is the value of the expression. A directive is a dynamic value, so a block or array it produces is fully evaluated before it is assigned, and while it is being evaluated the key still has its previous value (see [Evaluation Order](#evaluation-order)). A produced block is used as it is and not as a copy, so variables declared in it are kept. If the directive produces no result, the value is `null`.

```bconf
// Assuming @exec returns the stdout of the command.
$working_dir = @exec pwd

// Assuming @emit produces no result, this is the same as: result = null
result = @emit "ok"

array = [
    // Directives are also regular values. Here the value is `null`.
    @emit "first",
]

// Directives can be used as arguments inside other directives. An inner directive
// takes the arguments that follow it, so `pwd` belongs to `@exec`. Wrapping the inner
// directive in parentheses to make it a resolver limits its arguments to those inside
// the parentheses, e.g. `@directive 123 (@exec) pwd`.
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
http {
    ...@retry 3
}
```

#### Discardable Results

Some directives are evaluated for their effect and also produce a result that is often not needed. Such a directive MAY be defined as **discardable**. When a discardable directive is used as a statement, the result it produces is dropped without being resolved, instead of being an error. Used as a value, it behaves like any other directive.

Whether a directive is discardable is part of its definition, so it is the same for every call. An implementation that supports custom directives SHOULD allow them to be defined as discardable. A directive is not discardable unless it is defined as such, and none of the [built-in directives](./builtins.md#directives) are.

```bconf
// Assuming @exec is discardable and returns the stdout of the command.

// VALID: The command is executed and its output is dropped.
@exec "./setup.sh"

// VALID: The output is used.
version = @exec "git describe"

// INVALID: @import is not discardable, and nothing uses the block it returns.
@import "./base.bconf"
```

### Resolvers

A **resolver** is an expression containing one or more alternative **branches** that are evaluated in order. The resolver produces the value of the first branch whose condition is met, and fails if no branch produces a value. Resolvers are enclosed in parentheses (`()`), with branches separated by a pipe (`|`). A leading pipe is allowed. Unlike simple alternation, a branch can be conditional, and evaluation stops at the first branch that produces a value.

```bconf
// A resolver with a single branch, which always resolves to "value".
result = ("value")

// A resolver with multiple branches.
result = ("branch_a" | "branch_b" | "branch_c")

// A leading pipe is allowed for multi-line formatting.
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

A branch can be made conditional by prefixing it with a **condition** followed by `=>`. The condition MUST be an expression that produces a boolean: a [boolean literal](#booleans), a [variable](#variables) holding a boolean, or a [modifier](#modifiers), [directive](#directives), or another [resolver](#resolvers) that produces a boolean. Conditions that resolve to any other type (string, number, null, etc.) are invalid. Conditions are never truthy or falsy.

A branch with no condition is always evaluated as if the condition has been met.

```bconf
$env = "prod"
$is_prod = eq($env, "prod")

// A conditional branch with a boolean variable as the condition.
port = ($is_prod => 443 | 8080)

// An unconditional branch, which always resolves to 80.
port = (80)

// eq($env, "staging") => 3000 is unreachable because the unconditional branch above it always wins.
port = (
    | $is_prod => 443
    | 8080
    | eq($env, "staging") => 3000
)

// INVALID: $env contains a string, not a boolean.
port = ($env => 3000 | 8080)
```

Branches are evaluated strictly left to right. Evaluation stops as soon as a branch produces a value; remaining branches are never evaluated.

```bconf
// The last branch is an unconditional fallback.
port = (
    | eq($env, "prod")     => 443
    | eq($env, "staging")  => 3000
    | 8080
)

// Without a fallback, this resolver can fail to produce a value.
// If $env is neither "prod" nor "staging", evaluation fails.
port = (
    | eq($env, "prod")     => 443
    | eq($env, "staging")  => 3000
)
```

A resolver used as a condition MUST itself resolve to a boolean.

```bconf
// VALID: The inner resolver produces a boolean.
port = (
    | (eq($env, "prod") => true | false) => 443
    | 8080
)

// INVALID: The inner resolver produces a number, not a boolean.
port = (
    | (eq($env, "prod") => 443 | 8080) => 9000
    | 3000
)
```

#### Nested Resolvers

A branch value can itself be a resolver, allowing conditions to be chained to any depth. Each resolver is self-contained: it has no awareness of its parent. If a nested resolver has no fallback and no condition is met, evaluation fails immediately. The parent resolver does not continue to its remaining branches.

```bconf
// If $env is "prod" but $region is not "us-east", evaluation fails.
// The "localhost" fallback in the outer resolver is never reached.
result = (
    | eq($env, "prod") => (eq($region, "us-east") => "us-east.example.com")
    | "localhost"
)
```

Once a resolver used as a branch value produces a value, that value is also the result of the enclosing resolver, and no remaining branches are evaluated at any level. A resolver used as a condition only decides whether its branch is taken.

```bconf
// If $env is "prod" and $region is "us-east", the result is "us-east.example.com".
// The "staging" branch and "localhost" fallback are never evaluated.
result = (
    | eq($env, "prod") => (
        | eq($region, "us-east") => "us-east.example.com"
        | "prod.example.com"
    )
    | eq($env, "staging") => "staging.example.com"
    | "localhost"
)
```

This specification does not limit how deeply resolvers can be nested. An implementation MAY have a configurable limit, which SHOULD have a default.

---

## Spreads

A **spread expression** inserts the contents of a value into the array, block, or modifier argument list that contains it. The syntax is three dots (`...`) followed immediately by a **spread source**. A spread source MUST be one of the following:

- A [variable](#variables), [modifier](#modifiers), [directive](#directives), or [resolver](#resolvers) that produces an array or block.
- An inline [array](#arrays) literal (`[...]`).
- An inline [block](#blocks) literal (`{ ... }`).

```bconf
$ports = [8080, 8443]

// Spreading a variable into an array.
all_ports = [...$ports, 9000]           // [8080, 8443, 9000]

// Spreading the result of a modifier into an array.
dynamic = [...getPorts(), 9000]

// Spreading an inline array literal.
more_ports = [...[8080, 8443], 9000]    // [8080, 8443, 9000]

// Spreading an inline block literal into a block.
server {
    ...{ host = "localhost"; timeout = 30 }
    port = 8080
}
```

The type of the spread source MUST match the context it is spread into: a block for a block, and an array for an array or [modifier](#modifiers) argument list. Spreading an array into a block, or a block into an array or argument list, is invalid. Spreading any other type (a string, a number, etc.) is always invalid regardless of context. There is no implicit coercion.

```bconf
$ports  = [8080, 8443]
$config = { host = "localhost" }

// VALID: Array spread into an array.
all_ports = [...$ports, 9000]

// VALID: Block spread into a block.
server {
    ...$config
    port = 8080
}

// INVALID: Array spread into a block.
server {
    ...$ports
}

// INVALID: Block spread into an array.
all = [...$config, "extra"]

// INVALID: A string is not a valid spread source.
$label = "main"
invalid = [...$label]
```

Spreads are not valid as an argument to a [directive](#directives).

```bconf
$hosts = ["localhost", "example.com"]

// INVALID: Spread directly as a directive argument.
@allow ...$hosts

// VALID: Spread inside an array, which is the argument.
@allow [...$hosts, "extra.com"]
```

In the selection block of an [@import](./builtins.md#import), `...$name` is a [rest binding](./builtins.md#rest-binding), not a spread. It captures the items that were not selected instead of inserting anything.

Only values are spread into blocks. Variables declared in the source block are never carried over, even when the source is an inline block or a directive.

```bconf
$config = {
    // These variables are not carried over when this block is spread.
    $$PORT = 8080
    $$HOST = "localhost"

    host = $$HOST
    port = 8080
}

// The resolved value has only the keys for `env`, `host`, and `port`.
server {
    env = "dev"
    ...$config

    // INVALID: `$$HOST` is not defined in this block.
    host = $$HOST
}
```

### Ordering

Spread expressions are evaluated in the order they appear. Inside a block, the [last-assign-wins](#key-value-pairs) rule applies across all spreads and explicit assignments together, so position relative to other statements determines which value wins.

```bconf
$base = { host = "localhost"; port = 8080 }

// The explicit `port` after the spread overwrites the one from $base.
server {
    ...$base
    port = 9000  // port is 9000
}

// The explicit `port` before the spread is overwritten by $base.
server {
    port = 7000  // overridden
    ...$base     // port becomes 8080
}
```

For arrays, spread elements are inserted at the position of the expression, preserving their internal order.

```bconf
$extras = [4, 5, 6]
result = [1, 2, 3, ...$extras, 7]  // [1, 2, 3, 4, 5, 6, 7]
```

### Multiple Spreads

Multiple spread expressions are allowed in the same array or block. Each is evaluated in order, with the last-assign-wins rule continuing to apply across all of them.

```bconf
$a = { host = "localhost" }
$b = { port = 8080 }
$c = { timeout = 30; port = 9000 }

// $b sets port to 8080, then $c overrides it to 9000.
// Result: { host = "localhost", port = 9000, timeout = 30 }
server {
    ...$a
    ...$b
    ...$c
}
```

```bconf
$first  = [1, 2, 3]
$second = [4, 5, 6]

result = [...$first, ...$second]  // [1, 2, 3, 4, 5, 6]
```

