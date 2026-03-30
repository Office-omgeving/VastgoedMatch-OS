import { PublicInfoLayout } from "@/components/PublicInfoLayout";

export default function SupportPage() {
  return (
    <PublicInfoLayout
      eyebrow="Support"
      title="Support"
      lastUpdated="20 maart 2026"
      description="Deze pagina helpt klanten en Teamleader-reviewers om snel de juiste contactgegevens te vinden voor de VastgoedMatch OS Teamleader-integratie."
    >
      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">1. Contact voor support</h2>
        <p>
          Voor vragen over activatie, configuratie, foutmeldingen of gebruik van de VastgoedMatch OS Teamleader-integratie
          kan je contact opnemen via{" "}
          <a className="text-primary underline-offset-4 hover:underline" href="mailto:office@red-pepper.be">
            office@red-pepper.be
          </a>.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">2. Wanneer neem je best contact op?</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Wanneer de Teamleader-koppeling niet kan worden geactiveerd.</li>
          <li>Wanneer leads niet verschijnen als contact of deal in Teamleader.</li>
          <li>Wanneer je hulp nodig hebt bij de OAuth-instellingen of redirect URI.</li>
          <li>Wanneer de verkeerde Teamleader-account gekoppeld lijkt te zijn.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">3. Handige info om mee te sturen</h2>
        <p>Om sneller te helpen, vragen we om in je bericht zoveel mogelijk van deze info mee te geven:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Bedrijfsnaam en contactpersoon.</li>
          <li>Een korte beschrijving van het probleem.</li>
          <li>De Teamleader-account of omgeving waarmee je probeert te koppelen.</li>
          <li>Een screenshot van de foutmelding, als die beschikbaar is.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">4. Documentatie</h2>
        <p>
          Voor een korte handleiding over installatie en gebruik van de integratie verwijzen we naar de publieke
          knowledge-pagina op{" "}
          <a className="text-primary underline-offset-4 hover:underline" href="/knowledge">
            /knowledge
          </a>.
        </p>
      </section>
    </PublicInfoLayout>
  );
}
