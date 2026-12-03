import { Download } from "lucide-react";
import { formatWeeklyDownloads } from "@/lib/npm-downloads";

export function NpmDownloadsBadge({ downloads }: { downloads: number }) {
  return (
    <span className="inline-flex items-center gap-1.5" title="npm downloads in the last 7 days">
      <Download size={14} aria-hidden />
      {formatWeeklyDownloads(downloads)} npm downloads last week
    </span>
  );
}
