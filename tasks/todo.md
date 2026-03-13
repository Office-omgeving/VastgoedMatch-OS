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

## Review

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
