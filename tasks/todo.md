## 2026-03-25 KPI niet-gekwalificeerd doorklikbaar maken

- [x] Partnerdetail-KPI koppelen aan de lijst met niet-gekwalificeerde leads
- [x] Gerichte verificatie draaien en review noteren

Review:
- [PartnerDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerDetail.tsx) maakt de KPI-tegel `Niet gekwalificeerd` nu klikbaar en scrollt bij een klik direct naar de sectie `Niet gekwalificeerde leads`.
- De tegel toont ook expliciet hulptekst `Klik om alle niet-gekwalificeerde leads te bekijken`, zodat de affordance duidelijk is.
- Verificatie geslaagd met `npx eslint src/pages/PartnerDetail.tsx --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-25 Niet-gekwalificeerd migratie live uitvoeren

- [x] Remote migratiestatus vergelijken met de lokale migraties
- [x] Ontbrekende distributie-migratie live pushen naar Supabase-project `lmmzwyiqtsiiqkehbjfw`
- [x] Live status opnieuw controleren en review noteren

Review:
- Voor de deploy gecontroleerd met `supabase migration list`: alle remote migraties stonden gelijk behalve [20260325113000_add_distribution_non_qualified_fields.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260325113000_add_distribution_non_qualified_fields.sql).
- Live uitgevoerd met `supabase db push`. De CLI heeft daarna expliciet bevestigd dat alleen `20260325113000_add_distribution_non_qualified_fields.sql` naar de remote database is gepusht.
- Post-check geslaagd: `supabase migration list` toont nu ook remote `20260325113000`, en `supabase db push --dry-run` meldt `Remote database is up to date.`
- Een extra schema-dump om de kolommen letterlijk uit `public.distributions` te greppen lukte vanaf deze machine niet, omdat `supabase db dump` hier Docker vereist en Docker niet draait. De live bevestiging steunt daarom op de geslaagde push plus de remote migratiestatus/dry-run.

## 2026-03-25 Niet-gekwalificeerd toggle + migratiefallback

- [x] Root cause bevestigen van de live fout bij markeren als niet gekwalificeerd
- [x] Toggle-flow toevoegen om een distributie later weer factureerbaar te maken
- [x] Robuuste fallback toevoegen voor omgevingen waar de distributie-migratie nog niet live staat
- [x] Gerichte tests, lint en build draaien en review noteren

Review:
- Root cause bevestigd: de live fout `Could not find the 'is_non_qualified' column of 'distributions' in the schema cache` komt niet uit de popup zelf maar uit de database. Het gekoppelde Supabase-project mist de nieuwe distributievelden nog, waardoor updates naar `is_non_qualified` momenteel terecht falen.
- Nieuwe helper [distribution-billing.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/distribution-billing.ts) centraliseert nu de toggle-payload, capability-detectie en de vertaling van PostgREST schema-cache fouten naar een duidelijke migratiemelding.
- [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) ondersteunt nu beide richtingen: markeren als `Niet gekwalificeerd` én terugzetten naar `Toch factureerbaar`. Als de databasekolommen nog niet live staan, worden de knoppen preventief uitgeschakeld en tonen we een expliciete migratiemelding in plaats van een mislukte actie.
- [Invoices.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Invoices.tsx) heeft nu een fetch-fallback: als de nieuwe distributievelden nog niet bestaan, valt het scherm automatisch terug naar de legacy query zonder dat facturatie omvalt.
- Nieuwe test [distribution-billing.test.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/test/distribution-billing.test.ts) dekt capability-detectie, markeerpayload, resetpayload, migratiefouten en veilige statusmapping af.
- Zelf geverifieerd met `npm run test -- distribution-billing`, `npx eslint src/lib/distribution-billing.ts src/pages/LeadDetail.tsx src/pages/Invoices.tsx src/test/distribution-billing.test.ts --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-25 Popup-crash bij niet gekwalificeerd

- [x] Root cause van de runtime crash bij openen van de popup bevestigen
- [x] Labelcomponent in de popup vervangen door een veilige variant
- [x] Gerichte verificatie draaien en review noteren

Review:
- Root cause bevestigd: in [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) gebruikte de popup `FormLabel` buiten een `FormField`-context. Die component verwacht intern form-context via `useFormField()` en gooide daardoor een runtime error zodra de dialog opende.
- De popup gebruikt nu [Label](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/ui/label.tsx) in plaats van `FormLabel`, waardoor de bevestigingsdialog veilig opent zonder afhankelijkheid van react-hook-form context.
- Verificatie geslaagd met `npx eslint src/pages/LeadDetail.tsx --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-25 Terugknop vanuit partnercontext

- [x] Oorzaak bevestigen waarom leaddetail altijd naar `/leads` terugstuurt
- [x] Retourcontext meegeven wanneer een lead vanuit partnerdetail geopend wordt
- [x] Leaddetail-terugknop laten reageren op de meegegeven context
- [x] Gerichte verificatie draaien en review noteren

Review:
- Root cause bevestigd: [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) stuurde de `Terug`-knop hard naar `/leads`, ook wanneer de gebruiker vanuit de partnerhistoriek kwam.
- [PartnerDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerDetail.tsx) geeft nu `returnTo=/partners/:id` mee wanneer een lead vanuit de partnerhistoriek of de lijst met niet-gekwalificeerde leads geopend wordt.
- [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) leest die `returnTo` queryparameter nu uit en gebruikt die voor de `Terug`-knop, inclusief duidelijk label `Terug naar partner`.
- Verificatie geslaagd met `npx eslint src/pages/PartnerDetail.tsx src/pages/LeadDetail.tsx --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. De repo-brede `npm run lint` blijft nog falen op bestaande issues buiten deze wijziging.

## 2026-03-25 Partner-leads als niet gekwalificeerd markeren

- [x] Opslag op distributieniveau toevoegen voor niet-gekwalificeerde leads met reden en auditinfo
- [x] Partnerhistoriek doorzoekbaar maken en niet-gekwalificeerde statussen zichtbaar tonen
- [x] Lead-detail uitbreiden met knop + bevestigingspopup om een partnerdistributie als niet gekwalificeerd te markeren
- [x] Partner- en factuuroverzichten uitbreiden zodat niet-te-betalen leads en reden terug te vinden zijn
- [x] Gerichte verificatie draaien en review noteren

Review:
- Nieuwe migratie [20260325113000_add_distribution_non_qualified_fields.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260325113000_add_distribution_non_qualified_fields.sql) voegt op `distributions` de velden `is_non_qualified`, `non_qualified_reason`, `non_qualified_at` en `non_qualified_by` toe. Daardoor wordt de markering correct per partnerdistributie opgeslagen in plaats van op de lead zelf, wat belangrijk is omdat één lead aan meerdere partners kan hangen.
- [types.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/integrations/supabase/types.ts) is bijgewerkt zodat de frontend die nieuwe distributievelden type-safe kan lezen en wegschrijven.
- [PartnerDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerDetail.tsx) heeft nu zoek/filter boven de leadhistoriek, een extra facturatiebadge per lead, een KPI voor `Niet gekwalificeerd` en een aparte sectie per partner met alle niet-te-betalen leads plus reden.
- [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) leest nu een optionele `distribution` query parameter, toont bovenaan partnercontext voor die distributie en laat via een bevestigingspopup met verplichte reden een distributie als `Niet gekwalificeerd` markeren.
- [Invoices.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Invoices.tsx) neemt niet-gekwalificeerde distributies nu mee in het overzicht, detaildialog en CSV-export. In de nettoberekening tellen goedgekeurde credits en niet-gekwalificeerde leads als één gezamenlijke niet-factureerbare set, zodat een distributie niet dubbel afgetrokken wordt wanneer beide statussen ooit samen zouden voorkomen.
- Verificatie geslaagd met `npx eslint src/pages/PartnerDetail.tsx src/pages/LeadDetail.tsx src/pages/Invoices.tsx --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. De algemene `npm run lint` voor de hele repo faalt nog steeds op al bestaande lintissues buiten deze feature, onder meer in `PartnerPortal.tsx`, `Distributions.tsx`, `SettingsPage.tsx` en diverse shared/ui-bestanden.

## 2026-03-23 Onboardinglink blijvend geldig maken

- [x] Reproduceren waarom publieke partner-onboardinglinks als ongeldig terugkomen
- [x] Linkgeneratie aanpassen zodat bestaande onboardinglinks herbruikbaar blijven in plaats van vervangen te worden
- [x] Publieke onboardingpagina duidelijke foutboodschappen laten tonen
- [x] Gerichte verificatie draaien en review noteren

Review:
- Live repro bevestigd via directe POST naar `partner-onboarding` met de gemelde token: de response was `{"error":"Deze onboardinglink is niet meer geldig"}`. De browsermaskering als `Edge Function returned a non-2xx status code` kwam dus boven op een al bestaande backendfout.
- [partner-onboarding/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/partner-onboarding/index.ts) weigert onboardingtokens nu niet langer op basis van `expires_at`, maar alleen nog wanneer een link expliciet `revoked` is. Daardoor blijven eerder doorgestuurde niet-ingetrokken onboardinglinks bruikbaar.
- [generate-partner-onboarding-link/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/generate-partner-onboarding-link/index.ts) maakt niet langer automatisch elke vorige onboardinglink ongeldig. Als er al een actieve link bestaat, geeft de functie nu diezelfde link terug. Nieuwe links krijgen bovendien een verre toekomst-datum mee zodat nieuwe records ook niet onbedoeld snel als tijdelijk ogen.
- [LinkPartnerUser.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/LinkPartnerUser.tsx) toont daarom nu `Actief zonder vervaldatum` in plaats van een aftellende vervaldatum.
- [PartnerOnboarding.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerOnboarding.tsx) roept de publieke edge function nu rechtstreeks aan met `fetch`, zodat een echte fout zoals `Deze onboardinglink is niet meer geldig` zichtbaar blijft in de UI in plaats van de generieke Supabase non-2xx melding.
- Verificatie geslaagd: `curl -X POST https://lmmzwyiqtsiiqkehbjfw.supabase.co/functions/v1/partner-onboarding ...` reproduceerde de fout live, daarna `npx eslint src/pages/PartnerOnboarding.tsx src/components/partners/LinkPartnerUser.tsx supabase/functions/generate-partner-onboarding-link/index.ts supabase/functions/partner-onboarding/index.ts --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-23 Teamleader custom fields en interne payload-zichtbaarheid

- [x] Bestaande Teamleader-config, metadata en delivery-logging uitbreiden voor partner-specifieke custom field mappings
- [x] Admin-UI uitbreiden zodat custom field mappings per partner instelbaar zijn
- [x] Teamleader request previews opslaan en zichtbaar maken in interne delivery-logs
- [x] Gerichte verificatie draaien en review noteren

Review:
- [teamleader.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/_shared/teamleader.ts) ondersteunt nu Teamleader `custom_field_mappings`, haalt custom field definities op via `customFieldDefinitions.list`, rendert typebewuste waarden voor contact- en dealvelden en bouwt een expliciete `request_preview` op van wat exact naar Teamleader vertrekt.
- [teamleader-config.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/teamleader-config.ts) leest en bewaart die mappings nu ook veilig aan frontendzijde, zodat partner-specifieke Teamleader-config persistent blijft in `teamleader_config`.
- [TeamleaderConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/TeamleaderConfigDialog.tsx) laat admins nu per partner/product extra Teamleader custom fields instellen voor `contact` of `deal`, inclusief veldkeuze, typehint, templatewaarde en preview. Daardoor kun je zaken zoals `Herkomst = TestAannemer` of `Kanaal = {{tracking_data.utm_source}}` zonder codewijziging partner-specifiek configureren.
- [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts) en [retry-delivery/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/retry-delivery/index.ts) bewaren nu bij Teamleader success én failure de gerenderde `request_preview` in `delivery_logs.response_body`, zodat intern zichtbaar blijft welke contact-, deal- en custom field payload effectief geprobeerd werd.
- Nieuwe component [TeamleaderLogPreview.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/delivery/TeamleaderLogPreview.tsx) toont die payload nu in de app op [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx), [Distributions.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Distributions.tsx) en [PartnerDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerDetail.tsx), zodat support en accountmanagement niet in de Teamleader-omgeving van de klant hoeven te kijken.
- Verificatie geslaagd: `npx eslint src/components/partners/TeamleaderConfigDialog.tsx src/components/delivery/TeamleaderLogPreview.tsx src/pages/LeadDetail.tsx src/pages/Distributions.tsx src/pages/PartnerDetail.tsx src/lib/teamleader-config.ts supabase/functions/_shared/teamleader.ts supabase/functions/distribute-lead/index.ts supabase/functions/retry-delivery/index.ts --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-23 Interne opvolging Teamleader onboardinglinks

- [x] Bestaande onboardinglink-opslag en Teamleader verbindingsstatus analyseren
- [x] Interne statusresponse toevoegen voor laatste onboardinglink plus effectieve Teamleader-koppeling
- [x] Accountmanager-UI uitbreiden met opvolgkaart rond linkstatus en verbindingsstatus
- [x] Gerichte verificatie draaien en review noteren

Review:
- [generate-partner-onboarding-link/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/generate-partner-onboarding-link/index.ts) ondersteunt nu naast het genereren van een onboardinglink ook een `status`-actie die de laatste onboardinglink, de huidige Teamleader-koppelstatus en een afgeleide opvolgstatus teruggeeft zoals `Wacht op klant`, `Gekoppeld na link` of `Link verlopen`.
- Die opvolgstatus vergelijkt de laatste onboardinglink met de echte Teamleader-verbinding via `connected_at`, zodat accountmanagers niet alleen zien dat er ooit een link verstuurd werd, maar ook of de partner daarna effectief gekoppeld heeft.
- [LinkPartnerUser.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/LinkPartnerUser.tsx) toont nu boven de knop een interne opvolgkaart met badge, uitleg, datum van de laatste onboardinglink, geldigheid/vervalstatus en de huidige Teamleader-account plus verbindingsdatum. De actuele actieve link blijft ook zichtbaar om opnieuw te kopiëren.
- De statuskaart refresht automatisch periodiek, zodat accountmanagers tijdens opvolging sneller zien wanneer een partner de Teamleader-koppeling heeft afgerond zonder eerst diep in de instellingen te moeten duiken.
- Verificatie geslaagd: `npx eslint src/components/partners/LinkPartnerUser.tsx supabase/functions/generate-partner-onboarding-link/index.ts --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-23 Teamleader onboardingflow vollediger en rustiger maken

- [x] Bestaande partner-onboardingflow en Teamleader callback exact nalopen op ontbrekende stappen en onduidelijke CTA's
- [x] Onboardingcopy uitbreiden tot en met credentials opslaan, verbinden en koppeling testen
- [x] CTA's onderaan vereenvoudigen zodat de klant één duidelijke hoofdroute ziet
- [x] Teamleader callback-scherm vervangen door een klantvriendelijke bevestigingspagina
- [x] Gerichte verificatie draaien en review noteren

Review:
- [PartnerOnboarding.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerOnboarding.tsx) beschrijft de Teamleader-flow nu volledig tot en met `Credentials opslaan`, `Verbinden met Teamleader` en `Test je koppeling`, inclusief de extra Marketplace-invulling voor `Short description` en `Long description`.
- De knopzone in de onboarding is nu fasegestuurd: vóór opslag ziet de klant alleen `Credentials opslaan`, daarna `Verbinden met Teamleader`, en na een succesvolle koppeling verschuift de focus vanzelf naar `Test je koppeling`. De losse `Open Dev Portal`-button is verwijderd zodat die niet meer concurreert met de hoofdactie.
- De onboarding geeft nu ook concretere voortgangshulp via een dynamische kaart `Volgende stap`, plus duidelijkere toasts na opslaan en verbinden. Daardoor is veel explicieter wat de klant exact hierna moet doen.
- [teamleader-oauth/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-oauth/index.ts) rendert de callback nu als nette HTML-bevestigingspagina met succes- of foutstatus, leesbare uitleg, sluitknop en automatische popup-sluiting waar mogelijk, in plaats van een rauw script-/terminalachtig scherm.
- Gerichte verificatie geslaagd: `npx eslint src/pages/PartnerOnboarding.tsx supabase/functions/teamleader-oauth/index.ts --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-26 Leads-overzicht: klantenbadges en compactere kolommen

- [x] Huidige leadslijst en distributie-/deliverydata voor zichtbare leads in kaart brengen
- [x] Overzichtstabel herschikken naar naam, product en klantenbadges
- [x] Zoekfunctie op e-mail behouden terwijl postcode/e-mail/bron uit de zichtbare kolommen verdwijnen
- [x] Gerichte verificatie draaien en review noteren

Review:
- [Leads.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Leads.tsx) toont in het overzicht nu geen postcode, e-mail of bron meer. De tabel focust nu op `Naam`, `Product`, `Klanten`, status, kwaliteit en datum.
- Voor de zichtbare leads wordt nu extra distributie- en deliverylogdata opgehaald, zodat elke verstuurde partner als badge in de nieuwe kolom `Klanten` verschijnt.
- Elke partnerbadge kleurt groen wanneer de laatste delivery voor die partner goed stond (`sent`/`delivered`) en rood wanneer de laatste delivery of distributiestatus op mislukken wijst. Leads zonder verzending tonen een neutrale melding `Nog niet verstuurd`.
- De zoekquery bleef bewust ongewijzigd op naam, e-mail, telefoon en postcode, zodat je een lead nog altijd kunt terugvinden via e-mail ook al staat die kolom niet meer zichtbaar in het overzicht.
- De zoekplaceholder is wel opgeschoond naar naam/e-mail/telefoon zodat de interface overeenkomt met wat hier nog het meest logisch voelt voor de gebruiker.
- Verificatie geslaagd: `npx eslint src/pages/Leads.tsx` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-23 Lead-detail: leadgegevens corrigeren en opnieuw verdelen

- [x] Bestaande lead-detailflow en foutscenario rond postcode/stad bevestigen
- [x] Lead-detail uitbreiden met bewerkbare kernvelden voor contact- en adresgegevens
- [x] Opslaan, screenen en opnieuw verdelen aansluiten op de nieuwe editflow
- [x] Gerichte verificatie draaien en review noteren

Review:
- [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) zet de actie `Lead aanpassen` nu bovenaan in de paginakop naast de status- en redistributieacties, zodat bewerken meteen op de juiste plek zit in plaats van midden in de kaart.
- Die bewerkmodus is nu paginabreed: links kun je naam, e-mail, telefoon, postcode, product en bron aanpassen; rechts kun je `Woninggegevens` volledig bewerken, inclusief straat, stad/gemeente en alle overige vrije velden uit `housing_data`.
- Voor die vrije woningvelden kun je nu ook extra regels toevoegen of verwijderen, zodat niet alleen bestaande antwoorden corrigeerbaar zijn maar ook ontbrekende vraag-antwoorden nog achteraf aangevuld kunnen worden.
- De saveflow blijft veilig gekoppeld aan de bestaande acties: `Opslaan en screenen` werkt de lead bij en draait opnieuw `screen-lead-quality`; `Opslaan en opnieuw verdelen` start daarna meteen opnieuw `distribute-lead`, zodat een gecorrigeerde afgewezen lead direct terug de router in kan.
- Helper [lead-editing.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/lead-editing.ts) leest nu niet alleen adresaliasen, maar bouwt ook dynamische bewerkbare `housing_data`-velden op en schrijft JSON-achtige waarden weer veilig terug.
- Test [lead-editing.test.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/test/lead-editing.test.ts) dekt nu aliaslezing, canonieke opslag, leegmaken van adresvelden, dynamische woningvelden en naamsplitsing af.
- Verificatie geslaagd: `npx eslint src/pages/LeadDetail.tsx src/lib/lead-editing.ts src/test/lead-editing.test.ts`, `npx vitest run src/test/lead-editing.test.ts` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-23 Lead-detail: telefoon corrigeren en opnieuw verdelen

- [x] Bestaande lead-detailflow en kwaliteitsblokkering bevestigen
- [x] Lead-detail uitbreiden met telefoonnummer bewerken en opslaan
- [x] Een veilige actie toevoegen om na correctie opnieuw te screenen en opnieuw te verdelen
- [x] Gerichte verificatie draaien en review noteren

Review:
- [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) toont in de contactkaart nu een inline actie `Nummer aanpassen`, zodat een afgekeurde lead met een typefout in het telefoonnummer niet vastloopt op alleen-lezen data.
- In die bewerkmodus kun je het nummer corrigeren, waarna `Opslaan en screenen` eerst het leadrecord bijwerkt en daarna meteen `screen-lead-quality` opnieuw draait. Daardoor worden oude kwaliteitsresultaten niet per ongeluk hergebruikt na een nummercorrectie.
- Voor leads met status `Nieuw` of `Afgewezen` is er nu ook `Opslaan en opnieuw verdelen`: die flow slaat het nummer op, screent opnieuw en start daarna meteen opnieuw `distribute-lead`, zodat een vergeten landcode zoals `+32` direct hersteld en opnieuw doorgestuurd kan worden.
- Gerichte verificatie geslaagd: `npx eslint src/pages/LeadDetail.tsx`.

## 2026-03-20 Publieke support- en knowledge-pagina's voor Teamleader

- [x] Benodigde marketplace-links en bestaande publieke pagina's in kaart brengen
- [x] Publieke support- en knowledge-pagina's schrijven voor de TestAannemer Teamleader-integratie
- [x] Publieke routes en navigatie uitbreiden voor support en knowledge
- [x] Verifiëren met gerichte checks en review noteren

Review:
- Nieuwe publieke pagina [SupportPage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/SupportPage.tsx) geeft Teamleader-klanten en reviewers nu een duidelijke support- en contactpagina met `office@red-pepper.be`, typische issues en de info die we nodig hebben om snel te helpen.
- Nieuwe publieke pagina [KnowledgePage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/KnowledgePage.tsx) fungeert als knowledge-article voor de marketplace: wat de integratie doet, welke scopes nodig zijn, welke redirect URI gebruikt moet worden en welke stappen de klant moet volgen.
- [PublicInfoLayout.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/PublicInfoLayout.tsx) linkt nu ook onderling naar support en knowledge, zodat alle publieke Teamleader-pagina's een samenhangende set vormen.
- [App.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/App.tsx) exposeert nu ook publieke routes voor `/support`, `/Support`, `/knowledge` en `/Knowledge`.
- Gerichte verificatie geslaagd: `npx eslint src/App.tsx src/components/PublicInfoLayout.tsx src/pages/PrivacyPage.tsx src/pages/TermsOfServicePage.tsx src/pages/SupportPage.tsx src/pages/KnowledgePage.tsx`.
- `npm run build` geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Live frontend deploy 20 maart 2026: production staat op [portaal.testaannemer.be](https://portaal.testaannemer.be) met unieke deploy URL [69bd06c3a933f10fb89ae937--testaannemer-portaal.netlify.app](https://69bd06c3a933f10fb89ae937--testaannemer-portaal.netlify.app). `https://portaal.testaannemer.be/Knowledge` antwoordt met `HTTP 200` en Playwright bevestigt de live paginatitel `Knowledge Base | TestAannemer`.

## 2026-03-20 Teamleader test in partner-onboarding

- [x] Publieke onboardingflow analyseren en bepalen hoe de bestaande Teamleader dummytest veilig hergebruikt kan worden
- [x] `partner-onboarding` uitbreiden met een token-gebaseerde Teamleader-testactie per actieve sector
- [x] Onboardingpagina uitbreiden met testknop, sectorselectie en realtime resultaatfeedback
- [x] Gerichte verificatie draaien en review noteren

Review:
- Partner-onboarding 20 maart 2026: [partner-onboarding/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/partner-onboarding/index.ts) ondersteunt nu `test_teamleader_delivery`, beveiligd via het onboarding-token. Die actie kiest een actieve sector, ververst indien nodig eerst de partnerbrede Teamleader-token en stuurt daarna exact dezelfde dummytest naar Teamleader als de interne admin-test.
- [PartnerOnboarding.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerOnboarding.tsx) toont nu na een succesvolle koppeling een extra testblok met sectorselectie, knop `Test contact en deal` en realtime feedback over aangemaakte scopes, contact-ID en deal-ID.
- De klant kan de onboardinglink dus nu gebruiken om zelf de private integration in Teamleader aan te maken, credentials op te slaan, de OAuth-koppeling af te ronden en daarna meteen live te verifiëren of de testlead als contact/deal in de juiste Teamleader-account binnenkomt.
- Verificatie geslaagd: `npx eslint src/pages/PartnerOnboarding.tsx supabase/functions/partner-onboarding/index.ts --rule '@typescript-eslint/no-explicit-any: off'` en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-20 Publieke privacy- en terms-pagina's voor Teamleader

- [x] Huidige publieke routering en branding voor niet-ingelogde pagina's in kaart brengen
- [x] Publieke privacy- en terms-pagina's schrijven met Teamleader marketplace-context
- [x] Publieke routes toevoegen zodat `/privacy` en een terms-URL zonder login bereikbaar zijn
- [x] Verifiëren met lint/build en review noteren

Review:
- Nieuwe publieke pagina's [PrivacyPage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PrivacyPage.tsx) en [TermsOfServicePage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/TermsOfServicePage.tsx) beschrijven nu expliciet de TestAannemer Teamleader-integratie, de beperkte OAuth-scopes (`contacts`, `deals`), welke lead- en accountdata verwerkt worden, hoe support loopt en hoe privacyverzoeken kunnen worden gemeld.
- Nieuwe gedeelde layout [PublicInfoLayout.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/PublicInfoLayout.tsx) hergebruikt de bestaande TestAannemer-branding en maakt van beide URL's nette, publiek leesbare informatiepagina's zonder loginmuur.
- [App.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/App.tsx) exposeert nu publieke routes voor `/privacy`, `/Privacy`, `/terms-of-service`, `/Terms-of-Service`, `/terms`, `/Terms` en `/voorwaarden`, zodat de legal links direct bruikbaar zijn in Teamleader en ook handmatig makkelijk terug te vinden blijven.
- Gerichte verificatie geslaagd: `npx eslint src/App.tsx src/components/PublicInfoLayout.tsx src/pages/PrivacyPage.tsx src/pages/TermsOfServicePage.tsx`.
- Productiebuild geslaagd: `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Live frontend deploy 20 maart 2026: productie staat op [portaal.testaannemer.be](https://portaal.testaannemer.be) met unieke deploy URL [69bd015ddabd20e217f416a0--testaannemer-portaal.netlify.app](https://69bd015ddabd20e217f416a0--testaannemer-portaal.netlify.app). De directe URLs `https://portaal.testaannemer.be/Privacy` en `https://portaal.testaannemer.be/Terms-of-Service` antwoorden nu beide met `HTTP 200`.
- Follow-up deploy 20 maart 2026: contactadres op de publieke legal-pagina's aangepast naar `office@red-pepper.be` en live gezet via [69bd034a110371087b0c4951--testaannemer-portaal.netlify.app](https://69bd034a110371087b0c4951--testaannemer-portaal.netlify.app). Playwright-livecheck op `https://portaal.testaannemer.be/Privacy` bevestigt dat `office@red-pepper.be` nu effectief gerenderd wordt.

## 2026-03-20 Teamleader partner-exclusief maken

- [x] Gedeelde Teamleader conflictlogica en statuses uitbreiden
- [x] OAuth callback blokkeren vóór fout accounttokens opgeslagen worden
- [x] Delivery, retry en self-heal conflict-aware maken
- [x] Admin- en onboarding-UI aanvullen met duidelijke conflictfeedback en auditpad
- [x] Gerichte tests, lint en build draaien en review noteren

Review:
- Teamleader 20 maart 2026: gedeelde helpers in [teamleader.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/_shared/teamleader.ts) kennen nu expliciet de status `account_conflict`, bewaren conflictcontext in de partnerbrede connectieconfig en centraliseren duplicate-accountdetectie op `account_uuid`.
- [teamleader-oauth/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-oauth/index.ts) blokkeert een verkeerde Teamleader-account nu al in de OAuth callback, vóór de nieuwe tokens worden opgeslagen. Als een partner al correct verbonden was, blijft die bestaande gezonde koppeling intact en wordt alleen de foute reconnect geweigerd.
- [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts), [retry-delivery/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/retry-delivery/index.ts) en [teamleader-self-heal/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-self-heal/index.ts) zijn nu conflict-aware: ze markeren dubbele Teamleader-accounts als `account_conflict`, stoppen met leveren of refreshen op foutkoppelingen en retryn alleen opnieuw wanneer een partner weer echt `healthy` is.
- Interne UI 20 maart 2026: [PartnerProducts.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/PartnerProducts.tsx) toont nu `Accountconflict` in de sectortabel, terwijl [TeamleaderConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/TeamleaderConfigDialog.tsx) een duidelijke conflictkaart plus een admin-auditknop heeft die dubbele Teamleader-accounts opspoort en expliciet als conflict markeert.
- Publieke onboarding 20 maart 2026: [partner-onboarding/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/partner-onboarding/index.ts) en [PartnerOnboarding.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerOnboarding.tsx) tonen naar de klant alleen een generieke conflictmelding zonder andere partnernaam, maar laten wel meteen een nieuwe correcte reconnectpoging toe.
- Nieuwe test [teamleader-config.test.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/test/teamleader-config.test.ts) dekt conflictmarkering, conflictclearing bij herstel en frontend-summary af.
- Verificatie geslaagd: gerichte `eslint` op frontend en edge functions, `npm run test` met `9` testfiles en `27` tests, en `npm run build`. Alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-18 Partnerregio's boven 1000 rows afkappen

- [x] Root cause bevestigen in de partner_regions-fetches
- [x] Gepagineerde helper toevoegen voor partner_regions
- [x] Partnerdetail en dekkingsoverzichten aansluiten op die helper
- [x] Verifiëren met tests/lint/build en review noteren

Review:
- Root cause bevestigd: meerdere schermen haalden `partner_regions` zonder paginering op. Door de standaard PostgREST-limiet van `1000` rijen werden grote datasets stilletjes afgekapt, waardoor partners zoals `Recotex` niet al hun regio's terugzagen.
- Nieuwe helper [fetchPartnerRegions](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/partner-regions.ts) haalt `partner_regions` nu in pagina's van `1000` op, met fallback naar legacy schema's zonder `product`-kolom.
- [PartnerRegions.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/PartnerRegions.tsx) gebruikt die helper nu voor de partnerdetail-weergave uit de screenshot, zodat alle postcodeprefixen van de gekozen partner echt geladen worden.
- [Coverage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Coverage.tsx) en [ActivePartnersDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/dashboard/ActivePartnersDialog.tsx) gebruiken dezelfde helper nu ook, zodat provincie- en postcodeoverzichten niet op een andere dataset rekenen dan partnerdetail.
- `npx eslint src/lib/partner-regions.ts src/components/partners/PartnerRegions.tsx src/pages/Coverage.tsx src/components/dashboard/ActivePartnersDialog.tsx` geslaagd.
- `npm run test` geslaagd met `8` testfiles en `24` tests.
- `npm run build` geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-18 Dekking provincie-detail klikbaar maken

- [x] Bevestigen dat provincie-aantallen doorklikbaar moeten zijn naar partnerdetails
- [x] Provincietellingen uitbreiden met onderliggende partnerlijsten
- [x] Klikbare badges + detaildialog toevoegen op de Dekking-pagina
- [x] Verifiëren met tests/lint/build en review noteren

Review:
- [coverage-summary.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/coverage-summary.ts) bewaart nu per provincie niet alleen het aantal, maar ook de onderliggende partners (`id` + `name`) die effectief binnen die sector/provincie matchen.
- [Coverage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Coverage.tsx) maakt de provincie-badges nu klikbaar. Een klik op bijvoorbeeld `Antwerpen 2` opent een detaildialog met de exacte partnerlijst voor die sector en provincie.
- Vanuit die dialog kun je direct doorklikken naar de relevante partnerdetailpagina via `/partners/:id`, zodat het overzicht meteen bruikbaar is voor opvolging.
- [coverage-summary.test.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/test/coverage-summary.test.ts) controleert nu ook dat de juiste partners aan de provincietellingen hangen.
- `npx eslint src/pages/Coverage.tsx src/lib/coverage-summary.ts src/test/coverage-summary.test.ts` geslaagd.
- `npm run test` geslaagd met `8` testfiles en `24` tests.
- `npm run build` geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-18 Dekking per provincie aanscherpen

- [x] Bevestigen dat het hoofd-overzicht per sector en provincie moet groeperen, niet per losse prefix
- [x] Provincie-aggregatie toevoegen op basis van effectieve postcode-match
- [x] Dekking-pagina herschikken zodat provincie-overzicht bovenaan staat en postcodecheck secundair wordt
- [x] Verifiëren met tests/lint/build en review noteren

Review:
- [Coverage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Coverage.tsx) opent nu met `Provinciedekking per sector`, zodat je eerst per dienst badges ziet zoals `Antwerpen 3` of `Oost-Vlaanderen 2`, en de postcodecheck pas daarna komt.
- [coverage-summary.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/coverage-summary.ts) bouwt nu provincie-aggregatie op bovenop dezelfde effectieve matchlogica als de routering. Een partner telt dus alleen mee als er binnen die provincie minstens één postcode echt matcht na whitelist/blacklist.
- De provincies worden gegroepeerd via de gebruikelijke Belgische postcodeblokken, zodat het hoofd-overzicht meteen leesbaar is op provincieniveau in plaats van op honderden losse prefixen.
- [coverage-summary.test.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/test/coverage-summary.test.ts) dekt nu ook het provincie-overzicht af, inclusief blacklist-overrides die een partner volledig uit een provincietelling kunnen halen.
- `npx eslint src/pages/Coverage.tsx src/lib/coverage-summary.ts src/test/coverage-summary.test.ts` geslaagd.
- `npm run test` geslaagd met `8` testfiles en `24` tests.
- `npm run build` geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-18 Dekking-tab toevoegen

- [x] Bestaande sidebar, routes en partner-regio dataflow in kaart brengen
- [x] Nieuwe dekkingsoverzicht-logica bouwen op basis van actieve partners, producten en partner_regions
- [x] Nieuwe pagina `Dekking` toevoegen met regiofilter en telling per dienst
- [x] Sidebar en router aansluiten op de nieuwe pagina
- [x] Verifiëren met test/build en review noteren

Review:
- Nieuwe pagina [Coverage.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Coverage.tsx) voegt een `Postcode check` toe waarmee je voor een ingegeven postcode of prefix direct per dienst ziet hoeveel actieve partners daar effectief dekking hebben.
- De helper [coverage-summary.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/coverage-summary.ts) gebruikt dezelfde whitelist/blacklist-matchregels als de routering, zodat de telling op de `Dekking`-pagina overeenkomt met echte leadverdeling.
- Het regio-overzicht op die pagina toont nu per opgeslagen prefix hoeveel actieve partners matchen, met badges zoals `Dakwerken 3`, `Gevelwerken 1`, en ondersteunt filteren op regio of dienst.
- [App.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/App.tsx) registreert de nieuwe route `/coverage` en [AppSidebar.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/AppSidebar.tsx) toont daarvoor nu het extra tabje `Dekking` in de navigatie.
- Nieuwe test [coverage-summary.test.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/test/coverage-summary.test.ts) dekt tellingen met partnerbrede dekking, productspecifieke dekking en blacklist-overrides af.
- `npx eslint src/pages/Coverage.tsx src/lib/coverage-summary.ts src/test/coverage-summary.test.ts src/App.tsx src/components/AppSidebar.tsx` geslaagd.
- `npm run test` geslaagd met `8` testfiles en `23` tests.
- `npm run build` geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## 2026-03-18 Postcode-routering harden

- [x] Controleer of `distribute-lead` de enige write-path naar `distributions` is
- [x] Trek de postcode-matchlogica samen in een gedeelde helper
- [x] Voeg gerichte tests toe voor whitelist, blacklist, productspecifieke en legacy regio's
- [x] Voeg een database-guard toe zodat ongeldige `distributions` niet ingevoegd kunnen worden
- [x] Verifieer met tests/lint en documenteer de garantie en restrisico's

Review:
- Code-audit bevestigd: binnen deze repo wordt `public.distributions` alleen programmatisch aangemaakt in [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts). De UI roept enkel die edge function aan; ik vond geen tweede insertpad in app- of functioncode.
- [postcode-routing.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/postcode-routing.ts) centraliseert nu de beslisboom: postcode normaliseren naar de eerste vier tekens, regio's filteren op `product = current OR null`, whitelist-match vereisen en elke matchende blacklist laten primeren.
- [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts) gebruikt nu dezelfde helper als de admin postcodechecker, waardoor de runtime-router en de zichtbare dekking niet meer uit elkaar kunnen lopen.
- [postcode-routing.test.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/test/postcode-routing.test.ts) dekt de kritieke postcodegevallen af: whitelist match, blacklist override, productmismatch, legacy partnerbrede regio's en normalisatie van NL/BE formaten.
- Nieuwe migratie [20260318120000_enforce_distribution_partner_region.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260318120000_enforce_distribution_partner_region.sql) voegt een database-trigger toe op `public.distributions`. Daardoor wordt een insert of update nu hard geweigerd wanneer de partner geen geldige regio-dekking heeft voor de leadproduct/postcode, zelfs als iemand later buiten `distribute-lead` om probeert te schrijven.
- `npx eslint src/lib/postcode-routing.ts src/test/postcode-routing.test.ts src/components/dashboard/ActivePartnersDialog.tsx supabase/functions/distribute-lead/index.ts --rule '@typescript-eslint/no-explicit-any: off'` geslaagd.
- `npm run test` geslaagd met `7` testfiles en `21` tests.
- `npm run build` geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Live deploy bevestigd op Supabase project `lmmzwyiqtsiiqkehbjfw`: `supabase db push` heeft `20260318120000_enforce_distribution_partner_region.sql` toegepast en `supabase migration list --linked` toont nu `Local = Remote = 20260318120000`.

## 2026-03-16 Self-service partner onboarding link

- [x] Sluit de bestaande partner login/portal flow aan op de router zodat partnergebruikers niet in de adminomgeving landen
- [x] Voeg een adminflow toe om per partner een onboardinglink te genereren zonder wachtwoord te delen
- [x] Geef partnergebruikers in hun portal self-service toegang tot de Teamleader-koppeling van hun eigen sectoren
- [x] Voeg de nodige partner-RLS toe op `partner_products` en verifieer met gerichte checks/build

Review:
- [App.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/App.tsx) routeert partnergebruikers nu automatisch naar [PartnerPortal.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerPortal.tsx) in plaats van naar de adminlayout. Daardoor kan een partner veilig via een eigen onboardinglink binnenkomen zonder de adminomgeving te zien.
- [PartnerPortal.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerPortal.tsx) toont nu bovenaan een self-service `Teamleader onboarding` sectie per sector. Van daaruit kan de partner zelf de bestaande [TeamleaderConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/TeamleaderConfigDialog.tsx) openen in `limitedMode`, zodat ze wel kunnen verbinden en scopes kiezen, maar niet in alle interne template- en mappingdetails terechtkomen.
- [LinkPartnerUser.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/LinkPartnerUser.tsx) is omgebouwd tot een onboardingkaart: admin vult of bevestigt het partner e-mailadres en krijgt daarna een kopieerbare onboardinglink plus partnerportaal-URL.
- Nieuwe edge function [generate-partner-onboarding-link/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/generate-partner-onboarding-link/index.ts) genereert via Supabase Auth een `invite` of `magiclink` action link, koppelt indien nodig meteen `partners.user_id`, en geeft de directe onboardinglink terug zonder dat wij een wachtwoord hoeven te vragen of te kennen.
- Nieuwe migratie [20260316110000_allow_partner_portal_manage_teamleader_on_partner_products.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260316110000_allow_partner_portal_manage_teamleader_on_partner_products.sql) geeft partnergebruikers nu `SELECT` en `UPDATE` op hun eigen `partner_products`, wat nodig is om Teamleader self-service vanuit het partnerportaal te laten werken.
- `npx eslint src/App.tsx src/pages/PartnerPortal.tsx src/pages/PartnerDetail.tsx src/components/partners/LinkPartnerUser.tsx src/components/partners/TeamleaderConfigDialog.tsx supabase/functions/generate-partner-onboarding-link/index.ts --rule '@typescript-eslint/no-explicit-any: off'` geslaagd.
- `npm run build` geslaagd.
- Nog niet live: voor echt gebruik moeten de nieuwe migratie, de edge function `generate-partner-onboarding-link` en de frontend nog gedeployed worden.

## 2026-03-16 Teamleader accountconflict over partners

- [x] Bevestig live of Tectura en Aquavent dezelfde Teamleader-account of workspace gebruiken
- [x] Voeg een backend-guard toe die Teamleader-delivery blokkeert wanneer dezelfde externe account op meerdere partners hangt
- [x] Zorg dat testdelivery en retries dezelfde conflictmelding geven
- [x] Verifieer met gerichte checks en documenteer de live herstelstap zonder klantmeeting

Review:
- Live inspectie via de Supabase REST API bevestigt dat Tectura (`partner_product` `e28ea943-8900-40d1-86f1-c1395f7cfd20`, `dakwerken`) en Aquavent (`vochtbestrijding`) aan dezelfde Teamleader-gebruiker `Nick de Bruyn <nick@testaannemer.be>` hangen. De OAuth access tokens tonen bovendien hetzelfde `account_uuid`, dus dit is een echte gedeelde externe Teamleader-omgeving en geen pure UI-fout.
- [teamleader.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/_shared/teamleader.ts) decodeert nu Teamleader JWT-claims en bewaart voortaan ook `account_uuid` en `user_uuid` in de config zodra een token vernieuwd of opnieuw gekoppeld wordt.
- [teamleader-oauth/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-oauth/index.ts), [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts) en [retry-delivery/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/retry-delivery/index.ts) blokkeren Teamleader nu wanneer dezelfde externe account op een andere partner hangt. De check is bewust compatibel met oudere rows zonder opgeslagen `account_uuid`: als dat veld nog ontbreekt, wordt de identiteit uit het bestaande access token afgeleid.
- Live deploy uitgevoerd op project `lmmzwyiqtsiiqkehbjfw`: `teamleader-oauth` staat nu op versie `8` met `UPDATED_AT (UTC) 2026-03-16 10:00:54`, `distribute-lead` op versie `22` en `retry-delivery` op versie `13`.
- Echte live verificatie: een POST naar `teamleader-oauth` met `action: "test_delivery"` voor Tectura geeft nu `500` met fout `"Deze Teamleader-account is al gekoppeld aan Aquavent (vochtbestrijding)..."`, dus de testlead wordt nu hard geblokkeerd vóór er nog een Teamleader-contact of -deal aangemaakt wordt.
- Veiligheidsmaatregel live: Tectura’s Teamleader-delivery staat nu server-side tijdelijk op `enabled = false`, zodat er geen foutieve echte leveringen meer naar Aquavent kunnen lekken terwijl de juiste koppeling nog ontbreekt.
- `npx eslint supabase/functions/_shared/teamleader.ts supabase/functions/teamleader-oauth/index.ts supabase/functions/distribute-lead/index.ts supabase/functions/retry-delivery/index.ts --rule '@typescript-eslint/no-explicit-any: off'` geslaagd.
- `npm run build` geslaagd.
- Frontend staat opnieuw live op [portaal.testaannemer.be](https://portaal.testaannemer.be) via Netlify deploy `69b7d44cd8b441c679d056a9`.

## 2026-03-16 Teamleader account op verkeerde partner

- [x] Bevestig of de Tectura-testlead de verkeerde `partner_product` context gebruikt of dat Tectura al met de verkeerde Teamleader-account gekoppeld is
- [x] Maak de Teamleader-dialog-state veilig per geselecteerd partnerproduct zodat oude accountinfo niet kan blijven hangen tussen partners
- [x] Voeg een duidelijke OAuth-waarschuwing toe dat de actieve Teamleader browsersessie bepaalt met welke account gekoppeld wordt
- [x] Verifieer met gerichte checks/build en documenteer de reconnect-stap als Tectura al fout gekoppeld staat

Review:
- De backendroute [teamleader-oauth/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-oauth/index.ts) gebruikt al expliciet `partnerProductId`, dus de dummy lead werd niet naar Acuavent gestuurd door een generieke backend-selectie maar door de config die bij het gekozen partnerproduct hoort.
- In [PartnerProducts.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/PartnerProducts.tsx) bewaren we nu alleen nog het geselecteerde product-ID voor Teamleader en mailtemplates, en leiden we de actuele productrow telkens af uit de verse `products` query. Daardoor kan de dialog geen oude partnerrow of verouderde Teamleader-config meer blijven vasthouden wanneer je tussen partners wisselt of wanneer de query op de achtergrond refresht.
- De Teamleader-dialog wordt nu ook per geselecteerd product opnieuw gemount via een `key`, zodat lokale state zoals accountinfo en testresultaten niet meer over partnerproducten heen kan doorlekken.
- [TeamleaderConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/TeamleaderConfigDialog.tsx) toont nu expliciete waarschuwingen dat de actieve Teamleader browsersessie bepaalt met welke account gekoppeld wordt. Dat is belangrijk omdat Tectura live waarschijnlijk al met de verkeerde externe Teamleader-account verbonden is als de testlead nu echt in Acuavent landt.
- Praktische live stap voor Tectura: klik `Loskoppelen` en verbind opnieuw terwijl alleen de juiste Tectura Teamleader-account ingelogd is, liefst in een privévenster. De codefix voorkomt stale UI-state, maar een al fout opgeslagen externe OAuth-koppeling moet echt opnieuw gelegd worden.
- `npx eslint src/components/partners/PartnerProducts.tsx src/components/partners/TeamleaderConfigDialog.tsx` geslaagd.
- `npm run build` geslaagd.

## 2026-03-16 Teamleader testlead faalt live

- [x] Bevestig of de live `teamleader-oauth` function achterloopt op de lokale `test_delivery` code
- [x] Deploy de bijgewerkte Teamleader testflow live
- [x] Verifieer met checks en remote functieversie

Review:
- Root cause bevestigd: live draaide `teamleader-oauth` nog op versie `6` met `UPDATED_AT (UTC) 2026-03-14 10:55:37`, terwijl de lokale `test_delivery`-flow sindsdien is uitgebreid in [teamleader-oauth/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-oauth/index.ts) en [teamleader.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/_shared/teamleader.ts).
- `npx eslint src/components/partners/TeamleaderConfigDialog.tsx supabase/functions/_shared/teamleader.ts supabase/functions/teamleader-oauth/index.ts` geslaagd.
- `npm run build` geslaagd.
- Live deploy uitgevoerd: `teamleader-oauth` staat nu op Supabase versie `7` met `UPDATED_AT (UTC) 2026-03-16 09:16:40`.
- Frontend hoefde voor deze concrete bug niet opnieuw live, omdat de fout in de live functionroute zat; de bestaande UI riep al de correcte action `test_delivery` aan.

## 2026-03-16 Afgewezen lead zonder reden

- [x] Bevestig waarom deze dakwerken-lead voor postcode 1020 live nog op `Afgewezen` staat
- [x] Zorg dat handmatige retry van een afgewezen lead mogelijk is na een distributiefix
- [x] Toon een duidelijke fallbackmelding wanneer oudere afgewezen leads geen `rejection_reason` hebben
- [x] Verifieer met gerichte checks en documenteer oorzaak plus beperking als live deploy nog ontbreekt

Review:
- Live analyse toont dat Supabase project `lmmzwyiqtsiiqkehbjfw` voor `distribute-lead` nog versie `20` draait met `UPDATED_AT (UTC) 2026-03-14 15:45:47`, terwijl de lokale regiofix en rejection-reason hardening later in de code zijn toegevoegd. Dat verklaart waarom deze lead live nog foutief als afgewezen kon landen.
- [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts) ondersteunt nu ook een expliciete handmatige retry van een afgewezen lead via `force_retry_rejected`, en schrijft voortaan ook een rejection reason weg voor de branches `No unassigned active partners` en `capacity/cooldown`.
- [Leads.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Leads.tsx) laat een afgewezen lead nu opnieuw verdelen en toont een duidelijke fallbackmelding als oudere leads geen `rejection_reason` in de database hebben.
- [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) toont dezelfde fallback op de detailpagina en krijgt een knop `Opnieuw verdelen` voor `new` en `rejected` leads.
- `npx eslint src/pages/LeadDetail.tsx src/pages/Leads.tsx supabase/functions/distribute-lead/index.ts --rule '@typescript-eslint/no-explicit-any: off'` geslaagd.
- `npm run test -- --run` geslaagd.
- `npm run build` geslaagd.
- Live deploy uitgevoerd: `distribute-lead` staat nu op Supabase versie `21` met `UPDATED_AT (UTC) 2026-03-16 08:36:56`.
- Frontend staat live op [portaal.testaannemer.be](https://portaal.testaannemer.be) via Netlify deploy `69b7c150dce2ee7ac0d3ff10`.
- Live request tegen `distribute-lead` bevestigde dat de nieuwe route actief is; de oude voorbeeld-lead-id uit een eerdere notitie bestond niet meer live, dus de concrete herverdeling moet vanuit de UI op de huidige lead gebeuren.

## 2026-03-15 Meta kosten koppelen

- [x] Voeg opslag toe voor de Meta Ads integratie en gesynchroniseerde campaign spend
- [x] Bouw een edge function om spend uit Meta op te halen voor gekoppelde lead sources
- [x] Voeg UI toe om de Meta account te koppelen, Meta campaign IDs per bron te mappen en de sync te starten
- [x] Werk `META Kosten & ROI` bij zodat gesynchroniseerde kosten automatisch meetellen
- [x] Verifieer met gerichte checks en documenteer de uitkomst

Review:
- [20260315104500_add_meta_cost_sync.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260315104500_add_meta_cost_sync.sql) voegt `meta_ad_integrations` en `meta_campaign_spend` toe, inclusief admin/finance policies en `updated_at` triggers.
- [sync-meta-ad-spend/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/sync-meta-ad-spend/index.ts) haalt Meta Ads Insights per dag en per campagne op, valideert admin/finance toegang en schrijft alleen spend weg voor lead sources met een gekoppelde `meta_campaign_id`.
- [LeadSourcesCard.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/settings/LeadSourcesCard.tsx) laat nu per leadbron een optionele `Meta campagne ID` beheren in `extra_config`.
- [MetaCostConnectionCard.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/invoices/MetaCostConnectionCard.tsx) voegt account-koppeling, verbindingstest en sync van de geselecteerde periode toe.
- [MetaAdSpend.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/invoices/MetaAdSpend.tsx) telt gesynchroniseerde Meta-kosten nu mee in de samenvatting, dekking en ROI per sector, naast bestaande handmatige kosten.
- `npx eslint src/components/invoices/MetaAdSpend.tsx src/components/invoices/MetaCostConnectionCard.tsx src/components/settings/LeadSourcesCard.tsx src/lib/meta-costs.ts` geslaagd.
- `npm run test -- --run` geslaagd.
- `npm run build` geslaagd.
- Nog niet end-to-end getest tegen de echte Meta Graph API: daarvoor zijn een geldige Meta access token, ad account ID en een deploy van de nieuwe migratie + edge function nodig.

## 2026-03-15 Netlify productie-deploy

- [x] Controleer Netlify-auth en site-link voor `testaannemer-portaal`
- [x] Draai een verse productiebuild
- [x] Deploy de huidige frontend live naar Netlify

Review:
- `npx netlify status` bevestigde project `testaannemer-portaal` op `https://portaal.testaannemer.be`
- `npm run build` geslaagd
- Productie-deploy live via Netlify deploy `69b67620767823430cf42be9`
- Unieke deploy URL: `https://69b67620767823430cf42be9--testaannemer-portaal.netlify.app`

## 2026-03-15 Lead screening tester blijft 401 geven

- [x] Reproduceer de live fout tegen de echte `screen-lead-quality` route en identificeer of die in frontend of function-gateway zit
- [x] Herstel de publieke `test_phone` route zodat de tester niet faalt op verlopen of ontbrekende sessies
- [x] Verifieer met lint/build, deploy de bijhorende function/frontend en bevestig de live request expliciet

Review:
- Root cause bevestigd met een echte live POST naar `https://lmmzwyiqtsiiqkehbjfw.supabase.co/functions/v1/screen-lead-quality`: vóór de fix gaf de gateway `401 Missing authorization header` of `401 Invalid JWT`, dus de request bereikte de function niet eens.
- [config.toml](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/config.toml) bevat nu `[functions.screen-lead-quality] verify_jwt = false`, zodat `test_phone` publiek kan werken terwijl de function zelf andere acties nog handmatig beschermt.
- [LeadScreeningTesterCard.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/settings/LeadScreeningTesterCard.tsx) gebruikt voor de tester nu bewust alleen `apikey` en geen sessiegebonden bearer-token meer.
- `npx eslint src/components/settings/LeadScreeningTesterCard.tsx` geslaagd.
- `npm run build` geslaagd.
- `screen-lead-quality` live gedeployed naar Supabase project `lmmzwyiqtsiiqkehbjfw`, versie `9`, en direct bevestigd met een live `200` response op `action: "test_phone"`.
- Frontend live gedeployed naar Netlify productie op `https://portaal.testaannemer.be` via deploy `69b68b9d7cf20944f33e2aeb`.

## 2026-03-15 Dashboard actieve partners detail

- [x] Maak de KPI-kaart `Actieve Partners` klikbaar op het dashboard
- [x] Toon per actieve partner welke producten actief zijn en welke postcodeprefixen gedekt of geblacklist zijn
- [x] Voeg filters toe om per product en postcode dekking snel te bekijken
- [x] Verifieer met gerichte checks en build

Review:
- [Dashboard.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Dashboard.tsx) opent nu een detaildialoog wanneer op `Actieve Partners` geklikt wordt
- [ActivePartnersDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/dashboard/ActivePartnersDialog.tsx) toont actieve partners, producten, whitelist/blacklist-prefixen en een postcodecheck die dezelfde matchregels volgt als `distribute-lead`
- Gerichte `eslint` op `src/pages/Dashboard.tsx` en `src/components/dashboard/ActivePartnersDialog.tsx` geslaagd
- `npm run test` geslaagd
- `npm run build` geslaagd

## 2026-03-15 Partnerregio's lijken leeg na opslaan

- [x] Reproduceer waarom een partnerdetail later `Nog geen regio's toegevoegd` toont terwijl er eerder postcodeprefixen werden ingevoerd
- [x] Maak de regio-UI servergesynchroniseerd zodat opgeslagen prefixes niet als lege staat terugvallen door cache of fetchstatus
- [x] Verifieer de fix met gerichte tests/checks en documenteer de oorzaak

Review:
- De echte root cause zat in `fetchPartnerRegions`: de Supabase-query was runtime fout opgebouwd als `.from(...).eq(...).order(...).select(...)`. In `supabase-js` moet `select()` eerst komen; daardoor crashte precies de regio-fetch en verscheen de nieuwe foutmelding.
- [PartnerRegions.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/PartnerRegions.tsx) synchroniseert nu na toevoegen, verwijderen en CSV-import altijd opnieuw met de server via `invalidateQueries`, in plaats van alleen op de lokale cache te vertrouwen.
- De component toont nu ook geen valse lege staat meer tijdens achtergrondfetches en geeft een expliciete foutmelding als de regioquery echt faalt.
- `npx eslint src/components/partners/PartnerRegions.tsx` is geslaagd.
- `npm run test` is geslaagd.
- `npm run build` is geslaagd.

## 2026-03-15 Rejection reason op leads

- [x] Voeg een `rejection_reason` kolom toe aan leads en werk de types bij
- [x] Vul rejection reasons in voor intake-validatie en distributie-afwijzingen
- [x] Toon de afwijsreden in leadoverzicht en leaddetail en verifieer met checks

Review:
- Nieuwe migratie [20260315110000_add_rejection_reason_to_leads.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260315110000_add_rejection_reason_to_leads.sql) voegt `leads.rejection_reason` toe.
- [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts) bewaart nu expliciet een reden bij afwijzingen zoals geen partner voor product, geen actieve partner of geen regio-match; bij succesvolle distributie wordt die reden weer leeggemaakt.
- [receive-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/receive-lead/index.ts) en [CsvImportDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/leads/CsvImportDialog.tsx) vullen ook een reden in voor validatie-afwijzingen.
- [Leads.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/Leads.tsx) toont de afwijsreden nu onder de statusbadge en neemt die mee in de CSV-export; [LeadDetail.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) toont de reden duidelijk op de detailpagina.
- `npm run test` is geslaagd.
- `npm run build` is geslaagd.
- Gerichte `eslint` op de aangepaste bestanden is geslaagd met alleen de bestaande repo-brede `no-explicit-any` regel tijdelijk uitgeschakeld.

## 2026-03-15 Distributie mist regio's boven 1000 rows

- [x] Bevestig waarom een lead met geldige product- en postcode-match toch op regio wordt afgewezen
- [x] Herstel de `partner_regions` fetch in `distribute-lead` zodat alle relevante regio's voor het juiste product worden opgehaald
- [x] Verifieer de fix met gerichte checks en documenteer de live impact

Review:
- Live analyse met de service-role key bevestigde dat lead `c9d9f27c-b761-4364-b76d-d60c75e6fba6` (`Red Pepper Redpeppertest`, `1020`, `dakwerken`) nooit een distributie kreeg, terwijl `Recotex` wel actief is voor `dakwerken` en postcode `1020` live in `partner_regions` staat.
- De echte root cause zit in [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts): de functie haalde `partner_regions` zonder productfilter op. Door de standaard PostgREST-limiet van 1000 rijen kwamen voor partners met veel regio's alleen de eerste 1000 rows terug, waardoor de relevante `dakwerken`-rows voor `1020` buiten beeld vielen en de lead ten onrechte als `No partners match postcode region` werd afgewezen.
- De fix haalt nu alle relevante `partner_regions` paginated op per gekozen product plus eventuele partnerbrede `NULL`-rows, zodat de router niet meer stukloopt op partners met grote regiosets.
- `npx eslint supabase/functions/distribute-lead/index.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd.
- `npm run test` is geslaagd.
- `npm run build` is geslaagd.

## 2026-03-16 Teamleader dummy testlead neutraler maken

- [x] Maak de Teamleader testlead los van productspecifieke voorbeelddata en gebruik neutrale dummyvelden
- [x] Laat de testdelivery een vaste testopmaak gebruiken voor remarks en dealtitel, ongeacht de normale leadtemplate
- [x] Werk de Teamleader test-UI bij en verifieer met gerichte checks en build

Review:
- [teamleader.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/_shared/teamleader.ts) gebruikt voor `test_delivery` nu neutrale dummydata met vaste velden `Lead`, `E-mail`, `Telefoon`, `Adres`, `Postcode`, `Plaats` en `Extra informatie`, in plaats van productgebonden voorbeelddata zoals daktype of project.
- De Teamleader test overschrijft nu tijdelijk de normale deliverytemplates met een vaste testremarks-template en dealtitel `Test lead - {{name}} - {{postcode}}`, zodat de meeting puur over contact/deal-creatie kan gaan.
- [teamleader-oauth/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-oauth/index.ts) geeft in de testresponse nu ook adres, plaats en extra info terug.
- [TeamleaderConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/TeamleaderConfigDialog.tsx) toont na een test nu expliciet de neutrale dummyvelden in plaats van “dummy lead voor product X”.
- `npx eslint src/components/partners/TeamleaderConfigDialog.tsx supabase/functions/_shared/teamleader.ts supabase/functions/teamleader-oauth/index.ts` is geslaagd.
- `npm run test -- --run` is geslaagd.
- `npm run build` is geslaagd.

## 2026-03-14 Lead kwaliteit

- [x] Ontwerp en voeg datamodel toe voor lead-kwaliteit, screeninghistoriek en manuele override
- [x] Bouw gedeelde screeninglogica met score op basis van naam, e-mail en telefoon plus Twilio Line Status integratie
- [x] Dwing leadkwaliteit centraal af in auto- en handmatige distributie, met veilige fallback bij ontbrekende Twilio-data
- [x] Voeg een `Lead kwaliteit` overzichtstab toe in leads en een detailtab met scorekaart, checks, history en override-acties
- [x] Verifieer met gerichte tests, lint en build en documenteer benodigde secrets/deploystappen

## 2026-03-14 Partnerregio legacy fallback

- [x] Reproduceer waarom postcode prefixen crashen op `partner_regions.product`
- [x] Voeg frontend fallback toe voor databases waar de productkolom nog niet gemigreerd is
- [x] Verifieer met lint/tests/build en documenteer de live migratiestap

## 2026-03-14 Twilio CLI setup

- [x] Controleer of lokale Twilio credentials of bestaande CLI-installatie al beschikbaar zijn
- [x] Installeer de Twilio CLI lokaal op deze machine
- [x] Verifieer de installatie en noteer welke auth-info nog ontbreekt voor echte toegang

## 2026-03-14 Twilio gating tijdelijk versoepelen

- [x] Pas leadkwaliteit aan zodat ontbrekende Twilio Line Status voorlopig niet blokkeert
- [x] Behoud zichtbaarheid van review/signalen zonder distributiestop
- [x] Verifieer lint/tests/build en noteer de tijdelijke businessregel

## 2026-03-14 OpenAI screening fallback

- [x] Voeg een niet-blokkerende OpenAI-heuristiek toe voor naam, e-mail en telefoon wanneer Twilio geen bruikbare lijnstatus geeft
- [x] Laat de heuristische signalen in de bestaande leadkwaliteit-opslag landen zonder distributie hard te blokkeren
- [x] Verifieer met gerichte checks en deploy de bijgewerkte edge functions

Review:
- `npm run test` geslaagd
- `npm run build` geslaagd
- Gerichte `eslint` op `supabase/functions/_shared/lead-quality.ts`, `screen-lead-quality/index.ts` en `receive-lead/index.ts` geslaagd
- `screen-lead-quality`, `receive-lead` en `distribute-lead` opnieuw gedeployed op project `lmmzwyiqtsiiqkehbjfw`

## 2026-03-14 Lokale telefoon screening

- [x] Blokkeer duidelijk ongeldige telefoonnummers al in leadkwaliteit zonder Twilio af te wachten
- [x] Markeer geldige maar verdachte nummerpatronen als review in plaats van directe blokkering
- [x] Werk labels/tests bij en verifieer met checks

Review:
- Gerichte `eslint` op `supabase/functions/_shared/lead-quality.ts`, `src/lib/lead-quality.ts` en `src/test/lead-quality.test.ts` geslaagd
- `npm run test` geslaagd
- `npm run build` geslaagd

## 2026-03-14 Lead screening tester in instellingen

- [x] Voeg een preview-route toe zodat een telefoonnummer getest kan worden zonder echte lead op te slaan
- [x] Bouw een instellingenkaart met invoer, testknop en compacte screeningstatus
- [x] Verifieer met gerichte lint-checks, tests en build

Review:
- Gerichte `eslint` op `src/components/settings/LeadScreeningTesterCard.tsx`, `supabase/functions/screen-lead-quality/index.ts` en `supabase/functions/_shared/lead-quality.ts` geslaagd
- `npm run test` geslaagd
- `npm run build` geslaagd

## 2026-03-14 AGENTS update voor live function verificatie

- [x] Voeg een expliciete projectregel toe voor frontend-features die afhankelijk zijn van nieuwe of gewijzigde Supabase Edge Functions
- [x] Leg de correctie ook vast in `tasks/lessons.md`

Review:
- [AGENTS.md](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/AGENTS.md) bevat nu expliciete live-verificatieregels voor frontend-acties die Supabase Edge Functions aanspreken
- [lessons.md](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/tasks/lessons.md) bevat nu ook de concrete leerregel over remote functieversie en live request-verificatie

## 2026-03-14 Lead screening tester auth-fix

- [x] Maak `test_phone` bruikbaar zonder verplichte edge-function JWT, maar hou echte leadacties beschermd
- [x] Verifieer de route lokaal en deploy de bijgewerkte `screen-lead-quality` function live

Review:
- `screen-lead-quality` accepteert `test_phone` nu zonder verplichte function-JWT, terwijl echte leadacties nog steeds een geldige bearer-token in de function zelf vereisen
- Live route bevestigd met een echte POST naar project `lmmzwyiqtsiiqkehbjfw`

## 2026-03-14 OpenAI-first nummer screening

- [x] Haal Twilio voorlopig uit de telefoon-screeningflow en gebruik alleen formaatcheck + OpenAI-oordeel
- [x] Werk tester en labels bij zodat ze geen Twilio-state meer tonen
- [x] Verifieer met checks en deploy de bijgewerkte screening live

Review:
- Gerichte `eslint` op `supabase/functions/_shared/lead-quality.ts`, `src/components/settings/LeadScreeningTesterCard.tsx`, `src/components/leads/LeadQualityPanel.tsx`, `src/pages/Leads.tsx`, `src/lib/lead-quality.ts` en `src/test/lead-quality.test.ts` geslaagd
- `npm run test` geslaagd
- `npm run build` geslaagd
- Live previewroute bevestigt nu `openai_plausible` response met `aiConfidence` en zonder Twilio-foutmelding

## 2026-03-13 Webhook status-toggle

- [x] Analyseer huidige lead source UI en updateflow voor `is_active`
- [x] Vervang de statische statusbadge door een echte active/pauze-toggle in de bronkaart
- [x] Verifieer de wijziging met build/lint en documenteer resultaat

## 2026-03-14 Portaal testmodus

- [x] Breng header/topbar en downstream leadflow in kaart voor een globale testmodus
- [x] Voeg een duidelijke topbar-toggle en opvallende banner toe voor portaal testmodus
- [x] Blokkeer in testmodus alle klantdoorsturing, retries en handmatige distributies terwijl intake wel blijft werken
- [x] Verifieer build/lint, documenteer resultaat en noteer eventuele deploystappen

## 2026-03-14 Delivery logs ontbreken

- [x] Controleer live waarom nieuwe distributies `Afgeleverd` tonen zonder delivery logs
- [x] Herstel de ontbrekende `delivery_logs.response_body` schema-ondersteuning en maak logging-fallback weerbaar
- [x] Deploy de delivery-functies opnieuw en backfill de drie ontbrekende Teamleader-logs
- [x] Verifieer de live logs en documenteer de oorzaak

## 2026-03-14 Delivery log volgorde

- [ ] Maak delivery logregels leesbaarder met vaste volgorde `bedrijf -> kanaal -> status`
- [ ] Pas de relevante logweergaves aan zodat partnernaam zichtbaar blijft naast kanaal/status
- [ ] Verifieer met gerichte lint-check en build

## 2026-03-14 Partner pauzeren blokkeert leads

- [x] Controleer of `paused` partners al uit nieuwe leaddistributie gefilterd worden
- [x] Sluit resterende delivery-omwegen voor `paused` en `blocked` partners
- [x] Voeg een gerichte test toe voor partnerstatus als leadguard en verifieer die

## 2026-03-14 Partner mailtemplate mapping

- [x] Analyseer huidige maildeliveryflow en bepaal waar per-partner mailtemplates opgeslagen moeten worden
- [x] Voeg opslag en backend-rendering toe voor configureerbare onderwerp/body templates per partnerproduct
- [x] Bouw een partner-UI om mailtemplates met veldpicker en live preview te beheren
- [x] Verifieer frontend checks en noteer wat nog nodig is voor live gebruik

## 2026-03-14 Mailtemplate per leadbron

- [x] Splits mailtemplate-config op per inkomende leadbron in plaats van alleen per product
- [x] Voeg in de partner-maildialog een selector toe voor leadbronnen zoals `Meta - Gevelwerken`
- [x] Laat preview en verzending de juiste bronvariant gebruiken via `lead_source_id`
- [x] Verifieer build/checks en documenteer de live stap

## 2026-03-14 Teamleader veldmapping

- [x] Analyseer huidige Teamleader template placeholders en previewflow
- [x] Voeg ondersteuning toe voor concrete nested placeholders uit `housing_data`, `tracking_data` en `source_payload`
- [x] Bouw een klikbare veldkiezer met beschikbare placeholders in de partner-UI
- [x] Verifieer build/checks en documenteer de uitbreiding plus resterende stap voor mailtemplates

## 2026-03-14 Adres doorstroom uit Zap

- [x] Controleer hoe adresvelden uit Zap in `receive-lead` binnenkomen
- [x] Normaliseer veelvoorkomende adresaliasen zodat mail, webhook en Teamleader dezelfde velden krijgen
- [x] Verifieer de codewijziging en documenteer welke Zap-veldnamen veilig zijn

## 2026-03-13 Branded 404

- [x] Analyseer waarom onbekende routes de generieke Netlify/Lovable 404 tonen
- [x] Voeg SPA redirects en een branded fallback-404 toe met TestAannemer favicon/logo
- [x] Verifieer build-output en documenteer het resultaat

## 2026-03-13 Webhook kaart inklappen

- [x] Corrigeer de webhookkaart naar een compacte inklapbare weergave zoals gevraagd
- [x] Laat de samenvatting zichtbaar en verberg URL/payload/details achter een uitklapdeel
- [x] Verifieer de correctie met build/lint en documenteer resultaat

## 2026-03-13 Netlify productie-deploy

- [x] Bevestig de bestaande Netlify-site en build/publish-instellingen voor `portaal.testaannemer.be`
- [x] Link deze lokale workspace aan de bestaande Netlify-site
- [x] Maak een productiebuild en deploy die naar het custom domein
- [x] Verifieer dat de productie-deploy succesvol gepubliceerd is

## 2026-03-13 Interne marketingvelden uit mails

- [x] Filter interne marketingvelden uit klantmails en mailpreviews
- [x] Deploy de aangepaste e-mailfuncties
- [x] Verifieer dat die velden niet meer in nieuwe mails terechtkomen

## 2026-03-13 E-mail preview in delivery logs

- [x] Analyseer waar delivery logs de e-mailrespons opslaan en tonen
- [x] Bewaar de verzonden e-mailinhoud in de e-maillogs en voeg een previewdialoog toe in de UI
- [x] Deploy de aangepaste functie, verifieer frontend/build en documenteer resultaat

## 2026-03-13 Webhook voorbeeldpayload

- [x] Analyseer welke webhookvelden `receive-lead` echt ondersteunt
- [x] Voeg in de bronkaart een kopieerbare voorbeeldpayload toe met aanbevolen velden en aliasen
- [x] Verifieer de UI-aanpassing met gerichte lint-check en productiebuild

## 2026-03-13 Lead mail lay-out

- [x] Pas de lead-mail aan naar de expliciet gevraagde veldvolgorde zonder aparte `Woninggegevens` sectie
- [x] Deploy de aangepaste `send-lead-email` functie
- [x] Verifieer de nieuwe lay-out met een live testmail

## 2026-03-13 No-reply footer

- [x] Werk de lead-mailfooter bij met een expliciete no-reply melding
- [x] Deploy de bijgewerkte `send-lead-email` functie
- [x] Verifieer de nieuwe footer met een live testmail

## 2026-03-13 Resend afzender

- [x] Controleer huidige Resend/Supabase secretconfiguratie voor e-maildelivery
- [x] Stel productie-afzender in op een Resend-geverifieerd adres voor `TestAannemer`
- [x] Verifieer dat de `send-lead-email` functie deze configuratie kan gebruiken

## 2026-03-13 Sidebar icoonanimatie

- [x] Analyseer huidige sidebar-knoppen en bepaal waar de icoonanimatie het best past
- [x] Voeg een subtiele hover/active-animatie toe aan navigatie-iconen
- [x] Verifieer de sidebar-update met een gerichte lint-check

## 2026-03-13 Portaal-label

- [x] Zoek alle zichtbare `TestAannemer`/`Router` brandinglabels op
- [x] Wijzig browser-titel en zichtbare app-labels naar `TestAannemer Portaal`
- [x] Controleer dat er geen losse zichtbare `Router`-branding meer overblijft

## 2026-03-13 Teamleader opmaak

- [x] Analyseer waarom Teamleader-opmerkingen als ruwe JSON binnenkomen
- [x] Maak housing/tracking-opmaak leesbaar als nette regels in plaats van JSON-blokken
- [x] Verifieer Teamleader preview en gerichte checks, en documenteer resultaat
- [x] Versimpel de Teamleader-opmaak verder naar alleen leadvelden + `Woningdata:` zonder sectiebadges of bullets

## 2026-03-13 Zapier validatiefout

- [x] Lokaliseer waarom Zapier alleen een generieke validatiefout terugkrijgt
- [x] Maak `receive-lead` foutmeldingen specifieker zodat Zapier de exacte validatiereden toont
- [x] Deploy de webhookfix en documenteer welke Zapier-velden geldig moeten zijn
- [x] Maak telefoonvalidatie niet-blockerend zodat Zapier-leads met afwijkende nummers toch binnenkomen

## 2026-03-13 Delivery logging

- [x] Analyseer waarom distributies `Afgeleverd` tonen zonder zichtbare delivery logs
- [x] Pas distributie-status aan zodat die volgt uit echte kanaalpogingen in plaats van directe `delivered`
- [x] Maak de Delivery-kolom explicieter wanneer er nog geen logs bestaan
- [x] Verifieer build en deploy de aangepaste distributiefuncties

## 2026-03-13 Branding update

- [x] Inventariseer alle zichtbare `GreenPartner`-vermeldingen en huidige logo-ingangen
- [x] Vervang de merknaam in app, metadata en e-mailafzender door `TestAannemer`
- [x] Voeg het aangeleverde TestAannemer-logo toe als herbruikbaar app-logo en favicon
- [x] Verifieer de branding-update met build en gerichte lint-check

- [x] Analyseer partner delivery flow en bepaal Teamleader datamodel + OAuth-aanpak
- [x] Breid partnerproducten uit met Teamleader-configuratie en connect-flow in de tool
- [x] Voeg Teamleader delivery toe aan distribute/retry/logging als contact + deal
- [x] Verifieer build/lint en documenteer resultaat

- [x] Analyseer waar duplicate lead-detectie in intake afgevangen wordt
- [x] Voeg een bron-specifieke testschakelaar toe om duplicates tijdelijk toe te laten
- [x] Verifieer duplicate-testflow met build/lint en documenteer resultaat

- [x] Analyseer gewenste update-logica voor same-product leads versus nieuwe productaanvragen
- [x] Pas webhook-intake aan zodat dezelfde persoon voor hetzelfde product een bestaande lead bijwerkt
- [x] Verifieer build/lint, deploy de intakefunctie en zet tijdelijke duplicate-flags terug uit

- [x] Maak receive-lead toleranter voor Zapier veldvarianten en geneste payloads
- [x] Verifieer de webhookfix en documenteer de impact

- [x] Maak webhook-only expliciet in de partnerproduct ontvangerpicker
- [x] Verifieer dat e-mailontvanger leeggemaakt kan worden zonder regressie

- [x] Werk een visuele beslisnota uit voor nummer-validatie en lead-screening
- [x] Lever een reviewbaar document op in `output/doc/`
- [x] Verberg GDPR-toestemming in de lead-UI en laat intake standaard toestemming opslaan
- [x] Verifieer de GDPR UI-opruiming met een gerichte lint-check
- [x] Lokaliseer wit scherm bij partnerdetail en herstel de render-crash
- [x] Verifieer partnerdetail-fix met gerichte lint-check en productiebuild
- [x] Bewaar extra webhookvelden automatisch in housing_data voor lead-overzicht en downstream delivery
- [x] Maak Teamleader opmerkingen configureerbaar via partnerproduct-template
- [x] Verifieer webhook/Teamleader-opruiming met lint en productiebuild
- [x] Breid partnerdetail uit met partnerniveau leadhistoriek en leveringsstatus per distributie
- [x] Verifieer partnerhistoriek met gerichte lint-check en productiebuild

- [x] Analyseer huidige delivery email-flow in partnerproducten en bepaal hoe partnercontacten hergebruikt worden
- [x] Vervang vrije e-mailinvoer door contactkeuze met zichtbare e-mail in partnerproducten
- [x] Verifieer gedrag met build/lint en documenteer resultaat

- [x] Analyseer huidige partnermodal en datamodel voor contactpersonen
- [x] Voeg ondersteuning toe voor meerdere contactpersonen per partner
- [x] Pas partnerformulier aan: bedrijfsnaam, notities, daarna dynamische contactpersonen
- [x] Werk add/edit/detail flows bij zodat hoofdcontact compatibel blijft
- [x] Draai lint en noteer resultaat
- [x] Behoud de merknaam GreenPartner en verwijder alleen Lovable App-branding
- [x] Zet het blad-logo als favicon voor de browser-tab
- [x] Controleer dat oude branding nergens meer zichtbaar is
- [x] Ontwerp lead source datamodel met per-bron webhook, keys en forwarding
- [x] Breid receive-lead uit voor bronconfig, trackingdata en forwarding logs
- [x] Bouw geavanceerde bronbeheerkaart onder Settings met copyable webhookdetails
- [x] Verifieer build en documenteer resultaat
- [x] Audit kritieke app-flows op foutieve of onvolledige doorgifte
- [x] Bouw centrale foutmelding per mail met detailcontext voor frontend en edge functions
- [x] Verifieer build/lint en documenteer bevindingen

## Review

- Teamleader self-healing 19 maart 2026: [retry-delivery/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/retry-delivery/index.ts) accepteert nu optioneel `channels`, zodat een mislukte Teamleader-poging apart retried kan worden zonder webhook of mail nog eens te versturen.
- De gedeelde helper [teamleader.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/_shared/teamleader.ts) bewaart voortaan partnerbrede connectiestatus zoals `healthy`, `refresh_failed` en `reauth_required`, samen met laatste tokencheck, refreshmoment en foutmelding.
- [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts), [retry-delivery/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/retry-delivery/index.ts) en [teamleader-oauth/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-oauth/index.ts) markeren Teamleader nu consequent gezond na een geslaagde check/refresh en zetten bij een mislukte tokenrefresh expliciet `refresh_failed` of `reauth_required`.
- Nieuwe interne edge function [teamleader-self-heal/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/teamleader-self-heal/index.ts) ververst actieve Teamleader-koppelingen en probeert daarna alleen de onopgeloste Teamleader-failures opnieuw via de nieuwe kanaalgerichte retryflow. De route is bewust afgeschermd op service-role niveau.
- Frontend 19 maart 2026: [teamleader-config.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/teamleader-config.ts), [TeamleaderConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/TeamleaderConfigDialog.tsx) en [PartnerProducts.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/PartnerProducts.tsx) bewaren die health-velden mee en tonen nu in de sectortabel ook duidelijk `Verbonden`, `Refresh fout` of `Opnieuw verbinden`.
- Verificatie voor deze wijziging: `npx eslint src/lib/teamleader-config.ts src/components/partners/PartnerProducts.tsx src/components/partners/TeamleaderConfigDialog.tsx` is geslaagd, `npx eslint supabase/functions/_shared/teamleader.ts supabase/functions/distribute-lead/index.ts supabase/functions/retry-delivery/index.ts supabase/functions/teamleader-oauth/index.ts supabase/functions/teamleader-self-heal/index.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Live deploy 19 maart 2026: `distribute-lead`, `retry-delivery`, `teamleader-oauth` en de nieuwe `teamleader-self-heal` zijn live gedeployed naar project `lmmzwyiqtsiiqkehbjfw`. De frontend staat opnieuw live op [portaal.testaannemer.be](https://portaal.testaannemer.be) met unieke deploy URL [69bbb8184f9a1a50f49864a2--testaannemer-portaal.netlify.app](https://69bbb8184f9a1a50f49864a2--testaannemer-portaal.netlify.app).
- Live Aquavent retry 19 maart 2026: de mislukte distributie `b15566ab-b0b2-43d8-b5d6-479132881922` is nu veilig teamleader-only retried. Die retry faalde niet meer op tokenrefresh maar op een live accountconflict: `Teamleader-accountconflict: deze account is al gekoppeld aan Tectura (dakwerken).` Daardoor is de lead bewust niet naar de verkeerde Teamleader-omgeving doorgestuurd.

- Partnerregio legacy fallback 14 maart 2026: de postcode-UI crashte omdat de frontend al `partner_regions.product` probeerde te schrijven/lezen terwijl de live database die kolom nog niet heeft. [PartnerRegions.tsx](/Users/thibo.a3/Red Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/PartnerRegions.tsx) detecteert dat nu expliciet, valt terug op legacy partnerbrede regio-opslag en toont een duidelijke amber waarschuwing in plaats van de ruwe schema-cache fout.
- Live status 14 maart 2026: migratie [20260314183000_make_partner_regions_product_specific.sql](/Users/thibo.a3/Red Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260314183000_make_partner_regions_product_specific.sql) is intussen gepusht naar project `lmmzwyiqtsiiqkehbjfw`, dus `partner_regions.product` bestaat nu live en regio's worden effectief per dienst opgeslagen.
- Verificatie voor deze bugfix: `npx eslint src/components/partners/PartnerRegions.tsx src/lib/supabase-errors.ts src/test/supabase-errors.test.ts` is geslaagd, `npm run test` is geslaagd en `npm run build` is geslaagd.
- Leadkwaliteit 14 maart 2026: leads hebben nu samenvattende kwaliteitsvelden op de hoofdrecord en een aparte historiektabel `lead_quality_checks`, zodat we Twilio-resultaten, score-opbouw en manuele overrides kunnen tonen en auditen.
- `receive-lead` screent nieuwe of bijgewerkte leads nu meteen met Twilio Line Status + Line Type Intelligence; bij ontbrekende of foutieve Twilio-confirmatie blijft distributie veilig geblokkeerd met status `review` of `failed`.
- `distribute-lead` heeft nu een extra backend-guard: pending leads worden eerst automatisch gescreend en kunnen alleen door als `quality_block_distribution = false`.
- [Leads.tsx](/Users/thibo.a3/Red Pepper/Projecten/Greenflow/greenflow-router/src/pages/Leads.tsx) bevat nu een aparte tab `Lead kwaliteit` met kwaliteitsfilters, bulk screenen en zichtbare Twilio-status/type; [LeadDetail.tsx](/Users/thibo.a3/Red Pepper/Projecten/Greenflow/greenflow-router/src/pages/LeadDetail.tsx) toont een volledig kwaliteitspaneel met historiek en handmatige goedkeuring/blokkering.
- Verificatie voor deze feature: `npx eslint src/pages/Leads.tsx src/pages/LeadDetail.tsx src/components/leads/LeadQualityPanel.tsx src/lib/lead-quality.ts src/test/lead-quality.test.ts src/integrations/supabase/types.ts` is geslaagd, `npx eslint supabase/functions/receive-lead/index.ts supabase/functions/distribute-lead/index.ts supabase/functions/screen-lead-quality/index.ts supabase/functions/_shared/lead-quality.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd, `npm run test` is geslaagd en `npm run build` is geslaagd.
- Live status 14 maart 2026: migratie `20260314143000_add_lead_quality_screening.sql` staat nu op project `lmmzwyiqtsiiqkehbjfw` en de functies `screen-lead-quality`, `receive-lead` en `distribute-lead` zijn gedeployed.
- Nog nodig voor echte Twilio-validatie: de secrets `TWILIO_ACCOUNT_SID` en `TWILIO_AUTH_TOKEN` ontbreken nog op project `lmmzwyiqtsiiqkehbjfw`, dus screenen werkt nu technisch wel maar kan zonder die secrets nog geen echte lijnstatus ophalen.
- Twilio CLI 14 maart 2026: `twilio-cli/6.2.4` is user-local geïnstalleerd onder `~/.local/bin/twilio` en werkt op deze machine, maar `twilio profiles:list` toont nog geen geconfigureerd profiel. Voor echte Twilio-toegang heb ik dus nog een profiel via `twilio profiles:create` nodig of rechtstreeks `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN`.
- Tijdelijke businessregel 14 maart 2026: zolang Twilio `Line Status` nog niet actief is op jullie account, blokkeert ontbrekende of onbruikbare Twilio-status een lead niet meer. Nieuwe leads krijgen wel nog `review`-signalen, maar mogen doorstromen tenzij Twilio expliciet een inactief nummer teruggeeft.
- Live datafix 14 maart 2026: migratie `20260314154500_relax_lead_quality_blocking_without_twilio.sql` is gepusht naar project `lmmzwyiqtsiiqkehbjfw`, zodat ook bestaande `pending/review` leads zonder Twilio-status niet langer op `quality_block_distribution = true` blijven hangen.
- Partnerproducten edit-layout 14 maart 2026: het potloodje opent nu geen inline tabelrij meer die de volledige kaart breder maakt; bewerken gebeurt in een aparte compacte kaart boven de tabel, zodat `Sectoren / Producten` altijd volledig zichtbaar blijft zonder horizontaal schuiven.
- Verificatie voor deze layoutfix: `npx eslint src/components/partners/PartnerProducts.tsx` is geslaagd en `npm run build` is geslaagd.
- Error alerting + audit 14 maart 2026: frontend-crashes worden nu via een centrale reporter naar `report-app-error` gestuurd, edge functions mailen nu operationele fouten naar `thibo@red-pepper.be`, en alle alerts worden tegelijk ook in `activity_logs` opgeslagen als `system_errors`.
- Ingebouwde frontend vangnetten: [App.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/App.tsx) gebruikt nu [AppErrorBoundary.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/AppErrorBoundary.tsx) en [AppErrorMonitor.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/AppErrorMonitor.tsx); onverwachte render-crashes, `window.error` en `unhandledrejection` worden doorgestuurd met URL, user agent en ingelogde gebruiker.
- Ingebouwde backend vangnetten: [error-monitoring.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/_shared/error-monitoring.ts) verstuurt gesaniteerde Resend-alerts en logt dezelfde payload naar `activity_logs`; de functies `receive-lead`, `distribute-lead`, `retry-delivery`, `send-lead-email`, `teamleader-oauth`, `crm-lead-lost` en `create-partner-user` melden nu onverwachte crashes en belangrijke delivery failures.
- Auditbevindingen die nog aandacht vragen:
  1. `receive-lead` maakte tot nu bijna elke top-level fout stuk als `Invalid JSON body`; dat is nu rechtgezet naar een echte `Internal error`, maar live runtime moet nog gedeployed worden.
  2. Een distributie geldt nu als `delivered` zodra minstens één kanaal lukt; als een partner tegelijk webhook + mail + Teamleader gebruikt, zie je mislukte subkanalen alleen in `delivery_logs`, niet in de hoofdstatus. Dat is functioneel nog een modelkeuze die we later kunnen verfijnen.
  3. De nieuwe mailtemplate-opslag werkt pas live zodra de migratie [20260314170000_add_email_template_config_to_partner_products.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260314170000_add_email_template_config_to_partner_products.sql) effectief op Supabase staat.
- Verificatie voor deze alertlaag: `npx eslint src/App.tsx src/components/AppErrorBoundary.tsx src/components/AppErrorMonitor.tsx src/lib/error-reporting.ts src/pages/ActivityLog.tsx supabase/functions/_shared/error-monitoring.ts supabase/functions/report-app-error/index.ts supabase/functions/send-lead-email/index.ts supabase/functions/receive-lead/index.ts supabase/functions/distribute-lead/index.ts supabase/functions/retry-delivery/index.ts supabase/functions/teamleader-oauth/index.ts supabase/functions/create-partner-user/index.ts supabase/functions/crm-lead-lost/index.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd en `npm run build` is geslaagd.
- Mailtemplate bron-refresh 14 maart 2026: de preview en veldpicker voor partner-mails vallen nu altijd terug op product-specifieke voorbeelddata van de gekozen inkomende leadbron, en negeren tijdelijk verouderde sample leads van een andere bron of sector. Daardoor blijft `Meta - Gevelwerken` niet meer hangen op `vochtbestrijding`-preview of vochtvelden.
- Verificatie voor deze bron-refresh: `npx eslint src/components/partners/EmailTemplateConfigDialog.tsx` is geslaagd en `npm run build` is geslaagd.
- Mailtemplate per leadbron 14 maart 2026: de partner-mailtemplate kan nu apart beheerd worden per inkomende leadbron, met een selector zoals `Standaard voor alle bronnen` of `Meta - Gevelwerken`; preview pakt een lead uit de gekozen bron en de backend kiest bij verzending automatisch de variant die hoort bij `lead_source_id`.
- Verificatie voor deze bron-scheiding: `npx eslint src/components/partners/EmailTemplateConfigDialog.tsx src/components/partners/PartnerProducts.tsx src/components/partners/TemplateVariablePicker.tsx supabase/functions/_shared/lead-email.ts supabase/functions/send-lead-email/index.ts` is geslaagd en `npm run build` is geslaagd.
- Live stap voor deze bron-scheiding: frontend opnieuw deployen naar Netlify en de functies die mail uitsturen opnieuw deployen naar Supabase zodat de bronvarianten ook runtime gebruikt worden.
- Partner mailtemplate mapping 14 maart 2026: partnerproducten hebben nu een aparte mailtemplate-config met onderwerp/body placeholders, klikbare veldpicker en live preview; de e-maildeliveryflow kan nu ook een per-partner `email_template_config` meesturen naar `send-lead-email`.
- Verificatie voor deze mailtemplate-feature: `npx eslint src/components/partners/EmailTemplateConfigDialog.tsx src/components/partners/PartnerProducts.tsx src/components/partners/TemplateVariablePicker.tsx src/components/partners/TeamleaderConfigDialog.tsx supabase/functions/_shared/lead-email.ts supabase/functions/send-lead-email/index.ts` is geslaagd en `npm run build` is geslaagd.
- Resterende stap voor live gebruik: de nieuwe migratie `20260314170000_add_email_template_config_to_partner_products.sql` moet nog naar Supabase gepusht worden en de functies `send-lead-email`, `distribute-lead` en `retry-delivery` moeten opnieuw gedeployed worden.
- Teamleader veldmapping 14 maart 2026: de partnerconfig voor Teamleader heeft nu een klikbare veldkiezer waarmee je placeholders kunt invoegen uit basisvelden, `housing_data`, `tracking_data` en `source_payload`; de backend ondersteunt nu ook nested placeholders zoals `{{housing_data.straatnaam_en_nummer}}`, `{{tracking_data.utm_campaign}}` en `{{source_payload.adres}}`.
- Verificatie voor deze template-uitbreiding: `npx eslint src/components/partners/TemplateVariablePicker.tsx src/components/partners/TeamleaderConfigDialog.tsx supabase/functions/_shared/teamleader.ts` is geslaagd en `npm run build` is geslaagd. Een bredere eslint-run over `distribute-lead` en `retry-delivery` toont nog bestaande `no-explicit-any`-issues in die bestanden buiten deze feature.
- Resterende stap voor mailtemplates: dezelfde placeholder-helper en nested placeholderlogica kan nu hergebruikt worden, maar er bestaat nog geen aparte partner-mailtemplate UI om die mapping ook per e-mailkanaal te configureren.
- Partnerstatus-leadguard 14 maart 2026: nieuwe leads werden al alleen naar `active` partners verdeeld, maar een handmatige `retry-delivery` kon een al toegewezen lead nog wel opnieuw versturen naar een partner die intussen op `paused` of `blocked` stond. De statusregel zit nu in een gedeelde helper, `distribute-lead` geeft duidelijkere redenen terug wanneer er geen actieve partner beschikbaar is, en `retry-delivery` slaat zulke retries expliciet over met een heldere melding in de UI.
- Verificatie voor deze partnerstatus-guard: `npm run test -- partner-status` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Adres doorstroom uit Zap 14 maart 2026: `receive-lead` normaliseert nu veelvoorkomende adresaliasen zoals `adres`, `address`, `street_address`, `street`, `stad`, `gemeente` en `woonplaats` naar de standaardvelden `straatnaam_en_nummer` en `city`, zodat mail, webhook en Teamleader downstream dezelfde adresdata krijgen.
- Verificatie voor deze intake/delivery-aanpassing: `npx eslint supabase/functions/receive-lead/index.ts supabase/functions/send-lead-email/index.ts supabase/functions/_shared/lead-email.ts` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Branded 404 13 maart 2026: onbekende routes gaan nu via Netlify `_redirects` naar de React-app, en er is daarnaast een branded `404.html` fallback toegevoegd met TestAannemer favicon/logo zodat ook harde 404's nooit meer op de generieke Netlify/Lovable pagina landen.
- Verificatie voor deze 404-fix: `npx eslint src/pages/NotFound.tsx` is geslaagd, `npm run build` is geslaagd en de build-output bevat nu `dist/_redirects` en `dist/404.html`.
- Webhook kaart inklappen 13 maart 2026: de lead source-kaarten tonen nu standaard alleen de compacte samenvatting met naam, badges, status-switch, acties en statistieken; webhook-URL, kopieeracties en payload zitten achter een uitklapbare chevron.
- Verificatie voor deze correctie: `npx eslint src/components/settings/LeadSourcesCard.tsx` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Webhook status-toggle 13 maart 2026: elke lead source-kaart toont nu naast de platformbadge een echte `Switch` voor `is_active`, zodat je bronnen zoals `Meta - Gevelwerken` direct in de kaart kunt activeren of pauzeren zonder eerst te bewerken.
- Verificatie voor deze toggle: `npx eslint src/components/settings/LeadSourcesCard.tsx` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Netlify productie-deploy 13 maart 2026: de lokale `greenflow-router` workspace is gelinkt aan Netlify-site `testaannemer-portaal` (`bb469a5b-3658-4e2a-9fef-af18e0b12444`) en handmatig als production deploy gepubliceerd op `https://portaal.testaannemer.be`.
- Verificatie voor deze deploy: `npm run build` is geslaagd; `npx netlify deploy --prod --dir=dist` is geslaagd met live deploy `69b437f905d1420fc697e9ec` en unieke URL `https://69b437f905d1420fc697e9ec--testaannemer-portaal.netlify.app`.
- Interne marketingvelden uit mails 13 maart 2026: `adset`, `ad_hook`, `campagne` en verwante campagne-/hook-/creativevelden worden nu in de gedeelde mailbuilder weggefilterd, zodat ze nooit in klantgerichte mails of mailpreviews terechtkomen.
- Verificatie voor deze veldfilter: `send-lead-email`, `distribute-lead` en `retry-delivery` zijn opnieuw gedeployed naar project `lmmzwyiqtsiiqkehbjfw`; een live testmail met `adset`, `ad_hook` en `campagne` in `housing_data` gaf `contains_adset=false`, `contains_ad_hook=false` en `contains_campagne=false` terug.
- E-mail preview in delivery logs 13 maart 2026: nieuwe e-maillogs bewaren nu een preview van de verzonden mail in `response_body`, en de UI toont een `Bekijk mail` dialoog in lead-, distributie- en partneroverzichten wanneer zo'n preview beschikbaar is.
- Verificatie voor deze previewfeature: `send-lead-email`, `distribute-lead` en `retry-delivery` zijn opnieuw gedeployed naar project `lmmzwyiqtsiiqkehbjfw`; `npx eslint src/components/delivery/EmailLogPreview.tsx src/pages/LeadDetail.tsx src/pages/PartnerDetail.tsx` is geslaagd; `npm run build` is geslaagd. `src/pages/Distributions.tsx` houdt nog bestaande `no-explicit-any` lintfouten buiten deze wijziging.
- Webhook voorbeeldpayload 13 maart 2026: elke leadbronkaart toont nu een kopieerbare JSON-payload met aanbevolen velden, voorbeeld `housing_data` en een korte veldgids met ondersteunde aliasen zoals `first_name`, `voornaam`, `fistname`, `mobile` en `telephone`.
- Verificatie voor deze webhook-UI update: `npx eslint src/components/settings/LeadSourcesCard.tsx` is geslaagd en `npm run build` is geslaagd met alleen de bestaande Vite chunk size-waarschuwing.
- Lead mail lay-out 13 maart 2026: de mail toont nu een vlakke tabel zonder sectie `Woninggegevens`; `Adres` wordt opgebouwd uit `straatnaam_en_nummer` + `city`, `Postcode` blijft apart en daarna volgen alleen de vraagvelden uit `housing_data`.
- Verificatie voor deze lay-outupdate: `send-lead-email` is opnieuw gedeployed naar project `lmmzwyiqtsiiqkehbjfw` en een live testmail naar `thibo@red-pepper.be` met de nieuwe veldset gaf `{\"success\":true,\"id\":\"b32ef862-57fb-40c0-9d83-48e3c21837fb\"}` terug.
- No-reply footer 13 maart 2026: de lead-mailfooter vermeldt nu expliciet `Antwoorden op dit e-mailadres worden niet opgevolgd.` onder de automatische verzendmelding.
- Verificatie voor deze footer-update: `send-lead-email` is opnieuw gedeployed naar project `lmmzwyiqtsiiqkehbjfw` en een live testmail naar `thibo@red-pepper.be` gaf `{\"success\":true,\"id\":\"2a414822-45db-4e24-a38a-cc63c8d7de43\"}` terug.
- Resend afzender 13 maart 2026: in Supabase project `lmmzwyiqtsiiqkehbjfw` staan nu `MAIL_FROM_EMAIL=info@leads.testaannemer.be`, `RESEND_FROM_EMAIL=info@leads.testaannemer.be` en `MAIL_FROM_NAME=TestAannemer` als edge function secrets naast de bestaande `RESEND_API_KEY`.
- Verificatie voor deze Resend-configuratie: `supabase secrets list --project-ref lmmzwyiqtsiiqkehbjfw` toont de nieuwe secret-namen en `supabase functions list --project-ref lmmzwyiqtsiiqkehbjfw` bevestigt dat `send-lead-email` actief is als versie 4.
- Live testmail 13 maart 2026: een POST naar `https://lmmzwyiqtsiiqkehbjfw.supabase.co/functions/v1/send-lead-email` met ontvanger `thibo@red-pepper.be` gaf `{\"success\":true,\"id\":\"a2fb61bb-bbe4-46c9-92e7-f32c7d209270\"}` terug; de mail is dus door Resend geaccepteerd.
- Sidebar icoonanimatie 13 maart 2026: de navigatie-iconen wisselen nu bij hover/active tussen twee icoonstaten, zodat de vorm zelf beweegt in plaats van een kleurbadge te krijgen; `Partners` gaat bijvoorbeeld van één profiel naar een groep.
- Verificatie voor deze sidebar-update: `npx eslint src/components/AppSidebar.tsx` is geslaagd en `npm run build` is geslaagd met alleen de bestaande Vite chunk size-waarschuwing.
- Portaal-label 13 maart 2026: browser-tab gebruikt nu `TestAannemer Portaal`, de login-kop gebruikt dezelfde naam en de sidebar-subtitel is aangepast van `Router` naar `Portaal`.
- Verificatie voor deze branding-correctie: `rg -n "TestAannemer Router|>Router<|content=\"TestAannemer\"" src index.html` laat de oude zichtbare labels niet meer zien; alleen niet-zichtbare technische `react-router-dom` imports blijven bestaan.
- Teamleader-opmaak 13 maart 2026: `housing_data` en `tracking_data` worden nu als leesbare regels met bullets naar Teamleader gerenderd in plaats van als ruwe JSON-blokken.
- De standaard `remarks_template` is opgefrist naar secties `Contactgegevens`, `Brongegevens`, `Woninggegevens` en `Tracking`, en legacy standaardtemplates met `Greenflow lead-ID` worden automatisch naar de nieuwe opmaak genormaliseerd.
- Preview in `TeamleaderConfigDialog` toont nu dezelfde nette lijststructuur als de backend-output, zodat de partner vooraf ziet hoe opmerkingen in Teamleader zullen landen.
- Verificatie voor deze Teamleader-opmaak: `npx eslint src/components/partners/TeamleaderConfigDialog.tsx` is geslaagd en `npm run build` is geslaagd.
- Extra noot: `deno` was lokaal niet beschikbaar, dus een aparte `deno check` op `supabase/functions/_shared/teamleader.ts` kon ik in deze workspace niet draaien.
- Aanvullende versimpeling 13 maart 2026: de standaard Teamleader-opmerkingen bevatten nu alleen nog `Contactgegevens` en `Woninggegevens`; brongegevens, lead-ID en tracking worden niet meer standaard meegestuurd en ook de losse `Lead source` prefix is uit contact/deal remarks verwijderd.
- Deploystatus Teamleader-opmaak: op 13 maart 2026 om 12:56:59 UTC zijn `distribute-lead` v6 en `retry-delivery` v4 live gedeployed naar project `lmmzwyiqtsiiqkehbjfw`.
- Zapier-validatiefout 13 maart 2026: `receive-lead` geeft nu de concrete validatiefouten terug in de `error` en `message` responsevelden, in plaats van alleen een generieke melding.
- Deploystatus webhookfix: op 13 maart 2026 om 13:03:52 UTC is `receive-lead` v8 live gedeployed naar project `lmmzwyiqtsiiqkehbjfw`.
- Delivery-loggingfix 13 maart 2026: nieuwe distributies starten nu als `pending` en worden pas `delivered` of `failed` nadat webhook/email/Teamleader echt geprobeerd is; zonder logs toont de UI nu `Nog geen logs` in plaats van `—`.
- Deploystatus delivery-loggingfix: op 13 maart 2026 om 13:23:51 UTC zijn `distribute-lead` v7 en `retry-delivery` v5 live gedeployed naar project `lmmzwyiqtsiiqkehbjfw`.
- Branding-update 13 maart 2026: zichtbare appnaam staat nu op `TestAannemer`, het nieuwe beeldmerk wordt gebruikt in sidebar/login/partnerportaal en `public/favicon.svg` matcht hetzelfde logo.
- Verificatie voor deze branding-update: `npm run build` is geslaagd, `npx eslint src/components/BrandLogo.tsx src/components/AppSidebar.tsx src/pages/Auth.tsx` is geslaagd en `src/pages/PartnerPortal.tsx` lint schoon met de bekende bestaande `no-explicit-any`-regel tijdelijk uitgeschakeld.
- Controle op resterende merknaam: `rg -n --hidden -g '!tasks/todo.md' "GreenPartner" .` gaf geen resultaten; oude naam staat dus alleen nog in historische interne taaknotities.
- Gerichte eslint-check op de gewijzigde partnerbestanden is geslaagd.
- Productiebuild is geslaagd met een bestaande chunk size-waarschuwing van Vite.
- Branding-check: `Lovable App` is uit de appbestanden verwijderd en `GreenPartner` staat opnieuw correct in de app.
- Nieuwe intake-laag: `lead_sources` en `lead_source_forward_logs` toegevoegd, plus extra lead-attributievelden voor `tracking_data`, `source_payload` en `external_lead_id`.
- `receive-lead` ondersteunt nu per-bron webhook URLs met eigen keys, brondefaults, trackingcaptatie en optionele forwarding naar externe endpoints.
- Nieuwe Settings-kaart toont per bron een kopieerbare webhook URL, cURL voorbeeld, key-rotatie en forwardingconfiguratie.
- Verificatie: `npm run build` geslaagd. Gerichte eslint-checks op `LeadSourcesCard.tsx`, `receive-lead/index.ts` en `types.ts` zijn geslaagd.
- `src/pages/SettingsPage.tsx` heeft nog bestaande `no-explicit-any` lintfouten die al aanwezig waren buiten deze feature.
- Volgende stap bij deploy: nieuwe Supabase-migratie uitvoeren zodat `partner_contacts` en `replace_partner_contacts` beschikbaar zijn.
- Partnerproducten gebruiken nu partnercontacten als bron voor mailontvangers; vrije e-mailinput is vervangen door een zoekbare contactpicker met zichtbaar e-mailadres.
- Bestaande opgeslagen delivery e-mails blijven bewaard en zichtbaar, ook als ze nog niet aan een huidige contactpersoon gekoppeld zijn.
- Verificatie voor deze wijziging: `npx eslint src/components/partners/PartnerProducts.tsx src/pages/PartnerDetail.tsx` gaf geen fouten en `npm run build` is geslaagd.
- Webhook-only is nu ook expliciet zichtbaar in de ontvangerpicker via een aparte `Alleen webhook` / `Geen mail` actie naast de contactkeuze.
- Verificatie voor deze aanpassing: `npx eslint src/components/partners/PartnerProducts.tsx` gaf geen fouten en `npm run build` is geslaagd.
- `receive-lead` accepteert nu ook Zapier-achtige bodies met een geneste `data` payload en vangt de veelvoorkomende typo `fistname` op als alias voor `firstname`.
- Verificatie voor deze webhookfix: function gedeployed naar project `lmmzwyiqtsiiqkehbjfw` en een live POST met `data.fistname` kwam door de naamvalidatie heen; de response eindigde pas op duplicate-detectie voor telefoon, wat bevestigt dat de naam nu goed wordt opgebouwd.
- Visuele reviewnota toegevoegd in `output/doc/lead-phone-validation-workflow.md` met flowchart, beslisregels en voorbeeldscenario's voor "nummer niet in gebruik" preventie.
- Partnerproducten ondersteunen nu een extra `teamleader_config` waarmee Teamleader als derde deliverykanaal naast webhook en e-mail geconfigureerd kan worden.
- Nieuwe edge function `teamleader-oauth` handelt OAuth-start, callback, token refresh en het ophalen van Teamleader opties (fases, bronnen, afdelingen, gebruikers) af.
- Delivery via `distribute-lead` en `retry-delivery` kan nu automatisch een Teamleader contact en deal aanmaken; resultaten worden gelogd als `delivery_logs.channel = teamleader`.
- De partnerproducten-tabel toont nu Teamleader-status per sector en opent een aparte configuratiedialog voor credentials, redirect URI, scopes, connectie en dealinstellingen.
- Verificatie voor deze wijziging: `npm run build` is geslaagd en gerichte eslint op de aangepaste frontendbestanden is geslaagd wanneer de reeds bestaande `no-explicit-any`-problemen in `Distributions.tsx` en `LeadDetail.tsx` buiten beschouwing worden gelaten.
- Volgende stap bij deploy: voer de nieuwe migratie uit en deploy de edge function `teamleader-oauth`, samen met de bijgewerkte `distribute-lead` en `retry-delivery` functies.
- Deploystatus: op 13 maart 2026 is `20260313101500_add_teamleader_delivery_to_partner_products.sql` naar project `lmmzwyiqtsiiqkehbjfw` gepusht en zijn `teamleader-oauth`, `distribute-lead` en `retry-delivery` gedeployed.
- Teamleader-config ondersteunt nu naast een echte Teamleader bronselectie ook een vrije `Lead source label` zoals `TestAannemer`; die vrije tekst gaat mee in de summary en kan gebruikt worden als `{{lead_source}}` in de dealtitel-preview/template.
- GDPR-gegevens blijven opgeslagen, maar de expliciete toestemmingsweergave is uit de lead-UI gehaald en handmatige/webhook-intake slaan nu standaard toestemming op.
- Partnerdetail crashte op render omdat `TeamleaderConfigDialog` een `metadataMutation`-referentie gebruikte in een `useEffect` dependency array voordat die `const` in dezelfde render was geïnitialiseerd.
- Verificatie voor deze partnerdetail-fix: `npx eslint src/components/partners/TeamleaderConfigDialog.tsx src/pages/PartnerDetail.tsx src/components/partners/PartnerProducts.tsx` is geslaagd en `npm run build` is geslaagd.
- `receive-lead` bewaart nu naast expliciete `housing_data`/`form_data` ook onbekende vlakke webhookvelden automatisch in `housing_data`, zodat formulierantwoorden uit Zapier in het lead-overzicht en downstream kanalen zichtbaar blijven.
- Teamleader delivery heeft nu een configureerbare `opmerkingen template` per partnerproduct, met preview en placeholders voor contactvelden, lead IDs, `housing_data` en tracking.
- Portaal testmodus 14 maart 2026: de adminlayout toont nu bovenaan een expliciete `Testmodus AAN/UIT` knop en, zodra actief, een opvallende amberkleurige banner die op elke pagina blijft melden dat leads niet naar klanten vertrekken.
- Testmodus wordt centraal bewaard op `credit_settings.test_mode_enabled` met aparte timestamp/user velden via migratie `20260314100500_add_test_mode_to_credit_settings.sql`.
- Backend-afdwinging: `receive-lead` blijft leads opslaan maar slaat in testmodus zowel bron-forwarding als auto-distributie over; `distribute-lead` en `retry-delivery` geven in testmodus een expliciete skip-response terug in plaats van klantkanalen aan te roepen.
- UI-afdwinging: handmatige distributie in [Leads.tsx](/Users/thibo.a3/Red Pepper/Projecten/Greenflow/greenflow-router/src/pages/Leads.tsx) en retry in [Distributions.tsx](/Users/thibo.a3/Red Pepper/Projecten/Greenflow/greenflow-router/src/pages/Distributions.tsx) worden lokaal uitgeschakeld zodra testmodus actief is.
- Verificatie voor deze wijziging: `npm run build` is geslaagd en `npx eslint src/components/AppLayout.tsx src/hooks/usePortalTestMode.tsx src/pages/Leads.tsx src/pages/Distributions.tsx src/integrations/supabase/types.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd.
- Resterende live-stap: de nieuwe migratie uitvoeren en daarna de functies `receive-lead`, `distribute-lead` en `retry-delivery` plus de frontend deployen; dat heb ik bewust nog niet gedaan omdat dit live gedrag voor alle klanten verandert.
- Delivery logs ontbreken 14 maart 2026: live distributies voor Aquavent stonden op `delivered`, maar hadden geen enkele `delivery_logs`-rij omdat de productie-database de kolom `delivery_logs.response_body` niet had terwijl de Teamleader/email logging die wel probeerde te schrijven.
- Root cause bevestigd via live query: `select=response_body` op `delivery_logs` gaf `column delivery_logs.response_body does not exist`, terwijl de drie betrokken distributies al op `delivery_status = delivered` stonden.
- Hotfix: migratie `20260314113000_add_response_body_to_delivery_logs.sql` is gepusht naar project `lmmzwyiqtsiiqkehbjfw` en `distribute-lead` plus `retry-delivery` zijn opnieuw gedeployed met een fallback die logs zonder `response_body` bewaart als die kolom ooit opnieuw ontbreekt.
- Backfill: voor distributies `dd6085fd-3659-4ed3-b0b6-0626c9fbae9d`, `727b8ff3-d5e7-422e-9c93-d9546b50a5d1` en `78860cfe-1bf7-4915-8c90-d83be2a4e648` zijn retroactieve `teamleader/success` logs aangemaakt met notitie dat de originele log door de ontbrekende kolom niet werd opgeslagen.
- Verificatie voor deze hotfix: `npm run build` is geslaagd, gerichte eslint op `supabase/functions/distribute-lead/index.ts` en `supabase/functions/retry-delivery/index.ts` is geslaagd en een live REST-query bevestigt nu voor alle drie distributies bestaande `teamleader` successlogs.
- Verificatie voor deze webhook/Teamleader-aanpassing: `npx eslint src/components/partners/TeamleaderConfigDialog.tsx src/pages/LeadDetail.tsx src/components/leads/AddLeadDialog.tsx` is geslaagd en `npm run build` is geslaagd.
- De edge function `receive-lead` is op 13 maart 2026 opnieuw gedeployed naar project `lmmzwyiqtsiiqkehbjfw`.
- Verificatie voor deze aanpassing: `npx eslint src/components/settings/LeadSourcesCard.tsx` is geslaagd en `npm run build` is geslaagd.
- Partnerdetail toont nu ook een eigen leadhistoriekkaart met totaal doorgestuurde leads, successen/mislukkingen, laatste succesvolle levering en een tabel met de doorgestuurde leads inclusief laatste delivery log en doorklik naar de leaddetail.
- Verificatie voor deze partnerhistoriek: `npx eslint src/pages/PartnerDetail.tsx` is geslaagd en `npm run build` is geslaagd.
- `receive-lead` zoekt nu binnen de bestaande 48-uurs dedup-venster eerst naar een bestaande lead met dezelfde persoon, postcode en hetzelfde product; bij een match wordt die lead bijgewerkt in plaats van afgewezen of gedupliceerd.
- Als zo'n bestaande lead eerder `rejected` of `duplicate` was en nog geen distributies had, wordt hij na de update terug op `new` gezet zodat auto-distributie opnieuw kan lopen.
- Aanvragen voor een ander product blijven gewoon een nieuwe lead opleveren, omdat product deel uitmaakt van de matchcriteria.
- De tijdelijke `allow_duplicates` testschakelaar is weer uit de bron-UI gehaald en de remote `extra_config` van `Meta - Vochtbestrijding` en `Meta - Thuisbatterij` staat opnieuw leeg.
- Verificatie voor deze businessregel-wijziging: `npx eslint src/components/settings/LeadSourcesCard.tsx supabase/functions/receive-lead/index.ts` is geslaagd, `npm run build` is geslaagd en `receive-lead` is opnieuw gedeployed naar project `lmmzwyiqtsiiqkehbjfw`.
- Ik heb ook voor deze stap bewust geen live webhook-POST uitgevoerd, zodat er geen echte partner- of Teamleader-side-effects ontstaan.

## Partner webhook-sectorbatch 14 maart 2026

- [x] Nagaan hoe partnerproducten per sector opgeslagen worden en of batch-toevoegen zonder migratie kan.
- [x] De partnerproduct-tool uitbreiden zodat je meerdere sectoren tegelijk kunt aanduiden met gedeelde webhook- en mailinstellingen.
- [x] Gerichte verificatie draaien op de aangepaste partnerproductencomponent.

## Review

- Partnerproducten 14 maart 2026: het toevoegformulier ondersteunt nu multiselect voor sectoren, zodat een nieuwe partner in één keer meerdere sectoren kan koppelen aan dezelfde webhook en ontvangerconfiguratie.
- De opslag blijft bewust per sector één `partner_products`-rij gebruiken; de UI doet nu gewoon een batch-insert met identieke settings voor alle aangeduide sectoren. Daardoor blijven bestaande mailtemplate- en Teamleader-flows per sector intact.
- Dezelfde batchflow laat nu ook een aparte leadprijs per geselecteerde sector invullen, zodat combinaties zoals `Dakwerken = 60` en `Gevelwerken = 40` in één opslagslag correct als aparte rijen terechtkomen.
- Regio's 14 maart 2026: postcodeprefixen worden nu ook per sector beheerd, opgeslagen en gematcht, zodat `Dakwerken` en `Gevelwerken` voor dezelfde partner elk hun eigen postcodebereik kunnen hebben.
- Verificatie voor deze sector-specifieke partnerconfig: `npx eslint src/components/partners/PartnerRegions.tsx src/integrations/supabase/types.ts` is geslaagd, `npx eslint supabase/functions/distribute-lead/index.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.

## Teamleader partnerniveau + onboardinglink 16 maart 2026

- [x] Teamleader-connectie van `partner_products` loshalen en als gedeelde partnerconnectie modelleren, met fallback voor bestaande productdata.
- [x] Frontend updaten zodat Teamleader nog maar één partnerkoppeling vraagt, sectorspecifieke delivery-instellingen behoudt en de onboardinglink ook vanuit de Teamleader-flow zichtbaar is.
- [x] Edge functions en types aanpassen zodat OAuth, testdelivery, distributie en retry de gedeelde partnerconnectie lezen.
- [x] Gerichte verificatie draaien en de review/resultaten hieronder noteren.

## Review

- Teamleader 16 maart 2026: de gedeelde OAuth-/tokenkoppeling staat nu op partnerniveau via `partners.teamleader_connection_config`, terwijl `partner_products.teamleader_config` alleen nog de sectorspecifieke delivery-instellingen bewaart zoals `enabled`, scopes, templates en vaste Teamleader-keuzes.
- De migratie `20260316123000_move_teamleader_connection_to_partners.sql` voegt die partnerkolom toe, backfillt bestaande Teamleader-credentials vanuit de meest bruikbare productconfig per partner en laat partners hun eigen Teamleader-connectie vanuit het partnerportaal updaten.
- Frontend 16 maart 2026: de Teamleader-dialog toont nu expliciet dat de login gedeeld is voor alle sectoren van de partner, bewaart gedeelde velden op partnerniveau, houdt per sector alleen delivery-instellingen over en bevat nu ook rechtstreeks een onboardinglink-generator zodat die link terug te vinden is in dezelfde Teamleader-flow.
- Partnerportaal 16 maart 2026: bovenaan staat nu een gedeelde Teamleader-statuskaart en de sectorspecifieke knoppen openen enkel nog de sectorinstellingen bovenop die ene gedeelde koppeling.
- Edge functions 16 maart 2026: `teamleader-oauth`, `distribute-lead` en `retry-delivery` lezen nu standaard de partnerbrede connectie met fallback naar legacy productdata, zodat bestaande gekoppelde partners niet meteen stuklopen terwijl de migratie nog niet live staat.
- Verificatie voor deze refactor: `npx eslint src/components/partners/TeamleaderConfigDialog.tsx src/components/partners/PartnerProducts.tsx src/pages/PartnerPortal.tsx src/lib/teamleader-config.ts src/integrations/supabase/types.ts supabase/functions/_shared/teamleader.ts supabase/functions/teamleader-oauth/index.ts supabase/functions/distribute-lead/index.ts supabase/functions/retry-delivery/index.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd en `npm run build` is geslaagd.
- Live deploy 16 maart 2026: de migratie `20260316123000_move_teamleader_connection_to_partners.sql` is live gepusht naar project `lmmzwyiqtsiiqkehbjfw`; `teamleader-oauth` staat nu live op versie `9`, `distribute-lead` op versie `22` en `retry-delivery` op versie `13`. De frontend is live gedeployed op [portaal.testaannemer.be](https://portaal.testaannemer.be) met unieke URL [69b802f04498eda857e869f1--testaannemer-portaal.netlify.app](https://69b802f04498eda857e869f1--testaannemer-portaal.netlify.app).

## Algemene partner-onboarding 16 maart 2026

- [x] De onboardinglink omzetten van e-mailgebonden magic link naar een algemene partner-onboarding URL met een veilig token.
- [x] Een publieke onboardingpagina toevoegen waar de partner zonder voorafgaande app-login op kan landen en direct `Verbinden met Teamleader` kan starten.
- [x] Admin-UI vereenvoudigen naar alleen link genereren/kopieren, zonder e-mailinvoer of mailframing.
- [x] Gerichte verificatie draaien en de review/resultaten hieronder noteren.

## Review

- Algemene onboarding 16 maart 2026: `generate-partner-onboarding-link` maakt nu geen user-specifieke magic link meer, maar een algemene partnerlink met een veilig token in [generate-partner-onboarding-link/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/generate-partner-onboarding-link/index.ts). De admin hoeft dus geen klantmail meer te kiezen om een onboarding te starten.
- De nieuwe tabel/migratie [20260316133000_add_partner_onboarding_links.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260316133000_add_partner_onboarding_links.sql) bewaart die algemene onboardingtokens per partner, met vervaldatum en intrekbaarheid.
- Er is een publieke onboardingroute toegevoegd via [PartnerOnboarding.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerOnboarding.tsx) en [App.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/App.tsx). Daar landt de klant zonder app-login, ziet de partnernaam/sectoren en kan direct op `Verbinden met Teamleader` klikken.
- De publieke edge function [partner-onboarding/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/partner-onboarding/index.ts) valideert het token, toont onboardingdetails en start de gedeelde Teamleader OAuth-flow voor die partner zonder dat vooraf een partnerlogin nodig is.
- Admin-UI 16 maart 2026: [LinkPartnerUser.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/LinkPartnerUser.tsx) en het onboardingblok in [TeamleaderConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/TeamleaderConfigDialog.tsx) zijn vereenvoudigd naar alleen algemene link maken + kopieren. Er wordt nergens nog gevraagd om een e-mailadres voor de onboarding zelf.
- Verificatie voor deze onboardingflow: `npx eslint src/App.tsx src/pages/PartnerDetail.tsx src/components/partners/LinkPartnerUser.tsx src/components/partners/TeamleaderConfigDialog.tsx src/pages/PartnerOnboarding.tsx` is geslaagd en `npm run build` is geslaagd.
- Live deploy 16 maart 2026: de migratie `20260316133000_add_partner_onboarding_links.sql` is live gepusht naar project `lmmzwyiqtsiiqkehbjfw`; `generate-partner-onboarding-link` staat live op versie `1`, `partner-onboarding` op versie `1`, en de frontend is mee live op [portaal.testaannemer.be](https://portaal.testaannemer.be).
- Live verificatie 16 maart 2026: een echte POST naar `generate-partner-onboarding-link` gaf live een onboardinglink terug voor `Tectura`, `partner-onboarding` gaf daarop live partnerdetails terug, en `start_teamleader` gaf live een Teamleader authorize URL terug. Daarmee is de nieuwe algemene onboardingflow end-to-end bevestigd aan backendzijde.

## Partner webhook test per sector 18 maart 2026

- [x] Huidige partner webhook-flow en bestaande preview/sampledata analyseren.
- [x] Een veilige server-side testflow bouwen die per partnersector een webhook ping met voorbeeldpayload verstuurt.
- [x] De partnersector-UI uitbreiden met een individuele testactie en duidelijke feedback over de verstuurde payload.
- [x] Gerichte verificatie draaien en de review/resultaten hieronder noteren.

## Review

- Partnerproducten 18 maart 2026: elke sectorrij heeft nu een eigen testknop, zodat je `Gevelwerken` en `Dakwerken` apart kunt pingen, ook als ze naar dezelfde receiving webhook wijzen.
- Nieuwe edge function `test-partner-webhook` bouwt server-side een echte delivery-body `{ lead: ... }` op, kiest daarvoor eerst de meest recente lead van die sector, valt anders terug op een opgeslagen leadbron-preview en daarna op sectorspecifieke voorbeelddata, en post die payload rechtstreeks naar de ingestelde `webhook_url`.
- De testpayload blijft bewust dezelfde shape gebruiken als een echte webhookdelivery, maar krijgt herkenbare testwaarden zoals `Webhook Test Gevelwerken`, zodat je in de receiving webhook meteen ziet welke sector gepingd werd.
- De UI opent na elke test een resultaatdialoog met de target-URL, HTTP status, eventueel de receiver-response en de exact verstuurde payload, zodat je de aparte mapping per sector kunt nakijken zonder eerst in delivery logs te moeten zoeken.
- Om dubbele payloadlogica te vermijden gebruiken `distribute-lead`, `retry-delivery` en de nieuwe testflow nu samen de helper `delivery-payload.ts` voor dezelfde outbound `lead` structuur.
- Verificatie voor deze wijziging: `npx eslint src/components/partners/PartnerProducts.tsx` is geslaagd, `npx eslint supabase/functions/test-partner-webhook/index.ts supabase/functions/distribute-lead/index.ts supabase/functions/retry-delivery/index.ts supabase/functions/_shared/delivery-payload.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Live deploy 18 maart 2026: `test-partner-webhook` staat live op versie `1`, `distribute-lead` op versie `23` en `retry-delivery` op versie `14` in Supabase-project `lmmzwyiqtsiiqkehbjfw`.
- Frontend deploy 18 maart 2026: Netlify productie staat live op [portaal.testaannemer.be](https://portaal.testaannemer.be) met unieke deploy URL [69bab486effa3e6d116c76b1--testaannemer-portaal.netlify.app](https://69bab486effa3e6d116c76b1--testaannemer-portaal.netlify.app).
- Live sanity-check 18 maart 2026: remote functielijst en productie-frontend zijn bevestigd, maar een echte klik op de nieuwe testknop in productie heb ik vanuit deze terminal niet end-to-end kunnen naspelen omdat daar geen bestaande geauthenticeerde portalsessie beschikbaar is.

## Partner webhook payload filtering 18 maart 2026

- [x] Uitgaande webhookpayload analyseren en bepalen welke velden intern versus klantveilig zijn.
- [x] Sectorspecifieke webhook-config toevoegen zodat je kunt kiezen tussen legacy payload of alleen gekozen velden.
- [x] Backend en testflow aanpassen zodat de gekozen veldset ook echt de uitgaande webhook body bepaalt.
- [x] Gerichte verificatie draaien en de review/resultaten hieronder noteren.

## Review

- Partnerproducten 18 maart 2026: elke sector heeft nu een aparte `Webhook payload` configuratie waarin je kiest tussen `Alle huidige velden (legacy)` en `Alleen gekozen velden`.
- In die gekozen modus kun je per top-level veld expliciet aanvinken wat de klant nog ontvangt. Klantveilige velden zoals `name`, `email`, `phone`, `postcode`, `product`, `housing_data` en `external_lead_id` staan los van interne velden zoals `campaign_source`, `tracking_data`, `source_payload` en `lead_source_id`.
- De nieuwe dialog [WebhookConfigDialog.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/components/partners/WebhookConfigDialog.tsx) toont meteen een JSON-preview van de uiteindelijke `{ lead: ... }` body, zodat je per sector kunt zien wat er nog naar de klant vertrekt.
- Backend 18 maart 2026: [distribute-lead/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/distribute-lead/index.ts), [retry-delivery/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/retry-delivery/index.ts) en [test-partner-webhook/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/test-partner-webhook/index.ts) filteren de uitgaande webhookpayload nu via [webhook-config.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/lib/webhook-config.ts), zodat test en echte levering exact dezelfde veldkeuze gebruiken.
- Datamodel 18 maart 2026: migratie [20260318150000_add_webhook_config_to_partner_products.sql](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/migrations/20260318150000_add_webhook_config_to_partner_products.sql) voegt een `webhook_config` JSONB-kolom toe aan `partner_products`; bestaande records blijven bewust op `legacy` gedrag totdat je per sector een veldset opslaat.
- Verificatie voor deze wijziging: `npx eslint src/components/partners/WebhookConfigDialog.tsx src/components/partners/PartnerProducts.tsx src/lib/webhook-config.ts` is geslaagd, `npx eslint supabase/functions/test-partner-webhook/index.ts supabase/functions/distribute-lead/index.ts supabase/functions/retry-delivery/index.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Live database 18 maart 2026: migratie `20260318150000_add_webhook_config_to_partner_products.sql` is live gepusht naar project `lmmzwyiqtsiiqkehbjfw`; `migration list` toont nu lokaal en remote dezelfde stand.
- Live backend 18 maart 2026: `test-partner-webhook` staat nu live op versie `3`, `distribute-lead` op versie `24` en `retry-delivery` op versie `15`.
- Live frontend 18 maart 2026: Netlify productie staat opnieuw live op [portaal.testaannemer.be](https://portaal.testaannemer.be) met unieke deploy URL [69babcfdc6f94e968d7fad4e--testaannemer-portaal.netlify.app](https://69babcfdc6f94e968d7fad4e--testaannemer-portaal.netlify.app).
- Live sanity-check 18 maart 2026: de nieuwe `test-partner-webhook` route laat nu requests door tot in de functioncode; een handmatige POST met een fake `partner_product_id` eindigde live op `Partnerproduct niet gevonden`, wat bevestigt dat de gateway-auth en functieconfig correct staan.

## Teamleader self-healing 19 maart 2026

- [ ] `retry-delivery` kanaalgericht maken zodat Teamleader los van webhook/mail retried kan worden.
- [ ] Teamleader connectiestatus en refreshfouten opslaan op partnerniveau.
- [ ] Een self-heal edge function toevoegen die partnerkoppelingen ververst en openstaande Teamleader-failures automatisch opnieuw probeert.
- [ ] Gerichte verificatie draaien, Aquavent live herstellen en de review/resultaten hieronder noteren.

## Review

## Partner onboarding self-service 19 maart 2026

- [x] Partner-onboarding backend uitbreiden met Redirect URI, aanbevolen scopes en save-flow voor Teamleader client credentials.
- [x] Publieke onboardingpagina uitbreiden met Teamleader stappen, copybare Redirect URI en self-service client ID/secret formulier.
- [x] Gerichte verificatie draaien en de review/resultaten hieronder noteren.

## Review

- Partner self-service onboarding 19 maart 2026: [partner-onboarding/index.ts](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/supabase/functions/partner-onboarding/index.ts) geeft nu in `details` ook de live OAuth Redirect URI, de aanbevolen scopes en de juiste Teamleader developerlinks terug.
- Diezelfde publieke edge function ondersteunt nu ook `save_teamleader_credentials`, zodat een partner via zijn onboarding-token zelf `Client ID` en `Client Secret` op het gedeelde partnerrecord kan opslaan zonder tussenkomst van TestAannemer.
- [PartnerOnboarding.tsx](/Users/thibo.a3/Red%20Pepper/Projecten/Greenflow/greenflow-router/src/pages/PartnerOnboarding.tsx) toont nu stap-voor-stap uitleg voor `Marketplace > Bouw > Dev Portal > Create integration`, een copybare Redirect URI, uitleg over `Contacts` en `Deals`, en invoervelden om credentials meteen op te slaan.
- De connect-knop op die publieke pagina blijft gewoon dezelfde OAuth-flow starten, maar is nu self-service: partner zet eerst zijn Teamleader private integration klaar, slaat de credentials op en kan daarna direct zelf verbinden.
- Verificatie voor deze wijziging: `npx eslint src/pages/PartnerOnboarding.tsx supabase/functions/partner-onboarding/index.ts --rule '@typescript-eslint/no-explicit-any: off'` is geslaagd en `npm run build` is geslaagd; alleen de bestaande Vite chunk size-waarschuwing blijft staan.
- Live deploy 19 maart 2026: `partner-onboarding` is opnieuw gedeployed naar project `lmmzwyiqtsiiqkehbjfw` en de frontend staat opnieuw live op [portaal.testaannemer.be](https://portaal.testaannemer.be).
- Echte live end-to-end test 19 maart 2026: voor partner `Terraspro` is een verse onboardinglink gegenereerd, de publieke `save_teamleader_credentials` en `start_teamleader` acties werkten live, en een echte Teamleader OAuth-callback kwam terug op `teamleader-oauth?action=callback`.
- Live UI-verificatie 19 maart 2026: de productie-onboardingpagina op die verse link toont daarna effectief de badge `Teamleader verbonden`, met actieve knop `Opnieuw verbinden met Teamleader`, dus de nieuwe self-service onboardingflow is nu live end-to-end bevestigd.
