# bconf types

This file defines the built-in directives `@type`, `@schema`, and `@declare`. An implementation MUST provide all three.

- **[@type](#type)** describes what a value can be. The description is called a **type**, and is a block of plain data, called [type data](#type-data), that has the same structure in every implementation.
- **[@schema](#schema)** requires the block it is written in to match a type.
- **[@declare](#declare)** describes a custom modifier or directive that the application provides, so that tools such as editors know about it.

The [conventions](./spec.md#conventions) of spec.md apply to this file.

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

servers = [{ host = "localhost"; port = 8080 }]
```

---

## @type

Syntax: `@type <type> [: layout]`

Returns: `block`

Returns the [type data](#type-data) of a type. The result is an ordinary block, and can be used wherever a block can.

Types only describe. They never change a value, so they cannot be used to set defaults.

- **`type`** is the type to start from. It is either the name of a [built-in type](#built-in-types), or a [variable](./spec.md#variables) that holds a type, and never a [literal](#literals-as-types).
- **`layout`** is what to add or change, see [Layouts](#layouts). Without a layout, the type is returned as it is. The layout MUST be written directly in the call, as a block or as a [short form](#short-forms). It cannot be a variable or another dynamic value, so `@type int : $limits` is an error.

The colon MUST have whitespace on both sides, because it is an ordinary [word](./spec.md#words). The name of a built-in type is the text of a word, including in `@type null`.

```bconf
$Port = @type int : { min = 1 }
$AnyPort = @type $Port

// INVALID: There is no colon before the layout.
$Invalid = @type int { min = 1 }
```

### Types inside a type

The names of the built-in types only have a meaning as the first argument of `@type` or `@schema`. Wherever else a type is expected, such as in a detail or a key of another type, it is written in one of three ways:

- with its own `@type`, such as `@type string`;
- as a variable that holds a type, such as `$Port`;
- as a [literal](#literals-as-types), such as `"dev"` or `[...@type string]`.

A variable inside another type is replaced by the type it holds. It follows the usual rules, so it MUST already be declared, and changing it later has no effect on types that used it. A variable that does not hold a type is an error.

There are no built-in variables for the built-in types, so they never clash with variables in a document.

```bconf
$string = @type string : { min = 1 }  // Never empty
$Server = @type block : { host = $string; tags = [...$string] }

// INVALID: $mode holds a string, not a type.
$mode = "dev"
$Invalid = @type block : { mode = $mode }
```

### Layouts

Every type has a value for each of its **details**, such as `min` or `values`. Which details a type has, and their defaults, depends on its kind and is listed under each [built-in type](#built-in-types).

A built-in type starts with the defaults of its details, and a type in a variable starts with the details it already has. The layout replaces the details it mentions, and all others are kept. The result is a new type, so the one in the variable does not change.

Building on a type in this way is called **type expansion**. An expanded type is only a copy with changes, so a value that matches it does not have to match the original. The kind of a type cannot change.

The layout of every type except `block` is a normal block with those details, so it can use variables, modifiers, and spreads. A detail that the type does not have is an error. The layout of a `block` describes its keys instead, see [block](#block).

The rules of each kind apply to the type that results from the layout, including the details it keeps from the original type.

```bconf
$Port = @type int : { min = 1; max = 1024 }
$AnyPort = @type $Port : { max = 65535 }  // `min` is still 1

// INVALID: `boolean` has no `min`.
$Invalid = @type boolean : { min = 1 }

// INVALID: The new `max` is less than the `min` that is kept.
$Invalid = @type $Port : { max = 0 }
```

### Short forms

A layout that only sets the allowed values of a type, or the items of an array, can be written in a shorter way. A short form always expands to the details of a layout block, so the type data is the same. All other details are kept as they are.

| Short form | Kinds | Expands to |
| --- | --- | --- |
| A [resolver](./spec.md#resolvers), such as `("dev" \| "prod")` | `any`, `string`, `number`, `int`, `float`, `boolean` | `values`, see [Allowed values](#allowed-values) |
| An array, such as `[@type int, ...@type string]` | `array` | `items` and `rest`, see [array](#array) |

A short form for any other kind is an error.

### Literals as types

Wherever a type is expected inside another type, a literal can be written instead. Each kind of literal has one meaning, which is given under the built-in type it stands for:

| Literal | Built-in type |
| --- | --- |
| A string, such as `"dev"` | [string](#string) |
| An integer, such as `8080` | [int](#int) |
| A float, such as `1.5` | [float](#float) |
| `true` or `false` | [boolean](#boolean) |
| `null` | [null](#null) |
| An array, such as `[...@type string]` | [array](#array) |
| A block, such as `{ host = @type string }` | [block](#block) |
| A resolver, such as `("dev" \| "prod")` | A [union](#unions) |

A literal means the same in every place a type is expected, and literals can be nested to any depth. A literal never means "any string" or "any number", which are always written as `@type string` and `@type number`.

A literal is never a default or a limit. It only says what matches:

```bconf
$Example = @type block : {
    port ?= 8080             // Can be left out, but can only be 8080
    size = { min = 1 }       // A block with a key named `min`, which must be 1
    modes = ["dev", "prod"]  // An array with exactly these two strings
}

@schema $Example
size = { min = 1 }
modes = ["dev", "prod"]

// INVALID: Only 8080 matches.
port = 80
```

---

## Type data

Every type is a block with the same structure in every implementation. The structure is plain data, so it can be created without `@type`, stored in another format such as JSON, and used to check data that did not come from a bconf document. How an application reads or supplies types is up to the implementation.

- **`kind`** is the name of the built-in type it starts from, such as `"int"` for `$Port` above.
- **Every detail** of that kind is present, including the ones that still have their default. Each [built-in type](#built-in-types) lists its details and shows its type data.
- **A type inside a type**, such as the type of an array item, is stored as its own type data. Variables and literals are replaced by the type data they stand for.

```bconf
$Port = @type int : { min = 1 }

// $Port is the same as:
$Port = { kind = "int"; min = 1; max = null; values = null }

$Low = @type $Port : { max = 1024 }
min = $Low.min  // 1
```

If type data was not created by `@type`, details that are missing from it have their defaults. Using a block that is not valid type data as a type is an error. This includes one with an unknown detail, or with details that `@type` would not allow.

Two types are **the same** if their type data is the same: every detail has an equal value, the items of an array are in the same order, and the order of the keys in a block does not matter.

---

## Built-in types

Without a layout, a built-in type matches any value of its kind. `@type int` is any integer, and `@type block` is any block.

| Type | Matches | Details |
| --- | --- | --- |
| [any](#any) | Any value | `values` |
| [string](#string) | A string | `min`, `max`, `values` |
| [number](#number) | An integer or a float | `min`, `max`, `values` |
| [int](#int) | An integer | `min`, `max`, `values` |
| [float](#float) | A float | `min`, `max`, `values` |
| [boolean](#boolean) | `true` or `false` | `values` |
| [null](#null) | `null` | None |
| [array](#array) | An array | `min`, `max`, `items`, `rest` |
| [block](#block) | A block | `keys`, `optional`, `patterns` |
| [self](#self) | The block type it is in | None |
| [word](#word) | A word, only in [declarations](#declare) | None |
| [void](#void) | Nothing, only where noted | None |

In the details below, `min` and `max` are inclusive and `null` means no limit. Lengths are counted in the same way as [len()](./builtins.md#len), and values are compared in the same way as [eq()](./builtins.md#eq). A `min` that is greater than `max` is an error.

### any

Matches any value.

| Detail | Default | Description |
| --- | --- | --- |
| `values` | `null` | An array of types. The value MUST match at least one of them. `null` allows every value. |

**Short form:** a resolver whose branches are types, see [Allowed values](#allowed-values).

**Literal:** none. A [union](#unions) of different kinds is an `any`.

`values` can list a type next to another type that already allows its values. This does not change what matches, but the type is kept in `values`.

```bconf
$Timeout = @type any : (@type number | null)

// $Timeout is the same as:
$Timeout = {
    kind = "any"
    values = [
        { kind = "number"; min = null; max = null; values = null },
        { kind = "null" },
    ]
}
```

### string

Matches a [string](./spec.md#strings).

| Detail | Default | Description |
| --- | --- | --- |
| `min`, `max` | `null` | Limits the length of the string. |
| `values` | `null` | An array of the allowed strings. `null` allows every string. |

Each value in `values` MUST be a string. A value whose length is outside of `min` and `max` is an error.

**Short form:** `@type string : ("dev" | "prod")` is `@type string : { values = ["dev", "prod"] }`, see [Allowed values](#allowed-values).

**Literal:** `"dev"` is `@type string : ("dev")`. The string cannot contain embedded values.

```bconf
$Mode = @type string : { values = ["dev", "prod"] }

// $Mode is the same as:
$Mode = { kind = "string"; min = null; max = null; values = ["dev", "prod"] }

// INVALID: "prod" is longer than the new `max`.
$Invalid = @type $Mode : { max = 3 }
```

### number

Matches an integer or a float.

| Detail | Default | Description |
| --- | --- | --- |
| `min`, `max` | `null` | Limits the value of the number. |
| `values` | `null` | An array of the allowed numbers. `null` allows every number. |

Each value in `values` MUST be a number. A value outside of `min` and `max` is an error.

**Short form:** `@type number : (0.5 | 1)` is `@type number : { values = [0.5, 1] }`, see [Allowed values](#allowed-values).

**Literal:** none. A [union](#unions) of integers and floats is a `number`.

```bconf
$Ratio = @type number : { min = 0; max = 1 }

// $Ratio is the same as:
$Ratio = { kind = "number"; min = 0; max = 1; values = null }
```

### int

Matches an [integer](./spec.md#integers-and-floats). It has the same details and rules as [number](#number), except that each value in `values` MUST be an integer.

**Short form:** the same as for [number](#number), such as `@type int : (80 | 443)`.

**Literal:** `8080` is `@type int : (8080)`.

```bconf
$Port = @type int : { min = 1; max = 65535 }

// $Port is the same as:
$Port = { kind = "int"; min = 1; max = 65535; values = null }

// INVALID: "a" is not an integer.
$Invalid = @type int : { values = [1, "a"] }

// INVALID: 1 is less than `min`.
$Invalid = @type int : { min = 5; values = [1] }
```

### float

Matches a [float](./spec.md#integers-and-floats). It has the same details and rules as [number](#number), except that each value in `values` MUST be a float.

**Short form:** the same as for [number](#number), such as `@type float : (0.5 | 1.5)`.

**Literal:** `1.5` is `@type float : (1.5)`.

```bconf
$Scale = @type float : (0.5 | 1.5)

// $Scale is the same as:
$Scale = { kind = "float"; min = null; max = null; values = [0.5, 1.5] }
```

### boolean

Matches `true` or `false`.

| Detail | Default | Description |
| --- | --- | --- |
| `values` | `null` | An array of the allowed booleans. `null` allows both. |

Each value in `values` MUST be a boolean.

**Short form:** `@type boolean : (true)` is `@type boolean : { values = [true] }`, see [Allowed values](#allowed-values).

**Literal:** `true` is `@type boolean : (true)`, and `false` is `@type boolean : (false)`.

```bconf
$Enabled = @type boolean : (true)

// $Enabled is the same as:
$Enabled = { kind = "boolean"; values = [true] }
```

### null

Matches `null`. It has no details.

**Literal:** `null` is `@type null`, including as the item of an array and as a branch of a union.

```bconf
$Nothing = @type null

// $Nothing is the same as:
$Nothing = { kind = "null" }
```

### array

Matches an [array](./spec.md#arrays).

| Detail | Default | Description |
| --- | --- | --- |
| `min`, `max` | `null` | Limits the number of items. |
| `items` | `[]` | An array with the type of each item, in order. These items are required. |
| `rest` | `@type any` | The type of any further items. `@type void` means that there cannot be any. |

A `max` that is less than the number of types in `items` is an error. If `rest` is `@type void`, a `min` that is greater than that number is an error too.

**Short form:** an array lists the type of each item. A [spread](./spec.md#spreads) as the last item is the type of any further items. Without one, there cannot be any.

| Short form | Expands to |
| --- | --- |
| `@type array : [...@type string]` | `@type array : { items = []; rest = @type string }` |
| `@type array : [@type int, ...@type string]` | `@type array : { items = [@type int]; rest = @type string }` |
| `@type array : [@type int, @type int]` | `@type array : { items = [@type int, @type int]; rest = @type void }` |

**Literal:** an array is `@type array` with that short form, so `[...@type string]` is `@type array : [...@type string]`. A spread cannot be followed directly by a single value, so any number of a literal is written with parentheses, such as `[...("dev")]`.

```bconf
$Tags = @type array : { min = 1; rest = @type string }

// $Tags is the same as:
$Tags = {
    kind = "array"
    min = 1
    max = null
    items = []
    rest = { kind = "string"; min = null; max = null; values = null }
}

// INVALID: Two items are required, but `max` only allows one.
$Invalid = @type array : { items = [@type int, @type int]; max = 1 }
```

### block

Matches a [block](./spec.md#blocks). A block that has keys its type does not mention still matches, unless the schema is [strict](#strict-schemas).

The layout of a `block` describes its keys, so `min` in the layout of a block is a key named `min`:

- `key = <type>` is a required key.
- `key ?= <type>` is an optional key. If the key is present, its value MUST match. `null` is a value, so it only matches if the type allows it.
- `"x-${@type string}" = <type>` describes every key that matches a pattern, see [Pattern keys](#pattern-keys).

Each key MUST be a single bare key, quoted key, or pattern key, with no dots or array indexes. If a key is written more than once, the last one replaces the others. Nothing else can be written in the layout, including spreads and a key without a value.

**Short form:** none.

**Literal:** a block is `@type block` with that layout, so `{ host = @type string }` is `@type block : { host = @type string }`.

```bconf
$Server = @type block : {
    host = @type string
    tls = { cert = @type string }
}

// INVALID: Every key needs a type. Here, `debug` is not shorthand for `debug = true`.
$Invalid = @type block : { debug }
```

#### Block type data

The type data of a block stores its layout in these details:

| Detail | Default | Description |
| --- | --- | --- |
| `keys` | `{}` | A block with the type of each key that is listed by name. |
| `optional` | `[]` | An array with the names of the optional keys, sorted in the same order as the result of [keys()](./builtins.md#keys). |
| `patterns` | `[]` | An array with a block for each [pattern key](#pattern-keys), in the order they were written. |

Each block in `patterns` has two details:

- `key` is an array with the parts of the pattern in order. Text is a string, and an embedded type is its type data. Text between two embedded values is always a single string, and empty text is left out.
- `type` is the type of the keys that match.

```bconf
$Server = @type block : {
    host = @type string
    port ?= @type int : { min = 1 }
    tags = [...@type string]
    "x-${@type string}" = @type int
}

// $Server is the same as:
$Server = {
    kind = "block"
    keys = {
        host = { kind = "string"; min = null; max = null; values = null }
        port = { kind = "int"; min = 1; max = null; values = null }
        tags = {
            kind = "array"
            min = null
            max = null
            items = []
            rest = { kind = "string"; min = null; max = null; values = null }
        }
    }
    optional = ["port"]
    patterns = [
        {
            key = ["x-", { kind = "string"; min = null; max = null; values = null }]
            type = { kind = "int"; min = null; max = null; values = null }
        },
    ]
}
```

The type of a key can therefore be used again, or expanded:

```bconf
$Server = @type block : { port ?= @type int : { min = 1 } }

$Client = @type block : { server_port = $Server.keys.port }
$LowServer = @type $Server : { port ?= @type $Server.keys.port : { max = 1024 } }
```

#### Expanding a block type

When a block type is expanded, each key in the layout replaces the one of the same name, and all others are kept. A pattern key in the layout replaces the [same](#pattern-keys) pattern key, and is otherwise added after the existing pattern keys. A key cannot be removed.

The whole type of a key is replaced, so to change only a part of it, expand that type as well:

```bconf
$Tls = @type block : { cert = @type string }
$Server = @type block : { host ?= @type string; tls = $Tls }

$Replaced = @type $Server : {
    host = @type string           // Now required
    tls = { key = @type string }  // Only has `key`
}

$Expanded = @type $Server : {
    tls = @type $Tls : { key = @type string }  // Has both `cert` and `key`
}
```

#### Pattern keys

A quoted key in a block layout that has embedded values is a **pattern key**. It describes every key that matches the pattern and is not listed by name.

Each embedded value MUST be a type whose kind is `string`, written like any other [type inside a type](#types-inside-a-type). The type can have any details, such as a `max` or a list of `values`. Anything else is an error, including a type of any other kind, such as `int`, `null`, or `any`, and a variable that holds a plain string.

A key matches a pattern if it can be divided into consecutive parts, so that each part is equal to the text or matches the type at that position. A part can be empty if its type allows an empty string.

- A pattern key is always written with `=`. It never requires a key to exist, so `?=` is an error.
- If a key matches several pattern keys, its value MUST match the type of every one of them.
- Two pattern keys are the same if they have the same text and the [same](#type-data) types in the same order. Writing the same pattern key again replaces the earlier one, as with any other key.

```bconf
$Region = @type string : ("eu" | "us")
$Id = @type string : { min = 1; max = 3 }

$Headers = @type block : {
    "x-${@type string}" = @type string  // Keys that start with "x-"
    "${$Region}-${$Id}" = @type int     // Such as "eu-a1"
}

@schema $Headers
x-trace = "abc"
eu-a1 = 1

// INVALID: The value must be a string.
x-count = 1

// INVALID: Only types of the kind `string` can be embedded in a key.
$Invalid = @type block : { "${@type int}" = @type string }

// INVALID: $prefix holds a string, not a type.
$prefix = "x-"
$Invalid = @type block : { "${$prefix}${@type string}" = @type string }
```

### self

Matches whatever the nearest block type around it matches. It has no details. A variable cannot be used inside its own type, because it is not declared yet, so `self` is used instead.

When the type is used inside another type, `self` still means the block type it is in. When the type is expanded, `self` means the expanded type, just as if it had been written out in full. A `self` that has no block type around it cannot be checked, so using it in a [schema](#schema) is an error.

```bconf
$Node = @type block : {
    value = @type int
    children ?= [...@type self]
}

// `node` and all of its children are a $Node.
$Document = @type block : { node = $Node }

// All of the children are a $NamedNode too, so they need a name.
$NamedNode = @type $Node : { name = @type string }

// The type data of `children` is:
// { kind = "array"; min = null; max = null; items = []; rest = { kind = "self" } }
```

### word

Matches any argument of a directive that is written as a [word](./spec.md#words). It has no details, and can only be used in the type of a parameter or the `rest` of a [declared](#declare) directive. Its type data is `{ kind = "word" }`.

### void

Matches nothing. It has no details, and can only be used as the `rest` of an [array](#array), meaning that there cannot be any further items, or as the result of a [declared](#declare) directive, meaning that it produces no result. Its type data is `{ kind = "void" }`.

---

## Unions

A [resolver](./spec.md#resolvers) that is written where a type is expected lists alternatives. It is not resolved to one of them, so its branches cannot have conditions. It has two uses: as the layout of a type, where it lists the [allowed values](#allowed-values), and as a literal inside another type, where it is a [union](#union-literals).

### Allowed values

As the layout of `string`, `number`, `int`, `float`, or `boolean`, each branch of a resolver is a single value, and the resolver sets `values`:

| Short form | Expands to |
| --- | --- |
| `@type string : ("dev" \| "prod")` | `@type string : { values = ["dev", "prod"] }` |
| `@type int : (80 \| 443)` | `@type int : { values = [80, 443] }` |

A branch can also be a type of the same kind that **lists values**, which means that its `values` is not `null` and it has no `min` or `max`. All of its values are added. A type that does not list values is an error as a branch.

As the layout of `any`, each branch is a type, and the resolver sets `values` to those types:

| Short form | Expands to |
| --- | --- |
| `@type any : (@type number \| null)` | `@type any : { values = [@type number, @type null] }` |
| `@type any : (@type int \| "auto")` | `@type any : { values = [@type int, @type string : ("auto")] }` |

```bconf
$Mode = @type string : ("dev" | "prod")

// The same as: @type string : ("dev" | "prod" | "staging")
$AnyMode = @type string : ($Mode | "staging")

// INVALID: $String allows any string, so it has no list of values to add.
$String = @type string
$Invalid = @type string : ($String | "staging")

// INVALID: $Short has a `max`, which does not apply to the other branch.
$Short = @type string : { values = ["a", "b"]; max = 1 }
$Invalid = @type string : ($Short | "staging")
```

### Union literals

As a literal inside another type, each branch of a resolver is a type, and the union becomes the most specific type that describes it:

- A union with one branch is the type of that branch, so `("dev")` is the same as `"dev"`.
- If every branch is a type of the same kind that [lists values](#allowed-values), the union is a type of that kind with all of the values. This applies to `string`, `number`, `int`, `float`, and `boolean`. If the branches are different kinds of numbers, the union is a `number`.
- Otherwise, it is an `any` with the type of each branch.

| Union | Type |
| --- | --- |
| `("dev" \| "prod")` | `@type string : { values = ["dev", "prod"] }` |
| `(1 \| 2)` | `@type int : { values = [1, 2] }` |
| `(0.5 \| 1)` | `@type number : { values = [0.5, 1] }` |
| `("auto" \| null)` | `@type any : { values = ["auto", @type null] }` |
| `("dev" \| @type string)` | `@type any : { values = ["dev", @type string] }` |
| `("dev" \| $Short)`, where `$Short` has a `max` | `@type any : { values = ["dev", $Short] }` |

Types of the kind `array` or `block` are never merged, because the result would match different values:

```bconf
// Matches an array of strings or an array of integers, but not ["a", 1].
$List = @type any : ([...@type string] | [...@type int])

// Matches ["a", 1] too.
$Mixed = @type array : [...(@type string | @type int)]

$Address = @type any : (
    | { kind = "tcp"; port = @type int }
    | { kind = "unix"; path = @type string }
)
```

---

## @schema

Syntax: `@schema <type> [: layout] [options: block]`

Returns: nothing (the directive produces no result)

Requires the block it is written in to match a [type](#type). At the top level of a file, that is the whole file. The type and layout are written in the same way, and follow the same rules, as for `@type`.

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

@schema block : { server = $Server; debug ?= @type boolean }

server = {
    host = "localhost"
    port = 8080
}

// INVALID: The port must be an integer.
server.port = "8080"
```

`@schema` only accepts or rejects a document. It never changes the output.

### When schemas are checked

Schemas are only checked if the application turns checking on.

- **When checking is off**, which is the default, `@schema` does nothing and its arguments are not evaluated. Implementations MAY warn that a document has schemas that were not checked.
- **When checking is on**, a block that does not match its schema is an error.

When checking is on, the schemas in the file that the application resolves MUST be checked. Implementations MAY skip the schemas in the files that it imports, at any depth, and SHOULD let the application choose whether they are checked. A skipped schema behaves as if checking were off.

All schemas that are checked are checked together, in one step after the whole document has been evaluated, including the files it imports. Each block is compared with its type as it is at that point:

- Changes made after the `@schema` are included, such as through a [dotted key](./spec.md#dotted-keys). Where in the block the `@schema` is written does not matter, except that the variables it uses MUST already be declared.
- Only the values of the block are checked, not the variables declared in it.
- A block that has several schemas MUST match all of them.
- An `@schema` in a [resolver](./spec.md#resolvers) branch that is never reached is not checked.

A schema belongs to the block it is written in. A copy of that block does not have the schema. Changes to that same block from elsewhere are checked, such as `server.port = 8080`. If the block is replaced, the original is still checked and the new block is not.

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

server = {
    @schema $Server
    host = "localhost"
}

// VALID: This replaces the block, and the new block does not have the schema.
server = { host = 1 }
```

A schema in an imported file only checks that file. The block that `@import` returns does not have the schema, so a document that changes the imported values needs its own schema to check the result.

```bconf
// --- base.bconf
@schema block : { port = @type int }
port = 8080

// --- main.bconf
$base = @import "./base.bconf"
@schema block : { port = @type int }

...$base

// INVALID: Only an error because of the @schema in this file.
port = "8080"
```

### Strict schemas

By default, a block can have keys that its type does not mention. With the `strict` option, a block only matches if its type describes every key it has. This applies to the block itself and to every block inside it that the type describes. A type describes a key if it lists the key by name or has a [pattern key](#pattern-keys) that matches it. The options MUST be written as a literal block, and `strict` is the only one.

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

@schema block : { server = $Server } { strict }

server = {
    host = "localhost"

    // INVALID: The type has no key named `prot`.
    prot = 8080
}
```

A type can still allow any key in one of its blocks with `"${@type string}" = @type any`. A block that is only described as `any`, or as `block` without any keys or pattern keys, can have any key too.

Each schema is checked by itself, so a strict schema does not take the keys from other schemas into account.

---

## @declare

Syntax: `@declare <kind> : <layout>`

Returns: nothing (the directive produces no result)

Declares a custom [modifier](./spec.md#modifiers) or [directive](./spec.md#directives) that the application provides, with its name and how it is called. `kind` is the word `modifier` or `directive`. The layout is required, and MUST be a block that is written directly in the call. Like the layout of every type except `block`, it is a normal block, so it can use variables, modifiers, and spreads.

A declaration is not a type. It describes something the application provides, not a value, so it cannot be used inside a type or with `@schema`.

```bconf
// secret("db/password")
@declare modifier : {
    name = "secret"
    desc = "Reads a secret from the vault."
    params = [
        { name = "path"; type = @type string },
        { name = "version"; type = @type int; optional },
    ]
    returns = @type string
}

// @deny ssh ftp
@declare directive : {
    name = "deny"
    rest = { name = "service"; type = @type word }
    returns = @type void
}
```

### Details

| Detail | Default | Description |
| --- | --- | --- |
| `name` | None, it is required | The name it is called by, without the `@` of a directive. |
| `desc` | `null` | A description for people. |
| `params` | `[]` | An array with a block for each parameter, in order. |
| `rest` | `null` | A block that describes any further arguments. `null` means that there cannot be any. |
| `returns` | `@type any` | The type of what it produces. |
| `discardable` | `false` | `true` for a directive that is [discardable](./spec.md#discardable-results). A modifier does not have this detail. |

A parameter has these details:

| Detail | Default | Description |
| --- | --- | --- |
| `name` | `null` | The name of the parameter, for people. |
| `desc` | `null` | A description for people. |
| `type` | `@type any` | The type of the argument. |
| `optional` | `false` | `true` if the argument can be left out. An optional parameter MUST come after the required ones. |

`rest` has the same details as a parameter, except for `optional`.

The `type` of a parameter and `returns` are written like any other [type inside a type](#types-inside-a-type). For a directive, the type [word](#word) matches any argument that is written as a word. Every other type matches the value of the argument, so `8080` matches both `word` and `int`. For a directive, `returns = @type void` means that it produces no result, and `returns = @type null` means that it produces an explicit `null`.

### Ambient declarations

Declarations are **ambient**: they describe the environment that the whole document is evaluated in, not the block they are written in. The declarations of a document are every `@declare` in it and in every file it imports. They are not part of any value, so they are not affected by what a file exports or by what is done with the block that `@import` returns. An `@declare` in a [resolver](./spec.md#resolvers) branch that is never reached does not count.

A declaration never changes how a document is evaluated. It does not create the modifier or directive, so a call to a declared one that the application does not provide is still an error, and a call to one that the application provides but nothing declares is not.

Like `@schema`, `@declare` does nothing and its arguments are not evaluated unless the application turns [checking](#when-schemas-are-checked) on, and it is skipped in the same files as `@schema`. When it is checked:

- the layout is evaluated where the `@declare` is written, so the variables it uses MUST already be declared;
- a declaration that does not follow the rules above is an error;
- two declarations of the same kind with the same name MUST have the same [declaration data](#declaration-data).

Implementations SHOULD let an application supply declaration data together with each custom modifier and directive it provides. The built-in modifiers and directives are defined by this specification and are not declared.

### Declaration data

A declaration has the same structure in every implementation, in the same way as [type data](#type-data). It has a `kind`, which is `"modifier"` or `"directive"`, and every one of its details, including the ones that still have their default. Each type in it is stored as its type data.

```bconf
// The `deny` declaration above is:
{
    kind = "directive"
    name = "deny"
    desc = null
    params = []
    rest = { name = "service"; desc = null; type = { kind = "word" } }
    returns = { kind = "void" }
    discardable = false
}
```

If declaration data was not created by `@declare`, details that are missing from it have their defaults, except for `name`. Using a block that is not valid declaration data as a declaration is an error.
