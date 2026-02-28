import { Card, CardContent } from "@/components/ui/card";

export default function Invoices() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Facturatie</h1>
        <p className="text-muted-foreground">Facturatie-overzichten per partner en periode</p>
      </div>

      <Card>
        <CardContent className="flex min-h-[200px] items-center justify-center">
          <p className="text-sm text-muted-foreground">Nog geen factuurgegevens beschikbaar.</p>
        </CardContent>
      </Card>
    </div>
  );
}
