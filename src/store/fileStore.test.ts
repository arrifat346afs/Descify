import { beforeEach, describe, expect, it } from 'vitest';
import { enableMapSet } from 'immer';
import {
  useFileStore,
  addFiles,
  setFiles,
  removeFile,
  addThumbnail,
  markThumbnailGenerating,
  markThumbnailFailed,
  claimQueuedThumbnails,
} from './fileStore';

enableMapSet();

const image = (name: string, type = 'image/png') => new File(['x'], name, { type });

beforeEach(() => {
  useFileStore.setState({
    files: [],
    filePaths: new Map(),
    thumbnails: new Map(),
    selectedFile: null,
  });
});

describe('fileStore thumbnail state', () => {
  it('queues thumbnailable files and ignores others', () => {
    const img = image('a.png');
    const note = new File(['x'], 'notes.txt', { type: 'text/plain' });
    addFiles([img, note]);

    const state = useFileStore.getState();
    expect(state.thumbnails.get(img)?.status).toBe('queued');
    expect(state.thumbnails.has(note)).toBe(false);
  });

  it('claims each queued file once and transitions to generating', () => {
    const img = image('a.png');
    addFiles([img]);

    expect(claimQueuedThumbnails()).toEqual([img]);
    expect(useFileStore.getState().thumbnails.get(img)?.status).toBe('generating');
    expect(claimQueuedThumbnails()).toEqual([]);
  });

  it('resolves ready/failed states and does not regress ready to failed', () => {
    const img = image('a.png');
    addFiles([img]);

    addThumbnail({ file: img, thumbnailUrl: 'data:image/jpeg;base64,abc' });
    expect(useFileStore.getState().thumbnails.get(img)).toMatchObject({
      status: 'ready',
      thumbnailUrl: 'data:image/jpeg;base64,abc',
    });

    markThumbnailFailed(img);
    markThumbnailGenerating(img);
    expect(useFileStore.getState().thumbnails.get(img)?.status).toBe('ready');
  });

  it('does not resurrect removed files from late async results', () => {
    const img = image('a.png');
    addFiles([img]);
    removeFile(img);

    addThumbnail({ file: img, thumbnailUrl: 'url' });
    markThumbnailFailed(img);
    expect(useFileStore.getState().thumbnails.has(img)).toBe(false);
  });

  it('prunes old thumbnails on setFiles', () => {
    const oldFile = image('old.png');
    const newFile = image('new.png');
    addFiles([oldFile]);
    setFiles([newFile]);

    const state = useFileStore.getState();
    expect(state.thumbnails.has(oldFile)).toBe(false);
    expect(state.thumbnails.get(newFile)?.status).toBe('queued');
  });
});
