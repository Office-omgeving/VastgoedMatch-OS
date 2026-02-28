import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileInput, Users, Route, Receipt } from "lucide-react";

const stats = [
  { title: "Leads Vandaag", value: "0", icon: FileInput, change: "+0%" },
  { title: "Actieve Partners", value: "0", icon: Users, change: "0 totaal" },
  { title: "Distributies", value: "0", icon: Route, change: "vandaag" },
  { title: "Omzet", value: "€0", icon: Receipt, change: "deze maand" },
];

export default function Dashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">Overzicht van je lead distributie</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
              <p className="text-xs text-muted-foreground">{stat.change}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recente Activiteit</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Nog geen activiteit. Voeg partners toe en begin met het ontvangen van leads.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
