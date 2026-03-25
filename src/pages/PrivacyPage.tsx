import { PublicInfoLayout } from "@/components/PublicInfoLayout";

export default function PrivacyPage() {
  return (
    <PublicInfoLayout
      eyebrow="Privacy"
      title="Privacyverklaring"
      lastUpdated="20 maart 2026"
      description="Deze privacyverklaring beschrijft hoe de TestAannemer Teamleader-integratie persoonsgegevens verwerkt wanneer een klant de koppeling activeert via de Teamleader Marketplace of via het TestAannemer-portaal."
    >
      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">1. Wie verwerkt de gegevens?</h2>
        <p>
          De TestAannemer Teamleader-integratie wordt beheerd door Red Pepper. Voor vragen over privacy, inzage,
          correctie of verwijdering kan je contact opnemen via <a className="text-primary underline-offset-4 hover:underline" href="mailto:office@red-pepper.be">office@red-pepper.be</a>.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">2. Doel van de integratie</h2>
        <p>
          De integratie laat klanten toe om nieuwe leads uit TestAannemer automatisch naar hun Teamleader-omgeving te
          sturen. De koppeling is bedoeld voor het aanmaken van nieuwe contacten en, indien geactiveerd, nieuwe deals.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">3. Welke gegevens verwerken we?</h2>
        <p>Bij gebruik van de integratie kunnen we de volgende gegevens verwerken:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Basisgegevens van de Teamleader-koppeling, zoals accountnaam, account-e-mail en OAuth-tokens.</li>
          <li>Leadgegevens die een klant via TestAannemer ontvangt, zoals naam, e-mailadres, telefoonnummer, adres, postcode, plaats en gekozen dienst.</li>
          <li>Eventuele aanvullende velden die door de klant zelf in TestAannemer of in de leadbron zijn toegevoegd, voor zover die nodig zijn om de lead correct door te sturen.</li>
          <li>Technische loggegevens die nodig zijn voor foutopsporing, beveiliging en support.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">4. Welke Teamleader-scopes gebruiken we?</h2>
        <p>
          De publieke marketplace-integratie vraagt alleen de OAuth-scopes <span className="font-medium text-foreground">contacts</span> en <span className="font-medium text-foreground">deals</span>.
          Daardoor kan de integratie nieuwe contacten en deals aanmaken in Teamleader. De integratie is niet bedoeld om
          bestaande Teamleader-data breed uit te lezen, te exporteren of te verwijderen.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">5. Rechtsgrond en gebruik</h2>
        <p>
          We verwerken persoonsgegevens uitsluitend om de integratie uit te voeren, support te leveren, beveiligingsproblemen
          op te volgen en de betrouwbaarheid van de koppeling te verbeteren. De klant die de integratie activeert blijft
          verantwoordelijk voor de rechtmatige basis om leadgegevens in TestAannemer en Teamleader te verwerken.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">6. Delen van gegevens</h2>
        <p>
          Gegevens worden alleen gedeeld met diensten die nodig zijn om de integratie te laten werken, zoals Teamleader,
          de hosting- en database-infrastructuur van het TestAannemer-portaal en noodzakelijke support- of monitoringtools.
          We verkopen geen persoonsgegevens en gebruiken de gegevens niet voor advertenties van derden.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">7. Bewaring en beveiliging</h2>
        <p>
          OAuth- en configuratiegegevens worden beveiligd bewaard binnen de infrastructuur van het TestAannemer-portaal.
          Toegang is beperkt tot bevoegde beheerders en supportmedewerkers die de koppeling moeten beheren. Logs en
          configuratiegegevens worden niet langer bewaard dan nodig voor operationele opvolging, support en wettelijke
          verplichtingen.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">8. Rechten van betrokkenen</h2>
        <p>
          Betrokkenen kunnen vragen om inzage, correctie of verwijdering van persoonsgegevens. Wanneer een verzoek betrekking
          heeft op lead- of CRM-data die door een klant werd aangeleverd, zullen we dat verzoek doorverwijzen naar de
          betreffende klant of samen met die klant behandelen, afhankelijk van de rolverdeling in het concrete dossier.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">9. Vragen of incidenten</h2>
        <p>
          Voor privacyvragen, beveiligingsmeldingen of verzoeken rond gegevensverwerking kan je mailen naar{" "}
          <a className="text-primary underline-offset-4 hover:underline" href="mailto:office@red-pepper.be">office@red-pepper.be</a>.
        </p>
      </section>
    </PublicInfoLayout>
  );
}
