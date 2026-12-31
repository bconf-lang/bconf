# bconf type structure

This file defines the structure of a [type](./types.md) and of a [declaration](./types.md#declare). Both are blocks of plain data, and have the same structure in every implementation.

[`@type`](./types.md#type) is a shorter way to write a type. The same block can also be written by hand, stored in another format such as JSON, or created by an application, and can be used to check data that did not come from a bconf document. How an application reads or supplies types is up to the implementation.

**[meta-schema.bconf](./meta-schema.bconf)** is a supporting description of both structures, written with bconf types, so it also describes itself. It exports `$Type` and `$Declaration`. If it conflicts with the other files, the other files take precedence. The built-in type [type](./types.md#type-1) matches any [valid type](#valid-types).

The [conventions](./spec.md#conventions) of spec.md apply to this file.

```bconf
$Tags = @type array : { min = 1 } : string

// $Tags is the same as:
$Tags = {
    kind = "array"
    contents = { kind = "string" }
    min = 1
}
```

---

## Structure of a type

A type is a block of the entries in this section. Every type has these entries:

| Entry | Default | Description |
| --- | --- | --- |
| `kind` | Required | What kind of type it is, as a string. |
| `desc` | `null` | The [details](./types.md#details) that every type has. |
| `default` | None | |
| `examples` | `[]` | |
| `deprecated` | `false` | |

The `kind` alone decides which other entries it has:

| `kind` | Entry | Default | Description |
| --- | --- | --- | --- |
| `"any"`, `"boolean"` | `values` | `null` | A detail of [any](./types.md#any) and [boolean](./types.md#boolean). |
| `"string"`, `"number"`, `"int"`, `"float"` | `min` | `null` | The details of [string](./types.md#string), [number](./types.md#number), [int](./types.md#int), and [float](./types.md#float). |
| | `max` | `null` | |
| | `values` | `null` | |
| `"array"` | `items` | `[]` | An array with the type of each item that is listed, in order. |
| | `contents` | `@type any` | The type of every item after those, or `null` if there cannot be any. |
| | `min` | `null` | The details of [array](./types.md#array). |
| | `max` | `null` | |
| | `unique` | `false` | |
| `"block"` | `keys` | `{}` | A block with the type of each key that is listed by name. |
| | `optional` | `[]` | An array with the names of the optional keys. |
| | `patterns` | `[]` | An array with a block for each [pattern key](./types.md#pattern-keys), in order. |
| | `contents` | `null` | The type of every other key, or `null` if there is none. |
| | `min` | `null` | The details of [block](./types.md#block). |
| | `max` | `null` | |
| | `strict` | `false` | |
| `"literal"` | `value` | Required | The value that a [literal type](./types.md#literal-types) matches, as a primitive. |
| `"union"` | `types` | Required | An array with the type of each branch of a [union](./types.md#unions), in order. A union inside a union is kept. |
| `"type"`, `"semver"`, `"self"`, `"word"`, `"void"` | None | | |

A type inside another type has this structure too.

Each name in `optional` MUST be in `keys`, and MUST NOT be listed more than once. `@type` sorts them in the same order as the result of [keys()](./builtins.md#keys).

Each block in `patterns` has two entries, which are both required:

- **`key`** is an array with the parts of the pattern in order, where text is a string. There MUST be at least one type, and each one MUST only match strings. Text MUST NOT be empty or directly follow other text.
- **`type`** is the type of the keys that match.

Two blocks in `patterns` MUST NOT have the same `key`.

```bconf
$Mode = @type ("dev" | @type string : { min = 5 })

// $Mode is the same as:
$Mode = {
    kind = "union"
    types = [{ kind = "literal"; value = "dev" }, { kind = "string"; min = 5 }]
}

$Command = @type ["run"] :: boolean

// $Command is the same as:
$Command = {
    kind = "array"
    items = [{ kind = "literal"; value = "run" }]
    contents = { kind = "boolean" }
}

$Server = @type {
    host = @type string
    port ?= @type int
    "x-${@type string}" = null
} : { strict }

// $Server is the same as:
$Server = {
    kind = "block"
    keys = { host = { kind = "string" }; port = { kind = "int" } }
    optional = ["port"]
    patterns = [{ key = ["x-", { kind = "string" }]; type = { kind = "literal"; value = null } }]
    strict = true
}
```

### Default entries

An entry that is equal to its default means the same as one that is left out. `@type` MUST leave out every entry that is equal to its default, including in the types inside the type, so that the same type is always the same block. An entry is equal to its default if the two are [the same value](#same-types), so an empty array is equal to `[]`.

`default` has no default, so `@type` only leaves it out if it was not written. `default = null` means that the application uses `null`.

[Reading a key that does not exist](./spec.md#variable-paths) is an error, and an entry that was left out does not exist. A [spread](./spec.md#spreads) can add a value for it:

```bconf
$Port = @type int : { min = 1; max = null }

// $Port is the same as:
$Port = { kind = "int"; min = 1 }

$limits = { max = 65535; ...$Port }
highest = $limits.max  // 65535

// INVALID: $Port has no entry named `max`.
highest = $Port.max
```

### Valid types

A type is valid if it has every required entry, has no entries that are not listed above, and describes a type that `@type` allows. For example, a `min` that is greater than `max` is not valid. Using a block that is not a valid type as a type is an error.

A block that is written directly where a type is expected lists [keys](./types.md#block), so its entries are never read as the entries of a type. A type that is written by hand is used there through any other expression, such as a variable.

```bconf
$Port = { kind = "int"; min = 1 }

@schema { port = $Port }
port = 8080

// INVALID: `int` has no entry named `minimum`.
$data = { kind = "int"; minimum = 1 }
$Invalid = @type $data

// INVALID: `optional` lists a key that is not in `keys`.
$data = { kind = "block"; optional = ["port"] }
$Invalid = @type $data
```

A whole file can be a type too:

```bconf
// --- port.bconf
@schema type

kind = "int"
min = 1
max = 65535

// --- main.bconf
$Port = @import "./port.bconf"
@schema { port = $Port }

port = 8080
```

### Same types

Two types are **the same** if they have the same entries with the same values, without their [default entries](#default-entries). Values are the same in the following cases:

- Two blocks are the same if they have the same keys, and the value of each key is the same. The order of the keys does not matter.
- Two arrays are the same if they have the same items in the same order.
- Two primitives are the same if they have the same type and value. An integer and a float are never the same, so `@type 1` and `@type 1.0` are different types.

Two [declarations](#structure-of-a-declaration) are compared in the same way.

---

## Structure of a declaration

A declaration is a block with these entries:

| Entry | Default | Description |
| --- | --- | --- |
| `kind` | Required | `"modifier"` or `"directive"`. |
| `name` | Required | The name it is called by, as a string. |
| `desc` | `null` | The [details](./types.md#details-of-a-declaration) of the declaration. |
| `deprecated` | `false` | |
| `params` | `[]` | |
| `returns` | `@type any` | |
| `discardable` | `false` | Only for the kind `"directive"`. |
| `contents` | `null` | The type of every argument after the parameters, or `null` if there cannot be any. |

Each block in `params` has these entries:

| Entry | Default | Description |
| --- | --- | --- |
| `name` | `null` | The [details](./types.md#details-of-a-declaration) of the parameter. |
| `type` | `@type any` | |
| `optional` | `false` | |

The [same rule](#default-entries) applies to default entries: an implementation that provides a declaration as data MUST leave out every entry that is equal to its default, including in its parameters and types.

```bconf
// @declare directive deny : { returns = @type void } : word
$deny = {
    kind = "directive"
    name = "deny"
    returns = { kind = "void" }
    contents = { kind = "word" }
}
```

A declaration is valid if it has every required entry, has no entries that are not listed above, and follows the rules for [declarations](./types.md#declare). An invalid declaration [does not have to be an error](./types.md#ambient-declarations). An entry that is left out has its default.
