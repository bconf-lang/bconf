# bconf

## Table of Contents

- [Introduction](#introduction)
- [Comments](#comments)
- [Identifiers](#identifiers)
- [Key-Value Pairs](#key-value-pairs)
    - [Keys](#keys)
    - [Assignment Operators](#assignment-operators)
    - [Evaluation Order](#evaluation-order)
- [Values](#values)
    - [Blocks](#blocks)
    - [Arrays](#arrays)
    - [Strings](#strings)
    - [Numbers](#numbers)
    - [Booleans](#booleans)
    - [Null](#null)
    - [Variables](#variables)
    - [Modifiers](#modifiers)
    - [Directives](#directives)
    - [Resolvers](#resolvers)
- [Spreads](#spreads)
- [Built-ins](#built-ins)
    - [Directives](#built-in-directives)
        - [@bconf](#bconf-1)
        - [@import](#import)
        - [@export](#export)
        - [@type](#type)
        - [@schema](#schema)
    - [Modifiers](#built-in-modifiers)
        - [ref()](#ref)
        - [defined()](#defined)
        - [env()](#env)
        - [string()](#string)
        - [number()](#number)
        - [int()](#int)
        - [float()](#float)
        - [bool()](#bool)
        - [eq()](#eq)
        - [lt()](#lt)
        - [gt()](#gt)
        - [not()](#not)
        - [all()](#all)
        - [some()](#some)
        - [coalesce()](#coalesce)
        - [contains()](#contains)
        - [len()](#len)
        - [keys()](#keys-1)
        - [values()](#values-1)
        - [entries()](#entries)
        - [trim()](#trim)
        - [lower()](#lower)
        - [upper()](#upper)
        - [min()](#min)
        - [max()](#max)
        - [clamp()](#clamp)

---

## Introduction

A bconf document resolves unambiguously to a hash map. The following rules apply to all documents:

- Files must be UTF-8 encoded. A single byte order mark (U+FEFF) at the very start of a file is discarded. Elsewhere, U+FEFF is only allowed inside strings and comments.
- Newlines may be either LF (`\n`) or CRLF (`\r\n`).
- The term "whitespace" refers only to spaces and tabs, not newlines.
- The term "printable" refers to any Unicode scalar value that is not a control character (U+0000 to U+001F and U+007F to U+009F).
- bconf is case-sensitive: `key` and `Key` are distinct identifiers.
- Documents are parsed and evaluated strictly top to bottom. No values are hoisted. The order of the keys in a block is up to the implementation.

Where this document calls something invalid, an error, or a failure, the meaning is the same: the document cannot be resolved, and the implementation must report an error instead of producing output.

The whole document must be valid syntax, but only expressions that are actually evaluated can fail evaluation. For example, an unrecognized modifier or an undeclared variable in a [resolver](#resolvers) branch that is never reached is not an error.

The root of every document is implicitly a [block](#blocks).

---

## Comments

A comment begins with `//` and extends to the end of the line. Comments may contain any printable Unicode character and tabs. Other control characters are not permitted. Comments are ignored during evaluation and have no effect on the resolved output.

```bconf
// This is a full-line comment.
key = "value"  // This is an inline comment.
another = "// This is not a comment because it is inside a string."
```

C-style block comments (`/* ... */`) are not supported.

Trivia (whitespace, newlines, and comments) may also appear inside index brackets (`foo[ // note` and `0 ]`), arrays, modifier argument lists, resolvers, and embedded values (`${...}`), as it can inside blocks. Directive arguments are the exception: only whitespace may separate them, so a newline or comment ends a directive's arguments. An individual argument, such as a block or array, may still span several lines.

---

## Identifiers

An identifier is a sequence of one or more printable Unicode characters, excluding U+FEFF (the byte order mark), any character with the Unicode `White_Space` property, and the following reserved characters:

```
"  $  '  (  )  ,  . /  ;  <  =  >  ?  @  [  ]  `  {  |  }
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

Key-value pairs are the fundamental building blocks of a bconf document. Everything in the resolved output comes from a key-value pair, whether it is written directly or merged in by a [spread](#spreads). Pairs whose key path includes a variable key set [variables](#variables) and never appear in the output. A key-value pair consists of a [key](#keys) on the left, an [operator](#assignment-operators) in the middle, and a [value](#values) on the right.

```bconf
key = "value"
```

There are two shorthands. The assignment operator may be omitted when the value is a [block](#blocks) — the block follows the key directly. A standalone key with no operator at all is shorthand for assigning `true` to that key.

```bconf
// Shorthand for: enabled = true
enabled

// Shorthand for: config = { host = "localhost"; port = 8080 }
config {
    host = "localhost"
    port = 8080
}
```

In every form, the key, the operator (if any), and the start of the value must be on the same line, separated only by optional whitespace. The value itself may span several lines. Newlines are also allowed inside a key's index brackets and embedded values.

Assigning a key that already has a value is valid. The new value replaces the old one. This is referred to as the **last-assign-wins** rule.

```bconf
foo = "bar"       // foo is "bar"
foo = "replaced"  // foo is now "replaced"
```

See [Evaluation Order](#evaluation-order) for what can be read while a key is being assigned.

### Keys

A key is one of the following:

- A **bare key**: any [identifier](#identifiers).
- A **quoted key**: a [single-line string](#strings). A quoted key must not resolve to an empty string. Multi-line strings are not valid as keys.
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

Bare and quoted keys are equivalent in the resolved output. `example` and `"example"` refer to the same key and follow the last-assign-wins rule. Variable keys are never equivalent to quoted keys because they do not appear in the resolved output.

```bconf
// Equivalent keys — second overwrites the first.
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

Variable keys may appear at any position in a key path, for both reads and writes. For example, `$x.a = 1` is valid, and so is `$x.$y = 1` if the block held by `$x` already declares `$y`. Variables never appear in the output (see [Variables](#variables)).

#### Array Indexes

An **array index** can follow any key segment to assign a value at a specific position in an array. The syntax is the key followed by an integer wrapped in square brackets (`[0]`). Indexes can be chained for multi-dimensional access.

Indexes are zero-based. Positive indexes count from the start of the array; negative indexes count from the end. The `+` prefix is allowed on positive indexes. If the key does not already hold an array, one is created. If the index is beyond the current length of the array, the array is extended and padded with `null` as needed. This applies to both positive and negative out-of-bounds indexes.

Negative indexes can also be read, so `$arr[-1]` is the last item of `$arr`. Unlike assigning, reading never extends the array. Reading a position that has no item, such as `$arr[-2]` when `$arr` has one item, is an error.

```bconf
// Creates an array and assigns at index 0: ["first"]
foo[0] = "first"

// Appends to the existing array: ["first", "second"]
foo[1] = "second"
foo[+1] = "second"  // The + prefix is fine.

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

**Regular keys are places in the document.** When a block or array literal is written directly as the value of a regular key, the key is set to an empty block or array first, and is then filled in as each statement or item is evaluated. [ref()](#ref) and [defined()](#defined) see the document exactly as it is at that moment, including the part filled in so far. The key's previous value is already gone.

```bconf
config { a = 1; b = 2 }

config {
    b = 3
    c = ref("config.b")     // 3
    copy = ref("config")    // { b = 3; c = 3 }, the block so far

    // INVALID: The block that held a has been replaced.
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

// The old array is already gone, so this is [443]. Use `ports << 443` to append instead.
ports = [...ref("ports"), 443]
```

Every other kind of value, such as a modifier or resolver, is fully evaluated before it is assigned. It can read the key's previous value, but not itself. The same is true of any blocks or arrays inside it.

```bconf
config { host = "localhost" }
config = ref("config.host")  // config is now "localhost"
```

**Variables are values.** A variable only changes once its new value has been fully evaluated, even when that value is a block or array. Until then, reading the variable gives the value it had before the statement. If the statement [shadows](#scopes) a variable from an outer block, that is the outer variable's value. If there is no earlier value, reading the variable is an error, and `defined()` returns `false`.

The same rules apply when a variable is read with `ref()`, and when assigning to any key path that includes a variable key, such as `$x.a`.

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

// VALID: Use a variable inside the block instead.
$z = { $a = 1; a = $a; b = $a }
```

---

## Values

A value is one of the following: a **primitive**, a [block](#blocks), an [array](#arrays), or a **dynamic value**. Primitives are [strings](#strings), [numbers](#numbers), [booleans](#booleans), and [null](#null). Dynamic values are [variables](#variables), [modifiers](#modifiers), [directives](#directives), and [resolvers](#resolvers).

### Blocks

A **block** is a collection of statements enclosed in curly braces (`{}`). Valid statements inside a block are [key-value pairs](#key-value-pairs), [variable declarations](#variables), [directives](#directives), [spread expressions](#spreads), and [comments](#comments). Only key-value pairs appear in the resolved output, including those merged in by a spread. Variable declarations are excluded.

Statements are separated by newlines or semicolons. Semicolons can also be used to place multiple statements on the same line. The closing `}` of a block also ends the block's final statement, so `{ host = "localhost" }` is valid. The `}` is not part of the statement. At the top level, the end of the file does the same job.

```bconf
config {
    host = "localhost"
    port = 8080          // newline-delimited
    tls = true; debug = false  // semicolon-delimited on one line
}
```

A semicolon may appear on its own with no preceding content, forming an **empty statement**. Empty statements are valid anywhere a statement is allowed and produce no output. This means any number of consecutive semicolons is valid and simply ignored by the parser.

```bconf
config {
    host = "localhost";;;  // trailing semicolons after a statement are fine
    ;;;;                   // standalone semicolons with no content are also fine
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

An **array** is an ordered list of values enclosed in square brackets (`[]`). Items must be separated by commas. Trailing commas are allowed. An array may contain any mix of value types, including nested arrays and blocks.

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

A **single-line string** is enclosed in double quotes (`"`). It may contain any Unicode character except literal control characters, a standalone backslash (`\`), double quote (`"`), or an unescaped dollar sign (`$`) followed immediately by `{` (which begins an [embedded value](#embedded-values)).

```bconf
greeting = "Hello, world!"
escaped = "A quote: \" and a backslash: \\"
```

A **multi-line string** is enclosed in three double quotes (`"""`). It follows the same rules as a single-line string, but literal newlines and tab characters are also permitted. A double quote inside the string must still be escaped (`\"`), even a single one. Each newline, whether LF or CRLF, is normalized as a single LF in the string's value. Every newline is preserved, including one directly after the opening quotes or directly before the closing quotes.

```bconf
message = """
    This is a multi-line string.
    Indentation and newlines are preserved as written.

    Escape sequences like \n and \" still work here too.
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

The codepoint provided to `\uXXXX` or `\UXXXXXXXX` must be a valid [Unicode scalar value](https://unicode.org/glossary/#unicode_scalar_value).

#### Embedded Values

A value can be embedded directly inside a string using the syntax `${...}`. The sequence begins with `${` and ends with `}`. Dynamic values can be used inside the embedded expression, however, the value must resolve to a [string](#strings), [number](#numbers), [boolean](#booleans), or [null](#null). The result is converted to text using the same rules as [string()](#string). Blocks and arrays are not valid inside an embedded sequence. An embedded sequence may contain trivia, even inside a single-line string. Any trivia inside an embedded value has no impact on the string itself, only the content of the value itself is ever evaluated and inserted.

A bare `$` not immediately followed by `{` is treated as a literal dollar sign character and does not require escaping.

```bconf
$name = "world"

// Resolves to: "Hello, world!"
greeting = "Hello, ${$name}!"

// The $ here is just a literal character — no embedded sequence.
price = "The total is $10.99"

// INVALID: $config resolves to a block, which is not allowed in an embed.
$config = { host = "localhost" }
invalid = "Value: ${$config}"

// Spanning multiple lines - resolved value is just "Name is 'world'", trivia in the embedded value is irrelevant
with_trivia = "Name is '${
    // Comments can appear in embedded values, same with additional newlines and whitespace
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

Underscores (`_`) may be used as digit separators for readability. An underscore is only allowed directly between two digits, so it may not appear at the start or end of a number, next to a sign, decimal point, or exponent marker, or beside another underscore.

```bconf
readable_int   = 1_000_000
readable_float = 5_349.123_456

// INVALID: Consecutive underscores.
invalid1 = 1__000

// INVALID: Leading underscore (this would be parsed as an identifier, not a number).
invalid2 = _1000

// INVALID: Trailing underscore.
invalid3 = 1000_
```

Floats support scientific notation using `e` or `E` followed by an exponent, which is an optional sign and one or more digits. A number with an exponent is always a float, even if its value is whole, so `8e3` is the float `8000.0` and not the integer `8000`. When both a fractional part and an exponent are present, the exponent must come after the fraction.

```bconf
sci1 = 1.2e10
sci2 = 1.2E10
sci3 = -2e-2
sci4 = 2e+2
sci5 = -5.43e2
sci6 = 1e-07  // Leading zeros are fine in the exponent.

// INVALID: Exponent with no digits.
invalid1 = 4e

// INVALID: Fraction after the exponent.
invalid2 = 4e1.2
```

Both the integer and fractional parts of a float must have at least one digit on their respective sides of the decimal point. Leading and trailing decimal points are not allowed.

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

Integers are signed 64-bit, from `-9223372036854775808` to `9223372036854775807`. An integer outside this range is an error. Every integer inside it must be stored exactly, never rounded.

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

Integers and floats are different types. `1` is an integer and `1.0` is a float. A number keeps its type unless it is explicitly converted, such as with [int()](#int) or [float()](#float).

The type of a number must be kept throughout evaluation. Implementations should also keep it in the resolved output, using the separate integer and float types of their language. Where a language cannot tell the two apart, the output may lose the distinction, so `5.0` may become `5`. Such an implementation must document which type it gives to a number returned by a custom modifier or directive.

How an integer is represented in the output is up to the implementation, but its value must never change. For example, a JavaScript implementation may use a `number` when the integer can be held safely and a `BigInt` when it cannot.

### Booleans

Boolean values are the lowercase tokens `true` and `false`.

```bconf
flag_on  = true
flag_off = false
```

### Null

`null` is a valid value used to represent the intentional absence of a value. It must be lowercase.

```bconf
nothing = null
```

For implementations where `null` has no natural equivalent, implementations may choose their own representation. For example, keys with a `null` value may be omitted from the output, or a zero-value may be substituted.

### Variables

A **variable** is an [identifier](#identifiers) prefixed with `$` or `$$`. The prefix is part of the name, so `$x` and `$$x` are different variables. Variables are declared using the same syntax as [key-value pairs](#key-value-pairs) but are **not** included in the resolved output. Using a variable as a value always produces a deep copy of its value.

Copying an existing block only copies its values. Variables declared in the block, or in blocks nested inside it, are left out. This applies however the block is read, including through a variable, a [spread](#spreads), or [ref()](#ref). To use one of those variables elsewhere, assign it explicitly.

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

A variable must be declared before it is used. Using a variable before its declaration is invalid.

There are two kinds of variables:

A **mutable variable** is prefixed with a single `$`. Its value may be reassigned any number of times after the initial declaration.

A **constant** is prefixed with `$$`. Its first assignment declares it, whichever operator or path is used, so `$$LIST << 1` and `$$CONFIG.port = 8080` are both valid declarations. Once declared, its value may not be changed. This restriction applies to the variable itself as well as any nested values accessed via dotted keys or array indexes. A `?=` that is a no-op changes nothing, so it is not an error.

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

// The push and conditional assignment operators also work with variable declarations.
$ports << 8080    // $ports is [8080]
$ports << 443     // $ports is [8080, 443]

$env ?= "dev"     // $env is "dev" if not already set

// Variables can be assigned to other variables.
$mutable_config = $$CONFIG
$mutable_config.port = 443 // VALID: $$CONFIG was deeply copied to a mutable variable
```

Variables follow the same scoping rules as all other block declarations — they are accessible within the block they are declared in and any nested blocks, but not in the parent block by name. A variable path can still read or write them from outside (see below). See [Scopes](#scopes).

When using a variable as a value, the path must always begin with a variable identifier. A path that starts with a bare key is always invalid as a value even if it later references a variable.

After the leading variable, a variable path may use any key type at any position, including variable keys. A variable key refers to a variable declared in the block the path leads to, not in the scope that contains it. For example, `$cfg.$host` reads `$host` from the block that `$cfg` holds (such as an imported block), and `$c.a.$b` reads `$b` from the block `a` inside `$c`. If the block does not declare that variable, it is an error. A bare key in the same position reads from the block's output instead.

Variable keys can also be written. The same assignment operators apply at any position: `$cfg.$host = "example.com"`, `$cfg.$ports << 443`, and `$cfg.$timeout ?= 30` all work. Writing to a variable that the block does not declare is an error, so `$cfg.$new = 1` fails when `$cfg` does not declare `$new`. Constants still cannot be reassigned or have their nested values changed.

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

A **modifier** is a callable expression that produces a value at evaluation time. Modifiers must resolve to a [string](#strings), [number](#numbers), [boolean](#booleans), [null](#null), [block](#blocks), or [array](#arrays). If a modifier is unrecognized or fails to resolve, it is invalid. Implementations should allow users to register custom modifiers.

The syntax is a modifier name (an [identifier](#identifiers) other than `true`, `false`, or `null`) followed immediately by parentheses enclosing zero or more comma-separated arguments. Trailing commas are allowed. Arguments may be any [value](#values) or a [spread expression](#spreads). Every argument is resolved before the modifier is evaluated, so if any argument fails, the call fails.

If a spread is used as an argument, it must resolve to an array before the modifier is called. The elements of that array are then passed as individual arguments at the position of the spread, as if they had been written inline.

Except for `ref()`, the modifiers in this example are custom, not built in.

```bconf
// A modifier with a single argument.
default_port = ref("server.port")

// A modifier with multiple arguments. Trailing comma is fine.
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

A **directive** is an [identifier](#identifiers) prefixed with `@`, followed by any number of whitespace separated arguments. Unlike modifier arguments, directive arguments are not limited to values and can include bare [identifiers](#identifiers) as well. An argument that could be read as either is always a value, so `123` is a number and `true` is a boolean. Anything else that is a valid identifier is an identifier, including a malformed number such as `007`. An unrecognized directive is invalid.

```bconf
@allow "192.168.1.1" "192.168.1.2"
@deny ssh
```

Directive arguments are passed to the directive implementation as unevaluated syntax — they are not resolved at the point of the call. This means variables, modifiers, and resolvers are handed to the directive as-is. Implementations should expose an API that allows a directive to resolve argument values on demand, evaluated against the scope in which the directive was called.

```bconf
$ports = [80, 443]

// @allow receives a reference to the variable $ports, not its value.
// It does not automatically resolve $ports.
@allow $ports
```

A directive may optionally produce a node (or the equivalent of a raw value), which must be a primitive, a [block](#blocks), or an [array](#arrays). A directive that produces no node is distinct from one that produces a `null` node — the former has no output at all, while the latter produces an explicit [null](#null) value.

A directive does not know whether it is used as a statement or as a value, so it produces the same result in both. Nothing it produces is added to the document or the current scope by itself. To use a produced node, assign it to a key or variable, or insert its contents with a [spread](#spreads).

The node itself cannot be a dynamic value, such as a variable or modifier, but it may contain them. For example, a directive may return a string with an embedded value, or a block whose values use variables. These are resolved in the scope where the directive was called. To return the result of a dynamic value, the directive must resolve it first.

When a directive is used as a **value**, the produced node takes the place of the directive, as if it had been written there as a literal. A block is therefore used verbatim, including the variables declared in it, and is not treated as a copy. If the directive produces no node, it is treated as `null`.

```bconf
// Assuming @exec returns the stdout of the command.
$working_dir = @exec pwd

// Assuming @emit produces no node, this is the same as: result = null
result = @emit "ok"

array = [
    // Directives are also regular values, the value will just be `null`
    @emit "first",
]

// Directives can be used as arguments inside other directives. An inner directive
// takes the arguments that follow it, so `pwd` belongs to `@exec`. Wrapping the inner
// directive in parentheses to make it a resolver limits its arguments to those inside
// the parentheses, e.g. `@directive 123 (@exec) pwd`.
@directive 123 @exec pwd
```

When a directive is used as a **statement**, it runs only for its effect, such as recording which variables a file [exports](#export). Producing a node of any kind as a statement is an error, including a block or an explicit `null`, because nothing would use it.

```bconf
// VALID: Assuming @deny produces no node.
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

#### Discardable results

Some directives run for their effect and also produce a node that is often not needed. Such a directive may be defined as **discardable**. When a discardable directive is used as a statement, the node it produces is dropped without being resolved, instead of being an error. Used as a value, it behaves like any other directive.

Whether a directive is discardable is part of its definition, so it is the same for every call. Implementations that support custom directives should let them be defined as discardable. A directive is not discardable unless it is defined as such, and none of the [built-in directives](#built-in-directives) are.

```bconf
// Assuming @exec is discardable and returns the stdout of the command.

// VALID: The command runs and its output is dropped.
@exec "./setup.sh"

// VALID: The output is used.
version = @exec "git describe"

// INVALID: @import is not discardable, and nothing uses the block it returns.
@import "./base.bconf"
```

### Resolvers

A **resolver** is an expression containing one or more alternative **branches** that are evaluated in order. The resolver produces the value of the first branch whose condition is met, and fails if no branch produces a value. Resolvers are enclosed in parentheses (`()`), with branches separated by a pipe (`|`). A leading pipe is allowed. Unlike simple alternation, a branch may be conditional, and evaluation stops at the first branch that produces a value.

```bconf
// A resolver with a single branch — always resolves to "value".
result = ("value")

// A resolver with multiple branches.
result = ("branch_a" | "branch_b" | "branch_c")

// A leading pipe is allowed for multi-line formatting.
result = (
    | "branch_a"
    | "branch_b"
    | "branch_c"
)

// Multi-line formatting is still possible without a leading pipe
result = ("branch_a"
    | "branch_b"
    | "branch_c"
)
```

#### Conditional Branches

A branch can be made conditional by prefixing it with a **condition** followed by `=>`. The condition must be an expression that produces a boolean: a [boolean literal](#booleans), a [variable](#variables) holding a boolean, or a [modifier](#modifiers), [directive](#directives), or another [resolver](#resolvers) that produces a boolean. Conditions that resolve to any other type (string, number, null, etc.) are invalid. Conditions are never truthy or falsy.

A branch with no condition is always evaluated as if the condition has been met.

```bconf
$env = "prod"
$is_prod = eq($env, "prod")

// A conditional branch with a boolean variable as the condition.
port = ($is_prod => 443 | 8080)

// An unconditional branch — always resolves to 80.
port = (80)

// eq($env, "staging") => 3000 is unreachable because the unconditional branch above it always wins.
port = (
    | $is_prod => 443
    | 8080
    | eq($env, "staging") => 3000
)

// INVALID: $env contains a string, not a boolean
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

// Without a fallback, this resolver may fail to produce a value.
// If $env is neither "prod" nor "staging", evaluation fails.
port = (
    | eq($env, "prod")     => 443
    | eq($env, "staging")  => 3000
)
```

A resolver used as a condition must itself resolve to a boolean.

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

A branch value can itself be a resolver, allowing conditions to be chained to any depth. Each resolver is self-contained — it has no awareness of its parent. If a nested resolver has no fallback and no condition is met, evaluation fails immediately. The parent resolver does not continue to its remaining branches.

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

Implementations may expose a configurable depth limit for nested resolvers. No hard limit is defined by this spec, but a sensible default is encouraged.

---

## Spreads

A **spread expression** inserts the contents of a value into the array, block, or modifier argument list that contains it. The syntax is three dots (`...`) followed immediately by a **spread source**. A spread source must be one of the following:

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

The type of the spread source must match the context it is spread into: a block for a block, and an array for an array or [modifier](#modifiers) argument list. Spreading an array into a block, or a block into an array or argument list, is invalid. Spreading any other type (a string, a number, etc.) is always invalid regardless of context. There is no implicit coercion.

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

In the selection block of an [@import](#import), `...$name` is a [rest binding](#rest-binding), not a spread. It captures the items that were not selected instead of inserting anything.

Only values are spread into blocks. Variables declared in the source block are never carried over, even when the source is an inline block or a directive.

```bconf
$config = {
    // These variables are not carried over when this block is spread.
    $$PORT = 8080
    $$HOST = "localhost"

    host = $$HOST
    port = 8080
}

// Resolved value will just have keys for `env`, `host`, `port`.
server {
    env = "dev"
    ...$config

    // INVALID: `$$HOST` is not defined in this block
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

---

## Built-ins

### Built-in Directives

#### @bconf

Syntax: `@bconf <options: block>`

Returns: nothing (the directive produces no node)

```bconf
@bconf { version = "0.6" }
```

Sets options for the file it is written in. The options only apply to that file, so they have no effect on the files it imports or on a file that imports it.

The `options` argument must be a block, or a dynamic value that resolves to one. The following keys are valid, all other keys are an error.

##### version

The version of this specification that the file is written for. If the implementation does not support that version, it must report an error. Implementations should document which versions they support.

The version must be a string in the form `major.minor` or `major.minor.patch`. Leaving out the patch number is the same as writing `0`, so `"0.6"` and `"0.6.0"` are the same version.

Like any other directive, `@bconf` is evaluated where it is written, so everything before it has already been evaluated when the version is checked. Writing it at the start of the file is recommended.

```bconf
@bconf { version = "0.6.1" }

// INVALID: Assuming the implementation does not support version 99.0.
@bconf { version = "99.0" }

// INVALID: The version must be a string.
@bconf { version = 0.6 }

// INVALID: `name` is not an option.
@bconf { name = "app" }
```

---

#### @import

Syntax: `@import <path: string> [selection: block]`

Returns: `block`

```bconf
$config = @import "./config.bconf" { host; $port; ...$rest }
```

Evaluates another bconf file and returns a block with its resolved values and its `@export` variables. Importing with no selection block returns all of them, and a selection block controls which values and variables are returned.

Like any other [directive](#directives), `@import` adds nothing to the document by itself. Spread the returned block to add its values, or assign it to a variable to read its values and variables from there. Since [spreads](#spreads) only insert values, the block must be assigned to use its variables.

```bconf
// Adds every value in the file.
...@import "./base.bconf"

// Reads values and variables from the file without adding anything.
$base = @import "./base.bconf"
server.host = $base.$host

// INVALID: Nothing uses the returned block.
@import "./base.bconf"
```

The `path` argument is the file to import, given as a file path or a URL. It must be a string, or a dynamic value that resolves to one. If the file does not exist or cannot be loaded, the import fails. See [Import paths](#import-paths) for the supported forms and how relative paths work, and [Remote files](#remote-files) for importing over HTTP and HTTPS.

The referenced file is evaluated in complete isolation. Its variables, directives, and other dynamic expressions are resolved within that file's own scope and have no effect on the current document, and it does not inherit anything from the scope the `@import` is called in.

A file cannot import itself, either directly or through the files it imports. For example, if `a.bconf` imports `b.bconf`, and `b.bconf` imports `a.bconf`, the import fails.

A file that is imported more than once is evaluated each time. An implementation may cache the parsed file to avoid parsing it again, but it must not use the cached version if the file has changed. How it detects changes is up to the implementation. Remote files have [their own caching rule](#remote-files).

##### Import paths

An import path takes one of the following forms:

- **A file path**, either relative (`./base.bconf`) or absolute (`/etc/app.bconf`).
- **A `file:` URL**, which is treated as the path it contains. For example, `file:///etc/app.bconf` is the same as `/etc/app.bconf`.
- **An `http:` or `https:` URL**, such as `https://example.com/app.bconf`, which refers to a [remote file](#remote-files).

Any other URL, such as `ftp://example.com/app.bconf`, is an error.

Every document has a **base location**, which is either an absolute directory path or an `http:` or `https:` URL. File paths are resolved using the base location of the document that contains the `@import`, so every import resolves to an absolute path or a full URL before the file is loaded:

- **When the base location is a directory**, a relative path is joined to it, and an absolute path is used as written.
- **When the base location is a URL**, both relative and absolute paths are resolved against it as URL references, as defined in [RFC 3986, section 5](https://datatracker.ietf.org/doc/html/rfc3986#section-5). A relative path starts from the part of the URL up to its last `/`, and an absolute path starts from the root of the same server.

The base location depends on where the document came from:

- **Loaded from a local file**: the base location is the directory that contains the file. This always applies to imported local files.
- **Loaded from a URL**: the base location is the URL of the file. This always applies to imported remote files.
- **Anything else**, such as a string passed directly to a parser: the implementation chooses the base location. For example, it could accept one as an option, default to the current working directory or the directory of the running program, or use the page's URL when running in a browser. Implementations should document what they choose.

```bconf
// --- /app/config/main.bconf (base location: /app/config)
...@import "./shared/base.bconf"            // /app/config/shared/base.bconf
...@import "/etc/app.bconf"                 // /etc/app.bconf
...@import "file:///etc/app.bconf"          // /etc/app.bconf
...@import "https://example.com/app.bconf"  // https://example.com/app.bconf

// --- /app/config/shared/base.bconf (base location: /app/config/shared)
...@import "./colors.bconf"                 // /app/config/shared/colors.bconf

// --- A string passed to a parser, with /srv chosen as the base location
...@import "./base.bconf"                   // /srv/base.bconf
```

This specification does not define how an implementation receives documents. It may accept file paths, URLs, strings, or anything else, as long as each document has a base location.

##### Remote files

A **remote file** is a file imported from an `http:` or `https:` URL. Implementations must support both. Once loaded, a remote file is treated like any other imported file.

How a remote file is fetched is up to the implementation, including request headers, authentication, timeouts, and retries. An implementation may cache remote files and decide how long a cached copy is used, even if the file has since changed on the server. It may also let applications restrict remote files, for example to certain hosts. Importing a file that is not allowed is an error.

The following rules always apply:

- If the file cannot be fetched, or the server responds with an error status such as `404`, the import fails. The body of an error response is never used.
- If the request is redirected, the URL of the file is the one it was finally loaded from. That URL is used as the file's base location, and when checking whether a file imports itself.
- A document whose base location is a URL cannot import local files. File paths in it always resolve to a URL, and importing a `file:` URL from it is an error.

```bconf
// --- https://example.com/config/main.bconf
...@import "./shared/base.bconf"            // https://example.com/config/shared/base.bconf
...@import "../common.bconf"                // https://example.com/common.bconf
...@import "/app.bconf"                     // https://example.com/app.bconf
...@import "https://example.org/app.bconf"  // https://example.org/app.bconf

// INVALID: A remote file cannot import a local file.
...@import "file:///etc/app.bconf"
```

##### Selection block

The selection block is an allowlist. It must be written as a literal block, not a variable or other dynamic value. It may contain any mix of the following, along with comments and empty statements. Anything else is an error.

- **Value selections**: a single bare or quoted key, selecting that top-level value. Dotted keys and array indexes are not allowed. A quoted key may contain embedded values, which are resolved in the scope where the `@import` is called.
- **Variable selections**: `$name` or `$$name`, selecting that exported variable. Only variables exported by the file can be selected.
- **A rest binding**: `...$name`, described in the next section.

Items are selected by name. The selection block does not alias or override; to use a different name or take a nested value, assign it from the returned block. Selecting a value or variable that the file does not provide is an error.

```bconf
$cfg = @import "./config.bconf"
default_timeout = $cfg.timeout
server_port = $cfg.server.port
$server_host = $cfg.$host
```

```bconf
// --- config.bconf
$host = "localhost"
$port = 8080
timeout = 30
@export { $host; $port }

// --- main.bconf
// Selects the `timeout` value and the exported `$host` variable.
$cfg = @import "./config.bconf" { timeout; $host }
timeout = $cfg.timeout
server.host = $cfg.$host
```

```bconf
// Selects the `timeout` value, using a name from the current document.
$key = "timeout"
...@import "./config.bconf" { "${$key}" }
```

A selection block that is empty (`{ }`) returns an empty block.

##### Rest binding

A selection block may end with a **rest binding**: `...` followed by a variable key, such as `...$rest` or `...$$rest`. The rest captures everything that the selection did not take: both the remaining values and the remaining exported variables.

- The rest name must be a variable key. A bare or quoted name is invalid.
- The rest must be the last item in the selection block and may appear at most once.
- The rest is stored as a variable key on the import result, so it never appears in the output by itself.

```bconf
// --- base.bconf
$debug = true
$level = "info"
host = "localhost"
port = 8080

@export { $debug; $level }

// --- main.bconf
$cfg = @import "./base.bconf" { host; $level; ...$rest }

...$cfg.$rest             // merges the unselected values, such as `port`
debug = $cfg.$rest.$debug // reads an unselected variable
```

##### Examples

```bconf
// --- config.bconf (exports $host and $port)
$host = "localhost"
$port = 8080
@export { $host; $port }

// --- main.bconf

// Add the file's values to the document.
...@import "./config.bconf"

// Use the values and exported variables under a name.
$cfg = @import "./config.bconf"
server.host = $cfg.$host   // "localhost"
server.port = $cfg.$port   // 8080

// Give an imported variable a shorter name.
$host = $cfg.$host

// Import only $host.
$selected = @import "./config.bconf" { $host }
server.host = $selected.$host   // "localhost"

// Import from a remote file.
$remote = @import "https://example.com/config.bconf" { $host }

// INVALID: Assuming `./missing.bconf` does not exist.
...@import "./missing.bconf"
```

---

#### @export

Syntax: `@export <variables: block>`

Returns: nothing (the directive produces no node)

```bconf
@export { $host; $port }
```

Exports variables from the current file so that other files can import them. `@export` may be used in any block, and always exports from the file as a whole.

The `variables` argument must be written as a literal block, not a variable or other dynamic value. It may contain the following, along with comments and empty statements. Anything else is an error.

- **A standalone variable key**, such as `$host`, exports the variable of that name from the scope where `@export` is called. It is an error if that variable does not exist. It must be a single variable key, so dotted keys and array indexes, such as `$cfg.host` or `$ports[0]`, are not allowed.
- **A variable assignment**, such as `$name = "value"`, exports a new variable with that name and value. Every form of assignment counts, including `$name << "value"`, `$name.key = "value"`, and `$name { ... }`. The new variable exists only inside the `@export` block, so later statements in the block can use it but the rest of the file cannot.

Inside `@export`, a standalone key is not shorthand for `true`. To export `true`, assign it explicitly: `$host = true`.

Values are captured when `@export` is evaluated, so later changes to a variable are not exported.

Exporting a name that is already exported replaces the earlier value, following the last-assign-wins rule. Constants cannot be reassigned, so exporting the same `$$name` twice is an error.

```bconf
$host = "localhost"
$port = 8080

// Export variables that are already declared.
@export { $host; $port }

// Declare and export inline. These variables exist only inside this block.
@export {
    $env = "prod"
    $$another_env = $env  // VALID: $env is declared earlier in this block
    $localhost = $host    // basically aliasing $host since it's just assigning it to another name
}

// VALID: Replaces the $host exported above.
@export {
    $host = "example.com"
}

// INVALID: Only variables can be exported.
@export { foo = "bar" }

// INVALID: A standalone key must be a single variable.
$cfg = { host = "localhost" }
@export { $cfg.host }

// VALID: Assign the nested value to a variable instead.
@export { $cfg_host = $cfg.host }
```

---

#### @type

Syntax: `@type <type> [: layout]`

Returns: `block`

```bconf
$Port = @type int : { min = 1; max = 65535 }
```

Describes what a value can be, or describes a custom [modifier](#modifiers) or [directive](#directives). The description is called a **type**, and is returned as a block of plain data (see [Type data](#type-data)). Types are used by [@schema](#schema) to check a block, and by editors and other tools to know what is available.

Types only describe. They never change a value, so they cannot be used to set defaults.

- **`type`** is the type to start from. It is either the name of a [built-in type](#built-in-types), or a [variable](#variables) that holds a type.
- **`layout`** is what to add or change (see [Layouts](#layouts)). The colon before it must have whitespace on both sides. Without a layout, the type is returned as it is.

A custom type is declared by assigning it to a variable, and is shared between files with [@export](#export) and [@import](#import) like any other value. Writing `@type` as a statement is an error, because nothing uses the type it returns.

```bconf
// --- types.bconf
$Port = @type int : { min = 1; max = 65535 }

$Server = @type block : {
    host = @type string
    port ?= $Port
    mode ?= ("dev" | "prod")
}

$Config = @type block : { servers = [...$Server] }

@export { $Config }

// --- main.bconf
$types = @import "./types.bconf"
@schema $types.$Config

servers << { host = "localhost"; port = 8080 }
```

##### Built-in types

Without a layout, a built-in type matches any value of its kind. `@type int` is any integer, and `@type block` is any block.

| Type | Matches | Details in its layout |
| --- | --- | --- |
| `any` | Any value | `values` |
| `string` | A [string](#strings) | `min`, `max`, `values` |
| `number` | An integer or a float | `min`, `max`, `values` |
| `int` | An integer | `min`, `max`, `values` |
| `float` | A float | `min`, `max`, `values` |
| `boolean` | `true` or `false` | `values` |
| `null` | `null` | None |
| `array` | An [array](#arrays) | `min`, `max`, `values`, `rest` |
| `block` | A [block](#blocks) | Its keys, see [Block layouts](#block-layouts) |
| `self` | The block type it is in, see [Types that contain themselves](#types-that-contain-themselves) | None |
| `modifier`, `directive` | Not a value, see [Modifier and directive types](#modifier-and-directive-types) | `name`, `desc`, `params`, `rest`, `returns`, and `discardable` for a directive |
| `ident` | A bare [identifier](#identifiers), only as a parameter of a directive | None |
| `void` | Nothing, only as the result of a directive or the `rest` of an array | None |

These names only have a meaning as the first argument of `@type` or `@schema`. Anywhere else a type is expected, it is written as a variable that holds one, with its own `@type`, or as a [literal](#literals-as-types).

A variable inside another type is replaced by the type it holds. It follows the usual rules, so it must already be declared, and changing it later has no effect on types that used it. A variable that does not hold a type is an error.

There are deliberately no built-in variables for these types, so they can never clash with the variables in a document. If you use a type often, declare a variable for it yourself. This also lets you decide what the type means in your document. For example, `$string` can be any string, or only the strings you want to allow:

```bconf
$string = @type string : { min = 1 }  // Never empty
$env = @type string : ("dev" | "prod")

$Server = @type block : {
    host = $string
    env = $env
    tags = [...$string]
}

// INVALID: $mode holds a string, not a type.
$mode = "dev"
$Invalid = @type block : { mode = $mode }
```

##### Layouts

Every type has a value for each of its details. A built-in type starts with the defaults below, and a type in a variable starts with the details it already has. The layout replaces the details it mentions, and all others are kept. The result is a new type, so the one in the variable does not change.

Building on a type in this way is called **type expansion**. An expanded type is only a copy with changes, so a value that matches it does not have to match the original. The kind of a type cannot change.

The layout of every type except `block` is a normal block with those details, so it can use variables, modifiers, and spreads. The details that hold a type can also be written as a [literal](#literals-as-types). A detail that the type does not have is an error.

| Detail | Types | Default | Description |
| --- | --- | --- | --- |
| `min`, `max` | `string`, `number`, `int`, `float`, `array` | `null` | Limits the value of a number, the length of a string, or the number of items in an array. Both are inclusive, and `null` means no limit. |
| `values` | `string`, `number`, `int`, `float`, `boolean` | `null` | An array of the allowed values, which must match the type themselves. `null` allows every value. |
| `values` | `any` | `null` | An array of types. The value must match at least one of them. `null` allows every value. |
| `values` | `array` | `[]` | An array with the type of each item, in order. These items are required. |
| `rest` | `array` | `@type any` | The type of any further items. `@type void` means that there cannot be any. |

Lengths are counted in the same way as [len()](#len), and values are compared in the same way as [eq()](#eq). A `min` that is greater than `max` is an error. The details of modifiers and directives are in [Modifier and directive types](#modifier-and-directive-types).

```bconf
$Mode = @type string : { values = ["dev", "prod"] }
$Timeout = @type any : { values = [@type number, @type null] }
$Names = @type array : { rest = @type string; max = 10 }

$Port = @type int : { min = 1; max = 1024 }
$AnyPort = @type $Port : { max = 65535 }  // `min` is still 1
$Positive = @type $Port : { max = null }  // No upper limit

// INVALID: `boolean` has no `min`.
$Invalid = @type boolean : { min = 1 }

// INVALID: "a" is not an integer.
$Invalid = @type int : { values = [1, "a"] }

// INVALID: There is no colon before the layout.
$Invalid = @type int { min = 1 }
```

##### Short forms

When only the values matter, the layout can be written in a shorter way. A short form always expands to the details above, so the type that is stored is the same. All other details are kept as they are.

**Allowed values** are written as a [resolver](#resolvers). It lists every value and is not resolved to one of them, so its branches cannot have conditions. For most types, each branch is a single value. For `any`, each branch is a type, and can be written as a [literal](#literals-as-types).

| Short form | Expands to |
| --- | --- |
| `@type string : ("dev" \| "prod")` | `@type string : { values = ["dev", "prod"] }` |
| `@type any : (@type number \| null)` | `@type any : { values = [@type number, @type null] }` |
| `@type any : (@type int \| "auto")` | `@type any : { values = [@type int, @type string : ("auto")] }` |

For the other types, a branch can also be a type that lists its allowed values. Every value that type allows is added, so this makes a union of both:

```bconf
$Mode = @type string : ("dev" | "prod")

// The same as: @type string : ("dev" | "prod" | "staging")
$AnyMode = @type string : ($Mode | "staging")

// INVALID: $String allows any string, so it has no list of values to add.
$String = @type string
$Invalid = @type string : ($String | "staging")
```

To list some known values and still allow others, use `any` with a branch for each. The known values do not change what matches, but they are kept in the type, so an editor can suggest them:

```bconf
// Any string matches, and "dev" and "prod" can be suggested.
$Mode = @type any : ("dev" | "prod" | @type string)

@schema block : { mode = $Mode }
mode = "my-own-mode"

// INVALID: Only strings match.
mode = 1
```

**Items of an array** are written as an array. A spread as the last item is the type of any further items. Without one, there cannot be any.

| Short form | Expands to |
| --- | --- |
| `@type array : [...@type string]` | `@type array : { values = []; rest = @type string }` |
| `@type array : [@type int, ...@type string]` | `@type array : { values = [@type int]; rest = @type string }` |
| `@type array : [@type int, @type int]` | `@type array : { values = [@type int, @type int]; rest = @type void }` |

Because every detail is always there, they can be read from a variable without knowing how the type was written:

```bconf
$Mode = @type string : ("dev" | "prod")
$Tags = @type array : [...@type string]

default_mode = $Mode.values[0]  // "dev"
tag_kind = $Tags.rest.kind      // "string"
shortest = $Mode.min            // null, which is the default for a string
```

##### Literals as types

Wherever a type is expected inside another type, a literal can be written instead. A literal never means "any string" or "any number", which are always written as `@type string` and `@type number`.

| Literal | Type |
| --- | --- |
| `"dev"` | `@type string : ("dev")` |
| `8080` | `@type int : (8080)` |
| `1.5` | `@type float : (1.5)` |
| `true` | `@type boolean : (true)` |
| `null` | `@type null` |
| `{ host = @type string }` | `@type block : { host = @type string }` |
| `[...@type string]` | `@type array : [...@type string]` |
| `("dev" \| "prod")` | A union, see below |

A literal means the same in every place a type is expected. A string cannot contain embedded values. A [spread](#spreads) cannot be followed directly by a single value, so any number of those is written with parentheses, such as `[...("dev")]`.

**A union** becomes the most specific type that describes it:

- A union with one branch is the type of that branch, so `("dev")` is the same as `"dev"`.
- If every branch is a type of the same kind that lists its allowed values, the union is a type of that kind with all of the values. This applies to `string`, `number`, `int`, `float`, and `boolean`. If the branches are different kinds of numbers, the union is a `number`.
- Otherwise, it is an `any` with the type of each branch.

| Union | Type |
| --- | --- |
| `("dev" \| "prod")` | `@type string : { values = ["dev", "prod"] }` |
| `(1 \| 2)` | `@type int : { values = [1, 2] }` |
| `(0.5 \| 1)` | `@type number : { values = [0.5, 1] }` |
| `("auto" \| null)` | `@type any : { values = ["auto", @type null] }` |
| `("dev" \| @type string)` | `@type any : { values = ["dev", @type string] }` |

Literals can be nested to any depth, so `@type` is only needed for the built-in types themselves, and to change the details of a type.

```bconf
$Server = @type block : {
    host = @type string
    port = @type int : { min = 1; max = 65535 }
    mode ?= ("dev" | "prod")
    tags ?= [...@type string]
    tls { cert = @type string }
    proxies ?= [...{ host = @type string }]
    timeout ?= (@type number | null)
}

$Address = @type any : (
    | { kind = "tcp"; port = @type int }
    | { kind = "unix"; path = @type string }
)

$find = @type modifier : {
    name = "find"
    params = [{ name = "kind"; type = ("file" | "directory") }]
    returns = [...@type string]
}
```

A literal only says what matches. It is never a default or a limit:

```bconf
$Example = @type block : {
    port ?= 8080             // Can be left out, but can only be 8080
    size = { min = 1 }       // A block with a key named `min`, which must be 1
    modes = ["dev", "prod"]  // An array with exactly these two strings
}

@schema $Example
size { min = 1 }
modes = ["dev", "prod"]

// INVALID: Only 8080 matches.
port = 80

// INVALID: Every key needs a type. A key that must be `true` is written as `debug = true`.
$Invalid = @type block : { debug }
```

The first argument of `@type` and `@schema` is always the name of a type or a variable, never a literal.

##### Block layouts

The layout of a `block` describes its keys, so `min` in the layout of a block is a key named `min`.

- `key = <type>` is a required key.
- `key ?= <type>` is an optional key. If the key is present, its value must match. `null` is a value, so it only matches if the type allows it.
- `"${@type string}" = <type>` matches every key that is not listed by name.

Each type is a variable that holds one, is written with `@type`, or is written as a [literal](#literals-as-types). Each key must be a single bare or quoted key, with no dots or array indexes. If a key is written more than once, the last one replaces the others. Nothing else can be written in the layout, including spreads and a key without a value.

A block that has keys its type does not mention still matches, unless the schema is [strict](#strict-schemas).

```bconf
$Server = @type block : {
    host = @type string
    port ?= @type int : { min = 1; max = 65535 }
    labels ?= { "${@type string}" = @type string }
}
```

When a block type is expanded, each key in the layout replaces the one of the same name, and all others are kept. A key cannot be removed. The whole type of a key is replaced, so to change only a part of it, expand that type as well:

```bconf
$Tls = @type block : { cert = @type string }
$Server = @type block : { host ?= @type string; tls = $Tls }

$Replaced = @type $Server : {
    host = @type string         // Now required
    tls { key = @type string }  // Only has `key`
}

$Expanded = @type $Server : {
    tls = @type $Tls : { key = @type string }  // Has both `cert` and `key`
}
```

##### Types that contain themselves

A variable cannot be used inside its own type, because it is not declared yet. The built-in type `self` is used instead. It matches whatever the nearest block type around it matches.

```bconf
$Node = @type block : {
    value = @type int
    children ?= [...@type self]
}
```

When the type is used inside another type, `self` still means the block type it is in. When the type is expanded, `self` means the expanded type, just as if it had been written out in full.

```bconf
$Node = @type block : { children ?= [...@type self] }

// `node` and all of its children are a $Node.
$Document = @type block : { node = $Node }

// All of the children are a $NamedNode too, so they need a name.
$NamedNode = @type $Node : { name = @type string }
```

A `self` that has no block type around it cannot be checked, so using it in a [schema](#schema) is an error.

##### Modifier and directive types

A custom modifier or directive is described with these details:

- **`name`** is the name it is called by, without the `@` of a directive. The default is `null`.
- **`desc`** is a description for people. The default is `null`.
- **`params`** is an array with a block for each parameter, in order. The default is `[]`.
- **`rest`** is a block that describes any further arguments. The default is `null`, which means that there cannot be any.
- **`returns`** is the type it produces. For a directive, `void` means that it produces no node, and `@type null` means that it produces an explicit `null`. The default is `@type any`.
- **`discardable`** is `true` for a directive that is [discardable](#discardable-results). The default is `false`. A modifier does not have it.

A parameter has a `name`, a `desc`, a `type`, and `optional`, with the defaults `null`, `null`, `@type any`, and `false`. An optional parameter can be left out, and must come after the required ones. `rest` has the same details, except for `optional`. For a directive, the type `ident` matches an argument that is written as a bare identifier.

```bconf
// secret("db/password")
$secret = @type modifier : {
    name = "secret"
    desc = "Reads a secret from the vault."
    params = [
        { name = "path"; type = @type string },
        { name = "version"; type = @type int; optional },
    ]
    returns = @type string
}

// @deny ssh ftp
$deny = @type directive : {
    name = "deny"
    params = [{ name = "service"; type = @type ident }]
    rest = { name = "service"; type = @type ident }
    returns = @type void
}

// @exec "./setup.sh"
$exec = @type directive : {
    name = "exec"
    params = [{ name = "command"; type = @type string }]
    returns = @type string
    discardable
}

@export { $secret; $deny; $exec }
```

They are expanded in the same way as any other type, so `params` is replaced as a whole. The existing parameters can be added with a spread:

```bconf
$secret = @type modifier : {
    name = "secret"
    params = [{ name = "path"; type = @type string }]
    returns = @type string
}

$secret_number = @type $secret : {
    name = "secret_number"
    params = [...$secret.params, { name = "base"; type = @type int; optional }]
    returns = @type int
}
```

These types only tell tools what is available. They do not create the modifier or directive, and have no effect on how it is evaluated. They also do not describe a value, so they cannot be used inside another type or with `@schema`.

##### Type data

`@type` returns a block that has the same structure in every implementation. The structure is plain data, so it can be created without `@type`, stored in another format such as JSON, and used to check data that did not come from a bconf document. How an application reads or supplies types is up to the implementation.

Every type has a `kind`, which is the name of a built-in type. The other keys are all of its [details](#layouts), including the ones that still have their default.

The layout of a `block` describes its keys, so it is stored as these details:

- `keys` is a block with the type of each key. The default is `{}`.
- `optional` is an array with the names of the optional keys, in the same order as in `keys`. The default is `[]`.
- `rest` is the type of every other key. The default is `null`, which means that they are not described.

```bconf
$Server = @type block : {
    host = @type string
    port ?= @type int : { min = 1 }
    tags = [...@type string]
}

// $Server is now the same as:
$Server = {
    kind = "block"
    keys = {
        host = { kind = "string"; min = null; max = null; values = null }
        port = { kind = "int"; min = 1; max = null; values = null }
        tags = {
            kind = "array"
            min = null
            max = null
            values = []
            rest = { kind = "string"; min = null; max = null; values = null }
        }
    }
    optional = ["port"]
    rest = null
}
```

This also means that the type of a key can be used again, or expanded:

```bconf
$Server = @type block : { port ?= @type int : { min = 1 } }

$Client = @type block : { server_port = $Server.keys.port }
$LowServer = @type $Server : { port ?= @type $Server.keys.port : { max = 1024 } }
```

```bconf
$deny = @type directive : {
    name = "deny"
    rest = { name = "service"; type = @type ident }
    returns = @type void
}

// $deny is now the same as:
$deny = {
    kind = "directive"
    name = "deny"
    desc = null
    params = []
    rest = { name = "service"; desc = null; type = { kind = "ident" } }
    returns = { kind = "void" }
    discardable = false
}
```

If type data was not created by `@type`, details that are missing from it have their defaults. Using a block that is not valid type data as a type is an error. This includes one that has an unknown detail.

---

#### @schema

Syntax: `@schema <type> [: layout] [options: block]`

Returns: nothing (the directive produces no node)

```bconf
@schema block : { port = @type int }
port = 8080
```

Requires the block it is written in to match a [type](#type). At the top level of a file, that is the whole file. The type and layout are written in the same way as for `@type`.

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

@schema block : { server = $Server; debug ?= @type boolean }

server {
    host = "localhost"
    port = 8080
}

// INVALID: The port must be an integer.
server.port = "8080"
```

`@schema` only accepts or rejects a document. It never changes the output.

##### When schemas are checked

Schemas are only checked if the application turns checking on. This applies to the whole document, including every file it imports.

- **When checking is off**, which is the default, `@schema` does nothing and its arguments are not evaluated. Implementations may warn that a document has schemas that were not checked.
- **When checking is on**, a block that does not match its schema is an error.

All schemas are checked together, in one step after the whole document has been evaluated, including the files it imports. Each block is compared with its type as it is at that point:

- Changes made after the `@schema` are included, such as through a [dotted key](#dotted-keys) or `<<`. Where in the block the `@schema` is written does not matter, except that the variables it uses must already be declared.
- Only the values of the block are checked, not the variables declared in it.
- A block that has several schemas must match all of them.
- An `@schema` in a [resolver](#resolvers) branch that is never reached is not checked.

A schema belongs to the block it is written in. A copy of that block does not have the schema. If the block is replaced, the original is still checked and the new one is not.

##### Choosing where to write a schema

A schema can be written inside the block it describes, or in the block around it. Writing it inside works well for a block that is written in one place:

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

server {
    @schema $Server
    host = "localhost"
}

// Also checked, since this changes the same block.
server.port = 8080
```

Assigning `server` again would replace the block, and the new one would not be checked. For an array, or a block that may be replaced, write the schema in the block around it:

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

@schema block : { servers = [...$Server] }

servers << { host = "a.example.com" }

// INVALID: The host must be a string.
servers << { host = 1 }
```

A schema in an imported file only checks that file. The block that `@import` returns does not have the schema, so a document that changes the imported values needs its own schema to check the result.

```bconf
// --- base.bconf
$Server = @type block : { port = @type int }
@schema $Server
@export { $Server }
port = 8080

// --- main.bconf
$base = @import "./base.bconf"
@schema $base.$Server

...$base

// INVALID: Only an error because of the @schema in this file.
port = "8080"
```

##### Strict schemas

By default, a block can have keys that its type does not mention. With the `strict` option, a block only matches if its type describes every key it has. This applies to the block itself and to every block inside it that the type describes. The options must be written as a literal block, and `strict` is the only one.

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

@schema block : { server = $Server } { strict }

server {
    host = "localhost"

    // INVALID: The type has no key named `prot`.
    prot = 8080
}
```

A type can still allow any key in one of its blocks with `"${@type string}" = @type any`. A block that is only described as `any`, or as `block` without any keys, can have any key too.

Each schema is checked by itself, so a strict schema does not take the keys from other schemas into account.

---

### Built-in Modifiers

#### ref()

Syntax: `ref(key: string)`

Returns: `any`

```
ref("foo.bar[0]")
```

Looks up a value in the current document by key path and returns a deep copy of it. The argument must be a string formatted as a valid bconf key path (including dotted keys, array indexes, and variable keys). It will _always_ search from the root of the document, so key paths must always be absolute to the root of the document. A block or array that is still being assigned may be only partly filled in (see [Evaluation Order](#evaluation-order)). `null` is considered a defined value and is returned as-is.

Fails if no value has been assigned at the specified key path at the time of the call, or if the string is not a valid key path.

```bconf
server.port = 8080

default_port = ref("server.port")   // 8080

// Dotted paths and array indexes are supported.
hosts[0] = "localhost"
first_host = ref("hosts[0]")        // "localhost"

// Variable keys are supported too.
$region = "us-east"
region = ref("$region")             // "us-east"

// INVALID: No value has been assigned at this path.
missing = ref("server.timeout")

config {
    server.timeout = 20

    // Key path must always be absolute to the root
    delay = ref("config.server.timeout")
}
```

---

#### defined()

Syntax: `defined(key: string)`

Returns: `boolean`

```
defined("server.timeout")
```

Checks whether a value has been assigned at the given key path at the time of the call. The argument must be a string formatted as a valid bconf key path (including dotted keys, array indexes, and variable keys). Like [ref()](#ref), it always searches from the root of the document. Returns `true` if any value — including `null` — has been assigned at that path, and `false` if the key does not exist. Fails if the string is not a valid key path.

```bconf
server.port = 8080
server.timeout = null

has_port    = defined("server.port")     // true
has_timeout = defined("server.timeout")  // true — null is a valid value
has_host    = defined("server.host")     // false — key does not exist

// INVALID: Not a valid key path.
invalid = defined("server..host")
```

---

#### env()

Syntax: `env(name: string, fallback?: string)`

Returns: `string`

```
env("APP_ENV")
```

Reads an environment variable by name and returns its value as a string. If the environment variable is not set, the optional second argument is returned instead. A variable set to an empty string counts as set. Fails if the environment variable is not set and no fallback is given, or if either argument is not a string.

```bconf
// Reads the APP_ENV environment variable.
environment = env("APP_ENV")

// Uses "8080" if PORT is not set.
port = int(env("PORT", "8080"))

// INVALID: Assuming `INVALID_NAME` does not exist
$env = env("INVALID_NAME")
```

---

#### string()

Syntax: `string(arg: boolean | number | null | string)`

Returns: `string`

```
string(123)
```

Converts the argument to its string representation. The argument must resolve to a primitive value — blocks and arrays are always invalid.

The conversion rules are:

- `string`: returned as-is.
- `integer`: the base-10 string representation. Negative numbers keep their `-` sign, and a leading `+` sign is dropped (e.g. `-17` --> `"-17"`, `+17` --> `"17"`).
- `float`: the shortest base-10 digits that round-trip to the same float, choosing the closest to its value if there are several. The result is always in decimal form and never uses an exponent, so zeros are added where needed (e.g. `1e21` --> `"1000000000000000000000.0"`, `1e-7` --> `"0.0000001"`). There is always at least one digit after the decimal point (e.g. `5.0` --> `"5.0"`). Negative numbers keep their `-` sign, and a leading `+` sign is dropped.
- `true` --> `"true"`, `false` --> `"false"`.
- `null` --> `"null"`.

```bconf
$world = "world"
a = string(42)      // "42"
b = string(-1.5)    // "-1.5"
c = string(8e3)     // "8000.0"
d = string(true)    // "true"
e = string(null)    // "null"
f = string("hello") // "hello"
g = string($world)  // "world"

// INVALID: Blocks and arrays cannot be converted to strings.
$cfg = { host = "localhost" }
invalid = string($cfg)
```

---

#### number()

Syntax: `number(arg: boolean | number | string)`

Returns: `number`

```
number("123")
```

Converts the argument to a number. Blocks, arrays, and `null` are always considered invalid. The conversion rules are:

- `number`: returned as-is.
- `true` --> `1`, `false` --> `0`.
- `string`: must strictly follow [integer](#numbers) or [float](#numbers) syntax, which decides the type of the result. Any character that is not valid in a bconf number literal is invalid, including surrounding whitespace.

```bconf
$num = "123"
a = number(true)    // 1
b = number(false)   // 0
c = number("3.14")  // 3.14
d = number(42)      // 42
e = number($num)    // 123

// INVALID: String does not follow number syntax.
invalid1 = number("12px")

// INVALID: null cannot be converted to a number.
invalid2 = number(null)
```

---

#### int()

Syntax: `int(arg: boolean | number | string)`

Returns: `integer`

```
int("42")
```

Converts the argument to an integer. Blocks, arrays, and `null` are always considered invalid. The conversion rules are:

- `integer`: returned as-is.
- `true` --> `1`, `false` --> `0`.
- `string`: must strictly follow [integer](#numbers) syntax. A string in float syntax is invalid, even if its value is whole (e.g. `"3.0"` or `"1e3"`). To truncate one, convert it to a float first: `int(float("3.14"))`.
- `float`: the value is truncated toward zero. Fails if the result is outside the [range of an integer](#range-and-precision).

```bconf
$pi = 3.14
a = int(true)     // 1
b = int(false)    // 0
c = int(3.9)      // 3  — truncated, not rounded
d = int(-3.9)     // -3 — truncated toward zero
e = int(1.9e1)    // 19
f = int("42")     // 42
g = int(42)       // 42
h = int($pi)      // 3

// INVALID: String does not follow integer syntax.
invalid1 = int("12px")
invalid2 = int("3.14")

// INVALID: null cannot be converted to a number.
invalid3 = int(null)

// INVALID: Outside the range of an integer.
invalid4 = int(1e300)
```

---

#### float()

Syntax: `float(arg: boolean | number | string)`

Returns: `float`

```
float(123)
```

Converts the argument to a float. Blocks, arrays, and `null` are always considered invalid. The conversion rules are:

- `float`: returned as-is.
- `true` --> `1.0`, `false` --> `0.0`.
- `string`: must strictly follow [integer](#numbers) or [float](#numbers) syntax. Either one is read directly as a float, so the range of an integer does not apply.
- `integer`: converted to its float representation (e.g. `5` becomes `5.0`). An integer that a float cannot represent exactly is [rounded](#range-and-precision).

```bconf
$one = 1
a = float(true)    // 1.0
b = float(false)   // 0.0
c = float(5)       // 5.0
d = float("3.14")  // 3.14
e = float("5")     // 5.0
f = float(2.71)    // 2.71
g = float($one)    // 1.0

// INVALID: String does not follow number syntax.
invalid1 = float("3.14abc")

// INVALID: null cannot be converted to a number.
invalid2 = float(null)
```

---

#### bool()

Syntax: `bool(arg: boolean | number | null | string)`

Returns: `boolean`

```
bool("string")
```

Converts the argument to a boolean. Blocks and arrays are always considered invalid. The conversion rules are:

- `boolean`: returned as-is.
- `null` --> `false`.
- `string`: an empty string --> `false`; any non-empty string --> `true`.
- `number`: `0` and `0.0` --> `false`; any other number (including negative numbers) --> `true`.

```bconf
a = bool(true)     // true
b = bool(false)    // false
c = bool(null)     // false
d = bool("")       // false
e = bool("hello")  // true
f = bool(0)        // false
g = bool(0.0)      // false
h = bool(-1)       // true
i = bool(42)       // true
```

---

#### eq()

Syntax: `eq(a: any, b: any)`

Returns: `boolean`

```
eq(1, 2)
```

Returns `true` if the two arguments are equal, `false` otherwise.

If the two values are of different types, they are never equal and `false` is always returned — there is no implicit coercion. The one exception is an integer and a float, which are compared by their exact values without rounding either one, so `eq(1, 1.0)` returns `true`. Blocks and arrays are not comparable; any comparison involving a block or array always returns `false`.

```bconf
a = eq("hello", "hello")   // true
b = eq(1, 1)               // true
c = eq(true, true)         // true
d = eq(null, null)         // true
e = eq("1", 1)             // false — different types
f = eq(1, 2)               // false
g = eq(1, 1.0)             // true — numbers are compared by value

$cfg = { port = 8080 }
h = eq($cfg, $cfg)         // false — blocks are not comparable
```

---

#### lt()

Syntax: `lt(a: number, b: number)`

Returns: `boolean`

```
lt(1, 2)
```

Returns `true` if `a` is less than `b`. Both arguments must be numbers. An integer and a float are compared by their exact values, without rounding either one. Fails if either argument is not a number - there is no implicit coercion.

```bconf
a = lt(1, 2)    // true
b = lt(2, 2)    // false
c = lt(3, 2)    // false
d = lt(1, 1.5)  // true

// INVALID: Arguments must be numbers.
invalid = lt("1", 2)
```

---

#### gt()

Syntax: `gt(a: number, b: number)`

Returns: `boolean`

```
gt(1, 2)
```

Returns `true` if `a` is greater than `b`. Both arguments must be numbers. An integer and a float are compared by their exact values, without rounding either one. Fails if either argument is not a number - there is no implicit coercion.

```bconf
a = gt(3, 2)    // true
b = gt(2, 2)    // false
c = gt(1, 2)    // false
d = gt(2, 1.5)  // true

// INVALID: Arguments must be numbers.
invalid = gt(1, "2")
```

---

#### not()

Syntax: `not(arg: boolean)`

Returns: `boolean`

```
not(true)
```

Returns the logical negation of the argument. Fails if the argument is not a boolean.

```bconf
a = not(true)   // false
b = not(false)  // true

// INVALID: Argument must be a boolean.
invalid = not(1)
```

---

#### all()

Syntax: `all(...args: boolean)`

Returns: `boolean`

```
all(true, true, false)
```

Takes one or more boolean arguments and returns `true` if every argument is `true`. Fails if there are no arguments or if any argument is not a boolean.

```bconf
a = all(true, true, true)    // true
b = all(true, false, true)   // false

$flags = [true, true]
c = all(...$flags, true)     // true

// INVALID: All arguments must be booleans.
invalid = all(true, 1)
```

---

#### some()

Syntax: `some(...args: boolean)`

Returns: `boolean`

```
some(false, false, true)
```

Takes one or more boolean arguments and returns `true` if at least one argument is `true`. Fails if there are no arguments or if any argument is not a boolean.

```bconf
a = some(false, true, false)   // true
b = some(false, false, false)  // false

$flags = [false, false]
c = some(...$flags, true)      // true

// INVALID: All arguments must be booleans.
invalid = some(false, 0)
```

---

#### coalesce()

Syntax: `coalesce(...args: any)`

Returns: `any`

```
coalesce(null, 123, null)
```

Returns the first argument that does not resolve to `null`. Fails if there are no arguments or if all arguments resolve to `null`.

```bconf
a = coalesce(null, null, "fallback")  // "fallback"
b = coalesce("first", "second")       // "first"
c = coalesce(null, 42)                // 42

// INVALID: All arguments resolve to null.
invalid = coalesce(null, null)
```

---

#### contains()

Syntax: `contains(source: string, value: string) | contains(source: array, value: any)`

Returns: `boolean`

```
contains("hello world", "hello")
contains([123, "foo"], 123)
```

Returns `true` if `source` contains `value`.

If `source` is a string, `value` must also be a string. Returns `true` if `value` is a substring of `source`. Fails if `value` is not a string.

If `source` is an array, `value` may be any value. Returns `true` if any element in the array is equal to `value`, using the same equality rules as [eq()](#eq). Because blocks and arrays are not comparable, passing a block or array as `value` when `source` is an array always returns `false`.

Fails if `source` is not a string or array.

```bconf
a = contains("hello world", "world")   // true
b = contains("hello world", "xyz")     // false

c = contains([1, 2, 3], 2)             // true
d = contains([1, 2, 3], 4)             // false
e = contains(["a", "b"], "a")          // true
f = contains([1.0, 2.0], 1)            // true — numbers are compared by value

$cfg = { port = 8080 }
g = contains([1, 2], $cfg)             // false — blocks are not comparable

// INVALID: source is a string but value is not.
invalid1 = contains("hello", 1)

// INVALID: source must be a string or array.
invalid2 = contains(42, "hello")
```

---

#### len()

Syntax: `len(source: string | array)`

Returns: `integer`

```
len("hello world")
```

Returns the number of Unicode code points in a string or the number of elements in an array. Fails if the argument is not a string or array.

```bconf
a = len("hello")           // 5
b = len("")                // 0
c = len([1, 2, 3])         // 3
d = len([])                // 0

// INVALID: Argument must be a string or array.
invalid = len(42)
```

---

#### keys()

Syntax: `keys(arg: block)`

Returns: `string []`

```
keys({ host = "localhost"; port = 8080 })
```

Returns an array of strings containing the top-level keys of the block, sorted in ascending order by Unicode code point. Only the immediate keys of the block are included — keys from nested blocks are not traversed. Returns an empty array if the block has no keys. Fails if the argument is not a block.

```bconf
$cfg = { host = "localhost"; port = 8080; tls { enabled = true } }

k = keys($cfg)   // ["host", "port", "tls"]

// INVALID: Argument must be a block.
invalid = keys([1, 2, 3])
```

---

#### values()

Syntax: `values(arg: block)`

Returns: `any []`

```
values({ host = "localhost"; port = 8080 })
```

Returns an array of the values from the block, in the same order as [keys()](#keys-1). Only the immediate values are included - nested blocks are included but not traversed. All returned values are deeply copied. Returns an empty array if the block has no keys. Fails if the argument is not a block.

```bconf
$cfg = { host = "localhost"; port = 8080; tls = { enabled } }

v = values($cfg)   // ["localhost", 8080, { enabled = true }]

// INVALID: Argument must be a block.
invalid = values([1, 2, 3])
```

---

#### entries()

Syntax: `entries(arg: block)`

Returns: `[key: string, value: any] []`

```
entries({ host = "localhost"; port = 8080 })
```

Returns a two-dimensional array where each element is a two-element array of `[key, value]` for each top-level entry in the block, in the same order as [keys()](#keys-1). Only immediate entries are included — nested blocks are included but not traversed. All returned values are deeply copied. Returns an empty array if the block has no keys. Fails if the argument is not a block.

```bconf
$cfg = { host = "localhost"; port = 8080; tls { enabled } }

e = entries($cfg)
// [["host", "localhost"], ["port", 8080], ["tls", { enabled = true }]]

// INVALID: Argument must be a block.
invalid = entries([1, 2, 3])
```

---

#### trim()

Syntax: `trim(arg: string, side?: "start" | "end" | "both")`

Returns: `string`

```
trim("    trimmed       ")
```

Removes leading and/or trailing Unicode whitespace from the string. Unicode whitespace is any character with the Unicode `White_Space` property, including newline characters. The optional second argument specifies which side to trim: `"start"` trims only the start, `"end"` trims only the end, and `"both"` trims both sides. If the second argument is omitted, `"both"` is used. Fails if the first argument is not a string, or if the second argument is present but does not exactly match one of the three allowed strings.

```bconf
a = trim("  hello  ")           // "hello"
b = trim("  hello  ", "start")   // "hello  "
c = trim("  hello  ", "end")  // "  hello"
d = trim("  hello  ", "both")   // "hello"

// INVALID: Second argument must be "start", "end", or "both".
invalid1 = trim("  hello  ", "all")

// INVALID: First argument must be a string.
invalid2 = trim(42)
```

---

#### lower()

Syntax: `lower(arg: string)`

Returns: `string`

```
lower("YELLING")
```

Returns the string converted to lowercase using the full mappings of Unicode's [default case conversion](https://www.unicode.org/versions/latest/core-spec/chapter-3/#G34078). Characters without a lowercase mapping are unchanged. Fails if the argument is not a string.

The conversion must not depend on the system's language or locale, and language-specific mappings must not be applied. Context-dependent mappings that are not language-specific must be applied, so `Σ` becomes `ς` at the end of a word and `σ` elsewhere. A single character may convert to more than one character.

```bconf
a = lower("Hello World")  // "hello world"
b = lower("ÉCOLE")        // "école"
c = lower("ΟΔΟΣ")         // "οδος"
```

---

#### upper()

Syntax: `upper(arg: string)`

Returns: `string`

```
upper("whispering")
```

Returns the string converted to uppercase using the full mappings of Unicode's [default case conversion](https://www.unicode.org/versions/latest/core-spec/chapter-3/#G34078). Characters without an uppercase mapping are unchanged. Fails if the argument is not a string.

The conversion must not depend on the system's language or locale, and language-specific mappings must not be applied. A single character may convert to more than one character, so `ß` becomes `SS`.

```bconf
a = upper("hello world")  // "HELLO WORLD"
b = upper("école")        // "ÉCOLE"
c = upper("straße")       // "STRASSE"
```

---

#### min()

Syntax: `min(...args: number)`

Returns: `number`

```
min(10, 1, 3, 4)
```

Returns the lowest value among the arguments. Integers and floats may be mixed, and are compared by their exact values without rounding any of them. At least one argument is required. Fails if any argument is not a number. The lowest argument is returned unchanged, so it keeps its type. If several arguments are equally low, the first of them is returned.

```bconf
a = min(3, 1, 2)      // 1
b = min(-5, 0, 5)     // -5
c = min(3.14, 2.71)   // 2.71
d = min(1, 2.5)       // 1

// INVALID: All arguments must be numbers.
invalid = min("1", 2)
```

---

#### max()

Syntax: `max(...args: number)`

Returns: `number`

```
max(15, 32, 2, 12)
```

Returns the highest value among the arguments. Integers and floats may be mixed, and are compared by their exact values without rounding any of them. At least one argument is required. Fails if any argument is not a number. The highest argument is returned unchanged, so it keeps its type. If several arguments are equally high, the first of them is returned.

```bconf
a = max(3, 1, 2)      // 3
b = max(-5, 0, 5)     // 5
c = max(3.14, 2.71)   // 3.14
d = max(1.5, 3)       // 3

// INVALID: All arguments must be numbers.
invalid = max(1, "2")
```

---

#### clamp()

Syntax: `clamp(value: number, min: number, max: number)`

Returns: `number`

```
clamp(10, 1, 5)
```

Constrains `value` to be no less than `min` and no greater than `max`. Integers and floats may be mixed, and are compared by their exact values without rounding any of them. All three arguments are required. If `value` is below `min`, `min` is returned. If `value` is above `max`, `max` is returned. Otherwise `value` is returned unchanged. Fails if any argument is not a number, or if `min` is greater than `max`. The returned argument keeps its type.

```bconf
a = clamp(5, 1, 10)    // 5 — within range
b = clamp(0, 1, 10)    // 1 — below min
c = clamp(15, 1, 10)   // 10 — above max
d = clamp(1, 1, 10)    // 1 — equal to min
e = clamp(10, 1, 10)   // 10 — equal to max
f = clamp(5, 1.0, 10)  // 5 — returned as the integer provided
g = clamp(25, 1, 10.0) // 10.0 — returned as the float provided

// INVALID: All arguments must be numbers.
invalid = clamp("5", 1, 10)
```
