// localStorage can throw in private modes or sandboxed frames; these wrappers treat that as empty storage.

function storage(): Storage | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

export function readStorage(key: string): string | null {
    try {
        return storage()?.getItem(key) ?? null;
    } catch {
        return null;
    }
}

export function writeStorage(key: string, value: string): void {
    try {
        storage()?.setItem(key, value);
    } catch {
        // Storage can be unavailable; the value still applies to this page view.
    }
}

export function removeStorage(key: string): void {
    try {
        storage()?.removeItem(key);
    } catch {
        // Storage can be unavailable; nothing to remove.
    }
}
