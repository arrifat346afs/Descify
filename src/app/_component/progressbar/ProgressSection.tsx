import { Progress } from "@/components/ui/progress"
import { useFileStore } from "@/store/fileStore";
import { useMetadataStore } from "@/store/metadataStore";
import { hasCompleteMetadata } from "@/app/lib/metadata/metadataStatus";


export const ProgressSection = () => {
  const thumbnails = useFileStore((state) => state.thumbnails);
  const generatedMetadata = useMetadataStore((state) => state.generatedMetadata);

  // Count files whose thumbnail is ready (files that can actually be generated).
  let totalFiles = 0;
  for (const state of thumbnails.values()) {
    if (state.status === 'ready') totalFiles++;
  }

  // Only count files whose metadata is actually complete (title, description
  // AND keywords) — a lone auto-generated Title (typical for .ai) is not
  // generated metadata and must not be shown as progress.
  const completedFiles = generatedMetadata.filter(item => hasCompleteMetadata(item.metadata)).length;

  const progressValue = totalFiles > 0 ? (completedFiles / totalFiles) * 100 : 0;

  console.log('📊 Progress:', completedFiles, '/', totalFiles, '=', progressValue.toFixed(1) + '%');
  return (
    <div className="w-full flex flex-col gap-2 bg-muted/50">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <Progress value={progressValue} key={`progress-${completedFiles}-${totalFiles}`} className="h-0.5" />
        </div>
        {totalFiles > 0 && (
          <span className="text-sm whitespace-nowrap font-medium pr-3">
            {completedFiles} / {totalFiles}
          </span>
        )}
      </div>
    </div>
  )
}
