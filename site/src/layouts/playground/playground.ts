import type { Segment } from "@bconf/language-service";
import { writeKeyPath } from "@bconf/language-service/utils";
import { format } from "@lib/locale/format";
import { readMessages } from "@lib/locale/client";
import type { Messages } from "@lib/locale/messages";
import { readStorage, writeStorage } from "@lib/utils/storage";
import { FileEditor, ResultViewer } from "./editor";
import { createText, renderCall, renderDescription } from "./description";
import type { Documents, Problem } from "./documents";
import { clone, find, shortName } from "./elements";
import type { EvaluationResult, RemoteImport } from "./engine";
import { examples } from "./examples";
import { Explorer } from "./explorer";
import { showCode } from "./highlight";
import type { Description } from "./language";
import { LanguageClient } from "./language-client";
import { PaneLayout } from "./layout";
import { findLine, findPath } from "./output-path";
import {
    createEmptyProject,
    createFileName,
    decodeProject,
    HASH_PREFIX,
    isValidFileName,
    parseProject,
    readProjectFiles,
    type Project,
} from "./project";
import { RemoteFiles } from "./remote-files";
import { RemotePanel } from "./remote-panel";
import { Runner, TIME_LIMIT_MS } from "./runner";
import { createSharePanel } from "./share-panel";

export type ResultView = keyof Messages["playground"]["views"];

/** The kinds of problems that can be shown or hidden. */
export type ProblemFilter = "error" | "warning" | "info";

const STORAGE_KEY = "playground";
const FILTERS_KEY = "playground-filters";
const FILTERS: readonly ProblemFilter[] = ["error", "warning", "info"];
const TYPING_DELAY_MS = 200;
const RUNNING_DELAY_MS = 400;
const CURSOR_DELAY_MS = 120;

export async function startPlayground(root: HTMLElement): Promise<void> {
    const shared = await readSharedProject();
    const playground = new Playground(root);
    playground.load(shared ?? readSavedProject() ?? examples[0]?.project ?? createEmptyProject());
    if (shared === undefined && location.hash.startsWith(HASH_PREFIX)) {
        playground.showInvalidLink();
    }

    window.addEventListener("hashchange", async () => {
        if (!location.hash.startsWith(HASH_PREFIX)) {
            return;
        }
        const shared = await readSharedProject();
        if (shared === undefined) {
            playground.showInvalidLink();
        } else {
            playground.load(shared);
        }
    });
}

async function readSharedProject(): Promise<Project | undefined> {
    const { hash } = location;
    return hash.startsWith(HASH_PREFIX) ? decodeProject(hash.slice(HASH_PREFIX.length)) : undefined;
}

function readSavedProject(): Project | undefined {
    return parseProject(readStorage(STORAGE_KEY) ?? "");
}

class Playground {
    readonly #root: HTMLElement;
    readonly #messages: Messages["playground"]["dynamic"];
    readonly #remote = new RemoteFiles();
    readonly #runner: Runner;
    readonly #editor: FileEditor;
    readonly #viewer: ResultViewer;
    readonly #explorer: Explorer;
    readonly #remotePanel: RemotePanel;
    #project: Project = createEmptyProject();
    /** The name of a file of the project, or the URL of a remote file. */
    #open = "";
    #view: ResultView = "output";
    #result: EvaluationResult | undefined;
    #problems: Problem[] = [];
    #remoteImports: RemoteImport[] = [];
    /** Whether remote files have to be allowed or denied first. */
    #waiting = false;
    /** The files that the shown output is from. */
    #shown: { documents: Documents; main: string } | undefined;
    /** The remote files of the last evaluation. */
    #loaded: Documents["remote"] = {};
    readonly #language: LanguageClient;
    #cursor: Description | undefined;
    #hasDetails = false;
    readonly #layout: PaneLayout;
    readonly #filters = readFilters();
    #cursorTimer: ReturnType<typeof setTimeout> | undefined;
    /** The value in the output whose origin is shown. */
    #selected: Segment[] | undefined;
    /** Whether the results are from an earlier document, or from one that is not valid. */
    #outdated = false;
    #typingTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(root: HTMLElement) {
        this.#root = root;
        this.#messages = readMessages<Messages["playground"]["dynamic"]>(root);
        const createWorker = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
        this.#language = new LanguageClient(createWorker);
        this.#runner = new Runner(createWorker, (url, from) => this.#remote.load(url, from));
        this.#editor = new FileEditor({
            parent: this.#get("editor"),
            onChange: (source) => this.#edit(source),
            assistant: {
                suggest: (offset) => this.#ask("suggest", offset),
                describe: (offset) => this.#ask("describe", offset),
                call: (offset) => this.#ask("call", offset),
                renderDescription: (description) =>
                    renderDescription(description, this.#open, this.#messages, this.#explorer),
                renderCall,
                renderSuggestion: ({ description }) => (description ? createText(description) : null),
                requiredLabel: this.#messages.describe.required,
                onCursor: () => this.#describeCursor(),
                onOpenDefinition: async (offset) => this.#goToDefinition(await this.#ask("describe", offset)),
                onOpenDetails: () => {
                    this.#toggleDetails(true);
                    return this.#cursor !== undefined;
                },
            },
        });
        const viewer = this.#get("viewer");
        this.#viewer = new ResultViewer(viewer, viewer.dataset.label ?? "", (line) => this.#selectOutput(line));
        this.#explorer = new Explorer({
            list: this.#get("explorer"),
            templates: {
                group: this.#get("group-template"),
                item: this.#get("item-template"),
                step: this.#get("step-template"),
            },
            messages: this.#messages,
            onOpen: (file, from) => {
                this.#switchFile(file);
                this.#editor.select(from);
            },
        });
        this.#remotePanel = new RemotePanel({
            remote: this.#remote,
            cards: this.#get("permission"),
            list: this.#get("remote-list"),
            templates: { card: this.#get("permission-template"), item: this.#get("remote-template") },
            messages: this.#messages,
            onChange: () => void this.#answer(),
            onAsk: () => {
                this.#render();
                this.#focusPermission();
            },
        });
        createSharePanel({
            trigger: this.#get("share"),
            panel: this.#get("share-panel"),
            messages: this.#messages,
            getProject: () => this.#project,
            onStatus: (text) => this.#setStatus(text),
        });
        this.#layout = new PaneLayout(this.#get("panes"));
        this.#addListeners();
    }

    /** Replaces everything with another project. */
    load(project: Project): void {
        this.#project = structuredClone(project);
        this.#result = undefined;
        this.#problems = [];
        this.#remoteImports = [];
        this.#shown = undefined;
        this.#loaded = {};
        this.#selected = undefined;
        this.#editor.reset();
        this.#explorer.reset();
        const example = examples.find((item) => isSameProject(item.project, project));
        this.#get<HTMLSelectElement>("example").value = example?.id ?? "";
        this.#renderEnvironment();
        this.#openFile(this.#main);
        void this.#evaluate();
    }

    showInvalidLink(): void {
        this.#setStatus(this.#messages.invalidLink);
    }

    get #main(): string {
        return this.#project.files[0]?.name ?? "";
    }

    get #remoteFiles() {
        return this.#result?.remoteFiles ?? [];
    }

    // --- Changes

    #addListeners(): void {
        const exampleSelect = this.#get<HTMLSelectElement>("example");
        exampleSelect.addEventListener("change", () => {
            const example = examples.find(({ id }) => id === exampleSelect.value);
            if (example !== undefined && this.#confirmReplace()) {
                this.#replace(example.project);
            } else {
                exampleSelect.value = "";
            }
        });
        this.#get("empty").addEventListener("click", () => {
            if (this.#confirmReplace()) {
                this.#replace(createEmptyProject());
                this.#editor.focus();
            }
        });
        const upload = this.#get<HTMLInputElement>("upload");
        this.#get("open-file").addEventListener("click", () => upload.click());
        upload.addEventListener("change", async () => {
            const project = await readProjectFiles([...(upload.files ?? [])]);
            // The same file can be opened again.
            upload.value = "";
            if (project === undefined) {
                this.#setStatus(this.#messages.invalidFile);
            } else if (this.#confirmReplace()) {
                this.#replace(project);
            }
        });
        this.#get("add-file").addEventListener("click", () => {
            const name = createFileName(this.#project.files);
            this.#project.files.push({ name, source: "" });
            this.#openFile(name);
            this.#changed();
            this.#startRename(name);
        });
        this.#get("add-variable").addEventListener("click", () => {
            this.#project.env.push({ name: "", value: "" });
            this.#renderEnvironment();
            this.#get("variables").querySelector<HTMLElement>("li:last-child input")?.focus();
        });
        this.#get("origin-close").addEventListener("click", () => {
            this.#selected = undefined;
            void this.#renderOrigin();
        });
        this.#get("details-toggle").addEventListener("click", () => this.#toggleDetails(!this.#hasDetails));
        this.#get("definition").addEventListener("click", () => this.#goToDefinition(this.#cursor));
        for (const button of this.#root.querySelectorAll<HTMLElement>("[data-filter]")) {
            const filter = button.dataset.filter as ProblemFilter;
            button.addEventListener("click", () => {
                if (!this.#filters.delete(filter)) {
                    this.#filters.add(filter);
                    this.#layout.setClosed("problems", false);
                }
                writeStorage(FILTERS_KEY, JSON.stringify([...this.#filters]));
                this.#renderProblems();
            });
        }
        this.#get("copy").addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(this.#viewText(this.#result));
                this.#setStatus(this.#messages.copied);
            } catch {
                this.#setStatus(this.#messages.copyFailed);
            }
        });
        for (const button of this.#root.querySelectorAll<HTMLElement>("[data-view]")) {
            button.addEventListener("click", () => {
                this.#view = button.dataset.view as ResultView;
                this.#renderResults();
                this.#viewer.scrollToTop();
                this.#get("explorer").scrollTop = 0;
            });
        }
    }

    #confirmReplace(): boolean {
        const known = [createEmptyProject(), ...examples.map(({ project }) => project)];
        return (
            known.some((project) => isSameProject(project, this.#project)) ||
            window.confirm(this.#messages.confirmReplace)
        );
    }

    #replace(project: Project): void {
        this.load(project);
        this.#save();
    }

    #edit(source: string): void {
        const file = this.#project.files.find(({ name }) => name === this.#open);
        if (file !== undefined) {
            file.source = source;
            this.#changed();
        }
    }

    /** Saves the project, and evaluates it once there are no more changes for a moment. */
    #changed(): void {
        this.#get<HTMLSelectElement>("example").value = "";
        this.#save();
        clearTimeout(this.#typingTimer);
        this.#typingTimer = setTimeout(() => void this.#evaluate(), TYPING_DELAY_MS);
    }

    #save(): void {
        writeStorage(STORAGE_KEY, JSON.stringify(this.#project));
        this.#setStatus("");
        if (location.hash !== "") {
            // The link is for the version before this change, and would replace it when the page is reloaded.
            history.replaceState(null, "", location.pathname + location.search);
        }
    }

    #setStatus(text: string): void {
        this.#get("status").textContent = text;
    }

    // --- Evaluation

    async #evaluate(): Promise<void> {
        clearTimeout(this.#typingTimer);
        const runningTimer = setTimeout(() => {
            this.#get("problems-status").textContent = this.#messages.running;
        }, RUNNING_DELAY_MS);
        const { files, env } = this.#project;
        const outcome = await this.#runner.run({
            files: Object.fromEntries(files.map(({ name, source }) => [name, source])),
            main: this.#main,
            env: Object.fromEntries(env.filter(({ name }) => name !== "").map(({ name, value }) => [name, value])),
            tree: this.#open,
        });
        clearTimeout(runningTimer);

        switch (outcome.status) {
            case "replaced":
                return;
            case "done":
                this.#showResult(outcome.result);
                break;
            default: {
                const reason =
                    outcome.status === "timeout"
                        ? format(this.#messages.timeout, { seconds: String(TIME_LIMIT_MS / 1000) })
                        : this.#messages.failed;
                this.#problems = [{ reason, file: this.#main, severity: "error" }];
                this.#outdated = true;
            }
        }
        this.#render();
    }

    #showResult(result: EvaluationResult): void {
        const failed = result.output === null;
        this.#loaded = result.documents.remote;
        this.#problems = result.problems;
        this.#outdated = failed || !result.isValid;
        // A document that is not valid may not get to all of its imports.
        const known = this.#remoteImports.filter(({ status }) => status !== "blocked");
        this.#remoteImports = failed ? mergeByUrl(known, result.remoteImports) : result.remoteImports;

        // While something is being typed the document is often not valid. Keeping the last results is less distracting.
        if (failed && this.#result?.output != null) {
            const remoteFiles = mergeByUrl(this.#remoteFiles, result.remoteFiles);
            this.#result = { ...this.#result, tree: result.tree, remoteFiles };
            return;
        }

        this.#result = result;
        this.#shown = failed ? undefined : { documents: result.documents, main: this.#main };
    }

    // --- Rendering

    #render(): void {
        const known = [...this.#project.files.map(({ name }) => name), ...this.#remoteFiles.map(({ url }) => url)];
        if (!known.includes(this.#open)) {
            this.#openFile(this.#main);
        } else if (this.#remoteFiles.some(({ url }) => url === this.#open)) {
            // It can have changed on the server.
            this.#openFile(this.#open);
        }
        this.#waiting = this.#remotePanel.show(this.#remoteImports);
        this.#get("remote").hidden = this.#get("remote-list").childElementCount === 0;
        this.#renderFiles();
        this.#renderResults();
        this.#renderProblems();
        this.#describeCursor();
    }

    #openFile(key: string): void {
        const changed = this.#open !== key;
        const file = this.#project.files.find(({ name }) => name === key);
        const remote = this.#remoteFiles.find(({ url }) => url === key);
        this.#open = key;
        this.#editor.open({
            key,
            source: file?.source ?? remote?.source ?? "",
            label: format(this.#messages.editor, { name: key }),
            readOnly: file === undefined,
        });
        this.#get("remote-bar").hidden = remote === undefined;
        this.#get("remote-url").textContent = remote?.url ?? "";
        if (changed) {
            this.#cursor = undefined;
            this.#renderFiles();
            this.#describeCursor();
        }
        this.#renderProblems();
    }

    #selectOutput(line: number): void {
        if (this.#view === "output" && this.#shown !== undefined) {
            this.#selected = findPath((index) => this.#viewer.getLine(index), line);
            void this.#renderOrigin();
        }
    }

    /** Evaluates again after an answer, which removes the button that had the focus. */
    async #answer(): Promise<void> {
        await this.#evaluate();
        if (document.activeElement === document.body) {
            this.#focusPermission();
        }
    }

    #focusPermission(): void {
        const next = this.#waiting ? "[data-playground-permission] input:checked" : "[data-view][data-active]";
        find(this.#root, next).focus();
    }

    /** Opens a file because of a click, which also changes whose syntax tree is shown. */
    #switchFile(key: string): void {
        if (key !== this.#open) {
            this.#openFile(key);
            void this.#evaluate();
        }
    }

    #renderFiles(): void {
        const list = this.#get("files");
        if (list.querySelector("input") !== null) {
            // A file is being renamed.
            return;
        }

        const { files } = this.#project;
        const local = files.map(({ name }, index) => {
            const item = this.#createTab(name, name, index === 0 && files.length > 1 ? this.#messages.mainFile : name);
            const active = name === this.#open;
            const rename = find(item, "[data-rename]");
            rename.hidden = !active;
            rename.ariaLabel = format(this.#messages.rename, { name });
            rename.addEventListener("click", () => this.#startRename(name));
            const remove = find(item, "[data-remove]");
            remove.hidden = !active || index === 0;
            remove.ariaLabel = format(this.#messages.remove, { name });
            remove.addEventListener("click", () => this.#removeFile(name));
            return item;
        });
        const remote = this.#remoteFiles.map(({ url }) => {
            const item = this.#createTab(url, shortName(url), format(this.#messages.remoteFile, { url }));
            find(item, "[data-remote-icon]").hidden = false;
            return item;
        });
        list.replaceChildren(...local, ...remote);
    }

    #createTab(key: string, label: string, title: string): HTMLElement {
        const item = this.#clone("file-template");
        const button = find(item, "[data-open]");
        const active = key === this.#open;
        const errors = this.#problems.filter(({ file, severity }) => file === key && severity === "error").length;
        const count = find(item, "[data-errors]");
        count.textContent = errors === 0 ? "" : String(errors);
        count.ariaLabel =
            errors === 1 ? this.#messages.oneError : format(this.#messages.errors, { count: String(errors) });
        find(item, "[data-name]").textContent = label;
        button.title = title;
        item.toggleAttribute("data-active", active);
        if (active) {
            button.ariaCurrent = "true";
        }
        button.addEventListener("click", () => this.#switchFile(key));
        return item;
    }

    #startRename(name: string): void {
        const item = this.#get("files").querySelector<HTMLElement>("[data-active]");
        const file = this.#project.files.find((candidate) => candidate.name === name);
        if (item === null || file === undefined) {
            return;
        }

        const input = document.createElement("input");
        input.className = "field playground-rename";
        input.value = name;
        input.ariaLabel = this.#messages.fileName;
        input.autocomplete = "off";
        input.spellcheck = false;
        item.replaceChildren(input);
        input.focus();
        const extension = name.lastIndexOf(".");
        input.setSelectionRange(name.lastIndexOf("/") + 1, extension > 0 ? extension : name.length);

        const isValid = (value: string): boolean =>
            isValidFileName(value) && !this.#project.files.some((other) => other !== file && other.name === value);
        input.addEventListener("input", () => {
            const valid = isValid(input.value.trim());
            input.ariaInvalid = String(!valid);
            this.#setStatus(valid ? "" : this.#messages.invalidName);
        });

        let finished = false;
        const finish = (save: boolean): void => {
            if (finished) {
                return;
            }
            finished = true;
            const value = input.value.trim();
            input.remove();
            this.#setStatus("");
            if (save && value !== name && isValid(value)) {
                file.name = value;
                this.#openFile(value);
                this.#changed();
            }
            this.#renderFiles();
        };
        input.addEventListener("blur", () => finish(true));
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === "Escape") {
                event.preventDefault();
                finish(event.key === "Enter");
                this.#editor.focus();
            }
        });
    }

    #removeFile(name: string): void {
        const { files } = this.#project;
        const file = files.find((candidate) => candidate.name === name);
        if (file === undefined) {
            return;
        }
        if (file.source.trim() !== "" && !window.confirm(format(this.#messages.confirmRemove, { name }))) {
            return;
        }
        this.#project.files = files.filter((candidate) => candidate !== file);
        this.#openFile(this.#main);
        this.#changed();
    }

    #renderEnvironment(): void {
        const { env } = this.#project;
        const rows = env.map((variable) => {
            const row = this.#clone("variable-template");
            for (const field of ["name", "value"] as const) {
                const input = find<HTMLInputElement>(row, `[data-${field}]`);
                input.value = variable[field];
                input.addEventListener("input", () => {
                    variable[field] = input.value;
                    this.#changed();
                });
            }
            find(row, "button").addEventListener("click", () => {
                env.splice(env.indexOf(variable), 1);
                this.#renderEnvironment();
                this.#changed();
            });
            return row;
        });
        this.#get("variables").replaceChildren(...rows);
    }

    #renderResults(): void {
        const result = this.#result;
        const countItems = (view: "types" | "variables"): number =>
            result?.[view].reduce((count, { items }) => count + items.length, 0) ?? 0;
        const counts: Partial<Record<ResultView, number>> = {
            types: countItems("types"),
            variables: countItems("variables"),
        };
        for (const button of this.#root.querySelectorAll<HTMLElement>("[data-view]")) {
            const view = button.dataset.view as ResultView;
            button.toggleAttribute("data-active", view === this.#view);
            button.ariaCurrent = view === this.#view ? "true" : null;
            find(button, "[data-count]").textContent = String(counts[view] || "");
        }

        const isWaiting = this.#waiting && this.#view !== "tree";
        const isText = this.#view === "output" || this.#view === "tree";
        this.#get("permission").hidden = !isWaiting;
        this.#get("text").hidden = isWaiting || !isText;
        this.#get("explorer").hidden = isWaiting || isText;
        this.#get("pane").toggleAttribute("data-outdated", this.#outdated && this.#view !== "tree");

        if (this.#view === "types" || this.#view === "variables") {
            const groups = result?.[this.#view] ?? [];
            const explorer = this.#get("explorer");
            this.#explorer.show(this.#view, groups);
            if (groups.length === 0) {
                const empty = this.#view === "types" ? this.#messages.noTypes : this.#messages.noVariables;
                explorer.replaceChildren(
                    Object.assign(document.createElement("p"), {
                        className: "text-muted p-4 text-sm",
                        textContent: result?.output == null ? this.#messages.noResults : empty,
                    })
                );
            }
        } else {
            this.#viewer.show(this.#viewText(result));
        }
        const preview = this.#view === "output" ? result?.preview : undefined;
        this.#renderPreviewNote(preview);
        // A preview has types in it, so it is not JSON that can be used somewhere.
        this.#get("copy").hidden = this.#view === "output" && (result?.output == null || preview !== undefined);
        void this.#renderOrigin();
    }

    /** Says why the output has types instead of values. */
    #renderPreviewNote(preview: EvaluationResult["preview"]): void {
        const note = this.#get("preview-note");
        note.hidden = preview === undefined;
        if (preview === undefined) {
            return;
        }
        const { declared, unset } = preview;
        const { oneDeclared, manyDeclared, unsetVariables } = this.#messages.preview;
        const list = new Intl.ListFormat(document.documentElement.lang);
        const write = (names: readonly string[]): string => list.format(names.map((name) => `\`${name}\``));
        const parts = [
            format(declared.length === 1 ? oneDeclared : manyDeclared, { functions: write(declared) }),
            ...(unset.length === 0 ? [] : [format(unsetVariables, { variables: write(unset) })]),
        ];
        note.replaceChildren(createText({ text: parts.join(" "), isMarkdown: true }));
    }

    #viewText(result: EvaluationResult | undefined): string {
        if (result === undefined) {
            return "";
        }
        return this.#view === "tree" ? result.tree : (result.output ?? `// ${this.#messages.noResults}`);
    }

    /** Shows how the selected value in the output got there. */
    async #renderOrigin(): Promise<void> {
        const shown = this.#shown;
        const canSelect = this.#view === "output" && shown !== undefined;
        const path = canSelect ? (this.#selected ?? []) : [];
        const line =
            path.length === 0
                ? undefined
                : findLine((index) => this.#viewer.getLine(index), this.#viewer.lineCount, path);
        // The output as a whole has no origin, and a selected value can be gone after a change.
        const isShown = line !== undefined;
        this.#get("origin").hidden = !isShown;
        this.#get("origin-hint").hidden = !canSelect || isShown;
        this.#viewer.mark(line);
        if (!isShown || shown === undefined) {
            return;
        }

        const origin = await this.#language.ask(shown.documents, { type: "origin", file: shown.main, path });
        if (this.#shown !== shown || this.#selected !== path) {
            // Something else is selected or shown by now.
            return;
        }
        const steps = origin?.steps ?? [];
        this.#get("origin-path").textContent = writeKeyPath(path);
        this.#get("origin-steps").replaceChildren(...this.#explorer.createSteps(steps, shown.main));
        this.#get("origin-unknown").hidden = steps.length > 0;
    }

    #renderProblems(): void {
        const problems = this.#problems
            .filter(({ file }) => file === this.#open)
            .sort((left, right) => FILTERS.indexOf(toFilter(left)) - FILTERS.indexOf(toFilter(right)));
        const listed = problems.filter((problem) => this.#filters.has(toFilter(problem)));
        for (const button of this.#root.querySelectorAll<HTMLElement>("[data-filter]")) {
            const filter = button.dataset.filter as ProblemFilter;
            button.ariaPressed = String(this.#filters.has(filter));
            const count = problems.filter((problem) => toFilter(problem) === filter).length;
            find(button, "[data-count]").textContent = String(count);
        }
        const { noProblems, hiddenProblems, waiting } = this.#messages;
        const hasErrors = problems.some(({ severity }) => severity === "error");
        this.#get("problems-status").textContent = this.#waiting
            ? waiting
            : listed.length > 0
              ? ""
              : hasErrors
                ? hiddenProblems
                : noProblems;
        const items = listed.map(({ reason, file, position, severity }) => {
            const item = this.#clone("problem-template");
            const button = find<HTMLButtonElement>(item, "button");
            find(item, "[data-severity]").dataset.severity = toFilter({ severity });
            find(item, "[data-reason]").textContent = reason;
            find(item, "[data-place]").textContent = position ? `${position.row}:${position.column}` : "";
            const denied = this.#remoteImports.find(
                (item) => item.status === "denied" && item.file === file && item.row === position?.row
            );
            const change = find(item, "[data-change]");
            change.hidden = denied === undefined;
            change.addEventListener("click", () => denied && this.#remotePanel.ask(denied.url));
            button.disabled = position === undefined;
            button.addEventListener("click", () => {
                this.#switchFile(file);
                this.#editor.select(position?.from ?? 0);
            });
            return item;
        });
        this.#get("problems").replaceChildren(...items);
        this.#editor.showProblems(problems);
    }

    // --- What a name in the editor is

    /** The files as they are now, with the remote files of the last evaluation. */
    get #documents(): Documents {
        const files = Object.fromEntries(this.#project.files.map(({ name, source }) => [name, source]));
        return { files, remote: this.#loaded };
    }

    #ask<T extends "suggest" | "describe" | "call">(type: T, offset: number) {
        return this.#language.ask(this.#documents, { type, file: this.#open, offset });
    }

    #describeCursor(): void {
        clearTimeout(this.#cursorTimer);
        this.#cursorTimer = setTimeout(async () => {
            const [file, offset] = [this.#open, this.#editor.cursor];
            const description = await this.#ask("describe", offset);
            if (file === this.#open && offset === this.#editor.cursor) {
                this.#cursor = description;
                this.#renderCursor();
            }
        }, CURSOR_DELAY_MS);
    }

    #renderCursor(): void {
        const description = this.#cursor;
        const { describe } = this.#messages;
        const name = this.#get("cursor-name");
        name.className = `min-w-0 flex-1 truncate ${description === undefined ? "text-muted" : "font-mono"}`;
        if (description === undefined) {
            name.textContent = describe.hint;
        } else {
            showCode(name, description.summary, "bconf");
            name.title = description.isUnknown ? describe.unknown : "";
        }

        const place = description?.definition;
        const definition = this.#get("definition");
        const isHere = place?.file === this.#open && place.from === description?.range.from;
        definition.hidden = place === undefined || isHere;
        if (place !== undefined) {
            const label = place.file === this.#open ? this.#messages.line : `${shortName(place.file)}:{row}`;
            definition.textContent = format(describe.definition, { place: format(label, { row: String(place.row) }) });
        }

        const toggle = this.#get("details-toggle");
        const details = this.#get("details");
        const isOpen = this.#hasDetails && description !== undefined;
        toggle.hidden = description === undefined;
        toggle.textContent = isOpen ? describe.close : describe.details;
        toggle.ariaExpanded = String(isOpen);
        details.hidden = !isOpen;
        details.replaceChildren(
            ...(isOpen ? [renderDescription(description, this.#open, this.#messages, this.#explorer)] : [])
        );
    }

    #toggleDetails(isOpen: boolean): void {
        this.#hasDetails = isOpen;
        this.#renderCursor();
        if (isOpen) {
            this.#get("details").focus();
        }
    }

    #goToDefinition(description: Description | undefined): void {
        const place = description?.definition;
        if (place !== undefined) {
            this.#switchFile(place.file);
            this.#editor.select(place.from);
        }
    }

    // --- Elements

    #get<T extends HTMLElement = HTMLElement>(name: string): T {
        return find<T>(this.#root, `[data-playground-${name}]`);
    }

    #clone(template: string): HTMLElement {
        return clone(this.#get<HTMLTemplateElement>(template));
    }
}

function toFilter({ severity }: Pick<Problem, "severity">): ProblemFilter {
    return severity === "hint" ? "info" : severity;
}

/** The filters that were on the last time. The linter's remarks are hidden at first. */
function readFilters(): Set<ProblemFilter> {
    try {
        const saved: unknown = JSON.parse(readStorage(FILTERS_KEY) ?? "");
        if (Array.isArray(saved)) {
            return new Set(FILTERS.filter((filter) => saved.includes(filter)));
        }
    } catch {
        // Nothing was saved.
    }
    return new Set(["error", "warning"]);
}

function isSameProject(left: Project, right: Project): boolean {
    return JSON.stringify(left) === JSON.stringify(right);
}

function mergeByUrl<T extends { url: string }>(current: readonly T[], next: readonly T[]): T[] {
    return [...new Map([...current, ...next].map((file) => [file.url, file])).values()];
}
