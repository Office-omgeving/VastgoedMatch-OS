# Lead Screening: Nummervalidatie en Doorstuurregels

## Doel

Dit document helpt bepalen of de gewenste werking streng genoeg is om leads met foutieve of niet-gebruikte telefoonnummers tegen te houden voordat ze naar partners worden doorgestuurd.

De kernvraag:

`Kunnen we vermijden dat een partner belt en "nummer niet in gebruik" krijgt?`

Antwoord:

`Ja, grotendeels wel`, als we verder gaan dan alleen formaatcontrole en ook een telecom lookup gebruiken.

## Samenvatting

Een nummer dat er "goed uitziet" is niet automatisch een bruikbaar nummer.

Daarom stellen we 3 controles voor:

1. `Formaatcontrole`
2. `Verdacht-patrooncontrole`
3. `Telecom lookup`

Pas als een nummer door die 3 lagen komt, sturen we de lead automatisch door.

Voor jullie huidige doel is vooral dit belangrijk:

`We willen weten of een nummer actief is, niet of het zeker van de juiste persoon is.`

## Voorgestelde Werking

```mermaid
flowchart TD
    A["Nieuwe lead komt binnen"] --> B["1. Formaatcontrole<br/>BE/NL nummer geldig?"]
    B -->|Nee| R1["Reject<br/>Niet doorsturen"]
    B -->|Ja| C["2. Verdacht patroon?<br/>0000000000, 1111111111,<br/>onnatuurlijke reeks, rare prefix"]
    C -->|Ja| Q1["Review queue<br/>Handmatig nakijken"]
    C -->|Nee| D["3. Telecom lookup<br/>Line type + line status"]
    D -->|Inactive| R2["Reject<br/>Niet in gebruik of ongeldig"]
    D -->|Unknown / Unreachable| Q2["Review queue<br/>Niet blind doorsturen"]
    D -->|Active / Reachable| E["4. Inhoudelijke lead check"]
    E -->|Sterk genoeg| S1["Auto doorsturen"]
    E -->|Twijfelachtig| Q3["Review queue"]
```

## Betekenis van elke stap

### 1. Formaatcontrole

Wat we hier controleren:

- begint het nummer correct voor BE/NL
- klopt de lengte
- bevat het alleen geldige tekens

Voorbeeld:

- `0479123456` -> geldig
- `+32479123456` -> geldig na normalisatie
- `479123456` -> ongeldig
- `12345` -> ongeldig

Doel:

Foute invoer onmiddellijk blokkeren.

### 2. Verdachte patronen herkennen

Wat we hier controleren:

- veel herhaalde cijfers
- oplopende of dalende reeksen
- placeholders zoals `0000000000`
- duidelijke testnummers of artificiele nummers

Voorbeeld:

- `0499000000` -> verdacht
- `0478123456` -> waarschijnlijk normaal
- `1111111111` -> verdacht

Doel:

Nummers die technisch nog op een telefoonnummer lijken, maar in de praktijk vaak fake zijn, eruit halen.

### 3. Telecom lookup

Wat we hier controleren:

- `line status`: active, reachable, unreachable, inactive, unknown

Belangrijk:

- `inactive` is het sterkste signaal om een lead niet door te sturen
- `unknown` is niet goed genoeg voor automatische verdeling
- `unreachable` is niet automatisch fout, maar wel twijfelachtig

Doel:

Specifiek vermijden dat een partner belt naar een nummer dat niet meer in gebruik is.

Belangrijke beperking:

- deze check zegt niet of het nummer echt van de lead zelf is
- deze check zegt alleen of het nummer technisch actief lijkt te zijn

### 4. Inhoudelijke lead check

Zelfs een actief nummer kan nog een zwakke lead zijn.

Daarom is een extra inhoudelijke check nuttig:

- bevat de lead genoeg projectinformatie
- is postcode ingevuld
- geen duplicaat
- contactgegevens ogen consistent

Doel:

Niet alleen foute nummers stoppen, maar ook slechte leads beperken.

## Beslisregels

| Resultaat | Betekenis | Actie |
| --- | --- | --- |
| `Format invalid` | Nummer klopt syntactisch niet | `Reject` |
| `Pattern suspicious` | Nummer lijkt fake of testdata | `Review` |
| `Line status = inactive` | Nummer is niet toegewezen of niet in gebruik | `Reject` |
| `Line status = unknown` | Geen betrouwbare netwerkbevestiging | `Review` |
| `Line status = unreachable` | Mogelijk toestel uit of buiten bereik | `Review` |
| `Line status = active/reachable` | Nummer lijkt in gebruik | Ga naar inhoudelijke lead check |
| `Active/reachable + goede lead` | Nummer en lead lijken sterk | `Auto doorsturen` |

## Wat deze check wel en niet garandeert

### Wat we wel weten

- het nummer lijkt technisch actief of niet actief
- we kunnen veel nummers die "niet in gebruik" zijn tegenhouden
- we verkleinen de kans dat partners naar dode nummers bellen

### Wat we niet weten

- of het nummer echt van de lead zelf is
- of iemand per ongeluk het nummer van iemand anders heeft ingevuld
- of iemand bewust een ander actief nummer heeft opgegeven

Conclusie:

`Active` betekent niet `juiste eigenaar`, alleen `nummer lijkt in gebruik`.

## Praktische beleidskeuze

Als het doel is:

`zo weinig mogelijk foutieve telefoonnummers naar partners sturen`

Dan is dit de veiligste regel:

### Alleen automatisch doorsturen als

- formaat geldig is
- nummer niet verdacht is
- telecom lookup geen negatief signaal geeft
- lead inhoudelijk voldoende kwaliteit heeft

### Altijd tegenhouden als

- nummer ongeldig is
- lookup `inactive` teruggeeft

### Altijd manueel nakijken als

- lookup `unknown` of `unreachable` teruggeeft
- nummer verdacht oogt
- rest van de lead zwak of onvolledig is

## Kost van Twilio lookup

Indicatieve Twilio-prijzen, nagekeken op `13 maart 2026`:

- `Formatting + validation`: gratis
- `Line Status`: `$0.007` per nummer voor de eerste `0-100.000` lookups

Belangrijk:

- `Line Status` is de relevante check voor "nummer niet in gebruik"
- prijzen kunnen later wijzigen, dus dit is een momentopname

### Eenvoudige budgetinschatting

| Volume | Alleen line status |
| --- | --- |
| `500` nummers | `$3.50` |
| `1.000` nummers | `$7.00` |
| `2.000` nummers | `$14.00` |
| `10.000` nummers | `$70.00` |

### Aanbevolen kostenstrategie

Om kosten te beperken:

- doe gratis formaatvalidatie op alle leads
- gebruik `Line Status` alleen voor leads die bijna doorgestuurd worden

Dan betaal je alleen voor de nummers waar de check ook echt waarde heeft.

## Voorbeeldscenario's

### Scenario A: goed nummer

- Lead note: duidelijke projectomschrijving
- Nummer: `0479123456`
- Lookup: `mobile + active`

Resultaat:

`Auto doorsturen`

### Scenario B: nummer bestaat waarschijnlijk niet meer

- Lead note: korte tekst
- Nummer: `0488123456`
- Lookup: `inactive`

Resultaat:

`Niet doorsturen`

Reden:

Dit is exact het type fout dat we willen vermijden.

### Scenario C: nummer ziet er goed uit, maar netwerk weet het niet zeker

- Nummer: `0497123456`
- Lookup: `unknown`

Resultaat:

`Review queue`

Reden:

Niet negatief genoeg om hard te blokkeren, maar niet sterk genoeg om blind door te sturen.

### Scenario D: technisch geldig, maar duidelijk fake patroon

- Nummer: `0477000000`
- Lookup: geen harde fout

Resultaat:

`Review queue` of `reject`, afhankelijk van strengheid

## Aanbevolen MVP-beslissing

Voor een eerste versie zou ik dit beleid nemen:

```text
IF format invalid => reject
IF suspicious pattern => review
IF telecom status inactive => reject
IF telecom status unknown/unreachable => review
IF telecom status active/reachable AND lead content good => auto forward
ELSE => review
```

## Open vragen voor evaluatie

Deze vragen helpen bepalen of deze werking bij jullie business past:

1. Willen jullie `unknown` nummers volledig blokkeren, of enkel manueel laten nakijken?
2. Willen jullie `VoIP` nummers toelaten of standaard wantrouwen?
3. Mag een nummer met goede telecomstatus toch tegengehouden worden als de leadinhoud zwak is?
4. Willen jullie liever `maximale kwaliteit` of `maximale snelheid`?

## Conclusie

Alleen controleren of een nummer er goed uitziet is niet genoeg.

Als jullie echt willen vermijden dat partners bellen naar nummers die niet in gebruik zijn, dan is de beste werking:

- formaatcheck
- patrooncheck
- telecom lookup
- pas daarna automatische distributie

Dit is niet 100 procent waterdicht, maar het is wel de meest praktische niet-invasieve aanpak zonder eerst een sms te sturen.

## Bronnen

- [Twilio Lookup pricing](https://www.twilio.com/en-us/user-authentication-identity/pricing/lookup)
- [Twilio Formatting & Validation](https://www.twilio.com/docs/lookup/v2-api/formatting-validation)
- [Twilio Line Status](https://www.twilio.com/docs/lookup/v2-api/line-status)
