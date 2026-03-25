import { useMemo } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type TeamleaderLogPreviewData = {
  contact_id?: string | null;
  created_scopes?: string[];
  deal_id?: string | null;
  request_preview?: {
    contact_payload?: Record<string, unknown>;
    custom_fields?: {
      contact?: Array<{ id: string; label?: string; type?: string; value: unknown }>;
      deal?: Array<{ id: string; label?: string; type?: string; value: unknown }>;
    };
    deal_payload?: Record<string, unknown> | null;
    remarks?: string;
    title?: string;
  };
};

function parseTeamleaderPreview(responseBody: string | null | undefined): TeamleaderLogPreviewData | null {
  if (!responseBody) return null;

  try {
    const parsed = JSON.parse(responseBody) as TeamleaderLogPreviewData;
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.request_preview) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface TeamleaderLogPreviewProps {
  buttonVariant?: "ghost" | "outline";
  buttonSize?: "sm" | "default";
  responseBody: string | null | undefined;
}

export function TeamleaderLogPreview({
  buttonVariant = "ghost",
  buttonSize = "sm",
  responseBody,
}: TeamleaderLogPreviewProps) {
  const preview = useMemo(() => parseTeamleaderPreview(responseBody), [responseBody]);

  if (!preview?.request_preview) return null;

  const formattedJson = JSON.stringify(preview.request_preview, null, 2);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant={buttonVariant} size={buttonSize} className="h-7 gap-1 px-2 text-xs">
          <Eye className="h-3.5 w-3.5" />
          Bekijk Teamleader
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Teamleader payload preview</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 overflow-auto">
          <div className="grid gap-2 rounded-lg border bg-muted/20 p-3 text-sm">
            {preview.created_scopes?.length ? (
              <div>
                <span className="text-muted-foreground">Scopes:</span> {preview.created_scopes.join(", ")}
              </div>
            ) : null}
            {preview.contact_id ? (
              <div>
                <span className="text-muted-foreground">Contact ID:</span> {preview.contact_id}
              </div>
            ) : null}
            {preview.deal_id ? (
              <div>
                <span className="text-muted-foreground">Deal ID:</span> {preview.deal_id}
              </div>
            ) : null}
          </div>
          <pre className="max-h-[60vh] overflow-auto rounded-lg border bg-muted/20 p-4 text-xs">{formattedJson}</pre>
        </div>
      </DialogContent>
    </Dialog>
  );
}
