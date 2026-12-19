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

export type TourCardData = {
    id: TourCardId;
    anchor: string;
    code: string;
};

// Card text lives in the message files; the order, anchors and bconf code samples stay here.
export const tourCards: readonly TourCardData[] = [
    {
        id: "keysAndValues",
        anchor: "key-value-pairs",
        code: `name = "my-app"
debug  // same as debug = true
server = { host = "0.0.0.0"; port = 8080 }
ports = [80, 443]`,
    },
    {
        id: "strings",
        anchor: "strings",
        code: `$name = "world"
greeting = "Hello, \${$name}!"
motd = """
    Welcome back.
    Maintenance is on Sunday.
    """`,
    },
    {
        id: "variables",
        anchor: "variables",
        code: `$port = 8080
server.port = $port
health = "http://localhost:\${$port}/health"`,
    },
    {
        id: "resolvers",
        anchor: "resolvers",
        code: `$env = env("APP_ENV", "dev")
log_level = (
    | eq($env, "prod") => "warn"
    | "debug"
)`,
    },
    {
        id: "importsAndSpreads",
        anchor: "spreads",
        code: `$base = @import "./base.bconf"
server = {
    ...$base
    port = 9000
}`,
    },
    {
        id: "modifiers",
        anchor: "modifiers",
        code: `home = env("HOME")  // built-in modifier
@allow "10.0.0.1" "10.0.0.2"  // your app's directive`,
    },
];
