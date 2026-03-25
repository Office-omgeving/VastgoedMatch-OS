# Lessons

## 2026-03-25

- Als een detailpagina vanuit meerdere contexten geopend kan worden, de herkomst altijd expliciet meegeven via route-state of queryparameters; een harde `Terug` naar de standaardlijst breekt partner- en contextflows.
- Gebruik `FormLabel` alleen binnen een echte `FormField`-context; voor losse dialogvelden of simpele invoerblokken altijd een gewone `Label` gebruiken, anders kan de pagina pas op runtime crashen.
- Als frontend al op nieuwe databasekolommen rekent maar de migratie mogelijk nog niet live staat, niet alleen de write-path afvangen; disable de actie proactief, toon een expliciete migratiemelding en bouw waar nodig read-fallbacks zodat andere schermen niet mee omvallen.

## 2026-03-23

- Als een gebruiker een self-service onboardinglink naar klanten doorstuurt, geef per fase maar één duidelijke hoofdactie en schrijf de checklist letterlijk uit tot en met de bevestigings- en testknop; losse portalacties mogen niet concurreren met de volgende stap.
- Als een stap-voor-stap onboarding expliciet naar velden zoals Redirect URI of Client ID verwijst, toon diezelfde stapnummers ook bij de echte invoersecties zodat de klant direct ziet waar stap 5 of stap 7 uitgevoerd wordt.
- Als accountmanagers onboardinglinks uitsturen, toon intern niet alleen de kopieerlink maar ook een echte opvolgstatus op basis van de laatste link en `connected_at`, zodat de klantopvolging niet van handmatige feedback afhangt.
- Bij CRM-koppelingen niet alleen de verbinding voorzien; maak partner-specifieke veldmappings en een interne payloadpreview vanaf het begin zichtbaar, zodat support exact ziet wat er naar het externe systeem ging zonder in de klantomgeving te moeten inloggen.
- Als een gebruiker expliciet zegt dat een onboardinglink doorgestuurd mag worden en niet mag vervallen, behandel die link dan als blijvende login-URL: hergebruik bestaande tokens in plaats van ze stilletjes te revoken of op `expires_at` af te keuren.

## 2026-03-12

- Wanneer de gebruiker een formulierflow aanscherpt, eerst exact de gewenste veldvolgorde en interactie volgen voordat ik een bredere productaanbeveling geef.
- Wanneer partnercontacten al centraal beheerd worden, in vervolgstappen geen los e-mailveld meer introduceren maar meteen die bestaande contactbron hergebruiken.
- Bij brandingaanpassingen eerst exact bevestigen welke merknaam moet blijven staan; alleen de expliciet ongewenste naam vervangen.
- Als een bestaande optie essentieel is voor de flow, maak die zichtbaar in de hoofd-UI en verstop ze niet alleen in een dropdown of zoeklijst.
- Webhook-ingangen van externe tools moeten tolerant zijn voor veelvoorkomende aliasen en lichte veldnaamfouten, zeker bij Zapier-configuraties.

## 2026-03-13

- Als de gebruiker iets tijdelijk wil testen, maak daar bij voorkeur een expliciete, begrensde schakelaar voor in plaats van productiegedrag globaal losser te maken.
- Als de gebruiker daarna de gewenste businessregel verduidelijkt, vervang tijdelijke testlogica weer door de echte domeinlogica in plaats van beide naast elkaar te laten bestaan.

## 2026-03-14

- Als een gebruiker een detailpagina wil kunnen bewerken, zet de hoofdactie bovenaan in de paginakop en beperk de editmodus niet tot een deel van de getoonde data als hij expliciet zegt dat alles aanpasbaar moet zijn, inclusief blokken zoals `Woninggegevens`.
- Als een gebruiker de gewenste externe validatielaag expliciet kiest, ontwerp de feature dan meteen rond die echte providerflow in plaats van nog alternatieve validaties als primaire route te blijven behandelen.
- Als frontend nieuwe databasekolommen gebruikt die mogelijk nog niet live gemigreerd zijn, bouw een duidelijke legacy fallback of expliciete migratiemelding in plaats van een ruwe PostgREST-fout door te laten lekken.
- Bij een testmodus-vraag altijd zowel de zichtbare UI als alle backend-exits afdekken; een banner zonder server-side blokkering is niet veilig genoeg.
- Als een nieuwe functie extra logvelden gebruikt, controleer expliciet dat de migratie die kolommen ook echt toevoegt; anders kan productie stilletjes logs verliezen terwijl de hoofdactie wel slaagt.
- Bij brandingcorrecties niet alleen de hoofdmerknaam controleren, maar ook productlabels zoals `Router` versus `Portaal` in tabtitels, headers en sidebars consistent nalopen.
- Als de gebruiker expliciet zegt dat een webhook-veld later in de app gefilterd wordt, maak die intakevalidatie dan niet blockend maar laat de lead wel binnenkomen.
- Bij motion-feedback op UI-iconen niet automatisch naar kleuraccenten grijpen; eerst checken of de gebruiker een echte vorm- of icoontransitie bedoelt.
- Wanneer de gebruiker om een "toggle" in een instellingenlijst vraagt, eerst verifiëren of hij een aan/uit-switch of een inklapbare detailkaart bedoelt; compacte overzichtskaarten niet automatisch als status-switch interpreteren.
- Bij branding-opruiming niet alleen de hoofdapp controleren, maar ook server-side fallbacks zoals `404.html`, `_redirects` en favicon-gedrag op onbekende routes expliciet nalopen.
- Bij webhook-intake voor Zaps veelvoorkomende veldaliasen zoals `adres`, `address`, `street_address`, `stad` en `gemeente` al aan de ingang normaliseren, zodat mail, webhook en Teamleader downstream hetzelfde gestandaardiseerde adres zien.
- Als partners templates per kanaal willen personaliseren, volstaat een generiek blok zoals `{{housing_data}}` niet; bied ook klikbare, concrete placeholders aan voor individuele velden uit `housing_data`, `tracking_data` en indien nodig `source_payload`.
- Als mappings per partner verschillen, scheid die niet alleen per product maar ook per inkomende leadbron; een sector zoals `Gevelwerken` kan meerdere webhooks hebben met totaal andere velden en previewcontext.
- Als een preview afhankelijk is van een gekozen inkomende leadbron, moet niet alleen de template wisselen maar ook alle fallback- en sampledata; laat oude voorbeeldleads van een vorige bron of sector nooit nog even doorlekken in picker of mailpreview.
- Als een externe CRM-testknop bedoeld is als connectiviteitscheck, moet de dummydata neutraal blijven en niet onnodig productspecifiek ogen; de test moet vooral bewijzen dat de gekozen scopes correct een contact en eventueel een deal aanmaken.
- Bij een app met meerdere edge functions en externe leverkanalen volstaan `console.error` en toasts niet; zorg vroeg voor centrale error-alerting met gesaniteerde context, opslag en mailmelding naar een vaste eigenaar.
- Als een gebruiker een tabelrij inline wil bewerken in een drukke beheerkaart, test eerst of die edit-state de volledige kaartbreedte behoudt; verplaats zware edit-controls liever naar een aparte bewerkkaart dan de tabel zelf breder te maken.
- Bij automatische e-mails altijd expliciet vermelden of antwoorden wel of niet opgevolgd worden wanneer de afzender als no-reply bedoeld is.
- Bij mailtemplates de expliciet gevraagde veldvolgorde en benamingen letterlijk volgen; geen extra secties zoals `Woninggegevens` laten staan als de gebruiker die net wil verwijderen.
- Interne marketing- en attributievelden horen nooit in klantgerichte mails; filter ze expliciet uit de mailbuilder, ook als ze wel in `housing_data` aanwezig zijn.
- Als een gebruiker meerdere sectoren in één batch wil toevoegen, laat sectorspecifieke waarden zoals leadprijs niet als één gedeeld veld staan maar geef per geselecteerde sector aparte inputs.
- Als een partner meerdere sectoren heeft, mogen regiofilters niet partnerbreed blijven; postcodeprefixen moeten in UI, opslag en distributielogica aan de juiste sector hangen.
- Bij telefoonvalidatie voor Belgische/Nederlandse leads altijd zowel lokale schrijfwijzen zoals `04...` en `06...` als internationale `+32...` en `+31...` meenemen; niet impliciet alleen van E.164-invoer uitgaan.
- Als een nieuwe frontend-actie afhankelijk is van een gewijzigde Supabase Edge Function, niet alleen lokaal testen of de deploy-opdracht uitvoeren: altijd expliciet controleren dat de remote functieversie/timestamp echt gewijzigd is en minstens één live request op die route reproduceren voordat ik meld dat het werkt.
- Als een edge-function previewroute publiek hoort te zijn, controleer niet alleen de functioncode maar ook `supabase/config.toml`; zonder juiste `verify_jwt = false` kan de Supabase-gateway de request al blokkeren voordat onze eigen code bereikt wordt.
- Bij elke nieuw toegevoegde edge function die vanuit de frontend via `supabase.functions.invoke` bereikbaar moet zijn, expliciet nalopen of de live `verify_jwt`-instelling klopt; een vergeten configregel geeft in productie snel een misleidende 401 nog voor onze eigen autorisatielogica loopt.
- Als een gebruiker live gedrag meldt dat botst met een lokale fix, controleer meteen de live functionversie/timestamp en ga er niet van uit dat een eerdere fix al gedeployed is.
- Als een gebruiker midden in een lopende flow een nieuw concreet probleem meldt, antwoord dan eerst op dat nieuwe probleem en niet op de vorige openstaande featurevraag.
- Als een externe OAuth-koppeling fout naar een andere klantomgeving wijst, bouw eerst een server-side veiligheidsblok tegen verdere foutieve leveringen; UI-uitleg alleen is dan niet genoeg.
- Als de gebruiker zegt dat een screening voorlopig alleen via OpenAI mag lopen, Twilio dan niet half laten doorsijpelen in summaries, labels of foutmeldingen; de hele flow moet consequent OpenAI-first worden tot de providerwissel expliciet terug verandert.
- Bij `supabase-js` query builders altijd eerst `select()/insert()/update()` aanroepen en pas daarna filters zoals `eq()` en `order()` chainen; `from(...).eq(...)` lijkt logisch maar breekt runtime op precies die fetch.
- Bij grote datasets in Supabase/PostgREST nooit aannemen dat een `select()` zonder expliciete paginering alle rijen terugstuurt; op routerkritische tabellen zoals `partner_regions` moet ik productfiltering en paginering meteen inbouwen, anders kan de standaard 1000-rijenlimiet geldige matches stilletjes laten verdwijnen.
- Als de gebruiker een onboardinglink wil doorsturen, framen als kopieerbare loginlink en niet als mailflow; een e-mailadres mag nodig zijn voor de auth-link, maar de UI moet duidelijk maken dat wij niets automatisch mailen.
- Als de gebruiker expliciet een algemene onboarding wil, geen vooraf gekoppelde login-identiteit of e-mailadres blijven eisen; dan moet ik de flow echt ombouwen naar een partnerbrede, publieke onboardingroute in plaats van alleen de tekst rond een magic-link te herschrijven.
- Bij onboardingcopy voor externe developer portals niet alleen OAuth-velden beschrijven; ook verplichte marketplacevelden zoals `Short description` en `Long description` expliciet nalopen zodat de partner de flow in één keer kan afronden.
- Als een gebruiker een dekkingsdashboard wil, niet automatisch op postcodeprefixniveau blijven hangen; eerst checken welk aggregatieniveau hij wil zien in het hoofd-overzicht, zoals provincie per sector.
- Als de gebruiker partneraantallen in een dekkingsoverzicht ziet en vraagt om op zo'n badge te kunnen klikken, maak die badges interactief en toon direct welke partners erachter zitten.
- Als een gebruiker expliciet zegt dat klantwebhooks geen interne marketingvelden mogen krijgen, behandel uitgaande webhookpayload dan niet als een vaste dump van alle leadvelden; maak een sectorspecifieke veldkeuze of veilige default zodat `campaign_source`, `tracking_data` en ruwe bronpayload niet automatisch mee naar klanten lekken.
- Bij partnerbrede OAuth-koppelingen volstaat een delivery-time conflictguard niet; blokkeer een verkeerde externe account al in de OAuth callback en bewaar een expliciete conflictstatus zodat foutieve reconnects geen geldige bestaande koppeling overschrijven.
