# bconf built-ins

This file defines the built-in directives and modifiers of bconf. An implementation MUST provide all of them. It MAY let applications replace a built-in with a custom directive or modifier of the same name, in which case the rules for that built-in do not apply to the replacement. The [conventions](./spec.md#conventions) of spec.md apply to this file.

## Notation

Signatures use `name: type` for an argument with its type. A `?` after a name marks an optional argument. `...` marks one or more arguments. `|` separates alternatives, and a literal such as `"start"` or `1` is exactly that value. `T []` is an array of `T`. The names of the types are those of the [built-in types](./types.md#built-in-types) of `@type`, such as `int` and `block`. A directive that returns `void` produces no result. In the syntax of a directive, `<...>` is a required argument and `[...]` is an optional one.

A call to a built-in MUST have every required argument, and MUST NOT have more arguments than its syntax allows. An argument whose value does not match its type is an error, and there is no implicit coercion. Arguments of a directive can be dynamic values that resolve to the given type in the scope where the directive is called, unless the description requires a literal value.

Wherever a built-in compares an integer with a float, their exact values are compared, without rounding either one.

```bconf
// INVALID: eq() takes two arguments.
invalid = eq(1, 1, 1)
```

---

## Directives

### @bconf

Syntax: `@bconf <options: block>`

Returns: `void`

Sets options for the file it is written in. The options only apply to that file, so they have no effect on the files it imports or on a file that imports it.

The following keys are valid in `options`. Any other key is an error.

#### version

The version of this specification that the file is written for. If the implementation does not support that version, it MUST report an error. Implementations SHOULD document which versions they support.

The version MUST be a [semver](./types.md#semver) or a string. A string is read in the same way as by [semver()](#semver), so `"0.7"`, `"0.7.0"`, and `semver("0.7")` are the same version. Build metadata is ignored.

Like any other directive, `@bconf` is evaluated where it is written, so everything before it has already been evaluated when the version is checked.

```bconf
@bconf { version = "0.7.1" }
@bconf { version = semver("0.7.1") }  // The same version

// INVALID: Assuming the implementation does not support version 99.0.
@bconf { version = "99.0" }
```

### @import

Syntax: `@import <path: string> [options: block]`

Returns: `block`

Evaluates another bconf file and returns a block with all of its resolved values and its [@export](#export) variables.

The directive adds nothing to the document by itself: a [spread](./spec.md#spreads) of the returned block adds its values, but never its variables, and both can be read from a variable that the block is assigned to.

```bconf
// Adds every value in the file.
...@import "./base.bconf"

// Reads values and variables from the file without adding anything.
$base = @import "./base.bconf"
server.host = $base.$host
```

The `path` argument is the file to import, given as a file path or a URL. If the file cannot be loaded, the import fails, unless it is [optional](#import-options). See [Import paths](#import-paths) for the supported forms and how relative paths work, and [Remote files](#remote-files) for importing over HTTP and HTTPS.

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

- If the file cannot be fetched, or the server responds with an error status such as `404`, the import fails, unless it is [optional](#import-options). The body of an error response is never used.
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

#### Import options

The following keys are valid in `options`. Any other key is an error.

- **`optional`** is a boolean. If it is `true`, importing a file that cannot be loaded returns an empty block instead of failing. The default is `false`.

A file cannot be loaded if it does not exist or cannot be read, or if the request for a remote file fails or the server responds with an error status. Every other error is still an error, including a path that is not valid or not allowed, a file that imports itself, an import that is nested too deeply, and any error while evaluating the file, such as invalid syntax or a failed import in it. Implementations MAY report a warning when an optional file cannot be loaded.

```bconf
// Adds nothing if the file cannot be loaded.
...@import "./local.bconf" { optional }

// `port` is 8080 if the file cannot be loaded, or does not set it.
$local = { port = 8080; ...@import "./local.bconf" { optional } }
port = $local.port
```

### @export

Syntax: `@export <variables: block>`

Returns: `void`

Exports variables from the current file so that other files can import them. `@export` MAY be used in any block, and always exports from the file as a whole.

The `variables` argument MUST be written as a literal block, not a variable or other dynamic value. It MAY contain the following, along with comments and empty statements. Anything else is an error.

- **A standalone variable key**, such as `$host`, exports the variable of that name from the scope where `@export` is called. It is an error if that variable does not exist. It MUST be a single variable key, so dotted keys and array indexes, such as `$cfg.host` or `$ports[0]`, are not allowed.
- **A variable assignment**, such as `$name = "value"`, exports a new variable with that name and value. Every form of assignment counts, including `$name ?= "value"` and `$name.key = "value"`. The new variable exists only inside the `@export` block, so later statements in the block can use it but the rest of the file cannot.

Inside `@export`, a standalone key is not shorthand for `true`. The value `true` is only exported by an explicit assignment, such as `$host = true`.

Values are captured when `@export` is evaluated, so later changes to a variable are not exported.

Exporting a name that is already exported replaces the earlier value, following the last-assign-wins rule.

```bconf
$host = "localhost"
$port = 8080

// Export variables that are already declared.
@export { $host; $port }

// Declare and export inline. These variables exist only inside this block.
@export {
    $env = "prod"
    $another_env = $env  // VALID: $env is declared earlier in this block
}

// VALID: Replaces the $host exported above.
@export { $host = "example.com" }

// INVALID: Only variables can be exported.
@export { foo = "bar" }

// INVALID: A standalone key must be a single variable.
$cfg = { host = "localhost" }
@export { $cfg.host }
```

### @type

Syntax: `@type <type> [: details] [: contents]`

Returns: `type`

Returns a type, which describes what a value can be. A type is a block of plain data, with the structure defined in [type-structure.md](./type-structure.md). With contents but no details, `::` is written between the type and the contents. This directive is defined in [types.md](./types.md#type).

```bconf
$Port = @type int : { min = 1; max = 65535 }

$Server = @type {
    host = @type string
    port ?= $Port                     // Can be left out
    mode = ("dev" | "prod")           // One of these two strings
    tags = @type array :: string      // Any number of strings
    labels ?= @type block :: string   // Any keys, with strings as values
}

// Builds on $Port, so `min` is still 1.
$LowPort = @type $Port : { max = 1024 }

// The result is plain data.
min_port = $LowPort.min  // 1
```

### @schema

Syntax: `@schema <type> [: details] [: contents]`

Returns: `void`

Requires the block it is written in to match a type. This directive is defined in [types.md](./types.md#schema).

```bconf
$Server = @type { host = @type string; port ?= @type int }

// The whole file must match.
@schema { server = $Server }

server = {
    host = "localhost"
    port = 8080
}

// INVALID: If the application checks schemas, the port must be an integer.
server.port = "8080"
```

### @declare

Syntax: `@declare <kind> <name> [: details] [: contents]`

Returns: `void`

Declares a custom modifier or directive that the application provides, so that tools know about it. It never changes how the document is evaluated, and does not need to be checked. This directive is defined in [types.md](./types.md#declare).

```bconf
// Describes a custom modifier that is called as: secret("db/password")
@declare modifier secret : {
    params = [{ name = "path"; type = @type string }]
    returns = @type string
}

// Describes a custom directive that is called as: @deny ssh ftp
@declare directive deny : { returns = @type void } : word
```

---

## Modifiers

### ref()

Syntax: `ref(key: string, fallback?: any)`

Returns: `any`

Looks up a value in the current document by key path and returns a [copy](./spec.md#terminology) of it. The `key` argument is a key path with the same syntax as the key of a [key-value pair](./spec.md#key-value-pairs). It always starts from the root of the document, so a variable at its start is one that is declared at the top level. A block or array that is still being evaluated cannot be read (see [Evaluation Order](./spec.md#evaluation-order)). `null` is considered a defined value and is returned as-is.

If the key path does not exist at the time of the call, the optional second argument is returned instead. It is returned unchanged, including any variables declared in it if it is a block. Without a fallback, the call fails. It always fails if the string is not a valid key path.

```bconf
$region = "us-east"
region = ref("$region")  // "us-east"

config.server.timeout = 20
config.client = {
    timeout = ref("config.server.timeout")  // 20, the path is absolute to the root.

    // INVALID: No value has been assigned at this path.
    missing = ref("server.timeout")
}

retries = ref("config.server.retries", 3)  // 3, there is no value at this path.
ports = [...ref("ports", []), 443]         // [443]
```

### defined()

Syntax: `defined(key: string)`

Returns: `boolean`

Returns `true` if any value, including `null`, has been assigned at the given key path at the time of the call, and `false` if the key does not exist. The `key` argument is a key path with the same syntax, root behavior, and failure on an invalid key path as [ref()](#ref).

```bconf
server.timeout = null

has_timeout = defined("server.timeout")  // true: null is a value
has_host    = defined("server.host")     // false
```

### env()

Syntax: `env(name: string, fallback?: string)`

Returns: `string`

Reads an environment variable by name and returns its value as a string. If the environment variable is not set, the optional second argument is returned instead. A variable set to an empty string counts as set. Fails if the environment variable is not set and no fallback is given.

```bconf
environment = env("APP_ENV")
port = int(env("PORT", "8080"))  // Uses "8080" if PORT is not set.

// INVALID: Assuming `INVALID_NAME` does not exist.
$env = env("INVALID_NAME")
```

### string()

Syntax: `string(arg: boolean | number | null | string)`

Returns: `string`

Converts the argument to its string representation. The conversion rules are:

- `string`: returned as-is.
- `int`: the base-10 string representation. Negative numbers keep their `-` sign, and a leading `+` sign is dropped.
- `float`: the shortest base-10 digits that round-trip to the same float, choosing the closest to its value if there are several. The result is always in decimal form and never uses an exponent, so zeros are added where needed. There is always at least one digit after the decimal point. Negative numbers keep their `-` sign, and a leading `+` sign is dropped.
- `true` gives `"true"`, and `false` gives `"false"`.
- `null` gives `"null"`.

```bconf
$world = "world"
a = string(42)      // "42"
b = string(+17)     // "17"
c = string(-1.5)    // "-1.5"
d = string(8e3)     // "8000.0"
e = string(1e21)    // "1000000000000000000000.0"
f = string(1e-7)    // "0.0000001"
g = string(true)    // "true"
h = string(null)    // "null"
i = string("hello") // "hello"
j = string($world)  // "world"

// INVALID: Blocks and arrays cannot be converted to strings.
$cfg = { host = "localhost" }
invalid = string($cfg)
```

### number()

Syntax: `number(arg: boolean | number | string)`

Returns: `number`

Converts the argument to a number. The conversion rules are:

- `number`: returned as-is.
- `true` gives `1`, and `false` gives `0`.
- `string`: MUST strictly follow [integer](./spec.md#numbers) or [float](./spec.md#numbers) syntax, which decides the type of the result. Any character that is not valid in a bconf number literal is invalid, including surrounding whitespace.

```bconf
a = number("42")    // 42
b = number("42.0")  // 42.0: float syntax gives a float
c = number(1.5)     // 1.5
d = number(true)    // 1

// INVALID: Surrounding whitespace is not allowed.
invalid = number(" 42 ")
```

### int()

Syntax: `int(arg: boolean | number | string)`

Returns: `int`

Converts the argument to an integer. The conversion rules are:

- `int`: returned as-is.
- `true` gives `1`, and `false` gives `0`.
- `string`: MUST strictly follow [integer](./spec.md#numbers) syntax. A string in float syntax is invalid, even if its value is whole.
- `float`: the value is truncated toward zero. Fails if the result is outside the [range of an integer](./spec.md#range-and-precision).

```bconf
$pi = 3.14
a = int(true)           // 1
b = int(false)          // 0
c = int(3.9)            // 3: truncated, not rounded
d = int(-3.9)           // -3: truncated toward zero
e = int(1.9e1)          // 19
f = int("42")           // 42
g = int(42)             // 42
h = int($pi)            // 3
i = int(float("3.14"))  // 3: the string is converted to a float first

// INVALID: String does not follow integer syntax.
invalid1 = int("12px")
invalid2 = int("3.14")
invalid3 = int("3.0")

// INVALID: Outside the range of an integer.
invalid4 = int(1e300)
```

### float()

Syntax: `float(arg: boolean | number | string)`

Returns: `float`

Converts the argument to a float. The conversion rules are:

- `float`: returned as-is.
- `true` gives `1.0`, and `false` gives `0.0`.
- `string`: MUST strictly follow [integer](./spec.md#numbers) or [float](./spec.md#numbers) syntax. Either one is read directly as a float, so the range of an integer does not apply.
- `int`: converted to its float representation. An integer that a float cannot represent exactly is [rounded](./spec.md#range-and-precision).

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
```

### bool()

Syntax: `bool(arg: boolean | number | null | string)`

Returns: `boolean`

Converts the argument to a boolean. The conversion rules are:

- `boolean`: returned as-is.
- `null` gives `false`.
- `string`: `"true"` gives `true`, and `"false"` gives `false`. Any other string is invalid, including an empty one.
- `number`: `0` and `0.0` give `false`; any other number, including negative numbers, gives `true`.

```bconf
a = bool("true")   // true
b = bool("false")  // false
c = bool(0.0)      // false
d = bool(-1)       // true
e = bool(null)     // false

// INVALID: Only "true" and "false" can be converted.
invalid1 = bool("yes")
invalid2 = bool("")
```

### eq()

Syntax: `eq(a: any, b: any)`

Returns: `boolean`

Returns `true` if the two arguments are equal, and `false` otherwise. Values of different types are never equal, except that an integer and a float are compared by value. Blocks and arrays are not comparable, so any comparison involving one returns `false`.

```bconf
a = eq(1, 1.0)                            // true: numbers are compared by value
b = eq({ port = 8080 }, { port = 8080 })  // false: blocks are not comparable
```

### neq()

Syntax: `neq(a: any, b: any)`

Returns: `boolean`

Returns `false` if the two arguments are equal, and `true` otherwise, using the same equality rules as [eq()](#eq). Any comparison involving a block or array therefore returns `true`.

```bconf
a = neq("a", "b")  // true
b = neq(1, 1.0)    // false: numbers are compared by value
c = neq([], [])    // true: arrays are not comparable
```

### lt()

Syntax: `lt(a: number, b: number)`

Returns: `boolean`

Returns `true` if `a` is less than `b`, and `false` otherwise.

```bconf
a = lt(1, 1.5)  // true
b = lt(2, 2.0)  // false: the values are equal
```

### lte()

Syntax: `lte(a: number, b: number)`

Returns: `boolean`

Returns `true` if `a` is less than or equal to `b`, and `false` otherwise.

```bconf
a = lte(2, 2.0)  // true: the values are equal
b = lte(2, 1.5)  // false
```

### gt()

Syntax: `gt(a: number, b: number)`

Returns: `boolean`

Returns `true` if `a` is greater than `b`, and `false` otherwise.

```bconf
a = gt(1.5, 1)  // true
b = gt(2, 2.0)  // false: the values are equal
```

### gte()

Syntax: `gte(a: number, b: number)`

Returns: `boolean`

Returns `true` if `a` is greater than or equal to `b`, and `false` otherwise.

```bconf
a = gte(2, 2.0)  // true: the values are equal
b = gte(1, 1.5)  // false
```

### not()

Syntax: `not(arg: boolean)`

Returns: `boolean`

Returns the logical negation of the argument.

```bconf
a = not(true)          // false
b = not(eq("a", "b"))  // true
```

### all()

Syntax: `all(...args: boolean)`

Returns: `boolean`

Returns `true` if every argument is `true`, and `false` otherwise.

```bconf
$flags = [true, true]
a = all(...$flags, true)   // true
b = all(...$flags, false)  // false
```

### some()

Syntax: `some(...args: boolean)`

Returns: `boolean`

Returns `true` if at least one argument is `true`, and `false` otherwise.

```bconf
$flags = [false, false]
a = some(...$flags, true)   // true
b = some(...$flags, false)  // false
```

### coalesce()

Syntax: `coalesce(...args: any)`

Returns: `any`

Returns the first argument that does not resolve to `null`. The argument is returned unchanged, including any variables declared in it if it is a block. Fails if all arguments resolve to `null`.

```bconf
a = coalesce(null, "first", "second")  // "first"
b = coalesce(null, false, true)        // false: only null is skipped

// INVALID: Every argument is null.
invalid = coalesce(null, null)
```

### empty()

Syntax: `empty(arg: any)`

Returns: `boolean`

Returns `true` if the argument is `null`, an empty string, an array with no items, or a block with no keys, and `false` otherwise. Numbers and booleans are never empty. Variables declared in a block are not keys.

```bconf
a = empty("")              // true
b = empty({ $port = 80 })  // true: a variable is not a key
c = empty([null])          // false
d = empty(false)           // false: booleans are never empty
```

### contains()

Syntax: `contains(source: string, value: string) | contains(source: array, value: any)`

Returns: `boolean`

Returns `true` if `source` contains `value`. If `source` is a string, the result is `true` if `value` is a substring of it.

If `source` is an array, `value` can be any value. The result is `true` if any element in the array is equal to `value`, using the same equality rules as [eq()](#eq), so a block or array is never found.

```bconf
a = contains("hello world", "world")  // true
b = contains([1.0, 2.0], 1)           // true: numbers are compared by value
```

### len()

Syntax: `len(source: string | array)`

Returns: `int`

Returns the number of Unicode code points in a string or the number of elements in an array.

```bconf
a = len("hello")      // 5
b = len("👍")         // 1: a single code point
c = len([1, [2, 3]])  // 2: nested items are not counted
```

### merge()

Syntax: `merge(...args: block)`

Returns: `block`

Returns a block with the keys of every argument. The arguments are merged from left to right, each one into the result of the ones before it. If a key is already in the result and both values are blocks, they are merged in the same way, at any depth. Otherwise, the value of the later argument replaces the earlier one, including when it is `null` or an array.

All values are [copies](./spec.md#terminology), so variables declared in the blocks are left out.

```bconf
$base = { server = { host = "localhost"; ports = [80, 443] }; debug = true }
$prod = { server = { host = "example.com"; ports = [443] } }

// { server = { host = "example.com"; ports = [443]; tls = true }; debug = true }
config = merge($base, $prod, { server.tls = true })
```

### keys()

Syntax: `keys(arg: block)`

Returns: `string []`

Returns the top-level keys of the block, sorted in ascending order by Unicode code point. Keys of nested blocks and variables declared in the block are not included. Returns an empty array if the block has no keys.

```bconf
$cfg = { host = "localhost"; port = 8080; tls = { enabled = true } }
k = keys($cfg)   // ["host", "port", "tls"]
```

### values()

Syntax: `values(arg: block)`

Returns: `any []`

Returns the top-level values of the block, in the same order as [keys()](#keys). Nested blocks are included but not traversed. All returned values are [copies](./spec.md#terminology). Returns an empty array if the block has no keys.

```bconf
$cfg = { host = "localhost"; port = 8080; tls = { enabled } }
v = values($cfg)   // ["localhost", 8080, { enabled = true }]
```

### trim()

Syntax: `trim(arg: string, side?: "start" | "end" | "both")`

Returns: `string`

Removes leading and/or trailing Unicode whitespace from the string. Unicode whitespace is any character with the Unicode `White_Space` property, including newline characters. The optional second argument specifies which side to trim: `"start"` trims only the start, `"end"` trims only the end, and `"both"` trims both sides. If it is omitted, `"both"` is used.

```bconf
a = trim("  hello  ", "start")  // "hello  "
b = trim("  hello  ", "end")    // "  hello"

// INVALID: Second argument must be "start", "end", or "both".
invalid = trim("  hello  ", "all")
```

### lower()

Syntax: `lower(arg: string)`

Returns: `string`

Returns the string converted to lowercase using the full mappings of Unicode's [default case conversion](https://www.unicode.org/versions/latest/core-spec/chapter-3/#G34078). Characters without a lowercase mapping are unchanged. The conversion MUST NOT depend on the system's language or locale, and language-specific mappings MUST NOT be applied. Context-dependent mappings that are not language-specific MUST be applied, so `Σ` becomes `ς` at the end of a word and `σ` elsewhere. A single character can convert to more than one character.

```bconf
a = lower("ΟΔΟΣ")   // "οδος"
```

### upper()

Syntax: `upper(arg: string)`

Returns: `string`

Returns the string converted to uppercase using the full mappings of Unicode's [default case conversion](https://www.unicode.org/versions/latest/core-spec/chapter-3/#G34078), with the same language and locale rules as [lower()](#lower). Characters without an uppercase mapping are unchanged. A single character can convert to more than one character, so `ß` becomes `SS`.

```bconf
a = upper("straße")   // "STRASSE"
```

### split()

Syntax: `split(source: string, separator: string)`

Returns: `string []`

Splits `source` at every occurrence of `separator` and returns the parts in order, without the separators. Occurrences are found from start to end and do not overlap. A part is an empty string if there is nothing between two separators, or between a separator and the start or end of `source`. The parts are not trimmed. If `separator` does not occur in `source`, the result has `source` as its only item. If `source` is empty, the result is an empty array. Fails if `separator` is empty.

```bconf
a = split("80,443", ",")  // ["80", "443"]
b = split("a, b,", ",")   // ["a", " b", ""]
c = split("", ",")        // []

// INVALID: The separator is empty.
invalid = split("abc", "")
```

### join()

Syntax: `join(source: array, separator: string)`

Returns: `string`

Returns a string with every item of `source` in order, with `separator` between them. Every item MUST be a [string](./spec.md#strings), [number](./spec.md#numbers), [boolean](./spec.md#booleans), or [null](./spec.md#null), and is converted using the same rules as [string()](#string). The result is an empty string if `source` has no items.

```bconf
$ports = [80, 443]
a = join(["localhost", ...$ports], ",")  // "localhost,80,443"
b = join(["a", "b"], "")                 // "ab"

// INVALID: `$ports` is an array and cannot be converted to a string.
invalid = join([$ports], ",")
```

### min()

Syntax: `min(...args: number)`

Returns: `number`

Returns the lowest argument. Integers and floats can be mixed, and the argument is returned unchanged, so it keeps its type. If several arguments are equally low, the first of them is returned.

```bconf
a = min(3, 1.5, 2)  // 1.5
b = min(1, 1.0)     // 1: the first of two equal arguments
```

### max()

Syntax: `max(...args: number)`

Returns: `number`

Returns the highest argument, following the same rules as [min()](#min) for types and equal arguments.

```bconf
a = max(3, 1.5, 2)  // 3
b = max(1.0, 1)     // 1.0: the first of two equal arguments
```

### clamp()

Syntax: `clamp(value: number, min: number, max: number)`

Returns: `number`

Constrains `value` to be no less than `min` and no greater than `max`. Integers and floats can be mixed. If `value` is below `min`, `min` is returned. If `value` is above `max`, `max` is returned. Otherwise `value` is returned unchanged. Fails if `min` is greater than `max`. The returned argument keeps its type.

```bconf
a = clamp(5, 1.0, 10)   // 5: returned as the integer provided
b = clamp(25, 1, 10.0)  // 10.0: returned as the float provided
```

### semver()

Syntax: `semver(version: string)`

Returns: `semver`

Reads a version in the format of [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html) and returns its parts, as a block that matches the type [semver](./types.md#semver). The string follows that format, with two differences:

- It can start with a lowercase `v`, which is ignored.
- The patch version, or both the minor and patch versions, can be left out, which is the same as writing `0`.

The block has these keys:

- **`major`**, **`minor`**, and **`patch`** are the version numbers, as integers.
- **`prerelease`** and **`build`** are arrays with the dot-separated identifiers of the pre-release version and the build metadata. Every identifier is a string, even if it only has digits. An array is empty if the version does not have that part.

Fails if the string is anything else, including one with surrounding whitespace, or if a version number is outside the [range of an integer](./spec.md#range-and-precision).

```bconf
// { major = 2; minor = 5; patch = 0; prerelease = ["beta", "1"]; build = [] }
a = semver("2.5.0-beta.1")

// { major = 1; minor = 4; patch = 0; prerelease = []; build = [] }
b = semver("v1.4")

// INVALID: "x" is not a version number.
invalid = semver("1.4.x")
```

### semver_cmp()

Syntax: `semver_cmp(left: string | semver, right: string | semver)`

Returns: `-1 | 0 | 1`

Compares two versions by their [precedence](https://semver.org/spec/v2.0.0.html#spec-item-11). Returns `-1` if `left` is lower than `right`, `0` if they have the same precedence, and `1` if `left` is higher. A string is read in the same way as by [semver()](#semver). Build metadata does not affect the result, and numeric pre-release identifiers of any length are compared exactly.

```bconf
a = semver_cmp("1.9.0", "1.10.0")      // -1
b = semver_cmp("2.4", "2.4.0")         // 0
c = semver_cmp("2.4.0", "2.4.0-rc.1")  // 1: a pre-release version is lower

$version = semver("2.4.0")
d = semver_cmp($version, "2.5")        // -1
```
