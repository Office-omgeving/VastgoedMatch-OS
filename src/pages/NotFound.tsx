import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { BrandLogo } from "@/components/BrandLogo";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
    document.title = "Pagina niet gevonden | TestAannemer Portaal";

    return () => {
      document.title = "TestAannemer Portaal";
    };
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-6">
      <div className="w-full max-w-xl rounded-3xl border bg-background p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-4">
          <BrandLogo className="h-12 w-12" />
          <div>
            <p className="text-sm font-medium text-muted-foreground">TestAannemer Portaal</p>
            <h1 className="text-3xl font-semibold tracking-tight">Pagina niet gevonden</h1>
          </div>
        </div>

        <p className="mb-6 text-base text-muted-foreground">
          Deze pagina bestaat niet of de link is niet meer geldig.
        </p>

        <div className="rounded-2xl bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Gevraagde URL: <span className="font-medium text-foreground">{location.pathname}</span>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="/"
            className="inline-flex items-center rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Terug naar dashboard
          </a>
          <a
            href="/leads"
            className="inline-flex items-center rounded-full border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Leads openen
          </a>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
