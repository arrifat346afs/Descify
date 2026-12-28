import { Image, ImageOff } from "lucide-react";
import { useState, useEffect } from "react";
import { useFileStore } from "@/store/fileStore";
import { isVectorFile } from "@/app/lib/thumbnail/vectorSupport";
import { generatePreviewImage } from "@/app/lib/thumbnailGenerator";
import { ApiCostBadge } from "./ApiCostBadge";

type FileSectionProps = {
  file: File | null;
};

type PreviewResult = { file: File; url?: string; failed: boolean };

/**
 * Loads the bounded display preview for one file/kind. Results are keyed by
 * File identity, so switching files never pairs a new file with an old
 * failure flag, and cleanup aborts the in-flight request.
 */
function usePreview(
  file: File | null,
  filePath: string | undefined,
  cachedPreviewUrl: string | null,
  enabled: boolean,
) {
  const [result, setResult] = useState<PreviewResult | null>(null);

  useEffect(() => {
    if (!file || !enabled || cachedPreviewUrl) return;

    let active = true;
    const controller = new AbortController();
    generatePreviewImage(file, filePath, controller.signal)
      .then((url) => {
        if (!active) return;
        setResult(url ? { file, url, failed: false } : { file, failed: true });
      })
      .catch((error) => {
        if (!active) return;
        console.warn(`Preview failed for ${file.name}:`, error);
        setResult({ file, failed: true });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [file, filePath, enabled, cachedPreviewUrl]);

  const current = result && result.file === file ? result : null;
  return {
    url: cachedPreviewUrl ?? current?.url,
    failed: current?.failed ?? false,
  };
}

export default function FileSection({ file }: FileSectionProps) {
  const thumbnailState = useFileStore((state) => file ? state.thumbnails.get(file) : undefined);
  const filePath = useFileStore((state) => file ? state.filePaths.get(file) : undefined);
  const lowResUrl = thumbnailState?.status === 'ready' ? thumbnailState.thumbnailUrl : undefined;
  const cachedPreviewUrl = thumbnailState?.status === 'ready' ? (thumbnailState.previewUrl ?? null) : null;

  const [isLoaded, setIsLoaded] = useState(false);
  const isImage = file?.type.startsWith("image/") ?? false;
  const isVideo = file?.type.startsWith("video/") ?? false;
  // .ai/.eps and .mp4/.mov/... cannot be decoded/displayed by the browser:
  // <video> builds a GStreamer pipeline that crashes WebKit (missing elements
  // like autoaudiosink), and loading video bytes into the heap freezes/ooms.
  // Both use the Rust/FFmpeg preview image instead.
  const isVector = file ? isVectorFile(file) : false;

  const imagePreview = usePreview(file, filePath, cachedPreviewUrl, isImage);
  const vectorPreview = usePreview(file, filePath, cachedPreviewUrl, isVector);
  const videoPreview = usePreview(file, filePath, cachedPreviewUrl, isVideo);

  useEffect(() => {
    setIsLoaded(false);
  }, [file]);

  if (!file) {
    return (
      <div className="w-full h-full flex items-center justify-center text-6xl text-accent">
        <Image />
      </div>
    );
  }

  // Prefer data for the currently selected file before local async state, so
  // a just-switched file never briefly shows the previous file's preview.
  const imageUrl = imagePreview.url ?? lowResUrl;
  const vectorUrl = vectorPreview.url ?? lowResUrl;
  const currentVideoPreviewUrl = videoPreview.url ?? lowResUrl;

  return (
    <div className="w-full h-full relative overflow-hidden">
      {(isImage || isVideo || isVector) && (
        <div className="relative w-full h-full p-10">
          {lowResUrl && !isLoaded && (
            <img
              src={lowResUrl}
              alt={file.name}
              className="absolute inset-0 w-full h-full object-contain blur-sm opacity-80 rounded-2xl"
            />
          )}

          {isImage && imageUrl && (
            <img
              src={imageUrl}
              alt={file.name}
              className="w-full h-full object-contain rounded-2xl"
              onLoad={() => setIsLoaded(true)}
            />
          )}

          {isImage && !imageUrl && !imagePreview.failed && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <p className="text-sm">Generating preview…</p>
            </div>
          )}

          {isImage && !imageUrl && imagePreview.failed && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageOff className="text-6xl" />
              <p className="text-sm">Image preview unavailable</p>
            </div>
          )}

          {isVideo && currentVideoPreviewUrl && (
            <img
              src={currentVideoPreviewUrl}
              alt={file.name}
              className="w-full h-full object-contain rounded-2xl"
              onLoad={() => setIsLoaded(true)}
            />
          )}

          {isVideo && !currentVideoPreviewUrl && !videoPreview.failed && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <p className="text-sm">Generating preview…</p>
            </div>
          )}

          {isVideo && !currentVideoPreviewUrl && videoPreview.failed && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageOff className="text-6xl" />
              <p className="text-sm">Video preview unavailable</p>
              <p className="text-xs max-w-md text-center">
                The FFmpeg preview frame could not be produced for this video.
              </p>
            </div>
          )}

          {isVector && vectorUrl && (
            <img
              src={vectorUrl}
              alt={file.name}
              className="w-full h-full object-contain rounded-2xl"
              onLoad={() => setIsLoaded(true)}
            />
          )}

          {isVector && !vectorUrl && (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageOff className="text-6xl" />
              <p className="text-sm">
                {vectorPreview.failed ? "Preview unavailable" : "Rasterizing preview…"}
              </p>
              {vectorPreview.failed && (
                <p className="text-xs max-w-md text-center">
                  Ghostscript may not be installed, or this vector file could not be rasterized.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <ApiCostBadge className="absolute bottom-4 left-1/2 -translate-x-1/2" />
    </div>
  );
}
