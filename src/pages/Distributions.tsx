import { Card, CardContent } from "@/components/ui/card";

export default function Distributions() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Distributies</h1>
        <p className="text-muted-foreground">Overzicht van alle lead distributies naar partners</p>
      </div>

      <Card>
        <CardContent className="flex min-h-[200px] items-center justify-center">
          <p className="text-sm text-muted-foreground">Nog geen distributies uitgevoerd.</p>
        </CardContent>
      </Card>
    </div>
  );
}
