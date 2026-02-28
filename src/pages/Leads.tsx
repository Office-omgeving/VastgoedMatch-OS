import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Upload } from "lucide-react";

export default function Leads() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
          <p className="text-muted-foreground">Beheer en bekijk alle binnenkomende leads</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline">
            <Upload className="mr-2 h-4 w-4" />
            CSV Import
          </Button>
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Lead Toevoegen
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="flex min-h-[200px] items-center justify-center">
          <p className="text-sm text-muted-foreground">Nog geen leads ontvangen.</p>
        </CardContent>
      </Card>
    </div>
  );
}
