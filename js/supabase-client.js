/**
 * V-CONTROL (NM) — Standalone Supabase Client Adapter
 * Dedicated project: v-control-nm (ref: lmbptgiikdczggyayuzg, region: ap-south-1 Mumbai)
 * Completely separate from V-CONTROL ELECTRIC.
 */
window.VCONTROL_SUPABASE = {
  url: 'https://lmbptgiikdczggyayuzg.supabase.co',
  publishableKey: 'sb_publishable_GW3a_mRqYqQxfTmDIssbsw_Ozw4wUiQ',
  syncIntervalMs: 30000,
  tables: {
    staffProfiles: 'staff_profiles',
    dealers: 'dealers',
    stockItems: 'stock_items',
    vouchers: 'tally_vouchers',
    imports: 'tally_imports',
    orders: 'orders',
    whatsappMessages: 'whatsapp_messages',
    employeeVisits: 'employee_visits',
    serviceTickets: 'service_tickets',
    electricians: 'electricians',
    plannerEvents: 'planner_events',
    dailyBriefings: 'daily_briefings'
  },
  isConfigured() {
    return Boolean(this.url && this.publishableKey);
  }
};
