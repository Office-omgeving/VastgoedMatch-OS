

# GreenPartner Router — Implementation Plan

## Overview
Een SaaS-platform dat leads automatisch, eerlijk en winstgevend verdeelt naar aangesloten verduurzamingspartners. Gebouwd met Lovable Cloud (Supabase) en Stripe billing.

---

## Fase 1: Foundation & Database
- **Database schema** opzetten met alle kerntabellen: `leads`, `partners`, `partner_regions`, `partner_products`, `distributions`, `invoices`, `routing_rules`, `contracts`
- **Authenticatie** met rol-gebaseerde toegang (Super Admin, Account Manager, Finance, Support) via aparte `user_roles` tabel
- **Basis UI-layout**: sidebar navigatie, clean SaaS design met donker/licht thema

## Fase 2: Partner Management
- CRUD voor partners met alle instellingen:
  - Actieve regio's (4-cijferige postcodes)
  - Producttypes (zonnepanelen, warmtepomp, etc.)
  - Leadprijs per partner
  - Exclusief / gedeeld instelling
  - Max leads per dag/maand (capaciteit caps)
  - Prioriteitsscore
  - Actief / gepauzeerd status
- Partner overzichtspagina met filters en zoekfunctie

## Fase 3: Lead Intake
- **Handmatige invoer** via formulier met alle leadvelden (naam, telefoon, email, postcode, producttype, woningdata, campagnebron)
- **CSV import** voor bulk leads
- **Webhook endpoint** (edge function) voor externe lead intake via API
- Duplicate/fraud detectie op basis van email + telefoon + postcode

## Fase 4: Distributie Engine
- **Routing logica** als edge function:
  - Postcode-matching tegen partner regio's
  - Producttype matching
  - Capaciteitscheck (dag/maand limieten)
  - Exclusieve lead flow (1 partner, round-robin of weighted)
  - Semi-exclusieve flow (max X partners, gesorteerd op prioriteit + beschikbaarheid)
- **Cooldown** tussen partners
- **Blacklist** per regio
- Logging van elke distributie met tijdstip en verkoopwaarde

## Fase 5: Lead Delivery aan Partners
- **Email notificatie** bij nieuwe lead (via edge function)
- **Webhook delivery** naar partner-systemen/CRM's
- Delivery status tracking (verstuurd, ontvangen, gefaald)

## Fase 6: Revenue & Facturatie Dashboard
- **Revenue tracking** per partner, per product, per periode
- Automatische berekening factuurwaarde per partner
- Periode-overzichten (dag/week/maand)
- CSV export van facturatie-overzichten
- Facturatie dashboard met totalen en breakdowns

## Fase 7: Hoofddashboard (Lead Broker View)
- KPI widgets: leads vandaag, omzet vandaag, fill rate, gemiddelde verkoopprijs
- Omzet per partner (grafiek)
- Omzet per product (grafiek)
- Verdeling exclusief vs gedeeld
- Partner performance tabel: ontvangen leads, acceptatiepercentage, revenue
- Afgekeurde leads overzicht

## Fase 8: Instellingen & Beheer
- Max doorverkopen per lead instelling
- Cooldown configuratie
- Partner blokkeren bij wanbetaling
- Routing rules beheer
- Contract management per partner

## Fase 9: Stripe Billing
- Stripe integratie voor SaaS abonnementen
- Plannen: Starter (€299/mnd, 2.000 leads), Professional (€599/mnd, 10.000 leads), Enterprise (custom)
- Subscription management pagina

---

## Technische Aanpak
- **Frontend**: React + Tailwind + shadcn/ui (clean SaaS design)
- **Backend**: Lovable Cloud (Supabase) — database, auth, edge functions, RLS
- **Betalingen**: Stripe voor SaaS billing
- **Lead delivery**: Edge functions voor webhooks en email

