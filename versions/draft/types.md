# bconf types

This file defines the built-in directives `@type`, `@schema`, and `@declare`. An implementation MUST provide all three.

- **[@type](#type)** describes what a value can be. The description is called a **type**, and is a block of plain data, called [type data](#type-data), that has the same structure in every implementation.
- **[@schema](#schema)** requires the block it is written in to match a type.
- **[@declare](#declare)** describes a custom modifier or directive that the application provides, so that tools such as editors know about it.

The [conventions](./spec.md#conventions) of spec.md apply to this file.

```bconf
// --- types.bconf
$Port = @type int : { min = 1; max = 65535 }

$Server = @type {
    host = @type string : { desc = "The address to listen on" }
    port ?= $Port
    mode ?= ("dev" | "prod")
    labels ?= @type block :: string
}

$Config = @type { servers = @type array :: $Server }

@export { $Config }

// --- main.bconf
$types = @import "./types.bconf"
@schema $types.$Config

servers = [{ host = "localhost"; port = 8080; labels = { team = "web" } }]
```

---

## @type

Syntax: `@type <type> [: details] [: contents]`

Returns: `block`

Returns the [type data](#type-data) of a type. The result is an ordinary block, and can be used wherever a block can.

- **`type`** is what kind of value it is, see [Types](#types).
- **`details`** is what else is true about the value as a whole, such as its limits or a description, see [Details](#details).
- **`contents`** is the type of everything inside the value that `type` does not list, see [Contents](#contents).

If there are contents but no details, `::` is written between the type and the contents. `:` and `::` are ordinary [words](./spec.md#words), so they MUST have whitespace on both sides.

Types only describe. They never change a value.

```bconf
$Port = @type int : { min = 1 }
$Tags = @type array :: string
$SomeTags = @type array : { min = 1 } : string

// INVALID: There is no colon before the details.
$Invalid = @type int { min = 1 }

// INVALID: A single colon is always followed by details.
$Invalid = @type array : string
```

### Types

A type is written in one of the following ways:

- **The name of a [built-in type](#built-in-types)**, such as `int`. The name is the text of a [word](./spec.md#words). It only has a meaning in the arguments of `@type`, `@schema`, and `@declare`, so everywhere else, such as in a key of a block type, it needs its own `@type`.
- **A primitive**, such as `"dev"`, `8080`, or `null`, which is a [literal type](#literal-types) that only matches itself.
- **A [resolver](./spec.md#resolvers)**, such as `("dev" | "prod")`, which is a [union](#unions).
- **An [array](#array)**, such as `[@type int, @type int]`, which lists the type of each item.
- **A [block](#block)**, such as `{ host = @type string }`, which lists the type of each key.
- **Any other expression**, such as a [variable](./spec.md#variables), which is evaluated. If the value is a block, it MUST be [type data](#type-data) and stands for that type. If it is a primitive, it is a [literal type](#literal-types) with that value. If it is an array, the type is an array with the type that each of its items stands for.

These can be nested to any depth, and mean the same in every place a type is expected. A resolver, array, or block that is written as a type is not evaluated as a value. It follows the rules in this file instead, including the [spreads](./spec.md#spreads) in it, whose sources are types.

A type inside another type is copied, so changing a variable later has no effect on the types that used it.

```bconf
$Name = @type string : { min = 1 }
$version = 2

$App = @type {
    name = $Name
    version = $version  // Only `2` matches
    mode = ("dev" | "prod")
    size = [@type int, @type int]
    owner = {
        name = $Name;
        email ?= @type string
    }
}

// INVALID: The block is not type data. It is missing its own @type.
$owner = { name = @type string }
$Invalid = @type { owner = $owner }
```

### Details

The details of a type are an ordinary block. It can be written in any way that resolves to a block, and can use variables, modifiers, and spreads. A type inside it is therefore always written with `@type`.

The details that every type has are listed here. The others are listed under each [built-in type](#built-in-types). A detail that the type does not have is an error.

| Detail | Default | Description |
| --- | --- | --- |
| `desc` | `null` | A description for people, as a string. |
| `default` | `null` | The value that the application uses if there is none. `null` means that no default is described. |
| `examples` | `[]` | An array of example values. |
| `deprecated` | `false` | `true` if values of this type should no longer be used. They still match. |

`default` only describes what the application does. It is never added to the output, and does not make a key optional.

A `default` other than `null` and each value in `examples` MUST match the type, including its other details. This is never checked for a type that contains a [self](#self) with no block type around it, even if that type is later used inside a block type.

```bconf
$limits = { min = 1; max = 65535 }

$Port = @type int : { ...$limits; default = 8080; desc = "The port to listen on" }

// INVALID: `boolean` has no `min`.
$Invalid = @type boolean : { min = 1 }

// INVALID: The default does not match the type.
$Invalid = @type int : { min = 1; default = 0 }
```

### Contents

The contents of a type are the type of everything inside the value that the type does not list itself. Only the types [array](#array), [block](#block), and, in a [declaration](#declare), `modifier` and `directive` can have contents:

| Type | What it can list | What its contents describe |
| --- | --- | --- |
| `array` | Items, by position | Every item after those |
| `block` | Keys, by name or [pattern](#pattern-keys) | The value of every other key |
| `modifier`, `directive` | Parameters | Every argument after those |

The contents of any other type are an error, including those of a [union](#unions).

Contents are written in the same way as the arguments of `@type`, so they can have details and contents of their own. Details always belong to the type directly before them.

```bconf
$Tags = @type array :: string                  // Any number of strings
$Labels = @type block :: string                // Any keys, with strings as values
$Grid = @type array :: array :: int            // An array of arrays of integers
$Command = @type ["run"] :: string             // "run", then any number of strings
$Headers = @type { accept = "json" } :: string // `accept` is "json", other keys are strings

// At most three strings, none of which are empty.
$Names = @type array : { max = 3 } : string : { min = 1 }

// INVALID: There is nothing inside a string.
$Invalid = @type string :: int
```

### Building on a type

When the first argument is an expression that resolves to type data, such as a variable, the result is a copy of that type with these changes:

- The details that are given replace the ones of the same name. All others are kept.
- The contents that are given replace the existing contents as a whole. Without them, the existing contents are kept.
- Everything the type lists itself, such as the keys of a block, is kept.

The rules of the type apply to the result, including to the details it keeps. A value that matches the result does not have to match the original.

```bconf
$Tags = @type array : { min = 1; desc = "Tags" } : string

$FewTags = @type $Tags : { max = 5 }                     // Keeps `min`, `desc`, and the contents
$AnyTags = @type $Tags : { min = null }                  // No longer has a limit
$Numbers = @type $Tags :: int                            // Keeps `min` and `desc`
$LongTags = @type $Tags :: $Tags.contents : { min = 5 }  // Strings of at least 5 characters

// INVALID: The new `max` is less than the `min` that is kept.
$Invalid = @type $Tags : { max = 0 }
```

The keys of a block type and the items of an array type are added to with a spread instead, see [block](#block) and [array](#array).

---

## Type data

Every type is a block with the same structure in every implementation. The structure is plain data, so it can be created without `@type`, stored in another format such as JSON, and used to check data that did not come from a bconf document. How an application reads or supplies types is up to the implementation.

- **`kind`** is the name of the built-in type, or `"literal"` or `"union"`.
- **Every detail** the type can have is present, including the ones that still have their default.
- **What the type lists**, such as its keys, and its **`contents`** are stored under the names that are given for each type. If a type can have contents but has none, `contents` is `null`.
- **A type inside a type** is stored as its own type data.

```bconf
$Tags = @type array : { min = 1 } : string

// $Tags is the same as:
$Tags = {
    kind = "array"
    items = []
    contents = {
        kind = "string"
        min = null
        max = null
        values = null
        desc = null
        default = null
        examples = []
        deprecated = false
    }
    min = 1
    max = null
    unique = false
    desc = null
    default = null
    examples = []
    deprecated = false
}

min = $Tags.min  // 1
```

If type data was not created by `@type`, an entry that is missing from it has the value it has in the type data of the built-in type without details or contents, so `{ kind = "array" }` is the same as `@type array`. `kind`, the `value` of a [literal type](#literal-types), and the `types` of a [union](#unions) are required. Using a block that is not valid type data as a type is an error. This includes one with an unknown entry, or that describes a type `@type` would not allow. `@type` always returns complete type data.

```bconf
$Partial = { kind = "int"; min = 1 }
$Port = @type $Partial
max = $Port.max  // null
```

Two types are **the same** if their type data is the same: every entry has the same value, the items of an array are in the same order, and the order of the keys in a block does not matter. An integer and a float are never the same value, so `@type 1` and `@type 1.0` are different types.

---

## Built-in types

| Type | Matches | Details of its own | Contents |
| --- | --- | --- | --- |
| [any](#any) | Any value | `values` | |
| [string](#string) | A string | `min`, `max`, `values` | |
| [number](#number) | An integer or a float | `min`, `max`, `values` | |
| [int](#int) | An integer | `min`, `max`, `values` | |
| [float](#float) | A float | `min`, `max`, `values` | |
| [boolean](#boolean) | `true` or `false` | `values` | |
| [array](#array) | An array | `min`, `max`, `unique` | Items |
| [block](#block) | A block | `min`, `max`, `strict` | Values of keys |
| [self](#self) | The block type it is in | | |
| [word](#word) | A word, as an argument of a [declared](#declare) directive | | |
| [void](#void) | Nothing | | |

`min` and `max` are numbers or `null`, are inclusive, and are `null` by default, which means no limit. A `min` that is greater than `max` is an error. Except for the numeric types, they limit the length of the value, which is counted in the same way as [len()](./builtins.md#len), so they MUST be integers and MUST NOT be negative.

`values` is an array of allowed values, or `null` for no such list, which is the default. Each one MUST be a primitive that matches the type, including its other details. Values are compared in the same way as [eq()](./builtins.md#eq).

### any

Matches any value.

```bconf
$modes = ["dev", 1, null]
$Mode = @type any : { values = $modes }

@schema { mode = $Mode; extra ?= @type any }
mode = 1

// INVALID: 2 is not in the list.
mode = 2
```

### string

Matches a [string](./spec.md#strings). `min` and `max` limit its number of characters.

```bconf
$Region = @type string : { min = 2; max = 10 }

// INVALID: "a" is shorter than `min`.
$Invalid = @type string : { min = 2; values = ["a", "eu"] }
```

### number

Matches an [integer or a float](./spec.md#integers-and-floats). `min` and `max` limit its value.

```bconf
@schema { ratio = @type number : { min = 0; max = 1 } }
ratio = 0.5

// INVALID: The ratio is greater than `max`.
ratio = 2
```

### int

Matches an [integer](./spec.md#integers-and-floats), and never a float such as `1.0`. `min` and `max` limit its value.

```bconf
@schema { port = @type int : { min = 1; max = 65535 } }
port = 8080

// INVALID: 1.0 is a float.
port = 1.0
```

### float

Matches a [float](./spec.md#integers-and-floats), and never an integer such as `1`. `min` and `max` limit its value.

```bconf
@schema { scale = @type float }
scale = 1.0

// INVALID: 1 is an integer.
scale = 1
```

### boolean

Matches `true` or `false`.

```bconf
@schema { debug = @type boolean }
debug
```

### array

Matches an [array](./spec.md#arrays). `min` and `max` limit its number of items.

If **`unique`** is `true`, no two items can be equal. Items are compared in the same way as [eq()](./builtins.md#eq), so blocks and arrays are never equal. The default is `false`.

The name `array` lists no items, and its contents are `any` unless others are given. An array written as a type lists the type of each item, and has no contents unless they are given:

- `<type>` is the type of the item at that position. The item is required.
- `...<type>` adds everything that another array type lists, followed by its contents. No item or spread can come after a spread of a type that has contents.

Contents that are given after the array replace the ones that a spread adds. If there are no contents, the array cannot have more items than the type lists.

A `max` that is less than the number of items the type lists is an error. If there are no contents, a `min` that is greater than that number is an error too.

```bconf
$Point = @type [@type number, @type number]
$Labeled = @type [@type string, ...$Point]              // A string and two numbers
$Command = @type [@type string, ...@type array :: int]  // A string, then any number of integers
$Ids = @type array : { unique } : int

@schema { at = $Point; ids = $Ids }
at = [1, 2.5]
ids = [1, 2]

// INVALID: There are more items than $Point lists.
at = [1, 2, 3]

// INVALID: Only an array type can be spread into an array type.
$Invalid = @type [...@type string]
```

In [type data](#type-data), `items` is an array with the type of each listed item, and `contents` is the type of every item after those.

```bconf
$Command = @type ["run"] :: @type boolean

// $Command is the same as:
$Command = {
    kind = "array"
    items = [{ kind = "literal"; value = "run"; desc = null; default = null; examples = []; deprecated = false }]
    contents = {
        kind = "boolean"
        values = null
        desc = null
        default = null
        examples = []
        deprecated = false
    }
    min = null
    max = null
    unique = false
    desc = null
    default = null
    examples = []
    deprecated = false
}
```

### block

Matches a [block](./spec.md#blocks). `min` and `max` limit its number of keys.

A type **describes** a key if it lists it by name, has a [pattern key](#pattern-keys) that matches it, or has contents. By default, a block still matches if it has keys that its type does not describe. If **`strict`** is `true`, it does not. This only applies to the block itself, and not to the blocks inside it.

The name `block` lists no keys. A block written as a type can contain the following, along with comments and empty statements. Anything else is an error.

- `key = <type>` is a required key.
- `key ?= <type>` is an optional key. If the key is present, its value MUST match. `null` is a value, so it only matches if the type allows it.
- `"x-${<type>}" = <type>` is a [pattern key](#pattern-keys).
- `...<type>` adds everything that another block type lists, and its contents if it has any. Its details are not added.
- `$name = <value>` assigns a [variable](./spec.md#variables), with any assignment operator. It is not part of the type, and follows the usual rules for the [scope](./spec.md#scopes) of a block.

Each key MUST be a single bare or quoted key, with no dots or array indexes, and MUST have a type. If a key is listed more than once, including by a spread, the last one replaces the others, and decides whether the key is optional. The same applies to the contents that spreads add, and contents that are given after the block replace them.

If more keys are required than `max` allows, the type is an error.

```bconf
$Server = @type {
    $Text = @type string : { min = 1 }
    host = $Text
    port ?= @type int
    tls ?= { cert = $Text; key = $Text }
}

$NamedServer = @type {
    ...$Server
    name = @type string
    port = @type $Server.keys.port : { min = 1 }  // Now required
}

$StrictServer = @type $Server : { strict }
@schema { server = $StrictServer }
server = { host = "localhost" }

// INVALID: $StrictServer does not describe `prot`.
server.prot = 8080

// INVALID: Every key needs a type. Here, `debug` is not shorthand for `debug = true`.
$Invalid = @type { debug }

// INVALID: $Server is a type. Its keys are added by spreading the type itself.
$Invalid = @type { ...$Server.keys }
```

In [type data](#type-data), a block type has these entries:

- **`keys`** is a block with the type of each key that is listed by name.
- **`optional`** is an array with the names of the optional keys, sorted in the same order as the result of [keys()](./builtins.md#keys).
- **`patterns`** is an array with a block for each [pattern key](#pattern-keys), in the order they were listed.
- **`contents`** is the type of every other key, or `null`.

```bconf
$Server = @type { port ?= @type int; ...@type block :: string }

// $Server is the same as:
$Server = {
    kind = "block"
    keys = {
        port = {
            kind = "int"
            min = null
            max = null
            values = null
            desc = null
            default = null
            examples = []
            deprecated = false
        }
    }
    optional = ["port"]
    patterns = []
    contents = {
        kind = "string"
        min = null
        max = null
        values = null
        desc = null
        default = null
        examples = []
        deprecated = false
    }
    min = null
    max = null
    strict = false
    desc = null
    default = null
    examples = []
    deprecated = false
}
```

#### Pattern keys

A quoted key of a block type that has a type embedded in it is a **pattern key**. It describes every key that matches the pattern and is not listed by name.

Each embedded value is evaluated. A block MUST be type data that only matches strings: a [string](#string), a [literal type](#literal-types) with a string, or a [union](#unions) of these. A primitive becomes text, as it does in any [string](./spec.md#strings). A key that only has primitives embedded in it is not a pattern key.

A key matches a pattern if it can be divided into consecutive parts, so that each part is equal to the text or matches the type at that position. A part can be empty if its type allows an empty string.

- A pattern key is always written with `=`. It never requires a key to exist, so `?=` is an error.
- If a key matches several pattern keys, its value MUST match the type of every one of them.
- Two pattern keys are the same if they have the same text and the [same](#type-data) types in the same order. Listing the same pattern key again replaces the earlier one, and keeps its position.

In [type data](#type-data), each block in `patterns` has two entries. `key` is an array with the parts of the pattern in order, where text is a string and a type is its type data. Text between two types is always a single string, and empty text is left out. `type` is the type of the keys that match.

```bconf
$prefix = "x"
$Region = @type ("eu" | "us")

$Headers = @type {
    "${$prefix}-${@type string}" = @type string  // Keys that start with "x-"
    "${$Region}-port" = @type int                // "eu-port" and "us-port"
}

@schema $Headers
x-trace = "abc"
eu-port = 1

// INVALID: The value must be a string.
x-count = 1

// INVALID: Only types that match strings can be embedded in a key.
$Invalid = @type { "x-${@type int}" = @type string }
```

### self

Matches whatever the nearest block type around it matches. A variable cannot be used inside its own type, because it is not declared yet, so `self` is used instead.

When the type is used inside another type, `self` still means the block type it is in. When the type is spread into another block type, or [built on](#building-on-a-type), `self` means the new type, just as if it had been written out in full. A `self` that has no block type around it cannot be checked, so using it in a [schema](#schema) is an error.

```bconf
$Node = @type {
    value = @type int
    children ?= @type array :: self
}

// All of the children are a $NamedNode too, so they need a name.
$NamedNode = @type { ...$Node; name = @type string }

@schema { node = $NamedNode }
node = { value = 1; name = "a"; children = [{ value = 2; name = "b" }] }

// INVALID: The child has no name.
node = { value = 1; name = "a"; children = [{ value = 2 }] }
```

### word

Matches an argument of a directive that is written as a [word](./spec.md#words). It is meant for describing the arguments of a [declared](#declare) directive. No value matches it, so it matches nothing in a schema or as an argument of a modifier.

### void

Matches nothing. It is meant for describing a [declared](#declare) directive that does not produce a result. No value matches it, including `null`.

---

## Literal types

A primitive used as a type is a **literal type**, which only matches that value. Values are compared in the same way as [eq()](./builtins.md#eq). A literal type only has the [details](#details) of every type.

A literal type is never a default. It only says what matches.

```bconf
$Version = @type 2 : { desc = "The version of the format" }

@schema {
    version = $Version
    kind = "server"
    parent = null
    port ?= 8080  // Can be left out, but can only be 8080
}

version = 2
kind = "server"
parent = null

// INVALID: Only 8080 matches.
port = 80
```

In [type data](#type-data), `value` is the value.

```bconf
$Mode = @type "dev"

// $Mode is the same as:
$Mode = { kind = "literal"; value = "dev"; desc = null; default = null; examples = []; deprecated = false }
```

---

## Unions

A [resolver](./spec.md#resolvers) written as a type is a **union**. Each branch is a type, and a value matches if it matches at least one of them. The resolver is not resolved to one of its branches, so they cannot have conditions. A union only has the [details](#details) of every type.

A resolver with a single branch is the type of that branch.

A resolver that is not written as a type is resolved as usual. This includes one that is assigned to a variable without `@type`.

```bconf
$Mode = @type ("dev" | "prod") : { default = "dev" }
$Timeout = @type (@type number : { min = 0 } | null)

$Address = @type (
    | { kind = "tcp"; port = @type int }
    | { kind = "unix"; path = @type string }
)

@schema { mode ?= ($Mode | "staging"); timeout = $Timeout; address = $Address }
timeout = null
address = { kind = "unix"; path = "/run/app.sock" }

// INVALID: Neither branch matches.
address = { kind = "tcp"; port = "80" }

// INVALID: A branch of a union cannot have a condition.
$Invalid = @type (true => "dev" | "prod")
```

In [type data](#type-data), `types` is an array with the type of each branch, in order. Unions inside a union are kept.

```bconf
$Switch = @type ("on" | @type boolean)

// $Switch is the same as:
$Switch = {
    kind = "union"
    types = [
        { kind = "literal"; value = "on"; desc = null; default = null; examples = []; deprecated = false },
        { kind = "boolean"; values = null; desc = null; default = null; examples = []; deprecated = false },
    ]
    desc = null
    default = null
    examples = []
    deprecated = false
}
```

---

## @schema

Syntax: `@schema <type> [: details] [: contents]`

Returns: `void`

Requires the block it is written in to match a [type](#type). At the top level of a file, that is the whole file. The arguments are written in the same way, and follow the same rules, as for `@type`.

```bconf
$Server = @type { host = @type string; port ?= @type int }

@schema { server = $Server; debug ?= @type boolean } : { strict }

server = {
    host = "localhost"
    port = 8080
}

// INVALID: The port must be an integer.
server.port = "8080"

// INVALID: The schema is strict, and does not describe `sever`.
sever = { host = "localhost" }
```

`@schema` only accepts or rejects a document. It never changes the output.

### When schemas are checked

Schemas are only checked if the application turns checking on.

- **When checking is off**, which is the default, `@schema` does nothing and its arguments are not evaluated. Implementations MAY warn that a document has schemas that were not checked.
- **When checking is on**, a block that does not match its schema is an error.

When checking is on, the schemas in the file that the application resolves MUST be checked. Implementations MAY skip the schemas in the files that it imports, at any depth, and SHOULD let the application choose whether they are checked. A skipped schema behaves as if checking were off.

All schemas that are checked are checked together, in one step after the whole document has been evaluated, including the files it imports. The arguments of an `@schema` are evaluated where it is written, so the variables it uses MUST already be declared, and changing them later has no effect. Each block is compared with its type as the block is after the evaluation:

- Changes made after the `@schema` are included, such as through a [dotted key](./spec.md#dotted-keys). Apart from the variables it can use, it does not matter where in the block the `@schema` is written.
- Only the values of the block are checked, not the variables declared in it.
- A block that has several schemas MUST match all of them. Each one is checked by itself, so a strict schema does not take the keys from other schemas into account.
- An `@schema` in a [resolver](./spec.md#resolvers) branch that is never reached is not checked.

A schema belongs to the block it is written in. A copy of that block does not have the schema. Changes to that same block from elsewhere are checked, such as `server.port = 8080`. If the block is replaced, the original is still checked and the new block is not.

```bconf
$Server = @type { host = @type string; port ?= @type int }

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
@schema { port = @type int }
port = 8080

// --- main.bconf
$base = @import "./base.bconf"
@schema { port = @type int }

...$base

// INVALID: Only an error because of the @schema in this file.
port = "8080"
```

---

## @declare

Syntax: `@declare <kind> <name> [: details] [: contents]`

Returns: `void`

Declares a custom [modifier](./spec.md#modifiers) or [directive](./spec.md#directives) that the application provides, and how it is called.

- **`kind`** is the word `modifier` or `directive`.
- **`name`** is the name it is called by, without the `@` of a directive. It is written as a word, and MUST be a valid name for a modifier or directive.
- **`details`** and **`contents`** are written in the same way as for [`@type`](#type).

A declaration is not a type. It describes something the application provides, not a value, so it cannot be used inside a type or with `@schema`.

```bconf
// secret("db/password")
@declare modifier secret : {
    desc = "Reads a secret from the vault."
    params = [
        { name = "path"; type = @type string },
        { name = "version"; type = @type int; optional },
    ]
    returns = @type string
}

// @deny ssh ftp
@declare directive deny : { returns = @type void } : word

// INVALID: Only a modifier or a directive can be declared.
@declare int Port : { min = 1 }
```

### Details of a declaration

| Detail | Default | Description |
| --- | --- | --- |
| `desc` | `null` | A description for people, as a string. |
| `deprecated` | `false` | `true` if it should no longer be used. |
| `params` | `[]` | An array with a block for each parameter, in order. |
| `returns` | `@type any` | The type of what it produces. |
| `discardable` | `false` | `true` for a directive that is [discardable](./spec.md#discardable-results). A modifier does not have this detail. |

A parameter has these details:

| Detail | Default | Description |
| --- | --- | --- |
| `name` | `null` | The name of the parameter, for people. |
| `type` | `@type any` | The type of the argument. |
| `optional` | `false` | `true` if the argument can be left out. An optional parameter MUST NOT come before a required one. |

`returns` and the `type` of a parameter MUST be [type data](#type-data). The `returns` of a modifier MUST NOT be `void`, because a modifier always produces a value.

The [contents](#contents) of a declaration are the type of every argument after its parameters. Without contents, there cannot be any.

For a directive, the type [word](#word) matches any argument that is written as a word. Every other type matches the value of the argument, so `8080` matches both `word` and `int`. For a directive, `returns = @type void` means that it produces no result, and `returns = @type null` means that it produces an explicit `null`.

```bconf
// @run npm install "--prefix=dist"
@declare directive run : {
    params = [{ name = "program"; type = @type word }]
    returns = @type void
} : (@type word | @type string)

// INVALID: The resolver is resolved to "a", which is not type data.
@declare modifier letter : { returns = ("a" | "b") }
```

### Ambient declarations

Declarations are **ambient**: they describe the environment that the whole document is evaluated in, not the block they are written in. The declarations of a document are every `@declare` in it and in every file it imports. They are not part of any value, so they are not affected by what a file exports or by what is done with the block that `@import` returns. An `@declare` in a [resolver](./spec.md#resolvers) branch that is never reached does not count.

A declaration never changes how a document is evaluated. It does not create the modifier or directive, so a call to a declared one that the application does not provide is still an error, and a call to one that the application provides but nothing declares is not.

Like `@schema`, `@declare` does nothing and its arguments are not evaluated unless the application turns [checking](#when-schemas-are-checked) on, and it is skipped in the same files as `@schema`. When it is checked:

- its arguments are evaluated where the `@declare` is written, so the variables it uses MUST already be declared;
- a declaration that does not follow the rules above is an error;
- two declarations of the same kind with the same name MUST have the same [declaration data](#declaration-data).

Implementations SHOULD let an application supply declaration data together with each custom modifier and directive it provides. The built-in modifiers and directives are defined by this specification and are not declared.

### Declaration data

A declaration has the same structure in every implementation, in the same way as [type data](#type-data). It has a `kind`, which is `"modifier"` or `"directive"`, its `name`, every one of its details, including the ones that still have their default, and its `contents`, which are `null` if there are none. Each parameter is also stored with every one of its details, and each type as its type data.

```bconf
// The `deny` declaration above is:
$deny = {
    kind = "directive"
    name = "deny"
    desc = null
    deprecated = false
    params = []
    returns = { kind = "void"; desc = null; default = null; examples = []; deprecated = false }
    discardable = false
    contents = { kind = "word"; desc = null; default = null; examples = []; deprecated = false }
}
```

If declaration data was not created by `@declare`, entries that are missing from it have their defaults, except for `kind` and `name`, which are required. Using a block that is not valid declaration data as a declaration is an error.
