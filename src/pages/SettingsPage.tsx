import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Instellingen</h1>
        <p className="text-muted-foreground">Beheer routing rules, contracts en platform instellingen</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Routing Regels</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Instellingen worden in een volgende fase uitgewerkt.</p>
        </CardContent>
      </Card>
    </div>
  );
}
