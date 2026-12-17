# bconf types

This file defines the built-in directives `@type` and `@schema`. An implementation MUST provide both. `@type` describes what a value can be, as plain data that editors and other tools can also use. `@schema` checks a block against a type.

The [conventions](./spec.md#conventions) of spec.md apply to this file.

---

## @type

Syntax: `@type <type> [: layout]`

Returns: `block`

```bconf
$Port = @type int : { min = 1; max = 65535 }
```

Describes what a value can be, or describes a custom [modifier](./spec.md#modifiers) or [directive](./spec.md#directives). The description is called a **type**, and is returned as a block of plain data (see [Type data](#type-data)). Types are used by [@schema](#schema) to check a block.

Types only describe. They never change a value, so they cannot be used to set defaults.

- **`type`** is the type to start from. It is either the name of a [built-in type](#built-in-types), or a [variable](./spec.md#variables) that holds a type.
- **`layout`** is what to add or change (see [Layouts](#layouts)). The colon before it MUST have whitespace on both sides. Without a layout, the type is returned as it is. The layout MUST be written directly in the call, as a block or as a short form (a [resolver](./spec.md#resolvers) or an array). It cannot be a variable or another dynamic value, so `@type int : $limits` is an error. What can be written inside a layout block depends on the type, see [Layouts](#layouts) and [Block layouts](#block-layouts).

The colon is an ordinary bare identifier argument of the directive, which is why whitespace is needed on both sides. In `@type null`, the argument is the literal `null` rather than an identifier, since an argument that could be either is always a value. `@type` accepts it as the name of the built-in type.

A custom type is declared by assigning it to a variable, and is shared between files with [@export](./builtins.md#export) and [@import](./builtins.md#import) like any other value. Writing `@type` as a statement is an error, because nothing uses the type it returns.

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

### Built-in types

Without a layout, a built-in type matches any value of its kind. `@type int` is any integer, and `@type block` is any block.

| Type | Matches | Details in its layout |
| --- | --- | --- |
| `any` | Any value | `values` |
| `string` | A [string](./spec.md#strings) | `min`, `max`, `values` |
| `number` | An integer or a float | `min`, `max`, `values` |
| `int` | An integer | `min`, `max`, `values` |
| `float` | A float | `min`, `max`, `values` |
| `boolean` | `true` or `false` | `values` |
| `null` | `null` | None |
| `array` | An [array](./spec.md#arrays) | `min`, `max`, `items`, `rest` |
| `block` | A [block](./spec.md#blocks) | Its keys, see [Block layouts](#block-layouts) |
| `self` | The block type it is in, see [Types that contain themselves](#types-that-contain-themselves) | None |
| `modifier`, `directive` | Not a value, see [Modifier and directive types](#modifier-and-directive-types) | `name`, `desc`, `params`, `rest`, `returns`, and `discardable` for a directive |
| `ident` | A bare [identifier](./spec.md#identifiers), only as a parameter of a directive | None |
| `void` | Nothing, only as the result of a directive or the `rest` of an array | None |

These names only have a meaning as the first argument of `@type` or `@schema`. Anywhere else a type is expected, it is written as a variable that holds one, with its own `@type`, or as a [literal](#literals-as-types).

A variable inside another type is replaced by the type it holds. It follows the usual rules, so it MUST already be declared, and changing it later has no effect on types that used it. A variable that does not hold a type is an error.

There are no built-in variables for these types, so they never clash with variables in a document.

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

### Layouts

Every type has a value for each of its details. A built-in type starts with the defaults below, and a type in a variable starts with the details it already has. The layout replaces the details it mentions, and all others are kept. The result is a new type, so the one in the variable does not change.

Building on a type in this way is called **type expansion**. An expanded type is only a copy with changes, so a value that matches it does not have to match the original. The kind of a type cannot change.

The layout of every type except `block` is a normal block with those details, so it can use variables, modifiers, and spreads. The details that hold a type can also be written as a [literal](#literals-as-types). A detail that the type does not have is an error.

| Detail | Types | Default | Description |
| --- | --- | --- | --- |
| `min`, `max` | `string`, `number`, `int`, `float`, `array` | `null` | Limits the value of a number, the length of a string, or the number of items in an array. Both are inclusive, and `null` means no limit. |
| `values` | `string`, `number`, `int`, `float`, `boolean` | `null` | An array of the allowed values, which MUST match the type themselves. `null` allows every value. |
| `values` | `any` | `null` | An array of types. The value MUST match at least one of them. `null` allows every value. |
| `items` | `array` | `[]` | An array with the type of each item, in order. These items are required. |
| `rest` | `array` | `@type any` | The type of any further items. `@type void` means that there cannot be any. |

Lengths are counted in the same way as [len()](./builtins.md#len), and values are compared in the same way as [eq()](./builtins.md#eq). The following rules apply to the type that results from the layout, including the details it keeps from the original type:

- A `min` that is greater than `max` is an error.
- In a `string`, `number`, `int`, or `float`, an allowed value in `values` that is outside of `min` and `max` is an error.
- In an `array`, a `max` that is less than the number of types in `items` is an error. If `rest` is `@type void`, a `min` that is greater than that number is an error too.

The details of modifiers and directives are in [Modifier and directive types](#modifier-and-directive-types).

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

// INVALID: 1 is less than `min`.
$Invalid = @type int : { min = 5; values = [1] }

// INVALID: "prod" is longer than the new `max`.
$Invalid = @type $Mode : { max = 3 }

// INVALID: Two items are required, but `max` only allows one.
$Invalid = @type array : { items = [@type int, @type int]; max = 1 }

// INVALID: There is no colon before the layout.
$Invalid = @type int { min = 1 }
```

### Short forms

A layout that only sets `values`, or the `items` and `rest` of an array, can be written in a shorter way. A short form always expands to the details above, so the type that is stored is the same. All other details are kept as they are.

**Allowed values** are written as a [resolver](./spec.md#resolvers). It lists every value and is not resolved to one of them, so its branches cannot have conditions. For most types, each branch is a single value. For `any`, each branch is a type, and can be written as a [literal](#literals-as-types).

| Short form | Expands to |
| --- | --- |
| `@type string : ("dev" \| "prod")` | `@type string : { values = ["dev", "prod"] }` |
| `@type any : (@type number \| null)` | `@type any : { values = [@type number, @type null] }` |
| `@type any : (@type int \| "auto")` | `@type any : { values = [@type int, @type string : ("auto")] }` |

For the other types, a branch can also be a type that lists its allowed values and has no `min` or `max`. All of its values are added, so this makes a union of both:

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

// VALID: The branches of an `any` stay separate types.
$Either = @type any : ($Short | "staging")
```

An `any` can list values next to a type that already allows them. The listed values do not change what matches, but they are kept in the type:

```bconf
// Any string matches, and "dev" and "prod" are kept.
$Mode = @type any : ("dev" | "prod" | @type string)

@schema block : { mode = $Mode }
mode = "my-own-mode"

// INVALID: Only strings match.
mode = 1
```

**Items of an array** are written as an array. A spread as the last item is the type of any further items. Without one, there cannot be any.

| Short form | Expands to |
| --- | --- |
| `@type array : [...@type string]` | `@type array : { items = []; rest = @type string }` |
| `@type array : [@type int, ...@type string]` | `@type array : { items = [@type int]; rest = @type string }` |
| `@type array : [@type int, @type int]` | `@type array : { items = [@type int, @type int]; rest = @type void }` |

Because every detail is always there, they can be read from a variable without knowing how the type was written:

```bconf
$Mode = @type string : ("dev" | "prod")
$Tags = @type array : [...@type string]

default_mode = $Mode.values[0]  // "dev"
tag_kind = $Tags.rest.kind      // "string"
shortest = $Mode.min            // null, which is the default for a string
```

### Literals as types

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

A literal means the same in every place a type is expected. A string cannot contain embedded values. A [spread](./spec.md#spreads) cannot be followed directly by a single value, so any number of those is written with parentheses, such as `[...("dev")]`.

**A union** becomes the most specific type that describes it:

- A union with one branch is the type of that branch, so `("dev")` is the same as `"dev"`.
- If every branch is a type of the same kind that lists its allowed values and has no `min` or `max`, the union is a type of that kind with all of the values. This applies to `string`, `number`, `int`, `float`, and `boolean`. If the branches are different kinds of numbers, the union is a `number`.
- Otherwise, it is an `any` with the type of each branch.

Types of the kind `array` or `block` are never merged, because the result would match different values:

```bconf
// Matches an array of strings or an array of integers, but not ["a", 1].
$List = @type any : ([...@type string] | [...@type int])

// Matches ["a", 1] too.
$Mixed = @type array : [...(@type string | @type int)]
```

| Union | Type |
| --- | --- |
| `("dev" \| "prod")` | `@type string : { values = ["dev", "prod"] }` |
| `(1 \| 2)` | `@type int : { values = [1, 2] }` |
| `(0.5 \| 1)` | `@type number : { values = [0.5, 1] }` |
| `("auto" \| null)` | `@type any : { values = ["auto", @type null] }` |
| `("dev" \| @type string)` | `@type any : { values = ["dev", @type string] }` |
| `("dev" \| $Short)`, where `$Short` has a `max` | `@type any : { values = ["dev", $Short] }` |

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

// INVALID: Every key needs a type. Here, `debug` is not shorthand for `debug = true`.
$Invalid = @type block : { debug }
```

The first argument of `@type` and `@schema` is always the name of a type or a variable, never a literal.

### Block layouts

The layout of a `block` describes its keys, so `min` in the layout of a block is a key named `min`.

- `key = <type>` is a required key.
- `key ?= <type>` is an optional key. If the key is present, its value MUST match. `null` is a value, so it only matches if the type allows it.
- `"x-${@type string}" = <type>` describes every key that matches a pattern, see [Pattern keys](#pattern-keys).

Each type is a variable that holds one, is written with `@type`, or is written as a [literal](#literals-as-types). Each key MUST be a single bare key, quoted key, or pattern key, with no dots or array indexes. If a key is written more than once, the last one replaces the others. Nothing else can be written in the layout, including spreads and a key without a value.

A block that has keys its type does not mention still matches, unless the schema is [strict](#strict-schemas).

```bconf
$Server = @type block : {
    host = @type string
    port ?= @type int : { min = 1; max = 65535 }
    labels ?= { "${@type string}" = @type string }
}
```

When a block type is expanded, each key in the layout replaces the one of the same name, and all others are kept. A pattern key in the layout replaces the same pattern key, and is otherwise added after the existing pattern keys. A key cannot be removed. The whole type of a key is replaced, so to change only a part of it, expand that type as well:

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

#### Pattern keys

A quoted key in a block layout that has embedded values is a **pattern key**. It describes every key that matches the pattern and is not listed by name.

Each embedded value MUST be a type whose kind is `string`. It is written in the same way as any other type inside a type: with `@type`, as a variable that holds a type, or as a [literal](#literals-as-types). The type can have any details, such as a `max` or a list of `values`. Anything else is an error, including a type of any other kind, such as `int`, `null`, or `any`, and a variable that holds a plain string.

A key matches a pattern if it can be divided into consecutive parts, so that each part is equal to the text or matches the type at that position. A part can be empty if its type allows an empty string.

- A pattern key is always written with `=`. It never requires a key to exist, so `?=` is an error.
- If a key matches several pattern keys, its value MUST match the type of every one of them.
- Two pattern keys are the same if they have the same text and the same types in the same order. Two types are the same if their [type data](#type-data) is the same: every detail has an equal value, the items of an array are in the same order, and the order of the keys in a block does not matter. Writing the same pattern key again replaces the earlier one, as with any other key.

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

// VALID: No pattern matches "eu-long-name", so the type does not describe it.
eu-long-name = true

// INVALID: Only types of the kind `string` can be embedded in a key.
$Invalid = @type block : { "${@type int}" = @type string }

// INVALID: $prefix holds a string, not a type.
$prefix = "x-"
$Invalid = @type block : { "${$prefix}${@type string}" = @type string }
```

### Types that contain themselves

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

### Modifier and directive types

A custom modifier or directive is described with these details:

- **`name`** is the name it is called by, without the `@` of a directive. The default is `null`.
- **`desc`** is a description for people. The default is `null`.
- **`params`** is an array with a block for each parameter, in order. The default is `[]`.
- **`rest`** is a block that describes any further arguments. The default is `null`, which means that there cannot be any.
- **`returns`** is the type it produces. For a directive, `void` means that it produces no result, and `@type null` means that it produces an explicit `null`. The default is `@type any`.
- **`discardable`** is `true` for a directive that is [discardable](./spec.md#discardable-results). The default is `false`. A modifier does not have it.

A parameter has a `name`, a `desc`, a `type`, and `optional`, with the defaults `null`, `null`, `@type any`, and `false`. An optional parameter can be left out, and MUST come after the required ones. `rest` has the same details, except for `optional`. For a directive, the type `ident` matches an argument that is written as a bare identifier.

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

### Type data

`@type` returns a block that has the same structure in every implementation. The structure is plain data, so it can be created without `@type`, stored in another format such as JSON, and used to check data that did not come from a bconf document. How an application reads or supplies types is up to the implementation.

Every type has a `kind`, which is the name of a built-in type. The other keys are all of its [details](#layouts), including the ones that still have their default.

The layout of a `block` describes its keys, so it is stored as these details:

- `keys` is a block with the type of each key. The default is `{}`.
- `optional` is an array with the names of the optional keys. `@type` sorts them in the same order as the result of [keys()](./builtins.md#keys). The default is `[]`.
- `patterns` is an array with a block for each pattern key, in the order they were written. The default is `[]`. Each block has `key`, an array with the parts of the pattern in order, where text is a string and an embedded type is its type data, and `type`, the type of the keys that match. Text between two embedded values is always a single string, and empty text is left out.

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
            items = []
            rest = { kind = "string"; min = null; max = null; values = null }
        }
    }
    optional = ["port"]
    patterns = []
}
```

A pattern key has a block in `patterns`:

```bconf
$Headers = @type block : { "x-${@type string}" = @type int }

// $Headers is now the same as:
$Headers = {
    kind = "block"
    keys = {}
    optional = []
    patterns = [
        {
            key = ["x-", { kind = "string"; min = null; max = null; values = null }]
            type = { kind = "int"; min = null; max = null; values = null }
        },
    ]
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

If type data was not created by `@type`, details that are missing from it have their defaults. Using a block that is not valid type data as a type is an error. This includes one with an unknown detail, or with details that `@type` would not allow.

---

## @schema

Syntax: `@schema <type> [: layout] [options: block]`

Returns: nothing (the directive produces no result)

```bconf
@schema block : { port = @type int }
port = 8080
```

Requires the block it is written in to match a [type](#type). At the top level of a file, that is the whole file. The type and layout are written in the same way, and follow the same rules, as for `@type`.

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

### When schemas are checked

Schemas are only checked if the application turns checking on. This applies to the whole document, including every file it imports.

- **When checking is off**, which is the default, `@schema` does nothing and its arguments are not evaluated. Implementations MAY warn that a document has schemas that were not checked.
- **When checking is on**, a block that does not match its schema is an error.

All schemas are checked together, in one step after the whole document has been evaluated, including the files it imports. Each block is compared with its type as it is at that point:

- Changes made after the `@schema` are included, such as through a [dotted key](./spec.md#dotted-keys) or `<<`. Where in the block the `@schema` is written does not matter, except that the variables it uses MUST already be declared.
- Only the values of the block are checked, not the variables declared in it.
- A block that has several schemas MUST match all of them.
- An `@schema` in a [resolver](./spec.md#resolvers) branch that is never reached is not checked.

A schema belongs to the block it is written in. A copy of that block does not have the schema. Changes to that same block from elsewhere are checked, such as `server.port = 8080`. If the block is replaced, the original is still checked and the new block is not.

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

server {
    @schema $Server
    host = "localhost"
}

// Also checked, since this changes the same block.
server.port = 8080

// VALID: This replaces the block, and the new block does not have the schema.
server = { host = 1 }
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

### Strict schemas

By default, a block can have keys that its type does not mention. With the `strict` option, a block only matches if its type describes every key it has. This applies to the block itself and to every block inside it that the type describes. A type describes a key if it lists the key by name or has a [pattern key](#pattern-keys) that matches it. The options MUST be written as a literal block, and `strict` is the only one.

```bconf
$Server = @type block : { host = @type string; port ?= @type int }

@schema block : { server = $Server } { strict }

server {
    host = "localhost"

    // INVALID: The type has no key named `prot`.
    prot = 8080
}
```

A type can still allow any key in one of its blocks with `"${@type string}" = @type any`. A block that is only described as `any`, or as `block` without any keys or pattern keys, can have any key too.

Each schema is checked by itself, so a strict schema does not take the keys from other schemas into account.
