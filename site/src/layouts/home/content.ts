import type { Messages } from "@lib/locale/messages";

export type FeatureId = keyof Messages["home"]["features"]["items"];
export type TourCardId = keyof Messages["home"]["tour"]["cards"];

export const heroExample = `// app.bconf
$defaults = @import "./defaults.bconf"
$env = env("APP_ENV", "dev")

server = {
    ...$defaults
    port = int(env("PORT", "8080"))
    tls
}

log_level = (
    | eq($env, "prod") => "warn"
    | "debug"
)`;

export const featureIds = ["plainData", "reuse", "extend"] as const satisfies readonly FeatureId[];

export type TourSource = {
    file?: string;
    code: string;
};

export type TourCardData = {
    id: TourCardId;
    // The spec page the topic belongs to; omitted means the version's root page.
    page?: "builtins" | "types";
    anchor: string;
    // Usually one file; imports shows the imported file next to the one that imports it.
    sources: readonly TourSource[];
    // Pretty JSON, checked by content.test.ts. Key order is illustrative.
    output: string;
};

export function tourSlug(id: TourCardId): string {
    return id.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

export function tourPanelId(id: TourCardId): string {
    return `tour-${tourSlug(id)}`;
}

export function tourTabId(id: TourCardId): string {
    return `tour-tab-${tourSlug(id)}`;
}

// Card text lives in the message files; the order, pages, anchors, samples and output stay here.
export const tourCards: readonly TourCardData[] = [
    {
        id: "keysAndValues",
        anchor: "key-value-pairs",
        sources: [
            {
                file: "app.bconf",
                code: `name = "my-app"
debug                  // same as: debug = true
enabled = true
timeout = 30
server = { host = "0.0.0.0"; port = 8080 }
ports = [80, 443]
features = ["auth", "billing"]`,
            },
        ],
        output: `{
  "name": "my-app",
  "debug": true,
  "enabled": true,
  "timeout": 30,
  "server": {
    "host": "0.0.0.0",
    "port": 8080
  },
  "ports": [80, 443],
  "features": ["auth", "billing"]
}`,
    },
    {
        id: "strings",
        anchor: "strings",
        sources: [
            {
                file: "app.bconf",
                code: `$app = "billing"
greeting = "Welcome to \${$app}!"
notice = "Run \\"--help\\" for options."
path = 'C:\\Users\\app'
motd = """
    Welcome to \${$app}.
    Maintenance is Sunday.
    """`,
            },
        ],
        output: `{
  "greeting": "Welcome to billing!",
  "notice": "Run \\"--help\\" for options.",
  "path": "C:\\\\Users\\\\app",
  "motd": "Welcome to billing.\\nMaintenance is Sunday.\\n"
}`,
    },
    {
        id: "variables",
        anchor: "variables",
        sources: [
            {
                file: "app.bconf",
                code: `$service = "billing"
$host = "0.0.0.0"
$port = 8080

name = $service
server = { host = $host; port = $port }
health = "http://localhost:\${$port}/health"
metrics = "http://\${$host}:\${$port}/metrics"`,
            },
        ],
        output: `{
  "name": "billing",
  "server": {
    "host": "0.0.0.0",
    "port": 8080
  },
  "health": "http://localhost:8080/health",
  "metrics": "http://0.0.0.0:8080/metrics"
}`,
    },
    {
        id: "dottedKeys",
        anchor: "dotted-keys",
        sources: [
            {
                file: "app.bconf",
                code: `servers = [
    { host = "a" },
    { host = "b" },
]
servers[1].port = 8080
limits.timeout = 30`,
            },
        ],
        output: `{
  "servers": [
    {
      "host": "a"
    },
    {
      "host": "b",
      "port": 8080
    }
  ],
  "limits": {
    "timeout": 30
  }
}`,
    },
    {
        id: "importsAndSpreads",
        anchor: "spreads",
        sources: [
            {
                file: "base.bconf",
                code: `host = "0.0.0.0"
port = 8080`,
            },
            {
                file: "app.bconf",
                code: `$base = @import "./base.bconf"
server = { ...$base; port = 9000; name = "api" }
logging = { level = "info" }
features = ["metrics", "tracing"]`,
            },
        ],
        output: `{
  "server": {
    "host": "0.0.0.0",
    "port": 9000,
    "name": "api"
  },
  "logging": {
    "level": "info"
  },
  "features": ["metrics", "tracing"]
}`,
    },
    {
        id: "conditionalDefaults",
        anchor: "assignment-operators",
        sources: [
            {
                file: "app.bconf",
                code: `port = 8080
port ?= int(env("PORT"))   // already set: right side is skipped
host ?= "0.0.0.0"          // not set yet: default applies
tls ?= false
workers ?= int(env("WORKERS", "4"))
log_level ?= "info"`,
            },
        ],
        output: `{
  "port": 8080,
  "host": "0.0.0.0",
  "tls": false,
  "workers": 4,
  "log_level": "info"
}`,
    },
    {
        id: "resolvers",
        anchor: "resolvers",
        sources: [
            {
                file: "app.bconf",
                code: `$env = "prod"

log_level = (
    | eq($env, "prod") => "warn"
    | eq($env, "staging") => "info"
    | "debug"
)
port = (eq($env, "prod") => 443 | 8080)
debug = (eq($env, "prod") => false | true)`,
            },
        ],
        output: `{
  "log_level": "warn",
  "port": 443,
  "debug": false
}`,
    },
    {
        id: "modifiers",
        anchor: "modifiers",
        sources: [
            {
                file: "app.bconf",
                code: `// built-in modifiers
name = lower(trim("  My App  "))
tags = len(["auth", "billing", "metrics"])
port = clamp(int(env("PORT", "9000")), 1, 65535)
debug = bool(env("DEBUG", "false"))
@allow "10.0.0.1"  // your app's directive`,
            },
        ],
        output: `{
  "name": "my app",
  "tags": 3,
  "port": 9000,
  "debug": false
}`,
    },
    {
        id: "typesAndSchemas",
        page: "types",
        anchor: "type",
        sources: [
            {
                file: "app.bconf",
                code: `$Port = @type int : { min = 1; max = 65535 }
$Server = @type block : {
    host = @type string
    port ?= $Port
    tls ?= @type boolean
}
@schema block : { name = @type string; server = $Server }
name = "api"
server = { host = "0.0.0.0"; port = 8080; tls = true }`,
            },
        ],
        output: `{
  "name": "api",
  "server": {
    "host": "0.0.0.0",
    "port": 8080,
    "tls": true
  }
}`,
    },
];
