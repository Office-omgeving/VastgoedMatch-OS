import { Building2, Globe, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";

function DeliveryChannelIcon({ channel }: { channel: string }) {
  if (channel === "email") return <Mail className="h-3 w-3" />;
  if (channel === "teamleader") return <Building2 className="h-3 w-3" />;
  return <Globe className="h-3 w-3" />;
}

function getChannelLabel(channel: string) {
  if (channel === "email") return "mail";
  if (channel === "teamleader") return "teamleader";
  if (channel === "webhook") return "webhook";
  return channel;
}

type DeliveryLogSummaryProps = {
  channel: string;
  partnerName?: string | null;
  status: string;
};

export function DeliveryLogSummary({
  channel,
  partnerName,
  status,
}: DeliveryLogSummaryProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {partnerName ? (
        <Badge variant="secondary" className="text-xs font-medium">
          {partnerName}
        </Badge>
      ) : null}
      <Badge variant="outline" className="gap-1 text-xs">
        <DeliveryChannelIcon channel={channel} />
        {getChannelLabel(channel)}
      </Badge>
      <Badge variant={status === "success" ? "default" : "destructive"} className="text-xs">
        {status === "success" ? "Succes" : "Mislukt"}
      </Badge>
    </div>
  );
}
