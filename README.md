# bconf

<img align="right" src="logos/bconf-100.png" alt="bconf logo">

An enhanced data-serialization format for better configuration files

Read the spec at **[bconf-lang.org](https://bconf-lang.org)**.

> [!NOTE]
> bconf is still under heavy development and is considered unstable. It is recommended to wait for the v1.0.0 release for actual use.

## Example

```bconf
// shared.bconf
@export {
    $domain = "example.com"
    $origins = ["https://app.example.com", "https://admin.example.com"]
}
```

```bconf
// app.bconf

// Variables can be used anywhere in this file, but are not part of the result.
$shared = @import "./shared.bconf"
$env = env("APP_ENV", "dev")
$is_prod = eq($env, "prod")
$db = {
    port = 5432
    user = "app"
    password = env("DB_PASSWORD")
}

// Start with the values from another file. Everything below adds to or overrides them.
...@import "./base.bconf"

environment = $env

server = {
    host = "api.${$shared.$domain}"
    port = int(env("PORT", "8080"))
    tls  // The same as `tls = true`
}

// Change a single value in a block that comes from base.bconf.
logging.level = ($is_prod => "warn" | "debug")

database = {
    primary = {
        ...$db
        host = "primary.db.internal"
    }

    replicas = [
        { ...$db; host = "replica1.db.internal" },
        { ...$db; host = "replica2.db.internal" },
    ]
}

// Add to a list that base.bconf started.
plugins = [
    ...ref("plugins"),
    {
        name = "cors"
        allowed_origins = [...$shared.$origins, "https://staging.example.com"]
    },
]
```

## Features

- **Resolves to plain data:** Every file ends up as an ordinary map of values, so your app never sees the extra syntax
- **Made for reuse:** Imports, spreads and variables, and variables never end up in the output
- **One syntax to extend:** Apps add their own modifiers and directives without any new grammar

## Why bconf

The core language is small: keys and values, variables, spreads and resolvers, and a document always resolves to a hash map. It has no arithmetic or comparison operators and no loops, and a document cannot define its own modifiers or directives. That keeps it light enough to implement as a simple, fast library in the application's own programming language, without needing a separate runtime or a tool that generates JSON or YAML

With formats like JSON, YAML and TOML, splitting a config across files, extending another file, reading environment variables and comparing values are left to each tool, often through magic strings. bconf defines these as built-in modifiers and directives, a standard library of sorts that every implementation provides, along with `@type` and `@schema` for describing and checking data. A document that only uses the built-ins resolves to the same output in every implementation. Applications can add their own modifiers and directives with the same syntax

## Repository

| Path                   | Contents                                              |
| ---------------------- | ----------------------------------------------------- |
| [`versions`](versions) | Every released version and the draft version          |
| [`site`](site)         | The website, [bconf-lang.org](https://bconf-lang.org) |
| [`logos`](logos)       | The bconf logo                                        |

Each version folder holds the spec files, an ABNF grammar and a TextMate grammar for syntax highlighting. The draft also has a [test suite](versions/draft/tests) that implementations can check themselves against

## Contributing

Ideas, fixes and feedback are welcome. [Open an issue](https://github.com/bconf-lang/bconf/issues) to suggest a change or report a problem with the spec or the site

## License

[MIT](LICENSE)
