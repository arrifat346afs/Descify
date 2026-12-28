import { useEffect } from 'react';
import {
  useFileStore,
  addThumbnail,
  markThumbnailFailed,
  claimQueuedThumbnails,
} from '@/store/fileStore';
import { BATCH_CONFIG } from '@/app/lib/thumbnailGenerator';

/**
 * Automatically generates thumbnails for any loaded media files whose
 * thumbnail state is still `queued`. Runs for the lifetime of the component
 * it is mounted in (call it once, in `Home`).
 *
 * This used to be a side effect inside the removed SettingsContext provider.
 */
export function useThumbnailAutoGeneration() {
  const files = useFileStore((state) => state.files);

  useEffect(() => {
    const filesToGenerate = claimQueuedThumbnails();
    if (filesToGenerate.length === 0) return;

    const filePaths = useFileStore.getState().filePaths;
    console.log(
      `🚀 Starting generation of ${filesToGenerate.length} thumbnails...`
    );

    // Don't await - run in background to keep UI responsive
    (async () => {
      try {
        const { generateThumbnailsBatch } = await import(
          '@/app/lib/thumbnailGenerator'
        );

        await generateThumbnailsBatch(
          filesToGenerate,
          () => {}, // Progress callback
          (file, thumbnailUrl) => {
            addThumbnail({ file, thumbnailUrl, previewUrl: null });
          },
          BATCH_CONFIG.CONCURRENCY,
          filePaths,
          // Per-file failure: record the failure so the UI shows
          // "thumbnail unavailable" instead of spinning forever.
          (file) => {
            markThumbnailFailed(file);
          }
        );

        console.log(`✅ Completed thumbnail batch`);
      } catch (error) {
        console.error('❌ Batch thumbnail generation failed:', error);
        filesToGenerate.forEach((file) => markThumbnailFailed(file));
      }
    })();
  }, [files]);
}
