/**
 * V-CONTROL (NM) — Standalone Supabase Auth & Real-Time Cloud Sync Client
 * Dedicated project: v-control-nm (ref: lmbptgiikdczggyayuzg, region: ap-south-1 Mumbai)
 * Completely separate from V-CONTROL ELECTRIC.
 * Uses only the public publishable key — all data access is enforced by Postgres RLS.
 */
window.VCONTROL_SUPABASE = (function () {
  'use strict';

  const URL_BASE = 'https://lmbptgiikdczggyayuzg.supabase.co';
  const PUBLISHABLE_KEY = 'sb_publishable_GW3a_mRqYqQxfTmDIssbsw_Ozw4wUiQ';
  const SESSION_KEY = 'v_control_nm_supabase_session';

  const TABLES = {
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
  };

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.access_token ? s : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(session) {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  function headers(extra = {}) {
    const s = getSession();
    return {
      'Content-Type': 'application/json',
      'apikey': PUBLISHABLE_KEY,
      ...(s ? { 'Authorization': `Bearer ${s.access_token}` } : { 'Authorization': `Bearer ${PUBLISHABLE_KEY}` }),
      ...extra
    };
  }

  async function signIn(email, password) {
    const res = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': PUBLISHABLE_KEY },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error_description || data?.msg || 'Sign in failed');
    saveSession(data);
    return data;
  }

  async function signOut() {
    const s = getSession();
    if (s) {
      await fetch(`${URL_BASE}/auth/v1/logout`, {
        method: 'POST',
        headers: headers()
      }).catch(() => {});
    }
    saveSession(null);
  }

  async function restSelect(table, query = 'select=*&limit=200') {
    const s = getSession();
    if (!s) return null;
    const res = await fetch(`${URL_BASE}/rest/v1/${table}?${query}`, { headers: headers() });
    if (!res.ok) return null;
    return res.json();
  }

  async function restInsert(table, payload, prefer = 'return=representation') {
    const s = getSession();
    if (!s) return null;
    const res = await fetch(`${URL_BASE}/rest/v1/${table}`, {
      method: 'POST',
      headers: headers({ 'Prefer': prefer }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json().catch(() => null);
  }

  async function restUpsert(table, payload, onConflict) {
    const s = getSession();
    if (!s) return null;
    const q = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
    const res = await fetch(`${URL_BASE}/rest/v1/${table}${q}`, {
      method: 'POST',
      headers: headers({ 'Prefer': 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(await res.text());
    return true;
  }

  /**
   * Pull all authorized tables from Supabase (RLS automatically scopes rows by JWT role!)
   */
  async function syncPull() {
    if (!getSession()) return null;
    const [dealers, stockItems, orders, electricians, tickets, planner] = await Promise.all([
      restSelect(TABLES.dealers),
      restSelect(TABLES.stockItems),
      restSelect(TABLES.orders, 'select=*&order=created_at.desc&limit=100'),
      restSelect(TABLES.electricians),
      restSelect(TABLES.serviceTickets),
      restSelect(TABLES.plannerEvents)
    ]);
    return { dealers, stockItems, orders, electricians, tickets, planner };
  }

  /**
   * Push parsed Tally Prime import batch to Supabase (Owner & Accounts only per RLS)
   */
  async function pushTallyImport(parsed, fileName) {
    if (!getSession() || !parsed) return false;
    if (parsed.ledgers?.length) {
      await restUpsert(TABLES.dealers, parsed.ledgers.map((l) => ({
        tally_ledger_name: l.name,
        parent_group: l.parent || 'Sundry Debtors',
        city: l.city || 'Karnataka',
        phone: l.phone || null,
        gstin: l.gstin || null,
        closing_balance: l.closingBalance || -l.due,
        due_amount: l.due,
        credit_days: l.creditDays || 30,
        risk_tier: l.due > 250000 ? 'Critical' : l.due > 100000 ? 'High' : 'Healthy'
      })), 'tally_ledger_name');
    }
    if (parsed.stockItems?.length) {
      await restUpsert(TABLES.stockItems, parsed.stockItems.map((it) => ({
        tally_stock_name: it.name,
        category: it.category || 'Electrical Goods',
        hsn: it.hsn || '8536',
        base_unit: it.unit || 'Nos',
        rate: it.rate || 0,
        closing_qty: it.qty || 0,
        reorder_level: it.reorderLevel || 20,
        primary_godown: it.godown || 'Main Godown',
        godown_batches: it.batches || []
      })), 'tally_stock_name');
    }
    await restInsert(TABLES.imports, {
      file_name: fileName || 'tally-import',
      detected_format: parsed.format || 'Tally',
      ledgers_count: parsed.ledgers?.length || 0,
      stock_items_count: parsed.stockItems?.length || 0,
      vouchers_count: parsed.vouchers?.length || 0,
      warnings: parsed.warnings || []
    });
    return true;
  }

  return {
    url: URL_BASE,
    publishableKey: PUBLISHABLE_KEY,
    syncIntervalMs: 30000,
    tables: TABLES,
    isConfigured: () => Boolean(URL_BASE && PUBLISHABLE_KEY),
    getSession,
    signIn,
    signOut,
    syncPull,
    pushTallyImport,
    restInsert,
    restUpsert
  };
})();
