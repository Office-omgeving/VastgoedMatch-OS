
# Alles Toevoegen - Volledig Verbeterplan

Dit plan voegt alle ontbrekende features toe om het platform compleet te maken.

---

## 1. Server-side Paginatie op alle tabellen

Alle tabellen (Leads, Distributies, Partners) laden nu max 1000 rijen zonder paginatie.

**Aanpak:**
- Reusable `usePaginatedQuery` hook maken met `page`, `pageSize`, en Supabase `.range()` queries
- Leads-pagina: paginatie-knoppen onderaan tabel, `.range(from, to)` met count
- Distributies-pagina: zelfde patroon
- Partners-pagina: zelfde patroon (minder urgent maar consistent)

**Bestanden:**
- Nieuw: `src/hooks/usePaginatedQuery.ts`
- Wijzig: `src/pages/Leads.tsx`, `src/pages/Distributions.tsx`, `src/pages/Partners.tsx`

---

## 2. CSV Export op Leads & Distributies

Facturatie heeft al CSV export, maar Leads en Distributies nog niet.

**Aanpak:**
- Export-knop toevoegen aan Leads-pagina (exporteert gefilterde data)
- Export-knop toevoegen aan Distributies-pagina
- Herbruikbare `downloadCSV` utility functie in `src/lib/utils.ts`

**Bestanden:**
- Wijzig: `src/pages/Leads.tsx`, `src/pages/Distributions.tsx`, `src/lib/utils.ts`

---

## 3. Retry-mechanisme voor mislukte deliveries

Wanneer een webhook of email delivery faalt, is er nu geen manier om opnieuw te proberen.

**Aanpak:**
- "Retry" knop toevoegen per distributie met `delivery_status = 'failed'`
- Nieuwe edge function `retry-delivery` die de bestaande delivery-logica opnieuw uitvoert
- Knop in de Distributies-tabel naast mislukte deliveries

**Bestanden:**
- Nieuw: `supabase/functions/retry-delivery/index.ts`
- Wijzig: `src/pages/Distributions.tsx`, `supabase/config.toml`

---

## 4. Lead Detail Pagina

Er is geen manier om een individuele lead te bekijken met alle bijbehorende distributies en delivery logs.

**Aanpak:**
- Nieuwe route `/leads/:id` met lead-info, distributies, delivery logs, en credit requests
- Klikbare rijen in de Leads-tabel navigeren naar detail
- Toon: contactgegevens, housing_data, alle distributies met status, delivery logs

**Bestanden:**
- Nieuw: `src/pages/LeadDetail.tsx`
- Wijzig: `src/App.tsx` (route toevoegen), `src/pages/Leads.tsx` (rijen klikbaar maken)

---

## 5. Dashboard Datumrange Selector

Het dashboard toont nu altijd "vandaag" en "deze maand" zonder mogelijkheid om andere periodes te bekijken.

**Aanpak:**
- Datumrange selector (week/maand/kwartaal/jaar) bovenaan het dashboard
- Alle KPI-queries en grafieken reageren op de geselecteerde periode
- Vergelijking met vorige periode (bijv. "+12% t.o.v. vorige maand")

**Bestanden:**
- Wijzig: `src/pages/Dashboard.tsx`

---

## 6. Activiteitenlog (Audit Trail)

Geen zicht op wie wat wanneer deed in het systeem.

**Aanpak:**
- Nieuwe `activity_logs` tabel met: `user_id`, `action`, `entity_type`, `entity_id`, `details`, `created_at`
- Database trigger op kritieke tabellen (leads, distributions, credit_requests, partners) die automatisch logs schrijft bij INSERT/UPDATE/DELETE
- Nieuwe pagina `/activiteit` met zoekbare, filterbare logweergave
- RLS: alleen admins

**Bestanden:**
- Database migratie: `activity_logs` tabel + triggers
- Nieuw: `src/pages/ActivityLog.tsx`
- Wijzig: `src/App.tsx`, `src/components/AppSidebar.tsx`

---

## 7. Verbeterde Duplicaat-detectie bij Intake

De `receive-lead` edge function controleert alleen exact email+postcode+product of phone+postcode+product binnen 24u. De AddLeadDialog controleert alleen email/phone+postcode.

**Aanpak:**
- Fuzzy matching op telefoonnummers (strip +31, 0, spaties, streepjes)
- Uitbreiden naar combinatie email OF phone (niet alleen OF)
- Window vergroten naar 48u of configureerbaar maken
- Visuele waarschuwing in AddLeadDialog als potentiele duplicaat gevonden

**Bestanden:**
- Wijzig: `supabase/functions/receive-lead/index.ts`, `src/components/leads/AddLeadDialog.tsx`

---

## 8. Dark Mode

De app gebruikt `next-themes` als dependency maar dark mode is niet geimplementeerd.

**Aanpak:**
- ThemeProvider toevoegen in `App.tsx`
- Dark/Light toggle knop in sidebar footer
- Tailwind `dark:` classes werken al via de bestaande setup

**Bestanden:**
- Wijzig: `src/App.tsx`, `src/components/AppSidebar.tsx`, `index.html` (class toevoegen)

---

## Technisch Overzicht

| Feature | Nieuwe bestanden | Gewijzigde bestanden | DB migratie |
|---|---|---|---|
| Paginatie | 1 hook | 3 pagina's | Nee |
| CSV Export | 0 | 3 bestanden | Nee |
| Retry delivery | 1 edge function | 2 bestanden | Nee |
| Lead detail | 1 pagina | 2 bestanden | Nee |
| Dashboard datumrange | 0 | 1 pagina | Nee |
| Activiteitenlog | 1 pagina | 2 bestanden | Ja |
| Duplicaat-detectie | 0 | 2 bestanden | Nee |
| Dark mode | 0 | 3 bestanden | Nee |

**Totaal: ~3 nieuwe bestanden, ~12 gewijzigde bestanden, 1 database migratie**

### Volgorde van implementatie:
1. Paginatie (fundament voor performance)
2. CSV Export (snel toe te voegen)
3. Lead Detail pagina (navigatie verbetering)
4. Retry mechanisme (operationeel belangrijk)
5. Dashboard datumrange (betere inzichten)
6. Activiteitenlog (audit/compliance)
7. Duplicaat-detectie verbetering (data kwaliteit)
8. Dark mode (UX polish)
