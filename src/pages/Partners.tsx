import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

export default function Partners() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Partners</h1>
          <p className="text-muted-foreground">Beheer je aangesloten installatiepartners</p>
        </div>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Partner Toevoegen
        </Button>
      </div>

      <Card>
        <CardContent className="flex min-h-[200px] items-center justify-center">
          <p className="text-sm text-muted-foreground">Nog geen partners toegevoegd.</p>
        </CardContent>
      </Card>
    </div>
  );
}
