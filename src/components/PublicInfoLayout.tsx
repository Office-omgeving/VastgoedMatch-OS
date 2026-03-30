import { BrandLogo } from "@/components/BrandLogo";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ExternalLink, Mail, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, type ReactNode } from "react";

const linkClassName =
  "rounded-2xl border border-border/80 bg-muted/40 px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground";

type PublicInfoLayoutProps = {
  children: ReactNode;
  description: string;
  eyebrow: string;
  lastUpdated: string;
  title: string;
};

export function PublicInfoLayout({
  children,
  description,
  eyebrow,
  lastUpdated,
  title,
}: PublicInfoLayoutProps) {
  useEffect(() => {
    document.title = `${title} | VastgoedMatch OS`;
    return () => {
      document.title = "VastgoedMatch OS";
    };
  }, [title]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_hsl(var(--accent))_0%,_transparent_42%),linear-gradient(180deg,hsl(var(--background))_0%,hsl(var(--background))_100%)] px-4 py-8 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border/80 bg-background/90 px-5 py-4 shadow-sm backdrop-blur">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-11 w-11" title="VastgoedMatch OS" />
            <div>
              <p className="text-sm font-semibold tracking-[0.18em] text-primary uppercase">{eyebrow}</p>
              <h1 className="text-xl font-semibold sm:text-2xl">{title}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="gap-1.5 rounded-full px-3 py-1 text-xs">
              <ShieldCheck className="h-3.5 w-3.5" />
              Teamleader marketplace
            </Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1 text-xs">
              Laatst bijgewerkt: {lastUpdated}
            </Badge>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="border-border/80 bg-background/95 shadow-sm">
            <CardContent className="space-y-8 p-6 sm:p-8">
              <div className="max-w-3xl space-y-3">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground">VastgoedMatch OS integratie</p>
                <p className="text-lg leading-8 text-foreground/90 sm:text-xl">{description}</p>
              </div>
              <Separator />
              <div className="space-y-8 text-sm leading-7 text-muted-foreground sm:text-[15px]">
                {children}
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card className="border-border/80 bg-background/95 shadow-sm">
              <CardContent className="space-y-4 p-5">
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">Contact</p>
                  <a
                    className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
                    href="mailto:office@red-pepper.be"
                  >
                    <Mail className="h-4 w-4" />
                    office@red-pepper.be
                  </a>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">Beheerder</p>
                  <p>Red Pepper</p>
                  <a
                    className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
                    href="https://portaal.testaannemer.be"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open VastgoedMatch OS
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/80 bg-background/95 shadow-sm">
              <CardContent className="space-y-3 p-5">
                <p className="text-sm font-semibold text-foreground">Relevante pagina's</p>
                <div className="flex flex-col gap-2">
                  <Link className={linkClassName} to="/privacy">
                    Privacyverklaring
                  </Link>
                  <Link className={linkClassName} to="/terms-of-service">
                    Gebruiksvoorwaarden
                  </Link>
                  <Link className={linkClassName} to="/support">
                    Support
                  </Link>
                  <Link className={linkClassName} to="/knowledge">
                    Knowledge base
                  </Link>
                  <a
                    className={linkClassName}
                    href="mailto:office@red-pepper.be?subject=VastgoedMatch%20OS%20Teamleader%20support"
                  >
                    Support aanvragen
                  </a>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
