import type { Messages } from "@lib/locale/messages";
import type { Project } from "./project";

export type ExampleId = keyof Messages["playground"]["examples"];

export type Example = { id: ExampleId; project: Project };

// Names are in the message files. engine.test.ts evaluates every example.
export const examples: readonly Example[] = [
    {
        id: "imports",
        project: {
            files: [
                {
                    name: "app.bconf",
                    source: `// Change APP_ENV in the environment to "prod".
$defaults = @import "./defaults.bconf"
$defaults.timeout = 5.0
$env = env("APP_ENV", "dev")

server = {
    ...$defaults
    host = "\${$env}.example.com"
    port = int(env("PORT", "8080"))
    tls
}

log_level = (
    | eq($env, "prod") => "warn"
    | "debug"
)
`,
                },
                {
                    name: "defaults.bconf",
                    source: `host = "localhost"
port = 3000
timeout = 2.0
`,
                },
            ],
            env: [{ name: "APP_ENV", value: "staging" }],
        },
    },
    {
        id: "types",
        project: {
            files: [
                {
                    name: "app.bconf",
                    source: `$types = @import "./types.bconf"
@schema $types.$Config

name = "api"
servers = [
    { host = "10.0.0.1"; port = 8080 },
    { host = "10.0.0.2"; mode = "prod" }
]
`,
                },
                {
                    name: "types.bconf",
                    source: `$Port = @type int : { min = 1; max = 65535 }

$Server = @type {
    host = @type string
    port ?= $Port
    mode ?= ("dev" | "prod")
}

$Config = @type {
    name = @type string
    servers = @type array :: $Server
}

@export { $Port; $Config }
`,
                },
            ],
            env: [],
        },
    },
    {
        id: "invalid",
        project: {
            files: [
                {
                    name: "app.bconf",
                    source: `$Port = @type int : { min = 1; max = 65535 }
@schema {
    host = @type string
    port = $Port
}

host = "localhost"
port = 70000
`,
                },
            ],
            env: [],
        },
    },
    {
        id: "modifiers",
        project: {
            files: [
                {
                    name: "app.bconf",
                    source: `$tags = ["auth", "billing", "metrics"]

name = lower(trim("  My App  "))
count = len($tags)
has_auth = contains($tags, "auth")
port = clamp(int(env("PORT", "99999")), 1, 65535)
ratio = float("2")
debug = bool(env("DEBUG", "false"))
`,
                },
            ],
            env: [],
        },
    },
    {
        id: "remote",
        project: {
            files: [
                {
                    name: "app.bconf",
                    source: `// The playground asks before it loads a remote file.
...@import "https://bconf-lang.org/playground/service.bconf"

port = 9000
`,
                },
            ],
            env: [],
        },
    },
];
