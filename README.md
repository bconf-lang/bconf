# bconf

<img align="right" src="logos/bconf-100.png" alt="bconf logo">

Better configuration files

> This repository contains the bconf specification, with the next version in [versions/draft](versions/draft/spec.md)
> and every released version next to it in [versions](versions).
> You can read them at https://bconf-lang.org, which is built from [site](site).

## Design Principles

bconf is designed with a single objective in mind: make it easy to compose large or complex configurations. Syntax and concepts should be familiar, but flexible enough that it's easy for applications to enhance values directly without the need for magic strings. Configuration values should remain predictable with no hidden default values, and a standard library of sorts should be expected for implementations so developers have a baseline for portability.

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

## Compared to Other Languages

bconf sits somewhere between a data-serialization format and a programming language. At its core, it is a data-serialization format since only a hash map is produced from a document. Unlike other formats though, there is an emphasis on features that are more programming language like, such as variables, directives and modifiers. However, basically everything else is missing from what you'd expect a full-featured programming language to have, such as arithmetic and equality operators.

Unlike other data-serialization formats, bconf does not require a strict hierarchy of values to define deeply nested values. Values can be assigned using nested keys and array indexes. Keys can have values conditionally assigned if no value is present at the key, and new values can be built from existing ones with spreads.

Features often used in tandem when creating configuration with data-serialization formats, such as extending files and referencing other values, are typically implementation specific and non-portable. However, features like this are standardized in bconf, ensuring the same set of features can be used regardless of parser or language.

As bconf is explicitly designed for configuration files, it is not intended to support serializing arbitrary data structures. The root of any valid bconf document is always a hash map which excludes some data from being serialized.

## Contributions

Any ideas, fixes, documentation, etc., are welcome! If you have any ideas, feedback or suggestions, open an issue.
