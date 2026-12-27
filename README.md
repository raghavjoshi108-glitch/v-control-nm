# V-CONTROL (NM)

Standalone, **Tally-Prime-compatible** distribution management Progressive Web App (PWA) for **Nakshatra Marketing**, completely separate from V-CONTROL ELECTRIC.

## Live App (GitHub Pages)
- App URL: `https://raghavjoshi108-glitch.github.io/v-control-nm/`
- Privacy Policy: `https://raghavjoshi108-glitch.github.io/v-control-nm/privacy.html`
- Android TWA Verification: `https://raghavjoshi108-glitch.github.io/v-control-nm/.well-known/assetlinks.json`

## Key Modules
- Executive Dashboard (clickable KPIs, daily triage bar, overdue risk breakdown, 30s sync)
- Tally Prime Exchange Parser v2 (UTF-16LE/BOM, `&#4;` control char cleanup, unescaped `&`, multi-godown `BATCHALLOCATIONS.LIST`, XML/JSON/CSV/Excel `.xls`)
- Dealers & Ledgers, 5-Stage Order Tracking, Out-of-Stock Guards
- Godown Stock & Restock Workflow
- Role-Restricted WhatsApp Business Inbox (Owner & Accounts only)
- Automated Daily Kannada Voice Briefing (08:00 AM – 11:59 PM IST)
- Employees TA / DA / Boarding Allowance & Route Tracking
- Service Tickets, Privacy-Masked Access PINs, Electricians Directory & Planner Calendar

## Backend (Standalone Supabase)
- Project: `v-control-nm` (`ap-south-1` Mumbai)
- Schema: [`supabase/schema.sql`](./supabase/schema.sql) (12 RLS-protected tables)

## Google Play Store Package
- Package ID: `in.vcontrol.nm`
