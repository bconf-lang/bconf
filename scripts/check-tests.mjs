// Checks the structure of the test suites in versions/*/tests: that every case is complete and has the right shape, and
// that the section it names exists. It does not evaluate any bconf.
//
// Run `node scripts/check-tests.mjs`, or pass the folders to check. The format is described in the README.md of a suite.
// With `--live`, it also requests every remote file, and checks that the servers respond like the cases say.

import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

// The exact text of a number matters, so that every implementation can convert it without interpreting it.
const VALUES = {
    block: isObject,
    array: Array.isArray,
    string: (value) => typeof value === "string",
    int: (value) => typeof value === "string" && /^(0|-?[1-9]\d*)$/.test(value),
    float: (value) => typeof value === "string" && /^-?(0|[1-9]\d*)\.\d+(e[+-]\d+)?$/.test(value),
    boolean: (value) => typeof value === "boolean",
    null: (value) => value === null,
};

// Both servers get their responses from the cases, so that a test can request them. The files of the website can have no
// other status than 200 and 404, and only one response for each path. The other server is site/worker/tests.js,
// which only gets the requests for .bconf files.
const SITE_FILE = /^https?:\/\/(bconf-lang\.org\/test-suite\/[^?#]+)/;
const TEST_SERVER = /^https:\/\/tests\.bconf-lang\.org\/[^?#]+\.bconf(\?|$)/;
const responses = new Map();
const liveResponses = new Map();

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const isLive = process.argv.includes("--live");
const folders = process.argv.slice(2).filter((argument) => argument !== "--live");
const suites = folders.length > 0 ? folders : globSync("versions/*/tests", { cwd: root }).map((dir) => join(root, dir));

let problems = 0;
for (const suite of suites) {
    const count = checkSuite(suite);
    console.log(`${relative(process.cwd(), suite) || "."}: ${count} cases`);
    if (count === 0) {
        problems += 1;
    }
}
if (suites.length === 0) {
    console.error("There is no test suite to check.");
}
if (isLive) {
    await Promise.all([...liveResponses].map(([url, response]) => checkLiveResponse(url, response)));
    console.log(`${liveResponses.size} remote files requested`);
}
if (problems > 0) {
    console.error(`${problems} ${problems === 1 ? "problem" : "problems"} found.`);
}
process.exitCode = problems > 0 || suites.length === 0 ? 1 : 0;

function checkSuite(suite) {
    const anchors = new Map();
    let count = 0;

    for (const path of globSync("**/*", { cwd: suite }).sort()) {
        if (statSync(join(suite, path)).isDirectory() || path === "README.md") {
            continue;
        }
        const report = (problem) => {
            problems += 1;
            console.error(`${join(relative(process.cwd(), suite), path)}: ${problem}`);
        };
        if (!path.endsWith(".json")) {
            report("is not a .json file");
            continue;
        }

        let cases;
        try {
            cases = JSON.parse(readFileSync(join(suite, path), "utf8"));
        } catch (error) {
            report(`is not valid JSON: ${error.message}`);
            continue;
        }
        if (!Array.isArray(cases) || cases.length === 0) {
            report("is not an array with cases");
            continue;
        }

        const names = new Set();
        cases.forEach((test, index) => {
            const name = isObject(test) && isText(test.name) ? test.name : `case ${index + 1}`;
            checkCase(test, (problem) => report(`${name}: ${problem}`), suite, anchors);
            if (names.has(name)) {
                report(`${name}: another case in this file has the same name`);
            }
            names.add(name);
        });
        count += cases.length;
    }

    return count;
}

function checkCase(test, report, suite, anchors) {
    if (!checkKeys(test, "the case", ["name", "spec", "input", "expected"], ["setup"], report)) {
        return;
    }
    if (!isText(test.name)) {
        report("`name` must say what the case checks");
    }
    checkSpec(test.spec, report, suite, anchors);
    if (typeof test.input !== "string") {
        report("`input` must be a string");
    }
    if ("setup" in test) {
        checkSetup(test.setup, report);
    }
    if (typeof test.input === "string") {
        checkImports(test.input, test.setup?.files ?? {}, report);
    }
    checkExpected(test.expected, report);
}

function checkSpec(spec, report, suite, anchors) {
    const [, file, anchor] = (typeof spec === "string" && /^([\w-]+\.md)#(.+)$/.exec(spec)) || [];
    if (!file) {
        report("`spec` must name a section, such as `spec.md#numbers`");
        return;
    }

    const source = join(suite, "..", file);
    if (!anchors.has(file)) {
        anchors.set(file, existsSync(source) ? readAnchors(readFileSync(source, "utf8")) : new Set());
    }
    if (!anchors.get(file).has(anchor)) {
        report(`\`spec\` names a section that does not exist: ${spec}`);
    }
}

// The ids that GitHub and the site give to the headings.
function readAnchors(markdown) {
    const anchors = new Set();
    const withoutCode = markdown.replace(/^```.*?^```$/gms, "");
    for (const [, heading] of withoutCode.matchAll(/^#{1,6} (.+)$/gm)) {
        const slug = heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").trim().replaceAll(" ", "-");
        let anchor = slug;
        for (let count = 1; anchors.has(anchor); count += 1) {
            anchor = `${slug}-${count}`;
        }
        anchors.add(anchor);
    }
    return anchors;
}

function checkSetup(setup, report) {
    if (!checkKeys(setup, "`setup`", [], ["checkSchemas", "env", "files", "remote"], report)) {
        return;
    }
    if (Object.keys(setup).length === 0) {
        report("`setup` is empty. Leave it out");
    }

    const { checkSchemas, env, files, remote } = setup;
    if (checkSchemas !== undefined && checkSchemas !== true) {
        report("`checkSchemas` can only be `true`. Leave it out otherwise");
    }
    if (env !== undefined && checkTexts(env, "`env`", report)) {
        for (const name of Object.keys(env).filter((name) => !name.startsWith("BCONF_TEST_"))) {
            report(`the name of an environment variable must start with \`BCONF_TEST_\`: ${name}`);
        }
    }
    if (files !== undefined && checkTexts(files, "`files`", report)) {
        for (const path of Object.keys(files)) {
            if (path === "main.bconf" || path.startsWith("/") || path.startsWith("..") || posix.normalize(path) !== path) {
                report(`\`files\` has a path that cannot be used: ${path}`);
            }
        }
    }
    if (remote !== undefined && !isObject(remote)) {
        report("`remote` must be an object");
    } else if (remote !== undefined) {
        for (const [url, response] of Object.entries(remote)) {
            checkResponse(url, response, remote, report);
        }
    }
}

function checkResponse(url, response, remote, report) {
    const path = SITE_FILE.exec(url)?.[1];
    if (path === undefined && !TEST_SERVER.test(url)) {
        report(`must be under https://bconf-lang.org/test-suite/, or a .bconf file on https://tests.bconf-lang.org/: ${url}`);
    }

    const status = isObject(response) ? response.status : undefined;
    const key = { 200: ["body"], 302: ["location"] }[status] ?? [];
    if (!checkKeys(response, `the response for ${url}`, ["status", ...key], [], report)) {
        return;
    }
    if (!(status === 200 || status === 302 || (Number.isInteger(status) && status >= 400 && status <= 599))) {
        report(`the status for ${url} must be 200, 302, or an error status`);
    } else if (status === 200 && typeof response.body !== "string") {
        report(`the body for ${url} must be a string`);
    } else if (status === 302 && !Object.hasOwn(remote, response.location)) {
        report(`${url} is redirected to a URL that is not in \`remote\`: ${response.location}`);
    }

    if (path !== undefined && status !== 200 && status !== 404) {
        report(`the status for ${url} must be 200 or 404. Use https://tests.bconf-lang.org/ for another one`);
    }
    const content = JSON.stringify([status, response.body, response.location]);
    const address = path ?? url;
    if (responses.has(address) && responses.get(address) !== content) {
        report(`${url} has another response in an earlier case. Use another path`);
    }
    responses.set(address, content);
    liveResponses.set(url, response);
}

async function checkLiveResponse(url, { status, body, location }) {
    const report = (problem) => {
        problems += 1;
        console.error(`${url}: ${problem}`);
    };
    try {
        // The site redirects HTTP to HTTPS, which the cases leave out.
        const response = await fetch(url, { redirect: url.startsWith("http:") ? "follow" : "manual" });
        const text = await response.text();
        if (response.status !== status) {
            report(`has the status ${response.status} instead of ${status}`);
        } else if (body !== undefined && text !== body) {
            report("has another body than in the cases");
        } else if (location !== undefined && response.headers.get("location") !== location) {
            report(`is redirected to ${response.headers.get("location")} instead of ${location}`);
        } else if (response.headers.get("access-control-allow-origin") !== "*") {
            report("cannot be read by other websites, such as a playground (CORS)");
        }
    } catch (error) {
        report(`cannot be requested: ${error.cause?.message ?? error.message}`);
    }
}

// A document that must fail would also fail because of a file that is missing by mistake.
function checkImports(input, files, report) {
    const documents = Object.entries({ "main.bconf": input, ...files });
    for (const [path, text] of documents) {
        for (const [, file] of String(text).matchAll(/@import ["']?(\.[^\s"'$]+)(?=["'\s]|$)/g)) {
            const target = posix.join(posix.dirname(path), file);
            if (!file.includes("does-not-exist") && target !== "main.bconf" && !Object.hasOwn(files, target)) {
                report(`imports a file that is missing. If it should be, name it does-not-exist.bconf: ${file}`);
            }
        }
    }
    for (const path of Object.keys(files)) {
        if (!documents.some(([other, text]) => other !== path && String(text).includes(posix.basename(path)))) {
            report(`has a file that nothing imports: ${path}`);
        }
    }
}

function checkExpected(expected, report) {
    if (!isObject(expected) || Object.keys(expected).length !== 1 || !("output" in expected || "error" in expected)) {
        report("`expected` must have either `output` or `error`, and nothing else");
    } else if ("error" in expected) {
        if (!isText(expected.error)) {
            report("`error` must say which rule the document breaks");
        }
    } else {
        checkValue(expected.output, "output", report);
        if (expected.output?.type !== "block") {
            report("the output of a document is always a block");
        }
    }
}

function checkValue(value, at, report) {
    if (!checkKeys(value, at, ["type", "value"], [], report)) {
        return;
    }
    if (!Object.hasOwn(VALUES, value.type)) {
        report(`${at} has an unknown type: ${value.type}`);
    } else if (!VALUES[value.type](value.value)) {
        report(`${at} has a value that is not written as \`${value.type}\`: ${JSON.stringify(value.value)}`);
    } else if (value.type === "block") {
        for (const [key, item] of Object.entries(value.value)) {
            checkValue(item, `${at}.${key}`, report);
        }
    } else if (value.type === "array") {
        value.value.forEach((item, index) => checkValue(item, `${at}[${index}]`, report));
    }
}

// Reports missing and unknown keys. Returns whether the value is an object with every required key.
function checkKeys(value, what, required, optional, report) {
    if (!isObject(value)) {
        report(`${what} must be an object`);
        return false;
    }
    const missing = required.filter((key) => !Object.hasOwn(value, key));
    for (const key of missing) {
        report(`${what} has no \`${key}\``);
    }
    for (const key of Object.keys(value).filter((key) => !required.includes(key) && !optional.includes(key))) {
        report(`${what} has an unknown key \`${key}\``);
    }
    return missing.length === 0;
}

function checkTexts(value, what, report) {
    if (isObject(value) && Object.values(value).every((text) => typeof text === "string")) {
        return true;
    }
    report(`${what} must be an object with strings`);
    return false;
}

function isText(value) {
    return typeof value === "string" && value.trim() !== "";
}

function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
