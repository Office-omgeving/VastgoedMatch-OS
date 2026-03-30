import { PublicInfoLayout } from "@/components/PublicInfoLayout";

export default function TermsOfServicePage() {
  return (
    <PublicInfoLayout
      eyebrow="Terms"
      title="Gebruiksvoorwaarden"
      lastUpdated="20 maart 2026"
      description="Deze gebruiksvoorwaarden gelden voor klanten die de VastgoedMatch OS Teamleader-integratie activeren via VastgoedMatch OS of via de Teamleader Marketplace."
    >
      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">1. Toepassing</h2>
        <p>
          Deze voorwaarden regelen het gebruik van de VastgoedMatch OS Teamleader-integratie. Door de koppeling te activeren,
          bevestigt de gebruiker dat hij of zij bevoegd is om de betreffende Teamleader- en VastgoedMatch OS-omgeving te koppelen.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">2. Beschrijving van de dienst</h2>
        <p>
          De integratie stuurt nieuwe leads vanuit VastgoedMatch OS door naar Teamleader en kan, afhankelijk van de gekozen
          configuratie, nieuwe contacten en deals aanmaken. De klant beheert zelf welke Teamleader-account gekoppeld wordt
          en welke bedrijfsprocessen op die data steunen.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">3. Verantwoordelijkheden van de klant</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>De klant zorgt voor correcte en rechtmatige leaddata in VastgoedMatch OS.</li>
          <li>De klant gebruikt alleen Teamleader-accounts waarvoor hij of zij bevoegd is.</li>
          <li>De klant controleert na activatie of de integratie met de juiste Teamleader-omgeving verbonden is.</li>
          <li>De klant blijft verantwoordelijk voor de interne opvolging van contacten, deals en CRM-processen in Teamleader.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">4. Toegestane toegang</h2>
        <p>
          De integratie gebruikt uitsluitend de door de klant goedgekeurde OAuth-toegang. Voor deze marketplace-integratie
          beperken we de gevraagde scopes tot <span className="font-medium text-foreground">contacts</span> en <span className="font-medium text-foreground">deals</span>.
          Wanneer die permissies worden ingetrokken of gewijzigd, kan de koppeling deels of volledig stoppen met werken.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">5. Beschikbaarheid en support</h2>
        <p>
          We doen redelijke inspanningen om de integratie beschikbaar en veilig te houden, maar kunnen geen ononderbroken of
          foutloze werking garanderen. Support voor activatie, configuratie en incidenten verloopt via{" "}
          <a className="text-primary underline-offset-4 hover:underline" href="mailto:office@red-pepper.be">office@red-pepper.be</a>.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">6. Beperking van aansprakelijkheid</h2>
        <p>
          Red Pepper is niet aansprakelijk voor indirecte schade, gemiste opportuniteiten, foutief ingevoerde klantdata,
          verkeerde Teamleader-configuraties of schade die ontstaat doordat een gebruiker een verkeerde Teamleader-account
          koppelt. De klant blijft verantwoordelijk voor controle van de eigen CRM-gegevens en workflow-instellingen.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">7. Opschorting of stopzetting</h2>
        <p>
          We mogen de integratie tijdelijk beperken of stopzetten wanneer dat nodig is voor beveiliging, onderhoud,
          misbruikpreventie, wettelijke verplichtingen of ernstige technische problemen. Klanten kunnen de koppeling zelf
          stopzetten door de Teamleader-verbinding te verbreken en het gebruik van de integratie te beëindigen.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">8. Wijzigingen</h2>
        <p>
          Deze voorwaarden kunnen worden aangepast wanneer de werking van de integratie, wetgeving of marketplace-vereisten
          veranderen. De meest recente versie blijft beschikbaar via deze publieke URL.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">9. Contact</h2>
        <p>
          Vragen over deze voorwaarden of over het gebruik van de integratie kunnen gestuurd worden naar{" "}
          <a className="text-primary underline-offset-4 hover:underline" href="mailto:office@red-pepper.be">office@red-pepper.be</a>.
        </p>
      </section>
    </PublicInfoLayout>
  );
}
