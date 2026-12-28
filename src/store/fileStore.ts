import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { isThumbnailableFile } from '@/app/lib/thumbnail/mediaTypes';

export type ThumbnailStatus = 'queued' | 'generating' | 'ready' | 'failed';

/** Authoritative per-file thumbnail state, keyed by File identity. */
export type ThumbnailState = {
    status: ThumbnailStatus;
    thumbnailUrl?: string;
    previewUrl?: string | null;
};

export type ThumbnailData = {
    file: File;
    thumbnailUrl: string;
    previewUrl?: string | null;
};

interface FileState {
    files: File[];
    filePaths: Map<File, string>;
    thumbnails: Map<File, ThumbnailState>;
    selectedFile: File | null;
}

const initialState: FileState = {
    files: [],
    filePaths: new Map(),
    thumbnails: new Map(),
    selectedFile: null,
};

/**
 * Uploaded files, file paths (Map), and per-file thumbnail state (was `fileSlice` in Redux).
 * Not persisted — unlike Redux, Zustand has no serializability middleware, so
 * `File` objects and `Map`s can live here directly. Requires immer's
 * `enableMapSet()` (called in `src/store/init.ts`) for Map drafts.
 * The store holds STATE ONLY — every action is an explicit standalone
 * function below that updates the store via setState.
 */
export const useFileStore = create<FileState>()(immer(() => initialState));

// ===================== Actions =====================
// Each action is a standalone function that explicitly updates the store,
// so components can import them directly (stable references, no hooks).

function queueIfThumbnailable(state: FileState, file: File) {
    if (!state.thumbnails.has(file) && isThumbnailableFile(file)) {
        state.thumbnails.set(file, { status: 'queued' });
    }
}

export function setFiles(files: File[]) {
    useFileStore.setState((state) => {
        state.files = files;
        // Prune thumbnails for removed files and queue new ones.
        const next = new Map<File, ThumbnailState>();
        files.forEach((file) => {
            const existing = state.thumbnails.get(file);
            if (existing) {
                next.set(file, existing);
            } else if (isThumbnailableFile(file)) {
                next.set(file, { status: 'queued' });
            }
        });
        state.thumbnails = next;
    });
}

export function addFiles(files: File[]) {
    useFileStore.setState((state) => {
        files.forEach((file) => {
            state.files.push(file);
            queueIfThumbnailable(state, file);
        });
    });
}

export function removeFile(file: File) {
    useFileStore.setState((state) => {
        state.files = state.files.filter((f) => f !== file);
        state.thumbnails.delete(file);
        state.filePaths.delete(file);
        if (state.selectedFile === file) {
            state.selectedFile = null;
        }
    });
}

export function setFilePath(file: File, path: string) {
    useFileStore.setState((state) => {
        state.filePaths.set(file, path);
    });
}

/** Marks a file's thumbnail as ready. Ignored if the file was removed meanwhile. */
export function addThumbnail(thumbnail: ThumbnailData) {
    useFileStore.setState((state) => {
        if (!state.files.includes(thumbnail.file)) return;
        state.thumbnails.set(thumbnail.file, {
            status: 'ready',
            thumbnailUrl: thumbnail.thumbnailUrl,
            previewUrl: thumbnail.previewUrl ?? null,
        });
    });
}

export function markThumbnailGenerating(file: File) {
    useFileStore.setState((state) => {
        if (!state.files.includes(file)) return;
        const existing = state.thumbnails.get(file);
        if (existing?.status === 'ready') return;
        state.thumbnails.set(file, { ...existing, status: 'generating' });
    });
}

/**
 * Record that thumbnail generation failed for `file` so the UI can render an
 * explicit "unavailable" state instead of a spinner that never stops.
 */
export function markThumbnailFailed(file: File) {
    useFileStore.setState((state) => {
        if (!state.files.includes(file)) return;
        const existing = state.thumbnails.get(file);
        if (existing?.status === 'ready') return;
        state.thumbnails.set(file, { status: 'failed' });
    });
}

/**
 * Atomically transitions all `queued` thumbnailable files to `generating`
 * and returns them, so competing generators (auto-batch vs. drag/drop queue)
 * never pick up the same file twice.
 */
export function claimQueuedThumbnails(): File[] {
    const claimed: File[] = [];
    useFileStore.setState((state) => {
        for (const file of state.files) {
            const existing = state.thumbnails.get(file);
            if (existing?.status === 'queued' && isThumbnailableFile(file)) {
                state.thumbnails.set(file, { ...existing, status: 'generating' });
                claimed.push(file);
            }
        }
    });
    return claimed;
}

export function setSelectedFile(file: File | null) {
    useFileStore.setState((state) => {
        state.selectedFile = file;
    });
}

// ===================== Non-reactive helpers =====================

/** Look up a file's stored path without subscribing to the store. */
export function getFilePath(file: File): string | undefined {
    return useFileStore.getState().filePaths.get(file);
}
