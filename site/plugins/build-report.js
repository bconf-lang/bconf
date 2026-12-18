import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CHECK_NAMES = [
    "every HTML page is in the sitemap or noindex",
    "every sitemap URL and alternate exists in dist",
    "every non-redirect page has complete, valid canonical/alternate tags",
    "no noindex page is in the sitemap",
    "every indexable canonical matches its sitemap <loc>",
];

function decodeEntities(value) {
    return value.replace(/&(amp|lt|gt|quot|apos|#39);/g, (match, name) => {
        switch (name) {
            case "amp":
                return "&";
            case "lt":
                return "<";
            case "gt":
                return ">";
            case "quot":
                return '"';
            case "apos":
            case "#39":
                return "'";
            default:
                return match;
        }
    });
}

function parseAttributes(tag) {
    const attrs = {};
    const attrPattern = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let match;
    while ((match = attrPattern.exec(tag))) {
        attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? "");
    }
    return attrs;
}

function parseHtmlPage(html) {
    const htmlTag = /<html\b[^>]*>/i.exec(html)?.[0] ?? "";
    const htmlLang = (parseAttributes(htmlTag).lang ?? "").toLowerCase();
    const canonicals = [];
    const alternates = [];
    let noindex = false;
    let refresh = false;

    for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
        const attrs = parseAttributes(match[0]);
        const rels = (attrs.rel ?? "").toLowerCase().split(/\s+/).filter(Boolean);
        if (rels.includes("canonical")) {
            canonicals.push(attrs.href ?? null);
        }
        if (rels.includes("alternate")) {
            alternates.push({ hreflang: attrs.hreflang ?? null, href: attrs.href ?? null });
        }
    }

    for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
        const attrs = parseAttributes(match[0]);
        if ((attrs.name ?? "").toLowerCase() === "robots") {
            const directives = (attrs.content ?? "").toLowerCase().split(/[\s,]+/);
            if (directives.includes("noindex")) {
                noindex = true;
            }
        }
        if ((attrs["http-equiv"] ?? "").toLowerCase() === "refresh") {
            refresh = true;
        }
    }

    return { htmlLang, canonicals, alternates, noindex, refresh };
}

function listFilesRecursive(root, prefix = "") {
    if (!existsSync(root) || !statSync(root).isDirectory()) {
        return [];
    }

    const files = [];
    for (const entry of readdirSync(root, { withFileTypes: true })) {
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            files.push(...listFilesRecursive(path.join(root, entry.name), relative));
        } else if (entry.isFile()) {
            files.push(relative);
        }
    }
    return files;
}

function routeFromHtmlFile(relativePath) {
    if (relativePath === "index.html") {
        return "/";
    }
    if (relativePath.endsWith("/index.html")) {
        return `/${relativePath.slice(0, -"/index.html".length)}`;
    }
    if (relativePath.endsWith(".html")) {
        return `/${relativePath.slice(0, -".html".length)}`;
    }
    return `/${relativePath}`;
}

function classifyRoute(route, htmlLang) {
    if (route === "/") {
        return { kind: "redirect", lang: htmlLang || "unknown" };
    }

    const segments = route.split("/").filter(Boolean);
    const lang = segments[0] ?? htmlLang ?? "unknown";

    if (segments.length === 1) {
        return { kind: "homepage", lang };
    }
    if (segments[1] === "specs") {
        if (segments.length === 2) {
            return { kind: "versions", lang };
        }
        if (segments.length === 3 && segments[2] === "latest") {
            return { kind: "redirect", lang };
        }
        if (segments.length === 4 && segments[3] === "grammar") {
            return { kind: "grammar", lang };
        }
        return { kind: "spec", lang };
    }
    return { kind: "other", lang };
}

function parseSitemap(xml) {
    const entries = [];
    for (const urlMatch of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
        const block = urlMatch[1];
        const locMatch = /<loc>([\s\S]*?)<\/loc>/.exec(block);
        const loc = locMatch ? decodeEntities(locMatch[1].trim()) : null;
        const alternates = [];
        for (const linkMatch of block.matchAll(/<xhtml:link\b[^>]*>/g)) {
            const attrs = parseAttributes(linkMatch[0]);
            alternates.push({ hreflang: attrs.hreflang ?? null, href: attrs.href ?? null });
        }
        entries.push({ loc, alternates });
    }
    return entries;
}

function compareVersionStrings(a, b) {
    const split = (value) =>
        value
            .replace(/^v/, "")
            .split(/[.+-]/)
            .map((part) => (/^\d+$/.test(part) ? Number(part) : part));
    const left = split(a);
    const right = split(b);
    for (let index = 0; index < Math.max(left.length, right.length); index++) {
        const l = left[index];
        const r = right[index];
        if (l === r) {
            continue;
        }
        if (l === undefined) {
            return -1;
        }
        if (r === undefined) {
            return 1;
        }
        if (typeof l === "number" && typeof r === "number") {
            return l - r;
        }
        return String(l).localeCompare(String(r));
    }
    return 0;
}

function formatPageList(routes) {
    return routes.toSorted((a, b) => a.localeCompare(b)).join(", ");
}

function summarizePages(pages, locales) {
    const lines = [`HTML pages: ${pages.length}`];
    const orderedLocales = [...locales];
    for (const page of pages) {
        if (!orderedLocales.includes(page.lang)) {
            orderedLocales.push(page.lang);
        }
    }

    for (const lang of orderedLocales) {
        const langPages = pages.filter((page) => page.lang === lang);
        const count = (kind) => langPages.filter((page) => page.kind === kind).length;
        const other = count("other");
        lines.push(`  ${lang}: ${langPages.length} total`);
        lines.push(`    homepage: ${count("homepage")}`);
        lines.push(`    versions list: ${count("versions")}`);
        lines.push(`    spec pages: ${count("spec")}`);
        lines.push(`    grammar pages: ${count("grammar")}`);
        lines.push(`    redirects: ${count("redirect")}`);
        if (other > 0) {
            lines.push(`    other: ${other}`);
        }
    }
    return lines;
}

function summarizeExclusions(leftOut) {
    const redirects = leftOut.filter((page) => page.kind === "redirect").map((page) => page.route);
    const drafts = leftOut
        .filter((page) => page.kind !== "redirect" && page.noindex && page.isDraft)
        .map((page) => page.route);
    const noindexOthers = leftOut
        .filter((page) => page.kind !== "redirect" && page.noindex && !page.isDraft)
        .map((page) => page.route);
    const missing = leftOut.filter((page) => page.kind !== "redirect" && !page.noindex).map((page) => page.route);

    const groups = [];
    if (redirects.length > 0) {
        const label = redirects.length === 1 ? "redirect" : "redirects";
        groups.push(
            redirects.length <= 2
                ? `${redirects.length} ${label}: ${formatPageList(redirects)}`
                : `${redirects.length} ${label}`
        );
    }
    if (drafts.length > 0) {
        const label = drafts.length === 1 ? "draft page (noindex)" : "draft pages (noindex)";
        groups.push(
            drafts.length <= 2 ? `${drafts.length} ${label}: ${formatPageList(drafts)}` : `${drafts.length} ${label}`
        );
    }
    if (noindexOthers.length > 0) {
        const label = noindexOthers.length === 1 ? "noindex page" : "noindex pages";
        groups.push(
            noindexOthers.length <= 2
                ? `${noindexOthers.length} ${label}: ${formatPageList(noindexOthers)}`
                : `${noindexOthers.length} ${label}`
        );
    }
    if (missing.length > 0) {
        const label = missing.length === 1 ? "page missing from sitemap" : "pages missing from sitemap";
        groups.push(
            missing.length <= 2
                ? `${missing.length} ${label}: ${formatPageList(missing)}`
                : `${missing.length} ${label}`
        );
    }
    return groups;
}

function summarizeSitemap(sitemapEntries, leftOut) {
    const lines = [`Sitemap: ${sitemapEntries.length} URLs`];
    if (leftOut.length === 0) {
        lines.push("  all HTML pages are included");
        return lines;
    }
    lines.push(`  not included: ${leftOut.length}`);
    for (const group of summarizeExclusions(leftOut)) {
        lines.push(`    ${group}`);
    }
    return lines;
}

function summarizeFiles(distFiles) {
    const lines = ["Files"];
    const fileSet = new Set(distFiles);
    const topLevel = ["robots.txt", "sitemap.xml"].map((file) => (fileSet.has(file) ? file : `${file} (missing)`));
    lines.push(`  ${topLevel.join(", ")}`);

    const resources = distFiles.filter((file) => file.startsWith("resources/"));
    lines.push(`  resources (${resources.length} files)`);
    if (resources.length === 0) {
        return lines;
    }

    const versionFiles = new Map();
    const topResources = [];
    const logoFiles = [];
    for (const resource of resources) {
        const relative = resource.slice("resources/".length);
        const segments = relative.split("/");
        if (segments.length === 1) {
            topResources.push(relative);
        } else if (segments[0] === "logos") {
            logoFiles.push(segments.slice(1).join("/"));
        } else {
            const version = segments[0];
            if (!versionFiles.has(version)) {
                versionFiles.set(version, []);
            }
            versionFiles.get(version).push(segments.slice(1).join("/"));
        }
    }

    const versions = [...versionFiles.keys()];
    const released = versions.filter((version) => /^v\d/.test(version));
    const drafts = versions.filter((version) => version === "draft");
    const otherVersions = versions.filter((version) => !released.includes(version) && !drafts.includes(version));
    released.sort(compareVersionStrings);

    const releasedGroups = new Map();
    for (const version of released) {
        const signature = versionFiles.get(version).toSorted().join(", ");
        if (!releasedGroups.has(signature)) {
            releasedGroups.set(signature, []);
        }
        releasedGroups.get(signature).push(version);
    }
    for (const [signature, group] of releasedGroups) {
        const count = group.reduce((total, version) => total + versionFiles.get(version).length, 0);
        const label = group.length > 1 ? `${group[0]}–${group[group.length - 1]}` : group[0];
        lines.push(`    ${label} (${count} files): ${signature}`);
    }
    for (const version of [...drafts, ...otherVersions]) {
        const files = versionFiles.get(version);
        lines.push(`    ${version} (${files.length} files): ${files.toSorted().join(", ")}`);
    }

    const generalCount = topResources.length + logoFiles.length;
    const generalParts = [];
    if (topResources.length > 0) {
        generalParts.push(topResources.toSorted().join(", "));
    }
    if (logoFiles.length > 0) {
        const sortedLogos = logoFiles.toSorted((a, b) => {
            const aSvg = a.endsWith(".svg");
            const bSvg = b.endsWith(".svg");
            if (aSvg !== bSvg) {
                return aSvg ? -1 : 1;
            }
            return a.localeCompare(b, undefined, { numeric: true });
        });
        generalParts.push(`logos: ${sortedLogos.join(", ")}`);
    }
    lines.push(`    general (${generalCount} files): ${generalParts.join("; ")}`);
    return lines;
}

function summarizeCoverage(pages, locales, defaultLocale) {
    const pageLocales = pages.map((page) => page.lang);
    const allLocales = [...locales];
    for (const lang of pageLocales) {
        if (!allLocales.includes(lang)) {
            allLocales.push(lang);
        }
    }

    const specAndGrammar = (lang) => {
        const langPages = pages.filter((page) => page.lang === lang && !page.redirect);
        const grammar = langPages.filter((page) => page.kind === "grammar").length;
        const spec = langPages.filter((page) => page.kind === "spec").length;
        return { spec, grammar, total: spec + grammar };
    };

    if (allLocales.length <= 1) {
        const only = allLocales[0] ?? defaultLocale;
        const { spec, grammar } = specAndGrammar(only);
        return [`Language coverage: ${only} — ${spec} spec, ${grammar} grammar (only locale)`];
    }

    const lines = ["Language coverage"];
    const defaultPages = pages
        .filter((page) => page.lang === defaultLocale && !page.redirect)
        .map((page) => ({ identity: page.route.slice(`/${defaultLocale}`.length) || "/" }))
        .toSorted((a, b) => a.identity.localeCompare(b.identity));
    const defaultSummary = specAndGrammar(defaultLocale);

    for (const lang of allLocales) {
        const summary = specAndGrammar(lang);
        if (lang === defaultLocale) {
            lines.push(
                `  ${lang}: ${summary.spec} spec, ${summary.grammar} grammar (default locale, ${summary.total} pages)`
            );
            continue;
        }

        const translated = new Set(
            pages
                .filter((page) => page.lang === lang && !page.redirect)
                .map((page) => page.route.slice(`/${lang}`.length) || "/")
        );
        const missing = defaultPages.map((page) => page.identity).filter((identity) => !translated.has(identity));
        const percent = defaultSummary.total === 0 ? 100 : Math.round((summary.total / defaultSummary.total) * 100);
        lines.push(
            `  ${lang}: ${summary.spec} spec, ${summary.grammar} grammar (vs ${defaultLocale}: ${defaultSummary.spec} spec, ${defaultSummary.grammar} grammar; ${summary.total}/${defaultSummary.total} pages, ${percent}%)`
        );
        if (missing.length === 0) {
            lines.push(`    all ${defaultPages.length} default pages translated`);
        } else {
            const prefix = `    missing ${missing.length} default ${missing.length === 1 ? "page" : "pages"}: `;
            let current = prefix;
            for (let index = 0; index < missing.length; index++) {
                const item = `${missing[index]}${index < missing.length - 1 ? "," : ""}`;
                if (current.length + item.length + 1 > 110 && current !== prefix) {
                    lines.push(current);
                    current = "      ";
                }
                current += `${current.endsWith(": ") || current === "      " ? "" : " "}${item}`;
            }
            lines.push(current);
        }
    }
    return lines;
}

export function buildReport({ locales = ["en"], defaultLocale = "en" } = {}) {
    let configuredSite;

    return {
        name: "build-report",
        hooks: {
            "astro:config:done": ({ config }) => {
                configuredSite = config.site;
            },
            "astro:build:done": async ({ dir, logger }) => {
                if (!configuredSite) {
                    throw new Error("build-report requires `site` to be configured in astro.config.mjs");
                }

                const distDir = fileURLToPath(dir);
                const siteUrl = configuredSite instanceof URL ? configuredSite : new URL(configuredSite);
                const siteOrigin = siteUrl.origin;

                const resolveSameOriginPath = (href) => {
                    if (typeof href !== "string" || href.length === 0) {
                        return null;
                    }
                    try {
                        const url = new URL(href, siteUrl);
                        if (url.origin !== siteOrigin) {
                            return null;
                        }
                        return decodeURIComponent(url.pathname);
                    } catch {
                        return null;
                    }
                };

                const routeFromUrl = (href) => {
                    const pathname = resolveSameOriginPath(href);
                    if (pathname === null) {
                        return null;
                    }
                    const trimmed = pathname.replace(/\/+$/, "");
                    return trimmed === "" ? "/" : trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
                };

                const distCandidates = (href) => {
                    const pathname = resolveSameOriginPath(href);
                    if (pathname === null) {
                        return null;
                    }
                    const trimmed = pathname.replace(/^\/+/, "").replace(/\/+$/, "");
                    if (trimmed === "") {
                        return ["index.html"];
                    }
                    return [`${trimmed}.html`, `${trimmed}/index.html`];
                };

                const describeCandidates = (href) => {
                    const candidates = distCandidates(href);
                    return candidates
                        ? candidates.map((candidate) => `dist/${candidate}`).join(" or ")
                        : "a same-origin URL";
                };

                const distFileForHref = (href) => {
                    const candidates = distCandidates(href);
                    if (!candidates) {
                        return null;
                    }
                    for (const candidate of candidates) {
                        const fullPath = path.join(distDir, candidate);
                        if (existsSync(fullPath) && statSync(fullPath).isFile()) {
                            return fullPath;
                        }
                    }
                    return null;
                };

                const distFiles = listFilesRecursive(distDir);
                const htmlFiles = distFiles.filter((file) => file.endsWith(".html"));
                const pages = htmlFiles.map((relativeFile) => {
                    const route = routeFromHtmlFile(relativeFile);
                    const html = readFileSync(path.join(distDir, relativeFile), "utf8");
                    const parsed = parseHtmlPage(html);
                    const classification = classifyRoute(route, parsed.htmlLang);
                    const lang =
                        classification.kind === "other" ? parsed.htmlLang || classification.lang : classification.lang;
                    const isRedirect = classification.kind === "redirect" || parsed.refresh;
                    return {
                        file: relativeFile,
                        route,
                        kind: classification.kind,
                        lang,
                        noindex: parsed.noindex,
                        isRedirect,
                        isDraft: route.includes("/specs/draft") || route.endsWith("/specs/draft"),
                        canonicals: parsed.canonicals,
                        alternates: parsed.alternates,
                    };
                });

                const sitemapPath = path.join(distDir, "sitemap.xml");
                const sitemapExists = existsSync(sitemapPath);
                const sitemapEntries = sitemapExists ? parseSitemap(readFileSync(sitemapPath, "utf8")) : [];
                const sitemapRoutes = new Set();
                for (const entry of sitemapEntries) {
                    if (entry.loc) {
                        const route = routeFromUrl(entry.loc);
                        if (route !== null) {
                            sitemapRoutes.add(route);
                        }
                    }
                }

                const problemsByCheck = CHECK_NAMES.map(() => []);
                const addProblem = (checkIndex, message) => {
                    problemsByCheck[checkIndex].push(message);
                };

                // 1. Every HTML page is either in the sitemap or noindex.
                for (const page of pages) {
                    if (!sitemapRoutes.has(page.route) && !page.noindex) {
                        addProblem(
                            0,
                            `Page ${page.route} (${page.file}) is not in sitemap.xml and is not marked noindex`
                        );
                    }
                }

                // 2. Every sitemap loc and alternate href maps to an existing dist file.
                if (!sitemapExists) {
                    addProblem(1, "sitemap.xml is missing from dist/");
                }
                for (const entry of sitemapEntries) {
                    if (!entry.loc) {
                        addProblem(1, "Sitemap <url> entry has no <loc>");
                        continue;
                    }
                    if (!distFileForHref(entry.loc)) {
                        addProblem(1, `Sitemap <loc> ${entry.loc} does not map to ${describeCandidates(entry.loc)}`);
                    }
                    for (const alternate of entry.alternates) {
                        if (!alternate.href) {
                            addProblem(
                                1,
                                `Sitemap alternate (hreflang="${alternate.hreflang ?? "unknown"}") for ${entry.loc} has no href`
                            );
                            continue;
                        }
                        if (!distFileForHref(alternate.href)) {
                            addProblem(
                                1,
                                `Sitemap alternate ${alternate.href} (hreflang="${alternate.hreflang ?? "unknown"}") for ${entry.loc} does not map to ${describeCandidates(alternate.href)}`
                            );
                        }
                    }
                }

                // 3. Every non-redirect page has one canonical, an own-language alternate, one x-default,
                //    and every canonical/alternate href exists in dist/.
                for (const page of pages) {
                    if (page.isRedirect) {
                        continue;
                    }
                    if (page.canonicals.length !== 1) {
                        addProblem(
                            2,
                            `Page ${page.route} has ${page.canonicals.length} canonical link${page.canonicals.length === 1 ? "" : "s"}, expected 1`
                        );
                    }
                    for (const href of page.canonicals) {
                        if (!href) {
                            addProblem(2, `Page ${page.route} has a canonical link with no href`);
                            continue;
                        }
                        if (!distFileForHref(href)) {
                            addProblem(
                                2,
                                `Page ${page.route} canonical ${href} does not map to ${describeCandidates(href)}`
                            );
                        }
                    }

                    const ownLangAlternates = page.alternates.filter((alternate) => alternate.hreflang === page.lang);
                    if (ownLangAlternates.length === 0) {
                        addProblem(2, `Page ${page.route} has no alternate hreflang="${page.lang}"`);
                    }
                    const xDefaults = page.alternates.filter((alternate) => alternate.hreflang === "x-default");
                    if (xDefaults.length !== 1) {
                        addProblem(
                            2,
                            `Page ${page.route} has ${xDefaults.length} x-default alternate${xDefaults.length === 1 ? "" : "s"}, expected 1`
                        );
                    }
                    for (const alternate of page.alternates) {
                        if (!alternate.href) {
                            addProblem(
                                2,
                                `Page ${page.route} has an alternate link with no href (hreflang="${alternate.hreflang ?? "unknown"}")`
                            );
                            continue;
                        }
                        if (!distFileForHref(alternate.href)) {
                            addProblem(
                                2,
                                `Page ${page.route} alternate ${alternate.href} (hreflang="${alternate.hreflang ?? "unknown"}") does not map to ${describeCandidates(alternate.href)}`
                            );
                        }
                    }
                }

                // 4. No noindex page appears in the sitemap.
                for (const page of pages) {
                    if (page.noindex && sitemapRoutes.has(page.route)) {
                        addProblem(3, `Noindex page ${page.route} is listed in sitemap.xml`);
                    }
                }

                // 5. The canonical of every indexable page equals its sitemap <loc>.
                for (const page of pages) {
                    if (page.noindex || page.isRedirect || page.canonicals.length !== 1) {
                        continue;
                    }
                    const canonical = page.canonicals[0];
                    if (!canonical) {
                        continue;
                    }
                    for (const entry of sitemapEntries) {
                        if (!entry.loc || routeFromUrl(entry.loc) !== page.route) {
                            continue;
                        }
                        if (canonical !== entry.loc) {
                            addProblem(
                                4,
                                `Indexable page ${page.route} canonical ${canonical} does not equal sitemap <loc> ${entry.loc}`
                            );
                        }
                    }
                }

                const leftOut = pages.filter((page) => !sitemapRoutes.has(page.route));
                const summaryLines = [
                    "Build report",
                    ...summarizePages(pages, locales),
                    ...summarizeSitemap(sitemapEntries, leftOut),
                    ...summarizeFiles(distFiles),
                    ...summarizeCoverage(pages, locales, defaultLocale),
                    "Checks",
                ];

                for (const line of summaryLines) {
                    logger.info(line);
                }

                const totalProblems = problemsByCheck.reduce((total, problems) => total + problems.length, 0);
                for (let index = 0; index < CHECK_NAMES.length; index++) {
                    const problems = problemsByCheck[index];
                    if (problems.length === 0) {
                        logger.info(`  ✓ ${CHECK_NAMES[index]}`);
                    } else {
                        logger.error(
                            `  ✗ ${CHECK_NAMES[index]} (${problems.length} problem${problems.length === 1 ? "" : "s"})`
                        );
                    }
                }

                if (totalProblems > 0) {
                    for (const problems of problemsByCheck) {
                        for (const problem of problems) {
                            logger.error(`  - ${problem}`);
                        }
                    }
                    throw new Error(
                        `Build report failed with ${totalProblems} problem${totalProblems === 1 ? "" : "s"}`
                    );
                }
                logger.info(`All ${CHECK_NAMES.length} checks passed`);
            },
        },
    };
}

export default buildReport;
