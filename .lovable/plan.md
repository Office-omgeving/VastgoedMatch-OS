

# Lead Bron ROI-Analyse toevoegen aan Dashboard

## Wat wordt gebouwd

Een nieuwe sectie op het Dashboard die per `campaign_source` toont:
- Aantal leads per bron
- Conversie-ratio (verdeeld/totaal)
- Bruto omzet, crediteringen, netto omzet
- Gemiddelde opbrengst per lead
- Staafgrafiek met netto omzet per bron

## Aanpak

**Bestand:** `src/pages/Dashboard.tsx`

1. **Nieuwe query** `sourceStats` die:
   - Leads ophaalt met `campaign_source` binnen de geselecteerde datumrange
   - Distributies joined via `lead_id` om verkopen en omzet per bron te berekenen
   - Credit requests meeneemt voor netto berekening
   - Groepeert per `campaign_source` (null -> "Onbekend")

2. **Nieuwe tabel-sectie** "Lead Bron ROI" met kolommen: Bron, Leads, Verdeeld, Conversie %, Bruto, Credits, Netto, Gem./lead

3. **Staafgrafiek** naast of onder de tabel met netto omzet per bron (top 8)

4. Plaatsing: tussen de bestaande charts en de "Niet-verkochte Leads" sectie

## Technisch

- Geen database migratie nodig -- `campaign_source` bestaat al op `leads`
- Hergebruikt bestaande query-patronen uit `productStats`
- Voegt `Target` icoon toe uit lucide-react

