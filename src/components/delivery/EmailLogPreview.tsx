import { useMemo } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const INTERNAL_PREVIEW_LABELS = new Set([
  "ad_hook",
  "adset",
  "adset_id",
  "adset_name",
  "campagne",
  "campaign",
  "campaign_id",
  "campaign_name",
  "creative_id",
  "creative_name",
  "hook_id",
  "hook_name",
  "placement",
]);

type EmailPreviewData = {
  from?: string;
  to?: string[];
  subject?: string;
  html?: string;
};

function sanitizeEmailHtml(html: string): string {
  if (typeof window === "undefined") return html;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const rows = Array.from(doc.querySelectorAll("tr"));

    for (const row of rows) {
      const firstCell = row.querySelector("td");
      const label = firstCell?.textContent?.trim().toLowerCase();
      if (label && INTERNAL_PREVIEW_LABELS.has(label)) {
        row.remove();
      }
    }

    return doc.body.innerHTML || html;
  } catch {
    return html;
  }
}

function parseEmailPreview(responseBody: string | null | undefined): EmailPreviewData | null {
  if (!responseBody) return null;

  try {
    const parsed = JSON.parse(responseBody) as { preview?: EmailPreviewData } | EmailPreviewData;
    if (parsed && typeof parsed === "object") {
      const preview = "preview" in parsed && parsed.preview ? parsed.preview : parsed;
      if (preview?.html) {
        return {
          ...preview,
          html: sanitizeEmailHtml(preview.html),
        };
      }
    }
  } catch {
    return null;
  }

  return null;
}

interface EmailLogPreviewProps {
  responseBody: string | null | undefined;
  buttonVariant?: "ghost" | "outline";
  buttonSize?: "sm" | "default";
}

export function EmailLogPreview({
  responseBody,
  buttonVariant = "ghost",
  buttonSize = "sm",
}: EmailLogPreviewProps) {
  const preview = useMemo(() => parseEmailPreview(responseBody), [responseBody]);

  if (!preview?.html) return null;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={buttonVariant} size={buttonSize} className="h-7 gap-1 px-2 text-xs">
          <Eye className="h-3.5 w-3.5" />
          Bekijk mail
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Verzonden e-mail</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 overflow-hidden">
          <div className="grid gap-2 rounded-lg border bg-muted/20 p-3 text-sm">
            {preview.subject ? (
              <div>
                <span className="text-muted-foreground">Onderwerp:</span> {preview.subject}
              </div>
            ) : null}
            {preview.from ? (
              <div>
                <span className="text-muted-foreground">Van:</span> {preview.from}
              </div>
            ) : null}
            {preview.to?.length ? (
              <div>
                <span className="text-muted-foreground">Naar:</span> {preview.to.join(", ")}
              </div>
            ) : null}
          </div>
          <iframe
            title="Verzonden e-mail preview"
            srcDoc={preview.html}
            className="h-[60vh] w-full rounded-lg border bg-white"
            sandbox=""
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
