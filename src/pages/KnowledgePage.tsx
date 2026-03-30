import { PublicInfoLayout } from "@/components/PublicInfoLayout";

export default function KnowledgePage() {
  const redirectUri = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/teamleader-oauth?action=callback`;

  return (
    <PublicInfoLayout
      eyebrow="Knowledge"
      title="Knowledge Base"
      lastUpdated="20 maart 2026"
      description="Deze handleiding legt uit hoe je de VastgoedMatch OS Teamleader-integratie activeert en waarvoor ze dient binnen je leadopvolging."
    >
      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">1. Wat doet deze integratie?</h2>
        <p>
          De VastgoedMatch OS Teamleader-integratie zet nieuwe VastgoedMatch OS-leads automatisch door naar Teamleader. Afhankelijk
          van de configuratie maakt de koppeling een nieuw contact aan en kan er ook meteen een deal worden gestart.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">2. Wat heb je nodig?</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Een actieve VastgoedMatch OS-omgeving.</li>
          <li>Een Teamleader-account waarop je integraties mag beheren.</li>
          <li>Toegang tot de Teamleader developerflow of marketplace-installatie.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">3. Installatiestappen</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Open de VastgoedMatch OS Teamleader-integratie in de Teamleader Marketplace of via de Teamleader developerflow.</li>
          <li>Start de installatie en geef toestemming voor de gevraagde OAuth-toegang.</li>
          <li>Gebruik als redirect URI: <span className="font-medium text-foreground">{redirectUri}</span>.</li>
          <li>Activeer de scopes <span className="font-medium text-foreground">contacts</span> en <span className="font-medium text-foreground">deals</span>.</li>
          <li>Werk de installatie af en controleer daarna of nieuwe leads correct in Teamleader verschijnen.</li>
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">4. Wat gebeurt er na activatie?</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Nieuwe VastgoedMatch OS-leads kunnen automatisch naar Teamleader gestuurd worden.</li>
          <li>De lead kan als contact worden aangemaakt in Teamleader.</li>
          <li>Indien geconfigureerd kan er ook een deal worden aangemaakt voor onmiddellijke opvolging.</li>
          <li>Je team blijft verder werken in Teamleader, zonder manuele copy-paste.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">5. Hulp nodig?</h2>
        <p>
          Bij vragen of problemen kan je contact opnemen via{" "}
          <a className="text-primary underline-offset-4 hover:underline" href="mailto:office@red-pepper.be">
            office@red-pepper.be
          </a>{" "}
          of via de publieke support-pagina op{" "}
          <a className="text-primary underline-offset-4 hover:underline" href="/support">
            /support
          </a>.
        </p>
      </section>
    </PublicInfoLayout>
  );
}
