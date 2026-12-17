# bconf built-ins

This file defines the built-in directives and modifiers of bconf. An implementation MUST provide all of them. It MAY let applications replace a built-in with a custom directive or modifier of the same name, in which case the rules for that built-in do not apply to the replacement. The [conventions](./spec.md#conventions) of spec.md apply to this file.

## Notation

Signatures use `name: type` for an argument with its type. A `?` after a name marks an optional argument. `...` marks any number of arguments. `|` separates alternatives. `T []` is an array of `T`, and `[key: string, value: any]` is an array with exactly those items. The type names are `any`, `string`, `integer`, `float`, `number` (an integer or a float), `boolean`, `null`, `block`, and `array`. In the syntax of a directive, `<...>` is a required argument and `[...]` is an optional one.

A call to a built-in MUST have every required argument, and MUST NOT have more arguments than its syntax allows.

```bconf
// INVALID: eq() takes two arguments.
invalid1 = eq(1)
invalid2 = eq(1, 1, 1)
```

---

## Directives

### @bconf

Syntax: `@bconf <options: block>`

Returns: nothing (the directive produces no result)

Sets options for the file it is written in. The options only apply to that file, so they have no effect on the files it imports or on a file that imports it.

The `options` argument MUST be a block, or a dynamic value that resolves to one. The following keys are valid. Any other key is an error.

#### version

The version of this specification that the file is written for. If the implementation does not support that version, it MUST report an error. Implementations SHOULD document which versions they support.

The version MUST be a string in the form `major.minor` or `major.minor.patch`. Leaving out the patch number is the same as writing `0`, so `"0.6"` and `"0.6.0"` are the same version.

Like any other directive, `@bconf` is evaluated where it is written, so everything before it has already been evaluated when the version is checked.

```bconf
@bconf { version = "0.6.1" }

// INVALID: Assuming the implementation does not support version 99.0.
@bconf { version = "99.0" }

// INVALID: The version must be a string.
@bconf { version = 0.6 }

// INVALID: `name` is not an option.
@bconf { name = "app" }
```

### @import

Syntax: `@import <path: string> [selection: block]`

Returns: `block`

Evaluates another bconf file and returns a block with its resolved values and its `@export` variables. Importing with no selection block returns all of them, and a selection block controls which values and variables are returned.

Like any other [directive](./spec.md#directives), `@import` adds nothing to the document by itself. A [spread](./spec.md#spreads) of the returned block adds its values, but never its variables. Both can be read from a variable that the block is assigned to.

```bconf
// Adds every value in the file.
...@import "./base.bconf"

// Reads values and variables from the file without adding anything.
$base = @import "./base.bconf"
server.host = $base.$host

// INVALID: Nothing uses the returned block.
@import "./base.bconf"
```

The `path` argument is the file to import, given as a file path or a URL. It MUST be a string, or a dynamic value that resolves to one. If the file does not exist or cannot be loaded, the import fails. See [Import paths](#import-paths) for the supported forms and how relative paths work, and [Remote files](#remote-files) for importing over HTTP and HTTPS.

The referenced file is evaluated in complete isolation. Its variables, directives, and other dynamic expressions are resolved within that file's own scope and have no effect on the current document, and it does not inherit anything from the scope the `@import` is called in.

A file cannot import itself, either directly or through the files it imports. For example, if `a.bconf` imports `b.bconf`, and `b.bconf` imports `a.bconf`, the import fails.

This specification does not limit how deeply imports can be nested. An implementation MAY have a configurable limit, which SHOULD have a default. An import that exceeds the limit fails.

A file that is imported more than once is evaluated each time. An implementation MAY keep the content of a file, in any form, to avoid loading it or reading its syntax again, but MUST NOT use what it kept if the file has changed. How it detects changes is up to the implementation. Remote files have [their own caching rule](#remote-files).

#### Import paths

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
- **Anything else**, such as a string passed directly to an implementation: the implementation chooses the base location. For example, it could accept one as an option, default to the current working directory or the directory of the running program, or use the page's URL when running in a browser. Implementations SHOULD document what they choose.

```bconf
// --- /app/config/main.bconf (base location: /app/config)
...@import "./shared/base.bconf"            // /app/config/shared/base.bconf
...@import "/etc/app.bconf"                 // /etc/app.bconf
...@import "file:///etc/app.bconf"          // /etc/app.bconf
...@import "https://example.com/app.bconf"  // https://example.com/app.bconf

// --- /app/config/shared/base.bconf (base location: /app/config/shared)
...@import "./colors.bconf"                 // /app/config/shared/colors.bconf

// --- A string passed to an implementation, with /srv chosen as the base location
...@import "./base.bconf"                   // /srv/base.bconf
```

This specification does not define how an implementation receives documents. It MAY accept file paths, URLs, strings, or anything else, as long as each document has a base location.

#### Remote files

A **remote file** is a file imported from an `http:` or `https:` URL. Implementations MUST support both. Once loaded, a remote file is treated like any other imported file.

How a remote file is fetched is up to the implementation, including request headers, authentication, timeouts, and retries. An implementation MAY cache remote files and decide how long a cached copy is used, even if the file has since changed on the server. It MAY also let applications restrict remote files, for example to certain hosts. Importing a file that is not allowed is an error.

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

#### Selection block

The selection block is an allowlist. It MUST be written as a literal block, not a variable or other dynamic value. It MAY contain any mix of the following, along with comments and empty statements. Anything else is an error.

- **Value selections**: a single bare or quoted key, selecting that top-level value. Dotted keys and array indexes are not allowed. A quoted key MAY contain embedded values, which are resolved in the scope where the `@import` is called.
- **Variable selections**: `$name` or `$$name`, selecting that exported variable. Only variables exported by the file can be selected.
- **A rest binding**: `...$name`, described in the next section.

Items are selected by name. A selection block cannot rename an item, change its value, or select a nested value. Selecting a value or variable that the file does not provide is an error.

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

#### Rest binding

A selection block MAY end with a **rest binding**: `...` followed by a variable key, such as `...$rest` or `...$$rest`. The rest captures everything that the selection did not take: both the remaining values and the remaining exported variables.

- The rest name MUST be a variable key. A bare or quoted name is invalid.
- The rest MUST be the last item in the selection block and MAY appear at most once.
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

### @export

Syntax: `@export <variables: block>`

Returns: nothing (the directive produces no result)

Exports variables from the current file so that other files can import them. `@export` MAY be used in any block, and always exports from the file as a whole.

The `variables` argument MUST be written as a literal block, not a variable or other dynamic value. It MAY contain the following, along with comments and empty statements. Anything else is an error.

- **A standalone variable key**, such as `$host`, exports the variable of that name from the scope where `@export` is called. It is an error if that variable does not exist. It MUST be a single variable key, so dotted keys and array indexes, such as `$cfg.host` or `$ports[0]`, are not allowed.
- **A variable assignment**, such as `$name = "value"`, exports a new variable with that name and value. Every form of assignment counts, including `$name << "value"`, `$name.key = "value"`, and `$name { ... }`. The new variable exists only inside the `@export` block, so later statements in the block can use it but the rest of the file cannot.

Inside `@export`, a standalone key is not shorthand for `true`. The value `true` is only exported by an explicit assignment, such as `$host = true`.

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
    $localhost = $host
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

// VALID: The nested value is assigned to a variable.
@export { $cfg_host = $cfg.host }
```

### @type

Syntax: `@type <type> [: layout]`

Returns: `block`

Describes what a value can be, or describes a custom modifier or directive. This directive is defined in [types.md](./types.md#type).

### @schema

Syntax: `@schema <type> [: layout] [options: block]`

Returns: nothing (the directive produces no result)

Requires the block it is written in to match a type. This directive is defined in [types.md](./types.md#schema).

---

## Modifiers

### ref()

Syntax: `ref(key: string)`

Returns: `any`

Looks up a value in the current document by key path and returns a [copy](./spec.md#terminology) of it. The argument MUST be a string formatted as a valid bconf key path, including dotted keys, array indexes, and variable keys. It always searches from the root of the document, so key paths are always absolute to the root of the document. A block or array that is still being assigned can be only partly filled in (see [Evaluation Order](./spec.md#evaluation-order)). `null` is considered a defined value and is returned as-is.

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

### defined()

Syntax: `defined(key: string)`

Returns: `boolean`

Checks whether a value has been assigned at the given key path at the time of the call. The argument MUST be a string formatted as a valid bconf key path, including dotted keys, array indexes, and variable keys. Like [ref()](#ref), it always searches from the root of the document. Returns `true` if any value, including `null`, has been assigned at that path, and `false` if the key does not exist. Fails if the string is not a valid key path.

```bconf
server.port = 8080
server.timeout = null

has_port    = defined("server.port")     // true
has_timeout = defined("server.timeout")  // true: null is a valid value
has_host    = defined("server.host")     // false: key does not exist

// INVALID: Not a valid key path.
invalid = defined("server..host")
```

### env()

Syntax: `env(name: string, fallback?: string)`

Returns: `string`

Reads an environment variable by name and returns its value as a string. If the environment variable is not set, the optional second argument is returned instead. A variable set to an empty string counts as set. Fails if the environment variable is not set and no fallback is given, or if either argument is not a string.

```bconf
// Reads the APP_ENV environment variable.
environment = env("APP_ENV")

// Uses "8080" if PORT is not set.
port = int(env("PORT", "8080"))

// INVALID: Assuming `INVALID_NAME` does not exist.
$env = env("INVALID_NAME")
```

### string()

Syntax: `string(arg: boolean | number | null | string)`

Returns: `string`

Converts the argument to its string representation. The argument MUST resolve to a primitive value: blocks and arrays are always invalid.

The conversion rules are:

- `string`: returned as-is.
- `integer`: the base-10 string representation. Negative numbers keep their `-` sign, and a leading `+` sign is dropped (for example, `-17` gives `"-17"`, and `+17` gives `"17"`).
- `float`: the shortest base-10 digits that round-trip to the same float, choosing the closest to its value if there are several. The result is always in decimal form and never uses an exponent, so zeros are added where needed (for example, `1e21` gives `"1000000000000000000000.0"`, and `1e-7` gives `"0.0000001"`). There is always at least one digit after the decimal point (for example, `5.0` gives `"5.0"`). Negative numbers keep their `-` sign, and a leading `+` sign is dropped.
- `true` gives `"true"`, and `false` gives `"false"`.
- `null` gives `"null"`.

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

### number()

Syntax: `number(arg: boolean | number | string)`

Returns: `number`

Converts the argument to a number. Blocks, arrays, and `null` are always invalid. The conversion rules are:

- `number`: returned as-is.
- `true` gives `1`, and `false` gives `0`.
- `string`: MUST strictly follow [integer](./spec.md#numbers) or [float](./spec.md#numbers) syntax, which decides the type of the result. Any character that is not valid in a bconf number literal is invalid, including surrounding whitespace.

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

### int()

Syntax: `int(arg: boolean | number | string)`

Returns: `integer`

Converts the argument to an integer. Blocks, arrays, and `null` are always invalid. The conversion rules are:

- `integer`: returned as-is.
- `true` gives `1`, and `false` gives `0`.
- `string`: MUST strictly follow [integer](./spec.md#numbers) syntax. A string in float syntax is invalid, even if its value is whole (for example, `"3.0"` or `"1e3"`). A string that is converted to a float first is truncated like any other float, as in `int(float("3.14"))`.
- `float`: the value is truncated toward zero. Fails if the result is outside the [range of an integer](./spec.md#range-and-precision).

```bconf
$pi = 3.14
a = int(true)     // 1
b = int(false)    // 0
c = int(3.9)      // 3: truncated, not rounded
d = int(-3.9)     // -3: truncated toward zero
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

### float()

Syntax: `float(arg: boolean | number | string)`

Returns: `float`

Converts the argument to a float. Blocks, arrays, and `null` are always invalid. The conversion rules are:

- `float`: returned as-is.
- `true` gives `1.0`, and `false` gives `0.0`.
- `string`: MUST strictly follow [integer](./spec.md#numbers) or [float](./spec.md#numbers) syntax. Either one is read directly as a float, so the range of an integer does not apply.
- `integer`: converted to its float representation (for example, `5` becomes `5.0`). An integer that a float cannot represent exactly is [rounded](./spec.md#range-and-precision).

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

### bool()

Syntax: `bool(arg: boolean | number | null | string)`

Returns: `boolean`

Converts the argument to a boolean. Blocks and arrays are always invalid. The conversion rules are:

- `boolean`: returned as-is.
- `null` gives `false`.
- `string`: an empty string gives `false`; any non-empty string gives `true`.
- `number`: `0` and `0.0` give `false`; any other number, including negative numbers, gives `true`.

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

### eq()

Syntax: `eq(a: any, b: any)`

Returns: `boolean`

Returns `true` if the two arguments are equal, and `false` otherwise.

If the two values are of different types, they are never equal and `false` is always returned. There is no implicit coercion. The one exception is an integer and a float, which are compared by their exact values without rounding either one, so `eq(1, 1.0)` returns `true`. Blocks and arrays are not comparable; any comparison involving a block or array always returns `false`.

```bconf
a = eq("hello", "hello")   // true
b = eq(1, 1)               // true
c = eq(true, true)         // true
d = eq(null, null)         // true
e = eq("1", 1)             // false: different types
f = eq(1, 2)               // false
g = eq(1, 1.0)             // true: numbers are compared by value

$cfg = { port = 8080 }
h = eq($cfg, $cfg)         // false: blocks are not comparable
```

### lt()

Syntax: `lt(a: number, b: number)`

Returns: `boolean`

Returns `true` if `a` is less than `b`. Both arguments MUST be numbers. An integer and a float are compared by their exact values, without rounding either one. Fails if either argument is not a number. There is no implicit coercion.

```bconf
a = lt(1, 2)    // true
b = lt(2, 2)    // false
c = lt(3, 2)    // false
d = lt(1, 1.5)  // true

// INVALID: Arguments must be numbers.
invalid = lt("1", 2)
```

### gt()

Syntax: `gt(a: number, b: number)`

Returns: `boolean`

Returns `true` if `a` is greater than `b`. Both arguments MUST be numbers. An integer and a float are compared by their exact values, without rounding either one. Fails if either argument is not a number. There is no implicit coercion.

```bconf
a = gt(3, 2)    // true
b = gt(2, 2)    // false
c = gt(1, 2)    // false
d = gt(2, 1.5)  // true

// INVALID: Arguments must be numbers.
invalid = gt(1, "2")
```

### not()

Syntax: `not(arg: boolean)`

Returns: `boolean`

Returns the logical negation of the argument. Fails if the argument is not a boolean.

```bconf
a = not(true)   // false
b = not(false)  // true

// INVALID: Argument must be a boolean.
invalid = not(1)
```

### all()

Syntax: `all(...args: boolean)`

Returns: `boolean`

Takes one or more boolean arguments and returns `true` if every argument is `true`. Fails if there are no arguments or if any argument is not a boolean.

```bconf
a = all(true, true, true)    // true
b = all(true, false, true)   // false

$flags = [true, true]
c = all(...$flags, true)     // true

// INVALID: All arguments must be booleans.
invalid = all(true, 1)
```

### some()

Syntax: `some(...args: boolean)`

Returns: `boolean`

Takes one or more boolean arguments and returns `true` if at least one argument is `true`. Fails if there are no arguments or if any argument is not a boolean.

```bconf
a = some(false, true, false)   // true
b = some(false, false, false)  // false

$flags = [false, false]
c = some(...$flags, true)      // true

// INVALID: All arguments must be booleans.
invalid = some(false, 0)
```

### coalesce()

Syntax: `coalesce(...args: any)`

Returns: `any`

Returns the first argument that does not resolve to `null`. Fails if there are no arguments or if all arguments resolve to `null`.

```bconf
a = coalesce(null, null, "fallback")  // "fallback"
b = coalesce("first", "second")       // "first"
c = coalesce(null, 42)                // 42

// INVALID: All arguments resolve to null.
invalid = coalesce(null, null)
```

### contains()

Syntax: `contains(source: string, value: string) | contains(source: array, value: any)`

Returns: `boolean`

Returns `true` if `source` contains `value`.

If `source` is a string, `value` MUST also be a string. Returns `true` if `value` is a substring of `source`. Fails if `value` is not a string.

If `source` is an array, `value` can be any value. Returns `true` if any element in the array is equal to `value`, using the same equality rules as [eq()](#eq). Because blocks and arrays are not comparable, passing a block or array as `value` when `source` is an array always returns `false`.

Fails if `source` is not a string or array.

```bconf
a = contains("hello world", "world")   // true
b = contains("hello world", "xyz")     // false

c = contains([1, 2, 3], 2)             // true
d = contains([1, 2, 3], 4)             // false
e = contains(["a", "b"], "a")          // true
f = contains([1.0, 2.0], 1)            // true: numbers are compared by value

$cfg = { port = 8080 }
g = contains([1, 2], $cfg)             // false: blocks are not comparable

// INVALID: source is a string but value is not.
invalid1 = contains("hello", 1)

// INVALID: source must be a string or array.
invalid2 = contains(42, "hello")
```

### len()

Syntax: `len(source: string | array)`

Returns: `integer`

Returns the number of Unicode code points in a string or the number of elements in an array. Fails if the argument is not a string or array.

```bconf
a = len("hello")           // 5
b = len("")                // 0
c = len([1, 2, 3])         // 3
d = len([])                // 0

// INVALID: Argument must be a string or array.
invalid = len(42)
```

### keys()

Syntax: `keys(arg: block)`

Returns: `string []`

Returns an array of strings containing the top-level keys of the block, sorted in ascending order by Unicode code point. Only the immediate keys of the block are included; keys from nested blocks are not traversed. Returns an empty array if the block has no keys. Fails if the argument is not a block.

```bconf
$cfg = { host = "localhost"; port = 8080; tls { enabled = true } }

k = keys($cfg)   // ["host", "port", "tls"]

// INVALID: Argument must be a block.
invalid = keys([1, 2, 3])
```

### values()

Syntax: `values(arg: block)`

Returns: `any []`

Returns an array of the values from the block, in the same order as [keys()](#keys). Only the immediate values are included. Nested blocks are included but not traversed. All returned values are [copies](./spec.md#terminology). Returns an empty array if the block has no keys. Fails if the argument is not a block.

```bconf
$cfg = { host = "localhost"; port = 8080; tls = { enabled } }

v = values($cfg)   // ["localhost", 8080, { enabled = true }]

// INVALID: Argument must be a block.
invalid = values([1, 2, 3])
```

### entries()

Syntax: `entries(arg: block)`

Returns: `[key: string, value: any] []`

Returns a two-dimensional array where each element is a two-element array of `[key, value]` for each top-level entry in the block, in the same order as [keys()](#keys). Only immediate entries are included. Nested blocks are included but not traversed. All returned values are [copies](./spec.md#terminology). Returns an empty array if the block has no keys. Fails if the argument is not a block.

```bconf
$cfg = { host = "localhost"; port = 8080; tls { enabled } }

e = entries($cfg)
// [["host", "localhost"], ["port", 8080], ["tls", { enabled = true }]]

// INVALID: Argument must be a block.
invalid = entries([1, 2, 3])
```

### trim()

Syntax: `trim(arg: string, side?: "start" | "end" | "both")`

Returns: `string`

Removes leading and/or trailing Unicode whitespace from the string. Unicode whitespace is any character with the Unicode `White_Space` property, including newline characters. The optional second argument specifies which side to trim: `"start"` trims only the start, `"end"` trims only the end, and `"both"` trims both sides. If the second argument is omitted, `"both"` is used. Fails if the first argument is not a string, or if the second argument is present but does not exactly match one of the three allowed strings.

```bconf
a = trim("  hello  ")            // "hello"
b = trim("  hello  ", "start")   // "hello  "
c = trim("  hello  ", "end")     // "  hello"
d = trim("  hello  ", "both")    // "hello"

// INVALID: Second argument must be "start", "end", or "both".
invalid1 = trim("  hello  ", "all")

// INVALID: First argument must be a string.
invalid2 = trim(42)
```

### lower()

Syntax: `lower(arg: string)`

Returns: `string`

Returns the string converted to lowercase using the full mappings of Unicode's [default case conversion](https://www.unicode.org/versions/latest/core-spec/chapter-3/#G34078). Characters without a lowercase mapping are unchanged. Fails if the argument is not a string.

The conversion MUST NOT depend on the system's language or locale, and language-specific mappings MUST NOT be applied. Context-dependent mappings that are not language-specific MUST be applied, so `Σ` becomes `ς` at the end of a word and `σ` elsewhere. A single character can convert to more than one character.

```bconf
a = lower("Hello World")  // "hello world"
b = lower("ÉCOLE")        // "école"
c = lower("ΟΔΟΣ")         // "οδος"
```

### upper()

Syntax: `upper(arg: string)`

Returns: `string`

Returns the string converted to uppercase using the full mappings of Unicode's [default case conversion](https://www.unicode.org/versions/latest/core-spec/chapter-3/#G34078). Characters without an uppercase mapping are unchanged. Fails if the argument is not a string.

The conversion MUST NOT depend on the system's language or locale, and language-specific mappings MUST NOT be applied. A single character can convert to more than one character, so `ß` becomes `SS`.

```bconf
a = upper("hello world")  // "HELLO WORLD"
b = upper("école")        // "ÉCOLE"
c = upper("straße")       // "STRASSE"
```

### min()

Syntax: `min(...args: number)`

Returns: `number`

Returns the lowest value among the arguments. Integers and floats can be mixed, and are compared by their exact values without rounding any of them. At least one argument is required. Fails if any argument is not a number. The lowest argument is returned unchanged, so it keeps its type. If several arguments are equally low, the first of them is returned.

```bconf
a = min(3, 1, 2)      // 1
b = min(-5, 0, 5)     // -5
c = min(3.14, 2.71)   // 2.71
d = min(1, 2.5)       // 1

// INVALID: All arguments must be numbers.
invalid = min("1", 2)
```

### max()

Syntax: `max(...args: number)`

Returns: `number`

Returns the highest value among the arguments. Integers and floats can be mixed, and are compared by their exact values without rounding any of them. At least one argument is required. Fails if any argument is not a number. The highest argument is returned unchanged, so it keeps its type. If several arguments are equally high, the first of them is returned.

```bconf
a = max(3, 1, 2)      // 3
b = max(-5, 0, 5)     // 5
c = max(3.14, 2.71)   // 3.14
d = max(1.5, 3)       // 3

// INVALID: All arguments must be numbers.
invalid = max(1, "2")
```

### clamp()

Syntax: `clamp(value: number, min: number, max: number)`

Returns: `number`

Constrains `value` to be no less than `min` and no greater than `max`. Integers and floats can be mixed, and are compared by their exact values without rounding any of them. All three arguments are required. If `value` is below `min`, `min` is returned. If `value` is above `max`, `max` is returned. Otherwise `value` is returned unchanged. Fails if any argument is not a number, or if `min` is greater than `max`. The returned argument keeps its type.

```bconf
a = clamp(5, 1, 10)    // 5: within range
b = clamp(0, 1, 10)    // 1: below min
c = clamp(15, 1, 10)   // 10: above max
d = clamp(1, 1, 10)    // 1: equal to min
e = clamp(10, 1, 10)   // 10: equal to max
f = clamp(5, 1.0, 10)  // 5: returned as the integer provided
g = clamp(25, 1, 10.0) // 10.0: returned as the float provided

// INVALID: All arguments must be numbers.
invalid = clamp("5", 1, 10)
```
