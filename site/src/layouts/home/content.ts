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
debug  // same as debug = true
server = { host = "0.0.0.0"; port = 8080 }
ports = [80, 443]`,
            },
        ],
        output: `{
  "name": "my-app",
  "debug": true,
  "server": {
    "host": "0.0.0.0",
    "port": 8080
  },
  "ports": [80, 443]
}`,
    },
    {
        id: "strings",
        anchor: "strings",
        sources: [
            {
                file: "app.bconf",
                code: `$name = "world"
greeting = "Hello, \${$name}!"
motd = """
    Welcome back.
    Maintenance is on Sunday.
    """`,
            },
        ],
        output: `{
  "greeting": "Hello, world!",
  "motd": "Welcome back.\\nMaintenance is on Sunday.\\n"
}`,
    },
    {
        id: "variables",
        anchor: "variables",
        sources: [
            {
                file: "app.bconf",
                code: `$port = 8080
server.port = $port
health = "http://localhost:\${$port}/health"`,
            },
        ],
        output: `{
  "server": { "port": 8080 },
  "health": "http://localhost:8080/health"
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
    { "host": "a" },
    { "host": "b", "port": 8080 }
  ],
  "limits": { "timeout": 30 }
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
server = { ...$base; port = 9000 }`,
            },
        ],
        output: `{
  "server": {
    "host": "0.0.0.0",
    "port": 9000
  }
}`,
    },
    {
        id: "conditionalDefaults",
        anchor: "assignment-operators",
        sources: [
            {
                file: "app.bconf",
                code: `port = 8080
port ?= int(env("PORT"))
mode ?= "production"`,
            },
        ],
        output: `{
  "port": 8080,
  "mode": "production"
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
    | "debug"
)`,
            },
        ],
        output: `{
  "log_level": "warn"
}`,
    },
    {
        id: "modifiers",
        anchor: "modifiers",
        sources: [
            {
                file: "app.bconf",
                code: `name = lower("My App")  // built-in modifier
size = len("hello")     // built-in modifier
@allow "10.0.0.1"       // your app's directive`,
            },
        ],
        output: `{
  "name": "my app",
  "size": 5
}`,
    },
    {
        id: "typesAndSchemas",
        page: "types",
        anchor: "type",
        sources: [
            {
                file: "app.bconf",
                code: `$Port = @type int : {
    max = 65535
}
@schema block : { port = $Port }
port = 8080`,
            },
        ],
        output: `{
  "port": 8080
}`,
    },
];
