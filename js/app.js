(function () {
  'use strict';

  const STORAGE_KEY = 'v_control_nm_state_v2';
  const state = loadState();
  let activeView = 'dashboard';
  let activeRoleId = 'owner';
  let activeChatId = 'WA-1';
  let countdown = 120;
  let revealedPins = {};
  let lastParsedTally = null;
  let lastJsonSyncReport = null;
  let jsonSyncProgress = null;
  let isSpeaking = false;
  let voiceStatus = 'Ready (Aoede Female Voice)';
  let draftStops = ['Kalaburagi HO (585101)'];
  let draftTourDay = 1;
  let draftIntervals = [
    { slot: 'Morning (09:00–12:30)', from: 'Kalaburagi', to: '', km: 0, dealers: '', halt: false, lodgeName: '', lodgePhone: '', lodging: 0, stampedAt: '' }
  ];
  let draftTaAmount = '';
  let draftTaNote = '';
  let stockSearchQuery = '';
  let stockCategoryFilter = 'All';
  let orderProductQuery = '';
  let orderCategoryFilter = 'All';
  let orderFormat = 'A4';
  let draftOrderLines = state.products[0] ? [{ sku: state.products[0].sku, qty: 10 }] : [];
  let draftIsNewDealer = false;
  let lastPinResults = window.IndiaPlaces ? window.IndiaPlaces.searchLocal('') : [];
  let lastPinSource = 'Pre-installed Pan-India DB';
  let monthCloseLabel = window.MonthClose ? window.MonthClose.currentMonthLabel() : '';
  let monthCloseSentAt = '';
  let monthCloseApproved = false;
  let pendingVoiceCmd = null;
  let lastVoiceUndo = null;

  const NAV_GROUPS = [
    {
      label: 'Operations',
      items: [
        { id: 'dashboard', label: 'Command Center', sub: 'Role-isolated KPIs, risk chart & triage' },
        { id: 'orderform', label: 'Order Form + PDF/WA', sub: 'Existing or New Dealer (GSTIN) + Print/WhatsApp' },
        { id: 'orders', label: '5-Stage Pipeline', sub: 'Order Placed → Billed → Packed → Dispatch → Delivered' },
        { id: 'dealers', label: 'Employees & Dealers', sub: 'Employee-first hierarchy with dealer phones & dues' },
        { id: 'godown', label: 'Physical Stock Audit', sub: 'Compare Tally stock vs physical count & export variance' }
      ]
    },
    {
      label: 'Comms & Voice Coach',
      items: [
        { id: 'voice', label: 'Voice Coach (Aoede)', sub: 'Strict privacy: Owner Briefing vs Employee Coach' },
        { id: 'whatsapp', label: 'WhatsApp Inbox', sub: 'Owner & Accounts only · ledger-linked', badgeFn: () => (state.whatsappChats || []).reduce((s, c) => s + (c.unread || 0), 0) },
        { id: 'tally', label: 'Tally Prime Sync', sub: '2-Step guided import · XML, JSON, Excel/CSV' },
        { id: 'monthclose', label: 'Month-End Closeout', sub: 'Owner only · 1 PDF → WhatsApp → Approve & Reset' }
      ]
    },
    {
      label: 'Field & Team',
      items: [
        { id: 'tours', label: 'Multi-Stop Tours & TA/DA', sub: 'Day 1–15/30 intervals · Pan-India PIN finder' },
        { id: 'service', label: 'Service Tickets', sub: 'Filter & resolve warranty/support tickets' },
        { id: 'team', label: 'Team & Access PINs', sub: 'Owner only · privacy-masked PINs' }
      ]
    },
    {
      label: 'Directory & Schedule',
      items: [
        { id: 'electricians', label: 'Electricians (+ Add)', sub: 'Strictly separate from dealer accounts' },
        { id: 'planner', label: 'Planner Calendar', sub: 'Briefings, collections & restock schedule' }
      ]
    }
  ];

  function normalizeCategory(cat, name) {
    const c = String(cat || '').trim().toLowerCase();
    if (c === 'v-control' || c === 'vcontrol') return 'V-control';
    if (c === 'others' || c === 'other') return 'Others';
    const n = String(name || '').toLowerCase();
    return (n.includes('v-control') || n.includes('vcontrol')) ? 'V-control' : 'Others';
  }

  function fmtDDMMYY(iso) {
    const s = String(iso || '').trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return s || '—';
    return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
  }

  function addDaysIso(baseIso, offsetDays) {
    const m = String(baseIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
    d.setDate(d.getDate() + Number(offsetDays || 0));
    const yy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function getRates() {
    const r = state.allowanceRates || {};
    return {
      taPerKm: Number.isFinite(Number(r.taPerKm)) ? Number(r.taPerKm) : 4.5,
      daWithoutStay: Number.isFinite(Number(r.daWithoutStay)) ? Number(r.daWithoutStay) : 350,
      daWithStay: Number.isFinite(Number(r.daWithStay)) ? Number(r.daWithStay) : 600,
      fixedLodgeCost: Number.isFinite(Number(r.fixedLodgeCost)) ? Number(r.fixedLodgeCost) : 1200
    };
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.isDemoMode !== 'boolean') parsed.isDemoMode = false;
        if (typeof parsed.ownerWhatsApp !== 'string') parsed.ownerWhatsApp = '';
        if (!Array.isArray(parsed.closedMonths)) parsed.closedMonths = [];
        if (!Array.isArray(parsed.leaveRequests)) parsed.leaveRequests = [];
        if (!parsed.tourStartDate) parsed.tourStartDate = new Date().toISOString().slice(0, 10);
        if (!parsed.allowanceRates || typeof parsed.allowanceRates !== 'object') {
          parsed.allowanceRates = { taPerKm: 4.5, daWithoutStay: 350, daWithStay: 600, fixedLodgeCost: 1200 };
        }
        if (!parsed.employeeProfiles || typeof parsed.employeeProfiles !== 'object') {
          parsed.employeeProfiles = {};
        }
        if (Array.isArray(parsed.products)) {
          parsed.products.forEach((p) => { p.category = normalizeCategory(p.category, p.name); });
        }
        const ownerRole = (parsed.roles || []).find((r) => r.id === 'owner');
        if (ownerRole && Array.isArray(ownerRole.access) && !ownerRole.access.includes('monthclose')) {
          ownerRole.access.push('monthclose');
        }
        return parsed;
      }
    } catch (_) {}
    // Start fresh with CLEAN EMPTY original state (never mix demo data unless user clicks Demo button)
    return window.createEmptyVControlState
      ? window.createEmptyVControlState()
      : JSON.parse(JSON.stringify(window.VCONTROL_SEED));
  }
  function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} }
  function replaceStateInPlace(nextObj) {
    Object.keys(state).forEach((k) => { delete state[k]; });
    Object.assign(state, nextObj);
  }
  function enterDemoMode() {
    if (!confirm('Load ISOLATED Demo / Sample data to explore the app?\n\nYour original data is replaced only in Demo Mode, and uploading any real Tally file will automatically wipe Demo rows so they NEVER mix.')) return;
    const demo = JSON.parse(JSON.stringify(window.VCONTROL_SEED));
    demo.isDemoMode = true;
    demo.ownerWhatsApp = state.ownerWhatsApp || '';
    demo.closedMonths = state.closedMonths || [];
    replaceStateInPlace(demo);
    draftOrderLines = state.products[0] ? [{ sku: state.products[0].sku, qty: 10 }] : [];
    activeChatId = state.whatsappChats[0]?.id || 'WA-1';
    saveState();
    renderAll();
    toast('Demo / Sample Mode enabled (isolated from real Tally uploads).');
  }
  function clearAllDataFresh(skipConfirm = false) {
    if (!skipConfirm && !confirm('Clear ALL data (dealers, stock, orders, tours, tickets, electricians, chats) and start completely fresh?')) return false;
    const fresh = window.createEmptyVControlState(state.roles, state.employeesList, state.ownerWhatsApp, state.closedMonths);
    replaceStateInPlace(fresh);
    draftOrderLines = [];
    lastParsedTally = null;
    saveState();
    activeView = canAccess('tally') ? 'tally' : activeView;
    renderAll();
    toast('All data cleared! Ready to start fresh with real Tally files.');
    return true;
  }
  function refreshDemoUI() {
    const banner = document.getElementById('demoBanner');
    if (banner) banner.style.display = state.isDemoMode ? 'flex' : 'none';
    const dBtn = document.getElementById('demoModeBtn');
    if (dBtn) {
      dBtn.textContent = state.isDemoMode ? 'Exit Demo' : 'Demo';
      dBtn.style.borderColor = state.isDemoMode ? '#F2A900' : '';
      dBtn.style.color = state.isDemoMode ? '#F2A900' : '';
    }
    const cBtn = document.getElementById('topClearAllBtn');
    if (cBtn) cBtn.style.display = activeRoleId === 'owner' ? 'inline-flex' : 'none';
  }
  function currentRole() { return state.roles.find((r) => r.id === activeRoleId) || state.roles[0]; }
  function canAccess(id) { return currentRole().access.includes(id); }
  function inr(n) { return '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN'); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg; el.style.display = 'block';
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.style.display = 'none'; }, 3200);
  }

  // SINGLE SOURCE OF TRUTH: Powers KPI card, Donut chart, Needs Attention, Briefing & filters identically
  function getRiskBuckets() {
    const out = { critical: 0, criticalCount: 0, high: 0, highCount: 0, watch: 0, healthy: 0, total: 0 };
    (state.dealers || []).forEach((d) => {
      const due = Number(d.due || 0);
      const od = Number(d.overdueDays || 0);
      out.total += due;
      if (od > 30 && due > 0) { out.critical += due; out.criticalCount += 1; }
      else if (od > 10 && due > 0) { out.high += due; out.highCount += 1; }
      else if (od > 0 && due > 0) { out.watch += due; }
      else { out.healthy += due; }
    });
    return out;
  }

  function inrShort(n) {
    const v = Number(n || 0);
    if (v >= 10000000) return '₹' + (v / 10000000).toFixed(2) + 'Cr';
    if (v >= 100000) return '₹' + (v / 100000).toFixed(2) + 'L';
    return '₹' + Math.round(v).toLocaleString('en-IN');
  }

  function asOfTime() {
    return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }

  function buildDonutSVG() {
    const rb = getRiskBuckets();
    const total = rb.total || 1;
    const tiers = [
      { key: 'Critical (>30d)', val: rb.critical, color: 'var(--danger)' },
      { key: 'High (11–30d)', val: rb.high, color: 'var(--warn)' },
      { key: 'Watch (1–10d)', val: rb.watch, color: 'var(--text-secondary)' },
      { key: 'Healthy (0d)', val: rb.healthy, color: 'var(--ok)' }
    ];
    const r = 50, C = 2 * Math.PI * r;
    let offset = 0;
    const segs = tiers.map((t) => {
      const len = rb.total > 0 ? (t.val / total) * C : 0;
      const circle = len > 0 ? `<circle cx="65" cy="65" r="${r}" fill="none" stroke="${t.color}" stroke-width="14" stroke-dasharray="${len} ${C}" stroke-dashoffset="${-offset}" transform="rotate(-90 65 65)"/>` : '';
      offset += len;
      return { ...t, pct: rb.total > 0 ? Math.round((t.val / total) * 100) : 0, circle };
    });
    return `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;">
      <svg width="130" height="130" viewBox="0 0 130 130" style="flex-shrink:0;">
        <circle cx="65" cy="65" r="${r}" fill="none" stroke="var(--border-subtle)" stroke-width="14"/>
        ${segs.map((s) => s.circle).join('')}
        <text x="65" y="61" text-anchor="middle" fill="var(--text-secondary)" font-size="11">Total Due</text>
        <text x="65" y="79" text-anchor="middle" fill="var(--text-primary)" font-size="14" font-weight="700">${inrShort(rb.total)}</text>
      </svg>
      <div style="flex:1;min-width:160px;display:flex;flex-direction:column;gap:8px;">
        ${segs.map((s) => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;gap:8px;">
          <span style="display:inline-flex;align-items:center;gap:8px;color:var(--text-secondary);"><span style="width:8px;height:8px;border-radius:99px;background:${s.val > 0 ? s.color : 'var(--border-hover)'};"></span>${s.key}</span>
          <span style="font-weight:600;color:${s.val > 0 ? 'var(--text-primary)' : 'var(--text-secondary)'};">${inr(s.val)} (${s.pct}%)</span>
        </div>`).join('')}
      </div>
    </div>`;
  }

  function buildSparklineSVG() {
    const pts = state.collections7d && state.collections7d.length ? state.collections7d : [0, 0, 0, 0, 0, 0, 0];
    const sum = pts.reduce((a, b) => a + Number(b || 0), 0);
    if (sum <= 0) {
      return `<div style="padding:20px 0 8px;color:var(--text-secondary);font-size:13px;">No receipts recorded in the last 7 days yet.</div>`;
    }
    const max = Math.max(...pts, 1) * 1.15, w = 240, h = 64;
    const coords = pts.map((v, i) => [Math.round((i / Math.max(pts.length - 1, 1)) * w), Math.round(h - (v / max) * (h - 10) - 5)]);
    const line = coords.map((p, i) => (i ? 'L' : 'M') + p[0] + ',' + p[1]).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:64px;overflow:visible;">
      <path d="${line} L${w},${h} L0,${h} Z" fill="var(--accent-soft)"/>
      <path d="${line}" fill="none" stroke="var(--accent-primary)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${coords.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="var(--accent-primary)"/>`).join('')}
    </svg>`;
  }

  function buildOrderWA(o) {
    const items = (o.lines || []).map((l) => `• ${l.name} x ${l.qty} = ${inr(l.qty * l.price)}`).join('\n');
    return `V-CONTROL (NM) Order ${o.id}\nDealer: ${o.dealer}\nGSTIN: ${o.gstin || 'N/A'}\n${items}\nTotal (incl. 18% GST): ${inr(o.amount)}\nStatus: ${o.status}`;
  }

  function renderNav() {
    const nav = document.getElementById('navContainer');
    nav.innerHTML = NAV_GROUPS.map((g) => `
      <div class="nav-group-label">${esc(g.label)}</div>
      ${g.items.map((item) => {
        const locked = !canAccess(item.id);
        const badge = item.badgeFn && !locked ? item.badgeFn() : 0;
        return `<button class="nav-btn ${activeView === item.id ? 'active' : ''} ${locked ? 'locked' : ''}" data-nav="${item.id}" type="button" title="${esc(item.label)}">
          <span class="nav-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(item.label)}</span>
          ${locked ? '<span class="nav-label" style="font-size:10px;opacity:0.7;">Locked</span>' : (badge > 0 ? `<span class="nav-badge">${badge}</span>` : '')}
        </button>`;
      }).join('')}
    `).join('');
    nav.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-nav');
        if (!canAccess(id)) return toast(`${currentRole().label} does not have access to this section.`);
        activeView = id; renderAll();
      });
    });
  }

  function renderRoleSelect() {
    const sel = document.getElementById('roleSelect');
    sel.innerHTML = state.roles.map((r) => `<option value="${r.id}" ${r.id === activeRoleId ? 'selected' : ''}>${esc(r.label)}</option>`).join('');
    sel.onchange = () => {
      activeRoleId = sel.value;
      if (!canAccess(activeView)) activeView = currentRole().access[0] || 'orders';
      toast(`Switched to ${currentRole().label}`);
      renderAll();
    };
  }

  function renderHeader() {
    const meta = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeView);
    const titleText = activeView === 'dashboard' ? 'Home' : (meta ? meta.label : 'V-CONTROL (NM)');
    document.getElementById('pageTitle').textContent = titleText;
    document.getElementById('pageSubtitle').textContent = `As of ${asOfTime()}`;
  }

  function renderDashboard() {
    const stamp = asOfTime();
    // STRICT PRIVACY: Field sales employees see ONLY their own stats & coach
    if (activeRoleId === 'sales') {
      const myDealers = state.dealers.filter((d) => d.assignedEmployee === currentRole().name);
      const myDue = myDealers.reduce((s, d) => s + Number(d.due || 0), 0);
      const myTours = state.tours.filter((t) => t.employee === currentRole().name);
      return `
        <section class="grid-4">
          <button class="kpi-card" data-jump="dealers" type="button"><div class="kpi-label">My Dealers</div><div class="kpi-value">${myDealers.length}</div><div class="kpi-sub">Assigned to you</div></button>
          <button class="kpi-card" data-jump="dealers" type="button"><div class="kpi-label">To Collect</div><div class="kpi-value" style="color:${myDue > 0 ? 'var(--accent-text)' : 'var(--text-primary)'};">${inrShort(myDue)}</div><div class="kpi-sub">As of ${stamp}</div></button>
          <button class="kpi-card" data-jump="tours" type="button"><div class="kpi-label">My Tours</div><div class="kpi-value">${myTours.length}</div><div class="kpi-sub">${state.claimCycle === '15d' ? '15-day cycle' : 'Monthly cycle'}</div></button>
          <button class="kpi-card" data-jump="voice" type="button"><div class="kpi-label">Voice Coach</div><div class="kpi-value" style="font-size:20px;">Ready</div><div class="kpi-sub">Private to you</div></button>
        </section>
        <div class="card" style="border-color:var(--accent-border);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h3 style="margin:0;font-size:16px;font-weight:600;">My Visit Plan (${esc(currentRole().name)})</h3>
            <span class="badge b-ok">Private</span>
          </div>
          <p style="font-size:13px;color:var(--text-secondary);margin:0 0 16px;">Open your personal coach, take a new dealer order, or log today's route.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" data-jump="orderform" type="button">New Order</button>
            <button class="btn btn-sm" data-jump="tours" type="button">Log Tour</button>
            <button class="btn btn-sm" data-jump="voice" type="button">Open Coach</button>
          </div>
        </div>`;
    }

    const rb = getRiskBuckets();
    const openOrders = state.orders.filter((o) => o.stage !== 'Delivered').length;
    const lowStock = state.products.filter((p) => Number(p.stock || 0) <= Number(p.reorderLevel || 0)).length;
    const pendingTours = state.tours.filter((t) => t.status !== 'Approved').length;
    const colPts = state.collections7d && state.collections7d.length ? state.collections7d : [0];
    const colTotal = colPts.reduce((a, b) => a + Number(b || 0), 0);
    const critCount = rb.criticalCount;
    const attentionCount = (critCount > 0 ? 1 : 0) + (pendingTours > 0 ? 1 : 0) + (lowStock > 0 ? 1 : 0) + state.triageItems.length;

    return `
      <!-- 1. Needs Attention (Top Risk spotted in 5 seconds) -->
      <section class="card" style="${attentionCount > 0 && critCount > 0 ? 'border-color:rgba(239,68,68,0.38);' : ''}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
          <h3 style="margin:0;font-size:16px;font-weight:600;">Needs Attention</h3>
          <span class="badge ${attentionCount > 0 ? (critCount > 0 ? 'b-danger' : 'b-warn') : 'b-ok'}">${attentionCount > 0 ? `${attentionCount} Open` : 'All clear'}</span>
        </div>
        <div class="triage-bar">
          ${critCount > 0 ? `<button class="triage-row" data-jump="dealers" type="button" style="cursor:pointer;width:100%;text-align:left;"><div style="flex:1;min-width:0;"><div style="font-weight:600;color:var(--text-primary);">${inrShort(rb.critical)} overdue over 30 days</div><div style="font-size:12px;color:var(--text-secondary);">${critCount} dealer(s) require follow-up</div></div><span class="badge b-danger">Critical</span></button>` : ''}
          ${pendingTours > 0 ? `<button class="triage-row" data-jump="tours" type="button" style="cursor:pointer;width:100%;text-align:left;"><div style="flex:1;min-width:0;"><div style="font-weight:600;color:var(--text-primary);">${pendingTours} tour claim(s) awaiting approval</div><div style="font-size:12px;color:var(--text-secondary);">Review stops, TA/DA &amp; lodge bills</div></div><span class="badge b-warn">Pending</span></button>` : ''}
          ${lowStock > 0 ? `<button class="triage-row" data-jump="godown" type="button" style="cursor:pointer;width:100%;text-align:left;"><div style="flex:1;min-width:0;"><div style="font-weight:600;color:var(--text-primary);">${lowStock} item(s) at or below reorder level</div><div style="font-size:12px;color:var(--text-secondary);">Check stock health &amp; audit variance</div></div><span class="badge b-warn">Low Stock</span></button>` : ''}
          ${state.triageItems.map((t, i) => `<div class="triage-row"><div style="flex:1;min-width:0;"><div style="font-weight:600;">${esc(t.title)}</div><div style="font-size:12px;color:var(--text-secondary);">${esc(t.detail)}</div></div><button class="btn btn-primary btn-sm" data-triage-resolve="${i}" type="button">${esc(t.action)}</button></div>`).join('')}
          ${attentionCount === 0 ? `<div style="font-size:13px;color:var(--text-secondary);">No overdue risks, pending approvals, or low-stock alerts right now.</div>` : ''}
        </div>
      </section>

      <!-- 2. Summary KPIs (Exact same selector as Donut chart — ZERO contradictions; ZERO is neutral!) -->
      <section class="grid-4">
        <button class="kpi-card" data-jump="dealers" type="button"><div class="kpi-label">Total Receivables</div><div class="kpi-value">${inrShort(rb.total)}</div><div class="kpi-sub">${state.dealers.length} active dealers · ${stamp}</div></button>
        <button class="kpi-card" data-jump="dealers" type="button"><div class="kpi-label">Critical Overdue (&gt;30d)</div><div class="kpi-value" style="color:${rb.critical > 0 ? 'var(--danger-text)' : 'var(--text-secondary)'};">${inrShort(rb.critical)}</div><div class="kpi-sub">${rb.criticalCount > 0 ? `${rb.criticalCount} dealers overdue` : 'None overdue >30d'}</div></button>
        <button class="kpi-card" data-jump="orders" type="button"><div class="kpi-label">Open Orders</div><div class="kpi-value">${openOrders}</div><div class="kpi-sub">In 5-stage pipeline</div></button>
        <button class="kpi-card" data-jump="godown" type="button"><div class="kpi-label">Low Stock Items</div><div class="kpi-value" style="color:${lowStock > 0 ? 'var(--warn-text)' : 'var(--text-secondary)'};">${lowStock}</div><div class="kpi-sub">${lowStock > 0 ? 'Review reorder list' : 'All stocked'}</div></button>
      </section>

      <!-- 3. Receivables Breakdown & Real 7-Day Collections -->
      <section class="grid-2">
        <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><h3 style="margin:0;font-size:16px;font-weight:600;">Overdue Breakdown</h3><button class="btn btn-sm" data-jump="dealers" type="button">View Dealers</button></div>${buildDonutSVG()}</div>
        <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3 style="margin:0;font-size:16px;font-weight:600;">7-Day Collections</h3><span class="badge ${colTotal > 0 ? 'b-ok' : ''}" style="${colTotal <= 0 ? 'background:var(--bg-elevated);color:var(--text-secondary);' : ''}">${colTotal > 0 ? 'Recorded' : 'No data yet'}</span></div><div class="kpi-value" style="margin-bottom:8px;">${inrShort(colTotal)}</div>${buildSparklineSVG()}</div>
      </section>

      <!-- 4. Daily Briefing (Owner Only — text-first with quick play) -->
      ${activeRoleId === 'owner' ? `<section class="card" style="border-color:var(--accent-border);"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;"><h3 style="margin:0;font-size:16px;font-weight:600;">Daily Briefing</h3><span class="badge b-info">Owner Only</span></div><p style="font-size:13px;color:var(--text-secondary);margin:0 0 16px;">${rb.total > 0 ? `${state.dealers.length} dealers owe ${inrShort(rb.total)} total. ${rb.criticalCount > 0 ? `${rb.criticalCount} dealers are overdue >30d (${inrShort(rb.critical)}).` : 'No dealers are overdue >30d.'} ${lowStock > 0 ? `${lowStock} stock item(s) need reorder.` : ''}` : 'Upload your Tally Prime files to generate a real business briefing.'}</p><div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn btn-primary btn-sm" data-jump="voice" type="button">Open Briefing &amp; Play Audio</button><button class="btn btn-sm" data-jump="tally" type="button">Sync Tally Prime</button></div></section>` : ''}`;
  }

  function renderOrderForm() {
    const subtotal = draftOrderLines.reduce((s, l) => { const p = state.products.find((x) => x.sku === l.sku); return s + (p ? p.price * (Number(l.qty) || 0) : 0); }, 0);
    const gst = Math.round(subtotal * 0.18), total = subtotal + gst;
    const dealersForSelect = activeRoleId === 'sales' ? state.dealers.filter((d) => d.assignedEmployee === currentRole().name) : state.dealers;
    const pq = orderProductQuery.trim().toLowerCase();
    const filteredProducts = pq
      ? state.products.filter((p) => p.name.toLowerCase().includes(pq) || (p.sku || '').toLowerCase().includes(pq) || (p.hsn || '').toLowerCase().includes(pq))
      : state.products;

    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <div><h3 style="margin:0;font-size:15px;">Dealer Order Form</h3><small style="color:var(--text-muted)">Existing or New Dealer (GSTIN) · Print/PDF &amp; WhatsApp File (${orderFormat})</small></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm ${!draftIsNewDealer ? 'btn-primary' : ''}" id="toggleExisting" type="button">Existing Dealer</button>
            <button class="btn btn-sm ${draftIsNewDealer ? 'btn-primary' : ''}" id="toggleNewDealer" type="button">+ New Dealer (GSTIN)</button>
            <span style="display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden;">
              <button class="btn btn-sm ${orderFormat === 'A4' ? 'btn-primary' : ''}" id="fmtA4Btn" type="button" style="border:none;border-radius:0;">A4</button>
              <button class="btn btn-sm ${orderFormat === 'A5' ? 'btn-primary' : ''}" id="fmtA5Btn" type="button" style="border:none;border-radius:0;">A5</button>
            </span>
          </div>
        </div>
        <form id="orderForm" style="display:flex;flex-direction:column;gap:12px;">
          ${draftIsNewDealer ? `<div class="grid-4"><input name="newName" required placeholder="New Dealer Name"/><input name="newGstin" required placeholder="GSTIN"/><input name="newPhone" required placeholder="WhatsApp Mobile"/><input name="newPlace" required placeholder="Village / Taluk / PIN"/></div>` : `<select name="dealerId" style="max-width:460px;">${dealersForSelect.map((d) => `<option value="${d.id}">${esc(d.name)} — ${esc(d.city)} (${esc(d.gstin)})</option>`).join('')}</select>`}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input id="orderProdSearch" value="${esc(orderProductQuery)}" placeholder="🔍 Search product by name, SKU, or HSN..." style="flex:1;min-width:220px;" />
            <small class="mono" style="color:var(--text-muted);">${filteredProducts.length}/${state.products.length} products</small>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${draftOrderLines.map((ln, idx) => {
              const prod = state.products.find((x) => x.sku === ln.sku) || state.products[0];
              const optionsList = filteredProducts.some((p) => p.sku === ln.sku) ? filteredProducts : (prod ? [prod, ...filteredProducts] : filteredProducts);
              return `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <select data-ln-sku="${idx}" style="flex:1;min-width:220px;">${optionsList.map((p) => `<option value="${p.sku}" ${p.sku === ln.sku ? 'selected' : ''} ${p.stock === 0 ? 'disabled' : ''}>${esc(p.name)} — ${inr(p.price)} (${p.stock === 0 ? 'OUT OF STOCK' : p.stock + ' ' + p.unit})</option>`).join('')}</select>
                <input data-ln-qty="${idx}" type="number" min="1" value="${ln.qty}" style="width:90px;"/>
                <span class="mono" style="min-width:85px;text-align:right;font-weight:700;">${inr((prod?.price || 0) * ln.qty)}</span>
                <button class="btn btn-sm" type="button" data-ln-del="${idx}">✕</button>
              </div>`;
            }).join('')}
            <div><button class="btn btn-sm" type="button" id="addLineBtn">+ Add Product Row</button></div>
          </div>
          <div class="triage-row">
            <div class="mono" style="display:flex;gap:14px;flex-wrap:wrap;"><span>Subtotal: <strong>${inr(subtotal)}</strong></span><span>GST (18%): <strong>${inr(gst)}</strong></span><span style="color:#F2A900;">Total: <strong>${inr(total)}</strong></span></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" type="submit">Submit for Approval</button>
              <button class="btn btn-sm" type="button" id="printPdfBtn">🖨 Print PDF (${orderFormat})</button>
              <button class="btn btn-sm" type="button" id="waOrderBtn" style="background:#00B87C;color:#05140E;border-color:#00B87C;font-weight:700;">WhatsApp ${orderFormat} PDF</button>
            </div>
          </div>
        </form>
      </div>`;
  }

  function renderOrders() {
    const stages = state.orderStages;
    return `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <h3 style="margin:0;font-size:15px;">Five-Stage Order Pipeline</h3>
        <span style="display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden;">
          <button class="btn btn-sm ${orderFormat === 'A4' ? 'btn-primary' : ''}" id="ordFmtA4" type="button" style="border:none;border-radius:0;">A4</button>
          <button class="btn btn-sm ${orderFormat === 'A5' ? 'btn-primary' : ''}" id="ordFmtA5" type="button" style="border:none;border-radius:0;">A5</button>
        </span>
      </div>
      ${state.orders.map((o, idx) => {
        const sIdx = stages.indexOf(o.stage);
        return `<div class="triage-row" style="margin-bottom:10px;flex-direction:column;align-items:stretch;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div><span class="mono" style="color:#F2A900;font-weight:700;">${esc(o.id)}</span> · <strong>${esc(o.dealer)}</strong> ${o.isNewDealer ? '<span class="badge b-warn">NEW DEALER</span>' : ''}</div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <span class="mono" style="font-weight:700;">${inr(o.amount)}</span>
              <button class="btn btn-sm" data-pdf-ord="${idx}" type="button">🖨 ${orderFormat}</button>
              <button class="btn btn-sm" data-wapdf-ord="${idx}" type="button" style="background:rgba(0,184,124,0.16);color:#00B87C;border-color:rgba(0,184,124,0.4);">WA PDF</button>
              ${o.status !== 'Approved' && activeRoleId === 'owner' ? `<button class="btn btn-primary btn-sm" data-approve-ord="${idx}" type="button">Approve</button>` : `<span class="badge ${o.status === 'Approved' ? 'b-ok' : 'b-warn'}">${esc(o.status)}</span>`}
              ${sIdx < 4 ? `<button class="btn btn-sm" data-advance-order="${idx}" type="button">Next →</button>` : ''}
            </div>
          </div>
          <div class="stage-bar" style="margin-top:8px;">${stages.map((_, i) => `<span class="stage-dot ${i <= sIdx ? 'done' : ''}"></span>`).join('')}</div>
          <div style="font-size:11px;color:var(--text-muted);">${esc(o.stage)} (${sIdx + 1}/5)</div>
        </div>`;
      }).join('')}
    </div>`;
  }

  function tourTaAmount(t, rates) {
    if (t && t.taAmount != null && t.taAmount !== '' && Number.isFinite(Number(t.taAmount))) {
      return Math.max(0, Number(t.taAmount));
    }
    return Number(t?.km || 0) * Number(t?.taRate || rates.taPerKm);
  }

  function renderTours() {
    const isOwner = activeRoleId === 'owner';
    const rates = getRates();
    const visibleTours = activeRoleId === 'sales' ? state.tours.filter((t) => t.employee === currentRole().name) : state.tours;
    const maxDays = state.claimCycle === '15d' ? 15 : 30;
    if (draftTourDay > maxDays) draftTourDay = 1;

    const startIso = state.tourStartDate || new Date().toISOString().slice(0, 10);
    const endIso = addDaysIso(startIso, maxDays - 1);
    const selectedDayIso = addDaysIso(startIso, draftTourDay - 1);

    const draftKm = draftIntervals.reduce((s, iv) => s + Number(iv.km || 0), 0);
    const autoTa = Math.round(draftKm * rates.taPerKm);
    const draftTa = draftTaAmount !== '' && Number.isFinite(Number(draftTaAmount)) ? Math.max(0, Number(draftTaAmount)) : autoTa;
    const draftHasStay = draftIntervals.some((iv) => !!iv.halt);
    const draftDa = draftHasStay ? rates.daWithStay : rates.daWithoutStay;
    const draftLodge = draftIntervals.reduce((s, iv) => s + (iv.halt ? Number(iv.lodging || rates.fixedLodgeCost) : 0), 0);
    const draftDealersSet = new Set();
    draftIntervals.forEach((iv) => String(iv.dealers || '').split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => draftDealersSet.add(x.toLowerCase())));
    const draftDealersCount = draftDealersSet.size;

    const cycleDealersCount = visibleTours.reduce((sum, t) => sum + (Array.isArray(t.dealersVisited) ? t.dealersVisited.length : 0), 0);
    const cycleTotal = visibleTours.reduce((s, t) => s + tourTaAmount(t, rates) + Number(t.da || 0) + (t.stay ? Number(t.lodging || 0) : 0), 0);

    const visibleLeaves = isOwner
      ? (state.leaveRequests || [])
      : (state.leaveRequests || []).filter((lv) => lv.employee === currentRole().name);
    const pendingLeaves = (state.leaveRequests || []).filter((lv) => lv.status === 'Pending').length;

    return `
      <div class="card" style="display:flex;flex-direction:column;gap:24px;">
        <!-- Header & Cycle Toggle -->
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:16px;">
          <div>
            <h3 style="margin:0;font-size:18px;font-weight:700;letter-spacing:-0.02em;">Day ${draftTourDay} · ${fmtDDMMYY(selectedDayIso)}</h3>
            <small style="color:var(--text-secondary);">Period: <strong>${fmtDDMMYY(startIso)}</strong> to <strong>${fmtDDMMYY(endIso)}</strong> (${state.claimCycle === '15d' ? '15 Days' : '30 Days'})</small>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <div style="display:inline-flex;background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:10px;padding:3px;">
              <button class="btn btn-sm ${state.claimCycle === '15d' ? 'btn-primary' : 'btn-ghost'}" id="cyc15" type="button" style="min-height:32px;">15 Days</button>
              <button class="btn btn-sm ${state.claimCycle === '30d' ? 'btn-primary' : 'btn-ghost'}" id="cyc30" type="button" style="min-height:32px;">30 Days</button>
            </div>
            <button class="btn btn-sm btn-ghost" id="loadScenarioTourBtn" type="button">Load Example</button>
          </div>
        </div>

        <!-- Cycle Summary KPIs (Total Dealers Visited + Period + Claim Total) -->
        <div class="grid-3">
          <div style="padding:12px;border-radius:12px;background:var(--bg-elevated);border:1px solid var(--border-subtle);">
            <div class="kpi-label">Total Dealers Visited</div>
            <div class="kpi-num" style="margin-top:4px;">${cycleDealersCount} <small style="font-size:12px;font-weight:500;color:var(--text-secondary);">cycle · ${draftDealersCount} today</small></div>
          </div>
          <div style="padding:12px;border-radius:12px;background:var(--bg-elevated);border:1px solid var(--border-subtle);">
            <div class="kpi-label">D1 Starting Date (Auto-follows)</div>
            <input id="tourStartDateInput" type="date" value="${esc(startIso)}" style="margin-top:4px;min-height:36px;padding:4px 8px;width:100%;" />
          </div>
          <div style="padding:12px;border-radius:12px;background:var(--bg-elevated);border:1px solid var(--border-subtle);">
            <div class="kpi-label">Total Cycle Claim</div>
            <div class="kpi-num" style="margin-top:4px;color:var(--accent-text);">${inr(cycleTotal)}</div>
          </div>
        </div>

        <!-- Clean Single-Row Horizontal Day Strip with auto DD/MM/YY -->
        <div class="day-strip" aria-label="Tour day selector">
          ${Array.from({ length: maxDays }).map((_, i) => {
            const dNum = i + 1;
            const dIso = addDaysIso(startIso, i);
            const shortDate = fmtDDMMYY(dIso).slice(0, 5);
            const hasLog = visibleTours.some((t) => Number(t.dayNumber) === dNum);
            const active = draftTourDay === dNum;
            return `<button type="button" data-tour-day="${dNum}" class="btn btn-sm ${active ? 'btn-primary' : ''}" style="flex-direction:column;min-height:48px;min-width:64px;padding:4px 8px;gap:1px;${hasLog && !active ? 'border-color:var(--ok);color:var(--ok-text);' : ''}"><span>D${dNum}${hasLog ? ' ✓' : ''}</span><span style="font-size:10px;opacity:0.8;">${shortDate}</span></button>`;
          }).join('')}
        </div>

        <!-- Fixed Allowance Rates (Editable ONLY by Owner/Employer; Visible Read-Only to Employees) -->
        <details class="disclosure" ${isOwner ? '' : 'open'}>
          <summary><span>${isOwner ? 'Owner Fixed Allowance Rates (TA / DA Stay / DA Without Stay / Lodge)' : 'Employer-Fixed Allowances (View Only — Not Editable)'}</span><span style="font-size:11px;color:${isOwner ? 'var(--accent-text)' : 'var(--text-secondary)'};font-weight:600;">${isOwner ? 'Editable · Owner Only' : 'Locked · Employer Fixed'}</span></summary>
          <div class="disclosure-body">
            ${isOwner ? `
            <form id="ownerRatesForm" class="grid-4" style="align-items:end;padding-top:4px;">
              <div class="field"><label class="field-label">TA Rate (₹ / km)</label><input name="taPerKm" type="number" step="0.5" min="0" value="${rates.taPerKm}" /></div>
              <div class="field"><label class="field-label">DA Without Stay (₹)</label><input name="daWithoutStay" type="number" min="0" value="${rates.daWithoutStay}" /></div>
              <div class="field"><label class="field-label">DA With Stay (₹)</label><input name="daWithStay" type="number" min="0" value="${rates.daWithStay}" /></div>
              <div class="field"><label class="field-label">Fixed Lodge Cost (₹)</label><input name="fixedLodgeCost" type="number" min="0" value="${rates.fixedLodgeCost}" /></div>
              <button class="btn btn-primary btn-sm" type="submit">Save Fixed Rates</button>
            </form>` : `
            <div class="grid-3" style="padding-top:4px;">
              <div class="field">
                <label class="field-label">DA Without Stay (Fixed)</label>
                <input type="text" value="${inr(rates.daWithoutStay)}" disabled aria-readonly="true" style="opacity:0.78;cursor:not-allowed;background:var(--bg-elevated);color:var(--text-primary);font-weight:600;" />
              </div>
              <div class="field">
                <label class="field-label">DA With Stay (Fixed)</label>
                <input type="text" value="${inr(rates.daWithStay)}" disabled aria-readonly="true" style="opacity:0.78;cursor:not-allowed;background:var(--bg-elevated);color:var(--text-primary);font-weight:600;" />
              </div>
              <div class="field">
                <label class="field-label">Lodge Cost per Halt (Fixed)</label>
                <input type="text" value="${inr(rates.fixedLodgeCost)}" disabled aria-readonly="true" style="opacity:0.78;cursor:not-allowed;background:var(--bg-elevated);color:var(--text-primary);font-weight:600;" />
              </div>
            </div>
            <small style="font-size:11px;color:var(--text-secondary);">DA and Lodging are fixed by your employer and cannot be edited. Only TA (Travel Expense) is editable below.</small>`}
          </div>
        </details>

        <!-- Progressive Disclosure: Pan-India Place, PIN & Google Maps Places -->
        <details class="disclosure">
          <summary><span>Place Search &amp; Google Maps Settings</span><span style="font-size:11px;color:var(--text-secondary);font-weight:500;">${window.IndiaPlaces?.getGoogleKey?.() ? 'Google Maps Active' : esc(lastPinSource)}</span></summary>
          <div class="disclosure-body">
            <div style="display:flex;gap:8px;">
              <input id="pinQuery" placeholder="Jewargi, Sindagi, Vijayapura, or 585101..." style="flex:1;" />
              <button class="btn" id="pinSearchBtn" type="button">Search</button>
            </div>
            ${lastPinResults.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;">${lastPinResults.slice(0, 8).map((p, i) => `<button class="btn btn-sm" type="button" data-pick-place="${i}">+ ${esc(p.village)} (${esc(p.pin)})</button>`).join('')}</div>` : ''}
            <div style="padding-top:12px;margin-top:4px;border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:6px;">
              <label class="field-label" for="gmapsKeyInput">Google Maps Places API Key (optional — enables live Places, KM &amp; Lodge Phone)</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <input id="gmapsKeyInput" type="password" value="${esc(window.IndiaPlaces?.getGoogleKey?.() || '')}" placeholder="AIza... (leave blank for built-in Pan-India places)" style="flex:1;min-width:200px;" />
                <button class="btn btn-sm" id="gmapsKeySaveBtn" type="button">Save Key</button>
                ${window.IndiaPlaces?.getGoogleKey?.() ? `<button class="btn btn-ghost btn-sm" id="gmapsKeyClearBtn" type="button">Clear</button>` : ''}
              </div>
            </div>
          </div>
        </details>

        <!-- Timed Route Intervals -->
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="font-size:14px;">Route Stops <span style="color:var(--text-secondary);font-weight:500;">(${draftIntervals.length} leg${draftIntervals.length === 1 ? '' : 's'} · ${draftKm} km · ${draftDealersCount} dealer${draftDealersCount === 1 ? '' : 's'})</span></strong>
            <button class="btn btn-sm" id="addIntervalBtn" type="button">+ Add Stop</button>
          </div>
          ${draftIntervals.map((iv, idx) => `
            <div class="triage-row" style="flex-direction:column;align-items:stretch;gap:16px;padding:16px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="badge b-info">Stop ${idx + 1}</span>
                  <select data-iv-field="slot" data-iv-idx="${idx}" style="min-height:36px;font-size:12px;padding:4px 10px;">
                    ${['Morning (09:00–12:30)', 'Afternoon (13:30–17:00)', 'Evening (17:30–20:00)', 'Night Halt / Lodge'].map((opt) => `<option ${iv.slot === opt ? 'selected' : ''}>${opt}</option>`).join('')}
                  </select>
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                  <button class="btn btn-sm" type="button" data-stamp-iv="${idx}" style="${iv.stampedAt ? 'border-color:var(--ok);color:var(--ok-text);' : ''}">${iv.stampedAt ? 'Stamped ' + esc(iv.stampedAt) : 'Stamp'}</button>
                  ${draftIntervals.length > 1 ? `<button class="btn btn-ghost btn-sm" type="button" data-rm-iv="${idx}" style="color:var(--danger-text);" aria-label="Remove stop">✕</button>` : ''}
                </div>
              </div>
              <div class="grid-4">
                <div class="field">
                  <label class="field-label">From</label>
                  <div class="place-ac-wrap">
                    <input data-iv-field="from" data-iv-idx="${idx}" data-ac-input="${idx}-from" value="${esc(iv.from)}" placeholder="Type place or PIN..." autocomplete="off" />
                    <div class="place-ac-list" data-ac-list="${idx}-from"></div>
                  </div>
                </div>
                <div class="field">
                  <label class="field-label">To</label>
                  <div class="place-ac-wrap">
                    <input data-iv-field="to" data-iv-idx="${idx}" data-ac-input="${idx}-to" value="${esc(iv.to)}" placeholder="Type place or PIN..." autocomplete="off" />
                    <div class="place-ac-list" data-ac-list="${idx}-to"></div>
                  </div>
                </div>
                <div class="field">
                  <label class="field-label" style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                    <span>Distance (km)</span>
                    ${iv.kmSource ? `<span data-km-src="${idx}" style="font-size:10px;color:var(--accent-text);text-transform:none;letter-spacing:0;">${esc(iv.kmSource)}</span>` : `<span data-km-src="${idx}" style="font-size:10px;color:var(--text-secondary);text-transform:none;letter-spacing:0;">Auto</span>`}
                  </label>
                  <input data-iv-field="km" data-iv-idx="${idx}" data-km-input="${idx}" type="number" min="0" value="${iv.km}" placeholder="Auto" />
                </div>
                <div class="field">
                  <label class="field-label">Dealers Met</label>
                  ${(() => {
                    const selected = String(iv.dealers || '').split(',').map((s) => s.trim()).filter(Boolean);
                    const pool = activeRoleId === 'sales' ? state.dealers.filter((d) => d.assignedEmployee === currentRole().name) : state.dealers;
                    return `<div class="dealer-pick-wrap" data-dp-wrap="${idx}">
                      <button type="button" class="dealer-pick-trigger" data-dp-toggle="${idx}">
                        ${selected.length
                          ? selected.map((nm) => `<span class="dealer-chip">${esc(nm)}<span class="dealer-chip-x" data-dp-remove="${idx}" data-dp-name="${esc(nm)}" aria-label="Remove">×</span></span>`).join('')
                          : `<span style="color:var(--text-secondary);font-size:13px;">Select or add dealers...</span>`}
                      </button>
                      <div class="dealer-pick-pop" data-dp-pop="${idx}">
                        <input type="text" data-dp-search="${idx}" placeholder="Search existing dealers..." style="min-height:36px;padding:6px 10px;font-size:12px;" />
                        <div class="dealer-pick-list" data-dp-list="${idx}">
                          ${pool.length ? pool.map((d) => {
                            const checked = selected.some((s) => s.toLowerCase() === d.name.toLowerCase());
                            return `<label class="dealer-pick-opt" data-dp-opt-name="${esc(d.name.toLowerCase())} ${esc((d.city || '').toLowerCase())}">
                              <input type="checkbox" data-dp-chk="${idx}" value="${esc(d.name)}" ${checked ? 'checked' : ''} />
                              <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(d.name)}${d.city ? ` <small style="color:var(--text-secondary);">· ${esc(d.city)}</small>` : ''}</span>
                            </label>`;
                          }).join('') : `<div style="font-size:12px;color:var(--text-secondary);padding:6px;">No existing dealers yet. Add a new dealer below.</div>`}
                        </div>
                        <button type="button" class="btn btn-sm" data-dp-new-toggle="${idx}" style="width:100%;">+ Add New Dealer</button>
                        <div class="dealer-new-box" data-dp-new-box="${idx}">
                          <input type="text" data-dp-new-gstin="${idx}" placeholder="15-char GST Number *" style="min-height:36px;font-size:12px;" />
                          <input type="text" data-dp-new-phone="${idx}" placeholder="Phone / Mobile Number (10+ digits) *" style="min-height:36px;font-size:12px;" />
                          <input type="text" data-dp-new-name="${idx}" placeholder="Dealer Name *" style="min-height:36px;font-size:12px;" />
                          <input type="text" data-dp-new-city="${idx}" placeholder="City / Address" style="min-height:36px;font-size:12px;" />
                          <div style="display:flex;gap:6px;">
                            <button type="button" class="btn btn-primary btn-sm" data-dp-new-save="${idx}" style="flex:1;">Save &amp; Tick</button>
                            <button type="button" class="btn btn-sm" data-dp-close="${idx}">Done</button>
                          </div>
                        </div>
                        <button type="button" class="btn btn-primary btn-sm" data-dp-close="${idx}" style="width:100%;">Done</button>
                      </div>
                    </div>`;
                  })()}
                </div>
              </div>
              <div style="display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border-subtle);">
                <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;min-height:44px;cursor:pointer;">
                  <input type="checkbox" data-iv-halt="${idx}" ${iv.halt ? 'checked' : ''} /> Night Halt / Lodge
                </label>
                ${iv.halt ? `
                  <div class="field" style="flex:1;min-width:190px;">
                    <label class="field-label">Lodge Name (Google Maps)</label>
                    <div class="place-ac-wrap">
                      <input data-iv-field="lodgeName" data-iv-idx="${idx}" data-lodge-input="${idx}" value="${esc(iv.lodgeName || '')}" placeholder="Search lodge / hotel..." autocomplete="off" />
                      <div class="place-ac-list" data-lodge-list="${idx}"></div>
                    </div>
                  </div>
                  <div class="field" style="min-width:160px;">
                    <label class="field-label">Lodge Mobile / Phone</label>
                    <input data-iv-field="lodgePhone" data-iv-idx="${idx}" data-lodge-phone="${idx}" value="${esc(iv.lodgePhone || '')}" placeholder="Auto from Maps" />
                  </div>
                  <div class="field" style="width:150px;">
                    <label class="field-label">Lodge Cost (Fixed)</label>
                    <input data-iv-field="lodging" data-iv-idx="${idx}" type="number" min="0" value="${isOwner ? Number(iv.lodging || rates.fixedLodgeCost) : rates.fixedLodgeCost}" ${isOwner ? '' : 'disabled aria-readonly="true" style="opacity:0.78;cursor:not-allowed;background:var(--bg-elevated);"'} title="${isOwner ? 'Owner can edit' : 'Fixed by Employer — not editable'}" />
                  </div>` : ''}
              </div>
            </div>`).join('')}
        </div>

        <!-- Primary Action Footer -->
        <form id="tourForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px;align-items:end;padding-top:16px;border-top:1px solid var(--border-subtle);">
          <div class="field">
            <label class="field-label">Day ${draftTourDay} Date (DD/MM/YY)</label>
            <input type="text" value="${fmtDDMMYY(selectedDayIso)}" readonly style="color:var(--text-secondary);" />
            <input name="date" type="hidden" value="${esc(selectedDayIso)}" />
          </div>
          <div class="field">
            <label class="field-label" for="taAmountInput">TA / Travel Expense (₹)</label>
            <input id="taAmountInput" name="taAmount" type="number" min="0" step="1" value="${draftTa}" placeholder="Auto: ${autoTa}" />
            <small style="font-size:11px;color:var(--text-secondary);">Auto ${draftKm} km × ₹${rates.taPerKm} = ₹${autoTa} (editable)</small>
          </div>
          <div class="field">
            <label class="field-label" for="taNoteInput">TA Mode / Note</label>
            <input id="taNoteInput" name="taNote" type="text" value="${esc(draftTaNote)}" placeholder="Fuel, bus, train, auto, toll..." />
          </div>
          <div class="field">
            <label class="field-label">DA · ${draftHasStay ? 'With Stay' : 'Without Stay'} (Fixed)</label>
            <input name="da" type="number" value="${draftDa}" ${isOwner ? '' : 'disabled aria-readonly="true" style="opacity:0.78;cursor:not-allowed;background:var(--bg-elevated);"'} title="${isOwner ? 'Owner can override' : 'Fixed by Employer — not editable'}" />
            <small style="font-size:11px;color:var(--text-secondary);">${isOwner ? 'Owner can edit' : 'Fixed by Employer · Locked'}</small>
          </div>
          <div class="field">
            <label class="field-label">Lodging ${isOwner ? '(Editable · Owner)' : '(Fixed)'}</label>
            <input id="draftLodgeSummaryInput" name="lodging" type="number" min="0" value="${draftLodge}" ${isOwner ? '' : 'disabled aria-readonly="true" style="opacity:0.78;cursor:not-allowed;background:var(--bg-elevated);"'} title="${isOwner ? 'Owner can edit lodging amount' : 'Fixed by Employer — not editable'}" />
            <small style="font-size:11px;color:var(--text-secondary);">${isOwner ? 'Owner can edit anytime' : (draftHasStay ? 'Fixed by Employer · Locked' : 'No night halt selected')}</small>
          </div>
          <div class="field">
            <span class="field-label">Estimated Claim</span>
            <div id="draftClaimSummary" style="min-height:44px;display:flex;align-items:center;font-size:14px;font-weight:700;color:var(--text-primary);">TA ${inr(draftTa)} + DA ${inr(draftDa)} + Lodge ${inr(draftLodge)}</div>
          </div>
          <button class="btn btn-primary" type="submit" style="min-height:48px;font-size:14px;">Save Day ${draftTourDay} Claim</button>
        </form>
      </div>

      <!-- Logged Tours -->
      <div style="display:flex;flex-direction:column;gap:12px;">
        ${visibleTours.map((t) => {
          const i = state.tours.indexOf(t);
          const taVal = tourTaAmount(t, rates);
          const tot = taVal + Number(t.da || 0) + (t.stay ? Number(t.lodging || 0) : 0);
          const dvCount = Array.isArray(t.dealersVisited) ? t.dealersVisited.length : 0;
          return `<div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div>
                <span class="badge b-info">${t.dayNumber ? 'Day ' + t.dayNumber : 'Tour'}</span>
                <strong style="margin-left:6px;">${esc(t.employee)}</strong> · <small style="color:var(--text-secondary);">${fmtDDMMYY(t.date)} · ${dvCount} dealer${dvCount === 1 ? '' : 's'} visited</small>
                <div style="font-size:13px;color:var(--accent-text);font-weight:600;margin-top:4px;">${(t.stops || []).map(esc).join(' → ')} (${t.km} km)</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">TA ${inr(taVal)}${t.taNote ? ' (' + esc(t.taNote) + ')' : ''} · DA ${inr(t.da || 0)}${t.stay ? ' · Lodge ' + inr(t.lodging || 0) : ''}</div>
                ${t.intervals?.length ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${t.intervals.map((iv) => `${esc(iv.slot)}: ${esc(iv.from)}→${esc(iv.to)}${iv.dealers ? ' [' + esc(iv.dealers) + ']' : ''}${iv.halt ? ' · Lodge: ' + esc(iv.lodgeName || 'Booked') + (iv.lodgePhone ? ' (' + esc(iv.lodgePhone) + ')' : '') + ' ' + inr(iv.lodging) : ''}`).join(' | ')}</div>` : ''}
              </div>
              <div style="display:flex;gap:8px;align-items:center;">
                <span style="font-weight:700;">${inr(tot)}</span>
                ${t.status === 'Approved' ? '<span class="badge b-ok">Approved</span>' : (activeRoleId === 'owner' || activeRoleId === 'accounts' ? `<button class="btn btn-primary btn-sm" data-ok-tour="${i}" type="button">Approve</button>` : '<span class="badge b-warn">Pending</span>')}
              </div>
            </div>
          </div>`;
        }).join('') || `<div class="card"><div class="muted">No tours logged yet for this cycle.</div></div>`}
      </div>

      <!-- Employee Leave Requisition & Owner Approval -->
      <div class="card" style="display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <h3 style="margin:0;font-size:16px;font-weight:700;">Leave Requisition &amp; Approvals</h3>
            <small style="color:var(--text-secondary);">${isOwner ? 'Review and approve or reject employee leave requests.' : 'Submit a leave request for Owner approval.'}</small>
          </div>
          <span class="badge ${pendingLeaves > 0 ? 'b-warn' : 'b-ok'}">${pendingLeaves} Pending</span>
        </div>
        ${!isOwner ? `
        <form id="leaveForm" class="grid-4" style="align-items:end;">
          <div class="field"><label class="field-label">From Date</label><input name="fromDate" type="date" required value="${esc(startIso)}" /></div>
          <div class="field"><label class="field-label">To Date</label><input name="toDate" type="date" required value="${esc(startIso)}" /></div>
          <div class="field"><label class="field-label">Leave Type</label><select name="type"><option>Casual</option><option>Sick</option><option>Emergency</option><option>Personal</option></select></div>
          <div class="field"><label class="field-label">Reason</label><input name="reason" required placeholder="Brief reason..." /></div>
          <button class="btn btn-primary" type="submit">Request Leave</button>
        </form>` : ''}
        <div class="list" style="display:flex;flex-direction:column;gap:8px;">
          ${visibleLeaves.map((lv) => {
            const li = state.leaveRequests.indexOf(lv);
            const bCls = lv.status === 'Approved' ? 'b-ok' : lv.status === 'Rejected' ? 'b-danger' : 'b-warn';
            return `<div class="triage-row">
              <div style="flex:1;min-width:180px;">
                <div><strong>${esc(lv.employee)}</strong> · <span class="badge b-info">${esc(lv.type)}</span></div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">${fmtDDMMYY(lv.fromDate)} to ${fmtDDMMYY(lv.toDate)} · ${esc(lv.reason)}</div>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <span class="badge ${bCls}">${esc(lv.status)}</span>
                ${isOwner && lv.status === 'Pending' ? `<button class="btn btn-primary btn-sm" data-lv-ok="${li}" type="button">Approve</button><button class="btn btn-danger btn-sm" data-lv-no="${li}" type="button">Reject</button>` : ''}
              </div>
            </div>`;
          }).join('') || `<div style="font-size:13px;color:var(--text-secondary);">No leave requests yet.</div>`}
        </div>
      </div>`;
  }

  function renderVoice() {
    const isOwner = activeRoleId === 'owner', isEmp = activeRoleId === 'sales';
    if (!isOwner && !isEmp) {
      return `<div class="card" style="text-align:center;padding:30px;"><div style="font-weight:700;color:#F2A900;margin-bottom:6px;">🔒 Voice Coach Restricted</div><div style="font-size:13px;color:var(--text-muted);">Employer Smart Briefing is strictly Owner-only; Field Coach is strictly for Field Sales employees.</div></div>`;
    }

    const controlsHtml = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      <button class="btn btn-primary btn-sm" id="playCoachEnBtn" type="button">▶ Play English Voice (Aoede)</button>
      <button class="btn btn-sm" id="playCoachKnBtn" type="button" style="background:#00B87C;color:#05140E;border-color:#00B87C;font-weight:700;">▶ Play Kannada Voice (Aoede)</button>
      <button class="btn btn-sm" id="stopVoiceBtn" type="button">■ Stop</button>
    </div>`;

    if (isOwner) {
      const a = window.VoiceCoach.getOwnerAnalytics(state);
      const scriptEn = window.VoiceCoach.buildEmployerBriefing(state, 'owner');
      return `<div style="display:flex;flex-direction:column;gap:14px;">
        <div class="card" style="border-color:rgba(242,169,0,0.45);">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <div>
              <h3 style="margin:0;font-size:16px;">Employer Smart Briefing &amp; Analytics</h3>
              <small style="color:var(--text-muted);">${esc(voiceStatus)} · English display · Realistic Aoede female audio (EN / KN)</small>
            </div>
            <span class="badge b-info">🔒 OWNER ONLY</span>
          </div>
          <div style="background:rgba(255,255,255,0.03);padding:12px 14px;border-radius:10px;font-size:13px;line-height:1.65;margin-bottom:12px;">${esc(scriptEn)}</div>
          ${controlsHtml}
        </div>
        <section class="grid-4">
          <div class="card"><div class="kpi-label">Loaded Dealers</div><div class="kpi-value mono">${a.totalDealers}</div><div class="kpi-sub">${a.withPhone} phones · ${a.withGstin} GSTIN</div></div>
          <div class="card"><div class="kpi-label">Total Outstanding</div><div class="kpi-value mono" style="color:#F2A900;">${inr(a.totalDue)}</div><div class="kpi-sub">${a.criticalCount} critical (&gt;30d)</div></div>
          <div class="card"><div class="kpi-label">15-Day Projection</div><div class="kpi-value mono" style="color:#00B87C;">${inr(a.proj15)}</div><div class="kpi-sub">55% target collection</div></div>
          <div class="card"><div class="kpi-label">30-Day Projection</div><div class="kpi-value mono" style="color:#00B87C;">${inr(a.proj30)}</div><div class="kpi-sub">${a.varianceCount} stock variances</div></div>
        </section>
        <div class="card">
          <h4 style="margin:0 0 10px;font-size:14px;">Top Priority Dealers (By Outstanding Due)</h4>
          <div class="table-wrap"><table>
            <thead><tr><th>Dealer</th><th>Phone</th><th>City</th><th>Outstanding</th><th>Overdue</th><th>Risk</th></tr></thead>
            <tbody>${a.topDebtors.map((d) => {
              const cls = d.risk === 'Critical' ? 'b-danger' : d.risk === 'High' ? 'b-warn' : 'b-ok';
              return `<tr><td><strong>${esc(d.name)}</strong></td><td class="mono">${esc(d.phone || 'Missing')}</td><td>${esc(d.city)}</td><td class="mono"><strong>${inr(d.due)}</strong></td><td class="mono">${d.overdueDays || 0}d</td><td><span class="badge ${cls}">${esc(d.risk)}</span></td></tr>`;
            }).join('') || '<tr><td colspan="6" style="color:var(--text-muted);">No dealers loaded yet. Upload Step 1 Dealer Master List in Tally Prime Sync.</td></tr>'}</tbody>
          </table></div>
        </div>
      </div>`;
    }

    const p = window.VoiceCoach.getEmployeeCoachPlan(state, currentRole().name);
    const scriptEn = window.VoiceCoach.buildEmployeeBriefing(state, currentRole().name);
    return `<div style="display:flex;flex-direction:column;gap:14px;">
      <div class="card" style="border-color:rgba(0,184,124,0.45);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div>
            <h3 style="margin:0;font-size:16px;">My Smart Field Voice Coach — ${esc(currentRole().name)}</h3>
            <small style="color:var(--text-muted);">${esc(voiceStatus)} · English display · Realistic Aoede female audio (EN / KN)</small>
          </div>
          <span class="badge b-ok">🔒 PERSONAL ONLY</span>
        </div>
        <div style="background:rgba(255,255,255,0.03);padding:12px 14px;border-radius:10px;font-size:13px;line-height:1.65;margin-bottom:12px;">${esc(scriptEn)}</div>
        ${controlsHtml}
      </div>
      <section class="grid-4">
        <div class="card"><div class="kpi-label">My Linked Dealers</div><div class="kpi-value mono">${p.totalDealers}</div><div class="kpi-sub">${p.readyToPitchCount} ready for fresh order</div></div>
        <div class="card"><div class="kpi-label">My Outstanding</div><div class="kpi-value mono" style="color:#F2A900;">${inr(p.totalDue)}</div><div class="kpi-sub">${p.criticalCount} critical (&gt;30d)</div></div>
        <div class="card"><div class="kpi-label">Collection Target</div><div class="kpi-value mono" style="color:#00B87C;">${inr(p.collectionTarget)}</div><div class="kpi-sub">60% priority goal</div></div>
        <div class="card"><div class="kpi-label">Order Target</div><div class="kpi-value mono" style="color:#38BDF8;">${inr(p.orderTarget)}</div><div class="kpi-sub">${p.missingContactCount} missing phone</div></div>
      </section>
      <div class="card">
        <h4 style="margin:0 0 10px;font-size:14px;">Smart Dealer Action Plan (Prioritized to Hit Your Target)</h4>
        <div class="table-wrap"><table>
          <thead><tr><th>Priority</th><th>Dealer</th><th>Phone</th><th>Due (Tally)</th><th>Recommended Action</th></tr></thead>
          <tbody>${p.actionRows.map((row) => {
            const d = row.dealer;
            const bCls = row.tag === 'Collect' ? 'b-danger' : row.tag === 'Pitch Order' ? 'b-ok' : 'b-info';
            return `<tr>
              <td><span class="badge ${bCls}">${esc(row.tag)}</span></td>
              <td><strong>${esc(d.name)}</strong><br><small style="color:var(--text-muted);">${esc(d.city)}</small></td>
              <td class="mono">${d.phone ? esc(d.phone) : '<span style="color:var(--warn);">Collect</span>'}</td>
              <td class="mono"><strong>${inr(d.due)}</strong></td>
              <td style="font-size:12px;">${esc(row.task)}</td>
            </tr>`;
          }).join('') || '<tr><td colspan="5" style="color:var(--text-muted);">No dealers linked under your account yet.</td></tr>'}</tbody>
        </table></div>
      </div>
    </div>`;
  }

  function renderDealers() {
    const isSales = activeRoleId === 'sales';
    const isOwner = activeRoleId === 'owner';
    const visibleEmpNames = isSales
      ? [currentRole().name]
      : [...new Set([...state.employeesList, ...state.dealers.map((d) => d.assignedEmployee).filter(Boolean)])];

    const groups = visibleEmpNames.map((empName) => {
      const dealers = state.dealers.filter((d) => d.assignedEmployee === empName);
      const totalDue = dealers.reduce((s, d) => s + Number(d.due || 0), 0);
      return { empName, dealers, totalDue, isRealEmp: true };
    });

    const unassigned = isSales ? [] : state.dealers.filter((d) => !d.assignedEmployee || !visibleEmpNames.includes(d.assignedEmployee));
    if (unassigned.length) {
      groups.push({ empName: 'Unassigned Dealers', dealers: unassigned, totalDue: unassigned.reduce((s, d) => s + Number(d.due || 0), 0), isRealEmp: false });
    }

    const phoneHtml = (phone) => {
      const clean = String(phone || '').replace(/\D/g, '');
      if (clean.length < 7) return '<span style="color:var(--text-muted);font-size:12px;">No phone in Tally</span>';
      return `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <a href="tel:${esc(clean)}" class="mono" style="color:#00B87C;text-decoration:none;font-size:12px;font-weight:600;">${esc(phone)}</a>
        <a href="https://wa.me/${esc(clean.length === 10 ? '91' + clean : clean)}" target="_blank" rel="noopener" style="font-size:11px;padding:1px 6px;border-radius:6px;background:rgba(0,184,124,0.16);color:#00B87C;text-decoration:none;">WA</a>
      </div>`;
    };

    const createEmpCard = isOwner ? `
      <div class="card" style="border-left:3px solid #00B87C;">
        <h3 style="margin:0 0 6px;font-size:15px;">+ Create Employee</h3>
        <small style="color:var(--text-muted);display:block;margin-bottom:10px;">Add a new field employee with profile details and optional <strong>Staff Login User ID &amp; Password</strong>.</small>
        <form id="createEmpForm" class="grid-4">
          <div class="field"><label class="field-label">Employee Name *</label><input name="empName" required placeholder="e.g. Mahesh K" /></div>
          <div class="field"><label class="field-label">Phone Number</label><input name="empPhone" placeholder="10-digit mobile" /></div>
          <div class="field"><label class="field-label">Age</label><input name="empAge" type="number" min="18" max="80" placeholder="e.g. 28" /></div>
          <div class="field"><label class="field-label">Aadhaar Number</label><input name="empAadhaar" maxlength="14" placeholder="12-digit Aadhaar" /></div>
          <div class="field"><label class="field-label">PAN Number</label><input name="empPan" maxlength="10" placeholder="e.g. ABCDE1234F" style="text-transform:uppercase;" /></div>
          <div class="field"><label class="field-label">Staff Login User ID</label><input name="empUserId" placeholder="e.g. mahesh@nm" /></div>
          <div class="field"><label class="field-label">Staff Login Password</label><input name="empPass" placeholder="Min 4 chars" /></div>
          <div style="display:flex;align-items:flex-end;"><button class="btn btn-primary" type="submit" style="width:100%;">+ Add Employee</button></div>
        </form>
      </div>` : '';

    const maskAadhaar = (val) => {
      const d = String(val || '').replace(/\D/g, '');
      if (d.length < 4) return val ? '••••' : '';
      return 'XXXX-XXXX-' + d.slice(-4);
    };

    return `<div style="display:flex;flex-direction:column;gap:14px;">
      ${createEmpCard}
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div>
          <h3 style="margin:0;font-size:15px;">${isSales ? 'My Assigned Dealers (' + esc(currentRole().name) + ')' : 'Employees &amp; Linked Dealers'}</h3>
          <small style="color:var(--text-muted);">${isSales ? 'Privacy enforced: showing only dealers assigned under you.' : 'Manage employee details, staff login credentials, and linked dealers.'}</small>
        </div>
        <span class="badge b-info mono">${state.employeesList.length} Employees · ${state.dealers.length} Dealers</span>
      </div>
      ${groups.map((g, gi) => {
        const empProf = (state.employeeProfiles && state.employeeProfiles[g.empName]) || {};
        const empLogin = (state.roles || []).find((r) => r.roleKey === 'sales' && String(r.name || '').toLowerCase() === g.empName.toLowerCase());
        const otherDealers = isOwner && g.isRealEmp ? state.dealers.filter((d) => d.assignedEmployee !== g.empName) : [];
        const profChips = [
          empProf.phone ? `Phone: ${esc(empProf.phone)}` : '',
          empProf.age ? `Age: ${esc(empProf.age)}` : '',
          empProf.aadhaar ? `Aadhaar: ${esc(maskAadhaar(empProf.aadhaar))}` : '',
          empProf.pan ? `PAN: ${esc(empProf.pan)}` : '',
          empLogin ? `Login ID: ${esc(empLogin.userId)}` : ''
        ].filter(Boolean);

        const editEmpBar = isOwner && g.isRealEmp ? `
          <form data-editemp-form="${gi}" data-emp-name="${esc(g.empName)}" style="display:none;margin-bottom:12px;padding:12px;border-radius:10px;background:var(--bg-elevated);border:1px solid var(--border-subtle);" class="grid-4">
            <div class="field"><label class="field-label">Phone Number</label><input name="phone" value="${esc(empProf.phone || '')}" placeholder="10-digit mobile" /></div>
            <div class="field"><label class="field-label">Age</label><input name="age" type="number" min="18" max="80" value="${esc(empProf.age || '')}" placeholder="e.g. 28" /></div>
            <div class="field"><label class="field-label">Aadhaar Number</label><input name="aadhaar" maxlength="14" value="${esc(empProf.aadhaar || '')}" placeholder="12-digit Aadhaar" /></div>
            <div class="field"><label class="field-label">PAN Number</label><input name="pan" maxlength="10" value="${esc(empProf.pan || '')}" placeholder="e.g. ABCDE1234F" style="text-transform:uppercase;" /></div>
            <div class="field"><label class="field-label">Staff Login User ID</label><input name="userId" value="${esc(empLogin?.userId || '')}" placeholder="e.g. ${esc(g.empName.toLowerCase().split(' ')[0])}@nm" /></div>
            <div class="field"><label class="field-label">Staff Login Password</label><input name="password" value="${esc(empLogin?.password || '')}" placeholder="Min 4 chars" /></div>
            <div style="display:flex;align-items:flex-end;gap:8px;grid-column:span 1;">
              <button class="btn btn-primary btn-sm" type="submit" style="min-height:42px;flex:1;">Save Details &amp; Login</button>
              <button class="btn btn-sm" type="button" data-toggle-editemp="${gi}" style="min-height:42px;">Cancel</button>
            </div>
          </form>` : '';

        const assignBar = isOwner && g.isRealEmp ? `
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;padding:10px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid var(--border);">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <select data-assign-sel="${gi}" style="flex:1;min-width:200px;font-size:12px;padding:5px 8px;">
                <option value="">-- Pick existing dealer to move under ${esc(g.empName)} --</option>
                ${otherDealers.map((d) => `<option value="${state.dealers.indexOf(d)}">${esc(d.name)} ${d.assignedEmployee ? '(' + esc(d.assignedEmployee) + ')' : '(Unassigned)'}</option>`).join('')}
              </select>
              <button class="btn btn-sm" data-assign-btn="${gi}" data-assign-emp="${esc(g.empName)}" type="button" ${otherDealers.length ? '' : 'disabled'}>+ Assign Existing</button>
              <button class="btn btn-primary btn-sm" data-toggle-newdealer="${gi}" type="button">+ New Dealer Here</button>
            </div>
            <form data-emp-newdealer-form="${gi}" data-emp-name="${esc(g.empName)}" style="display:none;margin-top:4px;" class="grid-4">
              <input name="gstin" required placeholder="15-char GST Number *" />
              <input name="phone" required placeholder="Phone / Mobile (10+ digits) *" />
              <input name="name" required placeholder="New Dealer Name *" />
              <input name="address" required placeholder="Address / City *" />
              <input name="due" type="number" min="0" placeholder="Opening Due ₹ (opt)" />
              <button class="btn btn-primary btn-sm" type="submit">✓ Save Dealer Under ${esc(g.empName)}</button>
            </form>
          </div>` : '';

        return `
        <div class="card" style="border-left:3px solid #F2A900;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--border);">
            <div>
              <h4 style="margin:0;font-size:15px;">${esc(g.empName)}</h4>
              <small style="color:var(--text-muted);">${g.dealers.length} dealer(s) linked under this employee</small>
              ${profChips.length && (isOwner || currentRole().name === g.empName) ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;display:flex;gap:10px;flex-wrap:wrap;">${profChips.map((c) => `<span>${c}</span>`).join('')}</div>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="text-align:right;margin-right:4px;">
                <div style="font-size:11px;color:var(--text-muted);">Total Due</div>
                <div class="mono" style="font-size:16px;font-weight:800;color:#F2A900;">${inr(g.totalDue)}</div>
              </div>
              ${isOwner && g.isRealEmp ? `<button class="btn btn-sm" data-toggle-editemp="${gi}" type="button">Edit Details &amp; Login</button><button class="btn btn-sm" data-del-emp="${esc(g.empName)}" type="button" style="color:#F43F5E;border-color:rgba(244,63,94,0.4);">Remove Emp</button>` : ''}
            </div>
          </div>
          ${editEmpBar}
          ${assignBar}
          ${g.dealers.length ? `<div class="table-wrap"><table>
            <thead><tr><th>Dealer</th><th>Phone / WA</th><th>City / PIN</th><th>GSTIN</th><th>Due (Tally)</th><th>Risk</th>${isOwner ? '<th>Reassign</th><th>Delete</th>' : ''}</tr></thead>
            <tbody>${g.dealers.map((d) => {
              const idx = state.dealers.indexOf(d);
              const cls = d.risk === 'Critical' ? 'b-danger' : d.risk === 'High' ? 'b-warn' : d.risk === 'Watch' ? 'b-info' : 'b-ok';
              return `<tr>
                <td><strong>${esc(d.name)}</strong></td>
                <td>${phoneHtml(d.phone)}</td>
                <td>${esc(d.address || d.city)}${d.pin ? ' (' + esc(d.pin) + ')' : ''}</td>
                <td class="mono" style="font-size:11px;">${esc(d.gstin || '—')}</td>
                <td class="mono"><strong>${inr(d.due)}</strong>${d.dueDate ? `<br><small class="mono" style="color:var(--text-muted);">${esc(d.dueDate)}</small>` : ''}</td>
                <td><span class="badge ${cls}">${esc(d.risk)}</span></td>
                ${isOwner ? `<td><select data-link-emp="${idx}" style="font-size:12px;padding:4px 7px;">${state.employeesList.map((e) => `<option ${d.assignedEmployee === e ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></td><td><button class="btn btn-sm" data-del-dealer="${idx}" type="button" style="color:#F43F5E;border-color:rgba(244,63,94,0.4);">Delete</button></td>` : ''}
              </tr>`;
            }).join('')}</tbody>
          </table></div>` : '<div style="font-size:12px;color:var(--text-muted);">No dealers linked under this employee yet.</div>'}
        </div>`;
      }).join('')}
    </div>`;
  }

  function renderGodown() {
    const total = state.products.length;
    const vcCount = state.products.filter((p) => normalizeCategory(p.category, p.name) === 'V-control').length;
    const othCount = total - vcCount;
    const verified = state.products.filter((p) => p.physicalQty != null && p.physicalQty !== '').length;
    const matched = state.products.filter((p) => p.physicalQty != null && Number(p.physicalQty) === Number(p.stock)).length;
    const shortages = state.products.filter((p) => p.physicalQty != null && Number(p.physicalQty) < Number(p.stock)).length;
    const excesses = state.products.filter((p) => p.physicalQty != null && Number(p.physicalQty) > Number(p.stock)).length;
    const filtered = state.products.map((p, i) => ({ p, i })).filter(({ p }) => {
      const cat = normalizeCategory(p.category, p.name);
      if (stockCategoryFilter !== 'All' && cat !== stockCategoryFilter) return false;
      const q = stockSearchQuery.trim().toLowerCase();
      return !q || `${p.name} ${p.sku} ${p.hsn} ${p.godown} ${cat}`.toLowerCase().includes(q);
    });

    return `<div style="display:flex;flex-direction:column;gap:14px;">
      <section class="grid-4">
        <div class="card"><div class="kpi-label">Total SKUs (From Tally)</div><div class="kpi-value mono">${total}</div><div class="kpi-sub">V-control: ${vcCount} · Others: ${othCount}</div></div>
        <div class="card"><div class="kpi-label">Physically Verified</div><div class="kpi-value mono" style="color:#00B87C;">${verified}/${total}</div><div class="kpi-sub">${matched} matched exact</div></div>
        <div class="card"><div class="kpi-label">Shortages (Recheck)</div><div class="kpi-value mono" style="color:var(--danger);">${shortages}</div><div class="kpi-sub">Physical &lt; Tally qty</div></div>
        <div class="card"><div class="kpi-label">Excesses (Recheck)</div><div class="kpi-value mono" style="color:var(--warn);">${excesses}</div><div class="kpi-sub">Physical &gt; Tally qty</div></div>
      </section>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;font-size:15px;">Physical Stock Verification (Tally vs Godown Audit)</h3>
            <small style="color:var(--text-muted);">Categories: <strong>V-control</strong> &amp; <strong>Others</strong> · Enter physical count or delete unused SKUs.</small>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="exportVarianceCsvBtn" type="button">Export Variance CSV (Check in Tally)</button>
            <button class="btn btn-sm" id="resetAuditBtn" type="button">Clear Counts</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
          <input id="stockProdSearch" value="${esc(stockSearchQuery)}" placeholder="🔍 Search product by name, SKU, HSN, or godown..." style="flex:1;min-width:220px;" />
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm ${stockCategoryFilter === 'All' ? 'btn-primary' : ''}" data-stock-cat="All" type="button">All (${total})</button>
            <button class="btn btn-sm ${stockCategoryFilter === 'V-control' ? 'btn-primary' : ''}" data-stock-cat="V-control" type="button">V-control (${vcCount})</button>
            <button class="btn btn-sm ${stockCategoryFilter === 'Others' ? 'btn-primary' : ''}" data-stock-cat="Others" type="button">Others (${othCount})</button>
          </div>
          <small class="mono" style="color:var(--text-muted);">${filtered.length}/${total} shown</small>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>SKU / Product</th><th>Category</th><th>Godown</th><th>Tally Qty</th><th>Physical Count</th><th>Variance</th><th>Audit Status</th><th>Actions</th></tr></thead>
          <tbody>${filtered.map(({ p, i }) => {
            const cat = normalizeCategory(p.category, p.name);
            const hasPhys = p.physicalQty != null && p.physicalQty !== '';
            const diff = hasPhys ? Number(p.physicalQty) - Number(p.stock) : null;
            const status = !hasPhys ? 'Pending' : diff === 0 ? 'Matched' : 'Recheck in Tally';
            const badgeCls = !hasPhys ? 'b-info' : diff === 0 ? 'b-ok' : diff < 0 ? 'b-danger' : 'b-warn';
            return `<tr>
              <td><strong>${esc(p.name)}</strong><br><small class="mono">${esc(p.sku)}</small></td>
              <td><select data-prod-cat="${i}" style="font-size:11px;padding:4px 6px;"><option value="V-control" ${cat === 'V-control' ? 'selected' : ''}>V-control</option><option value="Others" ${cat === 'Others' ? 'selected' : ''}>Others</option></select></td>
              <td>${esc(p.godown)}</td>
              <td class="mono"><strong>${p.stock} ${esc(p.unit)}</strong></td>
              <td><input data-phys-input="${i}" type="number" min="0" step="1" value="${hasPhys ? p.physicalQty : ''}" placeholder="Count" style="width:90px;padding:5px 7px;" /></td>
              <td class="mono" style="font-weight:700;color:${diff === null ? 'var(--text-muted)' : diff === 0 ? '#00B87C' : diff < 0 ? 'var(--danger)' : 'var(--warn)'};">${diff === null ? '—' : (diff > 0 ? '+' + diff : diff) + ' ' + esc(p.unit)}</td>
              <td><span class="badge ${badgeCls}">${esc(status)}</span></td>
              <td style="display:flex;gap:6px;flex-wrap:wrap;"><button class="btn btn-primary btn-sm" data-save-phys="${i}" type="button">Save</button><button class="btn btn-sm" data-del-prod="${i}" type="button" style="color:#F43F5E;border-color:rgba(244,63,94,0.4);">Delete</button></td>
            </tr>`;
          }).join('') || '<tr><td colspan="8" style="color:var(--text-muted);">No matching products. Upload Stock Items in Tally Prime Sync or switch category filter.</td></tr>'}</tbody>
        </table></div>
      </div>
    </div>`;
  }

  function renderWhatsApp() {
    if (!state.whatsappChats || !state.whatsappChats.length) {
      return `<div class="card" style="text-align:center;padding:30px;">
        <h3 style="margin:0 0 6px;font-size:15px;">WhatsApp Business Inbox</h3>
        <p style="font-size:13px;color:var(--text-muted);margin:0 0 12px;">No active chats yet. Load Demo Mode to preview sample conversations, or message dealers directly from <strong>Employees &amp; Dealers</strong>.</p>
        <button class="btn btn-primary btn-sm" data-jump="dealers" type="button">Open Employees &amp; Dealers</button>
      </div>`;
    }
    const chat = state.whatsappChats.find((c) => c.id === activeChatId) || state.whatsappChats[0];
    const dealer = state.dealers.find((d) => d.id === chat.dealerId);
    return `<div class="card"><div class="wa-layout"><div class="wa-list">${state.whatsappChats.map((c) => { const d = state.dealers.find((x) => x.id === c.dealerId); return `<button class="wa-item ${c.id === chat.id ? 'active' : ''}" data-wa-select="${c.id}" type="button"><strong>${esc(d ? d.name : c.dealerId)}</strong><br><small class="mono">Due: ${inr(d ? d.due : 0)}</small></button>`; }).join('')}</div>
      <div style="display:flex;flex-direction:column;gap:10px;"><div class="wa-thread">${(chat.messages || []).map((m) => `<div class="msg ${m.from}">${esc(m.text)}<div class="msg-meta">${esc(m.time)} ${m.receipt ? '✓✓ ' + m.receipt : ''}</div></div>`).join('')}</div>
      <form id="waSendForm" style="display:flex;gap:8px;"><input id="waInput" placeholder="Reply to ${esc(dealer ? dealer.name : 'dealer')}..." style="flex:1;"/><button class="btn btn-primary" type="submit">Send</button></form></div></div></div>`;
  }

  function renderTally() {
    const withPhone = state.dealers.filter((d) => window.TallyParser?.isValidPhone ? window.TallyParser.isValidPhone(d.phone) : String(d.phone || '').replace(/\D/g, '').length >= 10).length;
    const withGstin = state.dealers.filter((d) => window.TallyParser?.isValidGstin ? window.TallyParser.isValidGstin(d.gstin) : String(d.gstin || '').trim().length >= 15).length;
    const withAddr = state.dealers.filter((d) => window.TallyParser?.isValidAddress ? window.TallyParser.isValidAddress(d.address || d.city) : Boolean((d.address || d.city || '').trim())).length;
    const withDue = state.dealers.filter((d) => Number(d.due || 0) > 0).length;
    const step1Done = state.dealers.length > 0 && (withPhone > 0 || withGstin > 0);
    const step2Done = withDue > 0;

    let parsedHtml = '';
    if (lastParsedTally) {
      const validate = (l) => window.TallyParser?.validateDealer
        ? window.TallyParser.validateDealer(l)
        : { valid: !!(l.gstin && l.phone && (l.address || l.city)), missing: [] };

      const indexed = (lastParsedTally.ledgers || []).map((l, idx) => ({ l, idx, v: validate(l) }));
      const readyList = indexed.filter((x) => !x.l._skipped && x.v.valid);
      const incompleteList = indexed.filter((x) => !x.l._skipped && !x.v.valid);
      const skippedCount = indexed.filter((x) => x.l._skipped).length;

      const readyRows = readyList.length
        ? `<div style="margin-top:10px;border:1px solid rgba(0,184,124,0.35);border-radius:8px;padding:10px;background:rgba(0,184,124,0.05);">
            <div style="font-weight:700;margin-bottom:6px;color:#00B87C;font-size:12px;">✅ Ready to Load (${readyList.length} verified dealers — GSTIN + Phone + Address valid)</div>
            <div class="table-wrap" style="max-height:220px;overflow-y:auto;"><table>
              <thead><tr><th>Dealer</th><th>GSTIN</th><th>Phone</th><th>Address</th><th>Due</th><th>Due Date / Overdue</th></tr></thead>
              <tbody>${readyList.slice(0, 50).map(({ l }) => `<tr>
                <td><strong>${esc(l.name)}</strong>${l._autofilled ? ' <span class="badge b-info" style="font-size:9px;">AUTO-FILLED</span>' : ''}</td>
                <td class="mono" style="font-size:11px;">${esc(l.gstin)}</td>
                <td class="mono" style="font-size:11px;">${esc(l.phone)}</td>
                <td style="font-size:11px;">${esc(l.address || l.city)}</td>
                <td class="mono">${inr(l.due)}</td>
                <td class="mono" style="font-size:11px;">${l.dueDate ? esc(l.dueDate) : '—'} ${l.overdueDays > 0 ? `<span class="badge b-danger">${l.overdueDays}d</span>` : ''}</td>
              </tr>`).join('')}</tbody>
            </table></div>
          </div>`
        : (indexed.length ? `<div style="margin-top:10px;padding:12px;border-radius:10px;border:1px solid rgba(239,68,68,0.35);background:var(--danger-soft);color:var(--danger-text);font-size:12px;">No dealers are ready yet — every dealer in this file is missing required details (GSTIN, Phone, or Address). Fill them below or re-export Master.xml from Tally with contact &amp; GST details.</div>` : '');

      const incompleteRows = incompleteList.length
        ? `<div style="margin-top:10px;border:1px solid var(--accent-border);border-radius:10px;padding:12px;background:var(--accent-soft);">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
              <strong style="color:var(--text-primary);font-size:12px;">⚠ Incomplete / Blocked Dealers (${incompleteList.length}) — Fix manually, skip, or export CSV to update in Tally</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-sm" id="exportIncompleteCsvBtn" type="button">Export Incomplete CSV</button>
                <button class="btn btn-sm" id="skipAllIncompleteBtn" type="button">Skip All Incomplete</button>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;max-height:360px;overflow-y:auto;">
              ${incompleteList.map(({ l, idx, v }) => `
                <div style="border:1px solid var(--border-subtle);border-radius:10px;padding:10px;background:var(--bg-surface);">
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                    <div><strong>${esc(l.name)}</strong> <span class="mono" style="font-size:11px;color:var(--accent-primary);">Due: ${inr(l.due)}</span> ${l.dueDate ? `<small class="mono" style="color:var(--text-secondary);">· Due Date: ${esc(l.dueDate)}</small>` : ''} ${l.overdueDays > 0 ? `<span class="badge b-danger">${l.overdueDays}d overdue</span>` : ''}</div>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">${v.missing.map((m) => `<span class="badge b-danger" style="font-size:10px;">Missing: ${esc(m)}</span>`).join('')}</div>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:6px;align-items:center;">
                    <input data-fix-gstin="${idx}" value="${esc(l.gstin || '')}" placeholder="15-char GSTIN" style="padding:5px 7px;font-size:11px;" />
                    <input data-fix-phone="${idx}" value="${esc(l.phone || '')}" placeholder="10+ digit Phone" style="padding:5px 7px;font-size:11px;" />
                    <input data-fix-addr="${idx}" value="${esc(l.address || l.city || '')}" placeholder="Address / City" style="padding:5px 7px;font-size:11px;" />
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-primary btn-sm" data-fix-save="${idx}" type="button" style="flex:1;">Save</button>
                      <button class="btn btn-sm" data-fix-skip="${idx}" type="button">Skip</button>
                    </div>
                  </div>
                </div>`).join('')}
            </div>
          </div>`
        : '';

      const canCommit = readyList.length > 0 || (lastParsedTally.stockItems || []).length > 0;
      parsedHtml = `<div class="card" style="margin-top:12px;border-color:${canCommit ? 'var(--ok)' : 'var(--warn)'};">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <strong>${esc(lastParsedTally.format)}</strong> · <span class="mono">${esc(lastParsedTally.fileName)}</span> ${lastParsedTally.fileSize ? `(${(lastParsedTally.fileSize / 1024).toFixed(1)} KB)` : ''}<br/>
            <span class="mono" style="font-size:12px;">✅ ${readyList.length} Valid Dealers · ⚠ ${incompleteList.length} Incomplete · ⏭ ${skippedCount} Skipped · ${lastParsedTally.bills?.length || 0} Bills · ${lastParsedTally.stockItems.length} Stock Items</span>
          </div>
          ${canCommit ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="mergeTallyBtn" type="button">Accept &amp; Merge Valid Only (${readyList.length})</button>
            <button class="btn btn-sm" id="replaceTallyBtn" type="button">Replace With Valid Only (${readyList.length})</button>
          </div>` : ''}
        </div>
        ${readyRows}
        ${incompleteRows}
        ${lastParsedTally.warnings?.length ? `<div style="margin-top:8px;font-size:12px;color:var(--warn-text);">Warning: ${esc(lastParsedTally.warnings.join(' | '))}</div>` : ''}
        ${lastParsedTally.rawCount === 0 && lastParsedTally.rawPreview ? `<pre class="mono" style="margin-top:8px;font-size:11px;white-space:pre-wrap;word-break:break-all;background:var(--bg-elevated);border:1px solid var(--border-subtle);padding:10px;border-radius:10px;color:var(--text-secondary);">${esc(lastParsedTally.rawPreview)}</pre>` : ''}
      </div>`;
    }

    return `<div style="display:flex;flex-direction:column;gap:14px;">
      <!-- 2-Step Guided Workflow -->
      <div class="grid-2">
        <div class="card" style="border-left:3px solid ${step1Done ? '#00B87C' : '#F2A900'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:13px;">Step 1: Dealer Master List (Strict Check)</strong>
            <span class="badge ${step1Done ? 'b-ok' : 'b-warn'}">${step1Done ? 'LOADED' : 'REQUIRED FIRST'}</span>
          </div>
          <p style="margin:0 0 6px;font-size:12px;color:var(--text-muted);">Only dealers with valid <strong>GSTIN + Phone (10+ digits) + Address</strong> are auto-accepted. Missing details appear below to fill manually or skip.</p>
          <div class="mono" style="font-size:11px;color:#00B87C;">Current: ${state.dealers.length} dealers · ${withGstin} GSTIN · ${withPhone} phones · ${withAddr} addresses</div>
        </div>
        <div class="card" style="border-left:3px solid ${step2Done ? '#00B87C' : '#38BDF8'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:13px;">Step 2: Outstanding / Bills / Stock</strong>
            <span class="badge ${step2Done ? 'b-ok' : 'b-info'}">${step2Done ? 'SYNCED' : 'NEXT STEP'}</span>
          </div>
          <p style="margin:0 0 6px;font-size:12px;color:var(--text-muted);">Upload <strong>GrpSum.xml / .json / .xlsx</strong> or <strong>GrpBills.xml</strong>. Reads <strong>due amounts, due dates &amp; overdue days</strong> while auto-filling saved GSTIN, Phone &amp; Address.</p>
          <div class="mono" style="font-size:11px;color:#F2A900;">Current: ${withDue} dealers with dues loaded</div>
        </div>
      </div>

      <div class="card" style="border-left:3px solid #F43F5E;padding:12px 16px;">
        <strong style="font-size:12px;color:#F43F5E;">❌ Do NOT Upload:</strong>
        <span style="font-size:12px;color:var(--text-muted);"> Balance Sheet, Profit &amp; Loss (P&amp;L), Trial Balance, Cash Flow, Ratio Analysis, or Payroll reports — these are automatically blocked.</span>
      </div>

      <details class="disclosure">
        <summary><span>How to Export Required Input Files from Tally Prime (Step-by-Step)</span><span class="badge b-info">3 Files</span></summary>
        <div class="disclosure-body">
          <div class="table-wrap"><table>
            <thead><tr><th>Step</th><th>File Name / Report</th><th>Exact Tally Prime Path</th><th>Format</th><th>What App Reads</th></tr></thead>
            <tbody>
              <tr>
                <td><strong>1 (First)</strong></td>
                <td><strong>Dealer Master List</strong><br><small style="color:var(--text-muted);">Master.xml or Debtors Excel</small></td>
                <td class="mono" style="font-size:11px;">Gateway of Tally → Alt+E (Export) → Masters → Select <strong>Ledgers (Sundry Debtors)</strong> → Set Contact Details = Yes</td>
                <td><span class="badge b-ok">XML</span> / <span class="badge b-info">XLSX/CSV</span></td>
                <td>Dealer Name, <strong>15-char GSTIN</strong>, <strong>10+ digit Phone</strong>, <strong>Address / City</strong></td>
              </tr>
              <tr>
                <td><strong>2</strong></td>
                <td><strong>Group Outstandings / Bills</strong><br><small style="color:var(--text-muted);">GrpBills.xml / GrpSum.xml</small></td>
                <td class="mono" style="font-size:11px;">Gateway of Tally → Display More Reports → Statements of Accounts → Outstandings → <strong>Receivables</strong> (or Group Outstandings → Sundry Debtors) → Alt+E</td>
                <td><span class="badge b-ok">XML</span> / <span class="badge b-info">JSON/XLSX</span></td>
                <td>Pending Due ₹, <strong>Due Date</strong>, <strong>Overdue Days</strong> (auto-fills GSTIN/Phone/Address from Step 1)</td>
              </tr>
              <tr>
                <td><strong>3</strong></td>
                <td><strong>Stock Items Master</strong><br><small style="color:var(--text-muted);">StockItems.xml / Excel</small></td>
                <td class="mono" style="font-size:11px;">Gateway of Tally → Alt+E (Export) → Masters → <strong>Stock Items</strong> (with Closing Balance &amp; Godown)</td>
                <td><span class="badge b-ok">XML</span> / <span class="badge b-info">XLSX/CSV</span></td>
                <td>Product Name, SKU/HSN, Unit, Rate, <strong>Tally Closing Qty</strong>, Godown (for Physical Stock Audit)</td>
              </tr>
            </tbody>
          </table></div>
        </div>
      </details>

      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;"><div><h3 style="margin:0;font-size:15px;">Tally Prime Exchange Hub <span class="badge b-info mono">v6.5.0</span></h3><small style="color:var(--text-muted)">Strict validation: GSTIN + Phone + Address · Due Dates &amp; Overdue Days (.xml, .json, .xlsx, .xls, .csv)</small></div><div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn btn-sm" id="tallyLoadDemoBtn" type="button">${state.isDemoMode ? 'Exit Demo &amp; Clear' : '🎭 Load Demo Mode'}</button><button class="btn btn-sm" id="tallyClearAllBtn" type="button" style="color:#F43F5E;border-color:rgba(244,63,94,0.4);">🗑 Clear All Data</button><button class="btn btn-primary btn-sm" id="exportTallyXmlBtn" type="button">Export Tally XML</button></div></div>
        <label class="dropzone" style="display:block;margin-bottom:12px;"><input type="file" id="tallyFileInput" multiple style="display:none;"/><strong>Drop or Tap to Upload Tally Prime File(s)</strong><br/><small style="color:var(--text-muted);">Step 1: Master.xml (GSTIN/Phone/Address) → Step 2: GrpSum / GrpBills (Dues/Due Dates/Overdue)</small></label>
        <textarea id="tallyPasteArea" rows="3" style="width:100%;" placeholder="Or paste raw Tally Prime XML / JSON / CSV..."></textarea>
        <button class="btn btn-primary btn-sm" id="parsePastedBtn" style="margin-top:8px;" type="button">Parse &amp; Validate</button>${parsedHtml}</div>

      <div class="card" style="display:flex;flex-direction:column;gap:14px;border-left:3px solid var(--accent);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <h3 style="margin:0;font-size:15px;font-weight:700;">JSON Upsert &amp; Sync Pipeline</h3>
            <small style="color:var(--text-secondary);">No duplicates (matches ID → GSTIN → Dealer Name) · Explicit field mapping · Batched processing · Row-level error isolation · Reconciliation report.</small>
          </div>
          <span class="badge b-info">Direct Sync</span>
        </div>

        <div class="grid-3" style="align-items:end;">
          <div class="field">
            <label class="field-label" for="jsonSyncBatchSize">Batch Size</label>
            <select id="jsonSyncBatchSize">
              <option value="100">100 records / batch</option>
              <option value="150" selected>150 records / batch</option>
              <option value="250">250 records / batch</option>
            </select>
          </div>
          <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;min-height:44px;cursor:pointer;">
            <input type="checkbox" id="jsonSyncStrictChk" /> Require GSTIN + Phone + Address
          </label>
          <label class="btn" style="cursor:pointer;justify-content:center;">
            <input type="file" id="jsonSyncFileInput" accept=".json,application/json" style="display:none;" />
            Upload .json File
          </label>
        </div>

        <div class="field">
          <label class="field-label" for="jsonSyncPasteArea">Or Paste JSON Array</label>
          <textarea id="jsonSyncPasteArea" rows="3" style="width:100%;" placeholder='[{"dealer_name":"Shree Balaji Electricals","mobile_no":"9845012345","gst_no":"29ABCDE1234F1Z5","outstanding_balance":35000,"due_date":"29/12/2026"}]'></textarea>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button class="btn btn-primary btn-sm" id="jsonSyncRunBtn" type="button">Run JSON Upsert Sync</button>
          ${lastJsonSyncReport ? `<button class="btn btn-ghost btn-sm" id="jsonSyncClearReportBtn" type="button">Clear Report</button>` : ''}
          ${jsonSyncProgress ? `<span style="font-size:12px;color:var(--accent-text);font-weight:600;">Processing batch ${jsonSyncProgress.batchIndex}/${jsonSyncProgress.totalBatches} (${jsonSyncProgress.done}/${jsonSyncProgress.total})...</span>` : ''}
        </div>

        <details class="disclosure">
          <summary><span>Explicit Schema / Field Mapping Table</span><span style="font-size:11px;color:var(--text-secondary);">${Object.keys(window.JsonSyncPipeline?.FIELD_MAPPING || {}).length} columns</span></summary>
          <div class="disclosure-body">
            <div class="table-wrap"><table>
              <thead><tr><th>App Column</th><th>Accepted Incoming JSON Keys</th></tr></thead>
              <tbody>
                ${Object.entries(window.JsonSyncPipeline?.FIELD_MAPPING || {}).map(([col, aliases]) => `<tr><td><strong>${esc(col)}</strong></td><td style="font-size:12px;color:var(--text-secondary);">${aliases.map(esc).join(', ')}</td></tr>`).join('')}
              </tbody>
            </table></div>
          </div>
        </details>

        ${lastJsonSyncReport ? `
          <div style="padding:14px;border-radius:12px;background:var(--bg-elevated);border:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <strong style="font-size:14px;">Reconciliation Check Report</strong>
              <small style="color:var(--text-secondary);">${lastJsonSyncReport.totalBatches} batch(es) · ${lastJsonSyncReport.batchSize}/batch · ${lastJsonSyncReport.durationMs} ms</small>
            </div>
            <div class="grid-4">
              <div><div class="kpi-label">Received</div><div class="kpi-num" style="font-size:20px;">${lastJsonSyncReport.totalReceived}</div></div>
              <div><div class="kpi-label">Inserted</div><div class="kpi-num" style="font-size:20px;color:var(--ok-text);">${lastJsonSyncReport.inserted}</div></div>
              <div><div class="kpi-label">Updated</div><div class="kpi-num" style="font-size:20px;color:var(--accent-text);">${lastJsonSyncReport.updated}</div></div>
              <div><div class="kpi-label">Failed</div><div class="kpi-num" style="font-size:20px;color:${lastJsonSyncReport.failed > 0 ? 'var(--danger-text)' : 'var(--text-primary)'};">${lastJsonSyncReport.failed}</div></div>
            </div>
            <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;padding-top:8px;border-top:1px solid var(--border-subtle);">
              <span>Source File Outstanding: <strong>${inr(lastJsonSyncReport.sourceTotalOutstanding)}</strong></span>
              <span>App Total Outstanding: <strong>${inr(lastJsonSyncReport.syncedTotalOutstanding)}</strong></span>
              <span>Unchanged: <strong>${lastJsonSyncReport.unchanged}</strong></span>
            </div>
            ${lastJsonSyncReport.unmappedKeys?.length ? `<div style="font-size:12px;color:var(--warn-text);">Unmapped JSON keys detected (not silently dropped): <strong>${lastJsonSyncReport.unmappedKeys.map(esc).join(', ')}</strong></div>` : ''}
            ${lastJsonSyncReport.errors?.length ? `
              <div style="display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--border-subtle);">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                  <strong style="font-size:13px;color:var(--danger-text);">Row-Level Error Log (${lastJsonSyncReport.errors.length})</strong>
                  <button class="btn btn-sm" id="jsonSyncDownloadErrBtn" type="button">Download Error CSV</button>
                </div>
                <div class="table-wrap"><table>
                  <thead><tr><th>Row #</th><th>Identifier</th><th>Field</th><th>Reason</th></tr></thead>
                  <tbody>
                    ${lastJsonSyncReport.errors.slice(0, 50).map((er) => `<tr><td>${er.rowIndex}</td><td><strong>${esc(er.rowId)}</strong></td><td>${esc(er.field)}</td><td style="color:var(--danger-text);">${esc(er.reason)}</td></tr>`).join('')}
                  </tbody>
                </table></div>
              </div>` : `<div style="font-size:12px;color:var(--ok-text);font-weight:600;">Zero row errors — all records synced cleanly.</div>`}
          </div>` : ''}
      </div>
    </div>`;
  }

  function renderMonthClose() {
    if (activeRoleId !== 'owner') {
      return `<div class="card"><strong style="color:#F43F5E;">🔒 Owner Only</strong><p style="font-size:13px;color:var(--text-muted);margin:6px 0 0;">Month-End Closeout &amp; Archive Reset is restricted to the Owner account.</p></div>`;
    }
    const sum = window.MonthClose ? window.MonthClose.computeSummary(state) : { dealersCount: 0, productsCount: 0, totalDue: 0, ordersCount: 0, orderTotal: 0, toursCount: 0, tourClaimTotal: 0, ticketsCount: 0, electriciansCount: 0, plannerCount: 0 };
    const closed = state.closedMonths || [];

    return `<div style="display:flex;flex-direction:column;gap:14px;">
      <section class="grid-4">
        <div class="card" style="border-left:3px solid #00B87C;"><div class="kpi-label">Kept Permanently — Dealers</div><div class="kpi-value mono">${sum.dealersCount}</div><div class="kpi-sub">Names, phones, GSTIN kept</div></div>
        <div class="card" style="border-left:3px solid #00B87C;"><div class="kpi-label">Kept Permanently — Stock SKUs</div><div class="kpi-value mono">${sum.productsCount}</div><div class="kpi-sub">Master stock list kept</div></div>
        <div class="card" style="border-left:3px solid #F2A900;"><div class="kpi-label">Cleared — Orders &amp; Tours</div><div class="kpi-value mono">${sum.ordersCount} / ${sum.toursCount}</div><div class="kpi-sub">Orders ${inr(sum.orderTotal)} · Claims ${inr(sum.tourClaimTotal)}</div></div>
        <div class="card" style="border-left:3px solid #F43F5E;"><div class="kpi-label">Cleared — Tickets / Elec / Plan</div><div class="kpi-value mono">${sum.ticketsCount} / ${sum.electriciansCount} / ${sum.plannerCount}</div><div class="kpi-sub">Archived into PDF first</div></div>
      </section>

      <div class="card">
        <h3 style="margin:0 0 6px;font-size:15px;">Month-End Closeout &amp; Storage Reset (Owner Only)</h3>
        <small style="color:var(--text-muted);display:block;margin-bottom:14px;">Generate <strong>one complete monthly PDF</strong>, print or send it directly to your <strong>Owner WhatsApp</strong>, then approve below to clear monthly records and start next month fresh. <strong>Dealers and Stock master lists are kept permanently.</strong></small>
        <div class="grid-2" style="margin-bottom:14px;">
          <div>
            <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px;">Month / Period Label</label>
            <input id="mcMonthLabel" value="${esc(monthCloseLabel)}" placeholder="e.g. December 2026" style="width:100%;" />
          </div>
          <div>
            <label style="font-size:11px;color:var(--text-muted);display:block;margin-bottom:4px;">Owner WhatsApp Number (for Archive PDF)</label>
            <div style="display:flex;gap:8px;">
              <input id="mcOwnerWa" value="${esc(state.ownerWhatsApp || '')}" placeholder="e.g. 919845012345" style="flex:1;" />
              <button class="btn btn-sm" id="mcSaveWaBtn" type="button">Save</button>
            </div>
          </div>
        </div>

        <div class="triage-bar">
          <div class="triage-row">
            <div><strong>Step 1 — Print / Save Complete Monthly PDF</strong><br/><small style="color:var(--text-muted);">Includes KPIs, Orders, Tours/TA/DA, Physical Stock Variance, Dealer Dues, Tickets, Electricians &amp; Planner.</small></div>
            <button class="btn btn-sm" id="mcPrintPdfBtn" type="button">🖨 Print / Save Monthly PDF</button>
          </div>
          <div class="triage-row">
            <div><strong>Step 2 — Send Monthly PDF to Owner WhatsApp</strong><br/><small style="color:var(--text-muted);">${monthCloseSentAt ? `Last sent: ${esc(monthCloseSentAt)}` : 'Attaches full multi-page PDF on mobile/tablet (downloads + opens WhatsApp on desktop).'}</small></div>
            <button class="btn btn-sm" id="mcSendWaBtn" type="button" style="background:#00B87C;color:#05140E;border-color:#00B87C;font-weight:700;">WhatsApp PDF to Owner</button>
          </div>
          <div class="triage-row" style="flex-direction:column;align-items:flex-start;gap:10px;border-color:rgba(244,63,94,0.45);">
            <div><strong>Step 3 — Owner Approval &amp; Reset for New Month</strong><br/><small style="color:var(--text-muted);">Clears Orders, Tours, Tickets, Chats, Electricians, Planner &amp; audit counts. <strong>Keeps Dealers &amp; Stock permanently.</strong></small></div>
            <label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;">
              <input type="checkbox" id="mcApproveChk" ${monthCloseApproved ? 'checked' : ''} />
              <span>I approve — the monthly PDF has been saved / sent to my WhatsApp.</span>
            </label>
            <button class="btn btn-sm" id="mcApproveResetBtn" type="button" ${monthCloseApproved ? '' : 'disabled'} style="background:rgba(244,63,94,0.18);color:#F43F5E;border-color:rgba(244,63,94,0.5);font-weight:700;">✓ Approve &amp; Close Month (Keep Dealers &amp; Stock)</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px;">Closed Months Archive Log</h3>
        ${closed.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Month</th><th>Closed At</th><th>Orders Cleared</th><th>Tours Cleared</th><th>Dealers Kept</th><th>Stock Kept</th></tr></thead>
          <tbody>${closed.map((c) => `<tr><td><strong>${esc(c.month)}</strong></td><td class="mono">${esc(c.closedAt)}</td><td class="mono">${c.ordersCleared}</td><td class="mono">${c.toursCleared}</td><td class="mono" style="color:#00B87C;">${c.dealersKept}</td><td class="mono" style="color:#00B87C;">${c.stockKept}</td></tr>`).join('')}</tbody>
        </table></div>` : `<div style="font-size:12px;color:var(--text-muted);">No months closed yet. Closed archive records will appear here.</div>`}
      </div>
    </div>`;
  }

  function renderElectricians() {
    return `<div class="card" style="margin-bottom:12px;"><h3 style="margin:0 0 10px;font-size:15px;">+ Register New Electrician (Separate from Dealers)</h3>
      <form id="elecForm" class="grid-4"><input name="name" required placeholder="Electrician Name"/><input name="phone" required placeholder="Mobile"/><input name="place" required placeholder="Village / Taluk / PIN"/><button class="btn btn-primary" type="submit">+ Add Electrician</button></form></div>
      <div class="grid-3">${state.electricians.map((e) => `<div class="card"><strong>${esc(e.name)}</strong><div style="font-size:12px;color:var(--text-muted);margin-top:4px;">${esc(e.area)} · ${esc(e.phone)}</div><div style="font-size:12px;margin-top:4px;">${esc(e.specialty)} · Added by ${esc(e.addedBy || 'Team')}</div></div>`).join('')}</div>`;
  }

  function renderService() {
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px;">Service Tickets</h3>${state.tickets.map((t, i) => `<div class="triage-row" style="margin-bottom:8px;"><div><span class="mono" style="color:#F2A900;">${esc(t.id)}</span> · <strong>${esc(t.dealer)}</strong> — ${esc(t.issue)}</div><div style="display:flex;gap:8px;align-items:center;"><span class="badge ${t.status === 'Resolved' ? 'b-ok' : 'b-warn'}">${esc(t.status)}</span>${t.status !== 'Resolved' ? `<button class="btn btn-sm" data-resolve-tkt="${i}" type="button">Resolve</button>` : ''}</div></div>`).join('')}</div>`;
  }

  function renderTeam() {
    return `<div style="display:flex;flex-direction:column;gap:14px;">
      <div class="card" style="border-left:3px solid #F2A900;">
        <h3 style="margin:0 0 6px;font-size:15px;">Assign Employee Account (User ID &amp; Password)</h3>
        <small style="color:var(--text-muted);display:block;margin-bottom:12px;">Create login credentials for your field staff, accounts, or godown manager. They can sign in via the top-right <strong>Login</strong> button.</small>
        <form id="createStaffForm" class="grid-4">
          <input name="name" required placeholder="Employee Name (e.g. Anand K)" />
          <input name="userId" required placeholder="User ID / Email (e.g. anand@nm)" />
          <input name="password" required placeholder="Password (min 4 chars)" minlength="4" />
          <select name="role">
            <option value="sales">Field Sales Executive</option>
            <option value="accounts">Accounts Desk</option>
            <option value="store">Godown Manager</option>
          </select>
          <button class="btn btn-primary" type="submit">+ Create Staff Login</button>
        </form>
      </div>

      <div class="card">
        <h3 style="margin:0 0 12px;font-size:15px;">🔒 Staff Accounts &amp; Credentials (Owner Only)</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Role</th><th>User ID</th><th>Password / PIN</th><th>Actions</th></tr></thead>
          <tbody>${state.roles.map((r, idx) => {
            const passDisplay = r.password || r.pin || '••••';
            const uidDisplay = r.userId || r.id;
            return `<tr>
              <td><strong>${esc(r.name)}</strong></td>
              <td>${esc(r.label)}</td>
              <td class="mono">${esc(uidDisplay)}</td>
              <td class="mono">${revealedPins[r.id] ? esc(passDisplay) : '••••••'}</td>
              <td style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-sm" data-toggle-pin="${esc(r.id)}" type="button">${revealedPins[r.id] ? 'Mask' : 'Reveal'}</button>
                <button class="btn btn-sm" data-wa-cred="${idx}" type="button" style="background:rgba(0,184,124,0.16);color:#00B87C;border-color:rgba(0,184,124,0.4);">Share WA</button>
                ${r.id !== 'owner' ? `<button class="btn btn-sm" data-del-staff="${idx}" type="button" style="color:var(--danger);">Delete</button>` : ''}
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>
      </div>

      <div class="card" style="border-left:3px solid #F43F5E;">
        <h3 style="margin:0 0 6px;font-size:15px;color:#F43F5E;">Reset / Clear All App Data</h3>
        <small style="color:var(--text-muted);display:block;margin-bottom:12px;">Use this to wipe demo/old local data before uploading fresh Tally Prime files.</small>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-sm" id="clearBlankDataBtn" type="button" style="background:rgba(244,63,94,0.15);color:#F43F5E;border-color:rgba(244,63,94,0.45);font-weight:600;">🗑 Clear All Dealers, Stock &amp; Orders (Blank)</button>
          <button class="btn btn-sm" id="resetDefaultDataBtn" type="button">↺ Reset to Default Sample Data</button>
        </div>
      </div>
    </div>`;
  }

  function renderPlanner() {
    return `<div class="card"><h3 style="margin:0 0 12px;font-size:15px;">In-App Planner Calendar</h3>${state.plannerEvents.map((ev) => `<div class="triage-row" style="margin-bottom:8px;"><div><div class="mono" style="font-size:12px;color:#F2A900;">${esc(ev.date)} · ${esc(ev.time)}</div><strong>${esc(ev.title)}</strong></div><span class="badge b-info">${esc(ev.type)}</span></div>`).join('')}</div>`;
  }

  function bindViewEvents(root) {
    root.querySelectorAll('[data-jump]').forEach((b) => b.onclick = () => { if (canAccess(b.dataset.jump)) { activeView = b.dataset.jump; renderAll(); } });
    root.querySelectorAll('[data-triage-resolve]').forEach((b) => b.onclick = () => { state.triageItems.splice(Number(b.dataset.triageResolve), 1); saveState(); renderAll(); toast('Decision logged.'); });
    root.querySelector('#toggleExisting')?.addEventListener('click', () => { draftIsNewDealer = false; renderAll(); });
    root.querySelector('#toggleNewDealer')?.addEventListener('click', () => { draftIsNewDealer = true; renderAll(); });
    root.querySelector('#addLineBtn')?.addEventListener('click', () => { draftOrderLines.push({ sku: 'VC-MCB-32P', qty: 5 }); renderAll(); });
    root.querySelectorAll('[data-ln-sku]').forEach((el) => el.onchange = () => { draftOrderLines[Number(el.dataset.lnSku)].sku = el.value; renderAll(); });
    root.querySelectorAll('[data-ln-qty]').forEach((el) => el.oninput = () => { draftOrderLines[Number(el.dataset.lnQty)].qty = Math.max(1, Number(el.value) || 1); });
    root.querySelectorAll('[data-ln-del]').forEach((el) => el.onclick = () => { if (draftOrderLines.length > 1) { draftOrderLines.splice(Number(el.dataset.lnDel), 1); renderAll(); } });
    function getDraftOrderObject() {
      const form = root.querySelector('#orderForm');
      const fd = form ? new FormData(form) : new FormData();
      const lines = draftOrderLines.map((l) => {
        const p = state.products.find((x) => x.sku === l.sku);
        return { name: p ? p.name : l.sku, qty: Number(l.qty || 1), price: p ? Number(p.price || 0) : 0 };
      });
      if (draftIsNewDealer) {
        return {
          id: 'DRAFT', dealer: String(fd.get('newName') || 'New Dealer'),
          gstin: String(fd.get('newGstin') || 'Pending'), phone: String(fd.get('newPhone') || ''),
          place: String(fd.get('newPlace') || ''), isNewDealer: true,
          lines, takenBy: currentRole().name, status: 'Draft', date: new Date().toISOString().slice(0, 10)
        };
      }
      const d = state.dealers.find((x) => x.id === fd.get('dealerId')) || state.dealers[0];
      return {
        id: 'DRAFT', dealer: d ? d.name : 'Dealer', gstin: d ? d.gstin : 'Pending',
        phone: d ? d.phone : '', place: d ? `${d.city || ''} ${d.pin || ''}`.trim() : '',
        isNewDealer: false, lines, takenBy: currentRole().name, status: 'Draft', date: new Date().toISOString().slice(0, 10)
      };
    }

    root.querySelector('#orderProdSearch')?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      orderProductQuery = e.target.value;
      renderAll();
      const ni = document.getElementById('orderProdSearch');
      if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (_) {} }
    });
    root.querySelector('#stockProdSearch')?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      stockSearchQuery = e.target.value;
      renderAll();
      const ni = document.getElementById('stockProdSearch');
      if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (_) {} }
    });
    root.querySelector('#fmtA4Btn')?.addEventListener('click', () => { orderFormat = 'A4'; renderAll(); });
    root.querySelector('#fmtA5Btn')?.addEventListener('click', () => { orderFormat = 'A5'; renderAll(); });
    root.querySelector('#ordFmtA4')?.addEventListener('click', () => { orderFormat = 'A4'; renderAll(); });
    root.querySelector('#ordFmtA5')?.addEventListener('click', () => { orderFormat = 'A5'; renderAll(); });

    root.querySelector('#printPdfBtn')?.addEventListener('click', () => {
      window.OrderPDF.printOrder(getDraftOrderObject(), orderFormat);
      toast(`Opened ${orderFormat} Print / Save PDF view.`);
    });
    root.querySelector('#waOrderBtn')?.addEventListener('click', () => {
      window.OrderPDF.shareWhatsAppPDF(getDraftOrderObject(), orderFormat, toast);
    });
    root.querySelectorAll('[data-pdf-ord]').forEach((b) => b.onclick = () => {
      const o = state.orders[Number(b.dataset.pdfOrd)];
      window.OrderPDF.printOrder(o, orderFormat);
    });
    root.querySelectorAll('[data-wapdf-ord]').forEach((b) => b.onclick = () => {
      const o = state.orders[Number(b.dataset.wapdfOrd)];
      window.OrderPDF.shareWhatsAppPDF(o, orderFormat, toast);
    });
    root.querySelector('#orderForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const lines = draftOrderLines.map((l) => { const p = state.products.find((x) => x.sku === l.sku); return { name: p ? p.name : l.sku, qty: Number(l.qty || 1), price: p ? Number(p.price || 0) : 0 }; });
      const amt = Math.round(lines.reduce((s, l) => s + l.qty * l.price, 0) * 1.18);
      let dName = '', gstin = '', phone = '', place = '';
      if (draftIsNewDealer) {
        dName = fd.get('newName'); gstin = fd.get('newGstin'); phone = fd.get('newPhone'); place = fd.get('newPlace');
        state.dealers.unshift({ id: 'D-' + (100 + state.dealers.length + 1), name: dName, city: place, pin: '', phone, gstin, creditLimit: 300000, due: 0, overdueDays: 0, risk: 'Healthy', assignedEmployee: currentRole().name });
      } else {
        const d = state.dealers.find((x) => x.id === fd.get('dealerId')) || state.dealers[0];
        dName = d ? d.name : 'Dealer'; gstin = d ? d.gstin : ''; phone = d ? d.phone : ''; place = d ? `${d.city || ''} ${d.pin || ''}`.trim() : '';
      }
      state.orders.unshift({ id: 'ORD-' + (2600 + state.orders.length + 1), dealer: dName, gstin, phone, place, isNewDealer: draftIsNewDealer, items: `${lines.length} line(s)`, lines, amount: amt, takenBy: currentRole().name, stage: 'Order Placed', status: 'Pending Approval', date: new Date().toISOString().slice(0, 10) });
      saveState(); activeView = 'orders'; renderAll(); toast('Order submitted! Tap PDF or WA PDF to share.');
    });
    root.querySelectorAll('[data-approve-ord]').forEach((b) => b.onclick = () => { state.orders[Number(b.dataset.approveOrd)].status = 'Approved'; saveState(); renderAll(); toast('Order approved!'); });
    root.querySelectorAll('[data-advance-order]').forEach((b) => b.onclick = () => { const o = state.orders[Number(b.dataset.advanceOrder)]; const k = state.orderStages.indexOf(o.stage); if (k < 4) { o.stage = state.orderStages[k + 1]; saveState(); renderAll(); toast(`${o.id} → ${o.stage}`); } });
    root.querySelector('#cyc15')?.addEventListener('click', () => { state.claimCycle = '15d'; if (draftTourDay > 15) draftTourDay = 1; saveState(); renderAll(); });
    root.querySelector('#cyc30')?.addEventListener('click', () => { state.claimCycle = '30d'; saveState(); renderAll(); });
    root.querySelector('#tourStartDateInput')?.addEventListener('change', (e) => {
      const val = String(e.target.value || '').trim();
      if (!val) return;
      state.tourStartDate = val;
      saveState();
      renderAll();
      toast(`D1 start date set to ${fmtDDMMYY(val)} — all follow-up dates updated.`);
    });
    root.querySelector('#ownerRatesForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (activeRoleId !== 'owner') return toast('Only Owner can update fixed allowance rates.');
      const fd = new FormData(e.target);
      state.allowanceRates = {
        taPerKm: Math.max(0, Number(fd.get('taPerKm') || 0)),
        daWithoutStay: Math.max(0, Number(fd.get('daWithoutStay') || 0)),
        daWithStay: Math.max(0, Number(fd.get('daWithStay') || 0)),
        fixedLodgeCost: Math.max(0, Number(fd.get('fixedLodgeCost') || 0))
      };
      draftIntervals.forEach((iv) => {
        if (iv.halt) iv.lodging = state.allowanceRates.fixedLodgeCost;
      });
      saveState();
      renderAll();
      toast('Saved fixed allowance rates (TA, DA With/Without Stay, Lodge).');
    });
    root.querySelectorAll('[data-tour-day]').forEach((b) => b.onclick = () => { draftTourDay = Number(b.dataset.tourDay); renderAll(); });
    root.querySelector('#loadScenarioTourBtn')?.addEventListener('click', () => {
      const fixedLodge = getRates().fixedLodgeCost;
      draftIntervals = [
        { slot: 'Morning (09:00–12:30)', from: 'Kalaburagi', to: 'Jewargi', km: 42, dealers: 'Morning Jewargi Dealers', halt: false, lodgeName: '', lodgePhone: '', lodging: 0, stampedAt: '' },
        { slot: 'Afternoon (13:30–17:00)', from: 'Jewargi', to: 'Sindagi', km: 56, dealers: 'Afternoon Sindagi Dealers', halt: false, lodgeName: '', lodgePhone: '', lodging: 0, stampedAt: '' },
        { slot: 'Night Halt / Lodge', from: 'Sindagi', to: 'Vijayapura (Bijapur)', km: 60, dealers: 'Evening Vijayapura Dealers', halt: true, lodgeName: 'Hotel Pearl Residency', lodgePhone: '+91 83522 50444', lodging: fixedLodge, stampedAt: '' }
      ];
      renderAll();
      toast('Loaded example multi-interval day: Kalaburagi → Jewargi → Sindagi → Bijapur!');
    });
    root.querySelector('#addIntervalBtn')?.addEventListener('click', () => {
      const prev = draftIntervals[draftIntervals.length - 1];
      draftIntervals.push({ slot: 'Afternoon (13:30–17:00)', from: prev?.to || '', to: '', km: 0, dealers: '', halt: false, lodgeName: '', lodging: 0, stampedAt: '' });
      renderAll();
    });
    root.querySelectorAll('[data-rm-iv]').forEach((b) => b.onclick = () => { draftIntervals.splice(Number(b.dataset.rmIv), 1); renderAll(); });
    root.querySelectorAll('[data-stamp-iv]').forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.stampIv);
      draftIntervals[idx].stampedAt = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      renderAll();
      toast(`Stamped Stop #${idx + 1} at ${draftIntervals[idx].stampedAt}`);
    });
    root.querySelectorAll('[data-iv-field]').forEach((el) => {
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        const idx = Number(el.dataset.ivIdx);
        const f = el.dataset.ivField;
        if (f === 'lodging' && activeRoleId !== 'owner') {
          toast('Lodging cost is fixed by Employer and cannot be edited.');
          return;
        }
        draftIntervals[idx][f] = (f === 'km' || f === 'lodging') ? Number(el.value || 0) : el.value;
      });
    });

    // Inline Google Maps / Pre-loaded Pan-India autocomplete on every From & To input
    root.querySelectorAll('[data-ac-input]').forEach((inp) => {
      const key = inp.dataset.acInput;
      const list = root.querySelector(`[data-ac-list="${key}"]`);
      if (!list || !window.IndiaPlaces?.suggestPlaces) return;
      let timer = null;
      const renderItems = (items) => {
        if (!items.length) {
          list.innerHTML = `<div style="padding:10px;font-size:12px;color:var(--text-secondary);">No matches found — keep typing or enter a 6-digit PIN.</div>`;
          list.style.display = 'block';
          return;
        }
        list.innerHTML = items.map((it, i) => `
          <button type="button" class="place-ac-item" data-ac-pick="${i}">
            <div class="place-ac-main">
              <div class="place-ac-title">${esc(it.label)}</div>
              <div class="place-ac-sub">${esc(it.sub)}</div>
            </div>
            <span class="place-ac-src">${esc(it.source)}</span>
          </button>`).join('');
        list.style.display = 'block';
        list.querySelectorAll('[data-ac-pick]').forEach((btn) => {
          btn.onmousedown = (ev) => {
            ev.preventDefault();
            const chosen = items[Number(btn.dataset.acPick)];
            if (!chosen) return;
            inp.value = chosen.value;
            const idx = Number(inp.dataset.ivIdx);
            const f = inp.dataset.ivField;
            if (draftIntervals[idx]) draftIntervals[idx][f] = chosen.value;
            list.style.display = 'none';
            toast(`${f === 'from' ? 'From' : 'To'}: ${chosen.label}`);
            autoCalcKm(idx);
          };
        });
      };
      const trigger = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const items = await window.IndiaPlaces.suggestPlaces(inp.value);
          renderItems(items);
        }, 160);
      };
      inp.addEventListener('focus', trigger);
      inp.addEventListener('input', trigger);
      inp.addEventListener('blur', () => {
        setTimeout(() => { list.style.display = 'none'; }, 180);
        const idx = Number(inp.dataset.ivIdx);
        autoCalcKm(idx);
      });
    });

    async function autoCalcKm(idx) {
      const iv = draftIntervals[idx];
      if (!iv || !window.IndiaPlaces?.estimateRoadKm) return;
      if (!iv.from || !iv.to) return;
      const pairKey = `${String(iv.from).trim().toLowerCase()}|${String(iv.to).trim().toLowerCase()}`;
      if (iv._lastKmPair === pairKey && Number(iv.km) > 0) return;
      iv._lastKmPair = pairKey;
      const res = await window.IndiaPlaces.estimateRoadKm(iv.from, iv.to);
      if (!res || !Number.isFinite(res.km)) return;
      iv.km = res.km;
      iv.kmSource = res.source;
      const kmInp = root.querySelector(`[data-km-input="${idx}"]`);
      if (kmInp) kmInp.value = res.km;
      const srcEl = root.querySelector(`[data-km-src="${idx}"]`);
      if (srcEl) {
        srcEl.textContent = res.source;
        srcEl.style.color = 'var(--accent-text)';
      }
      if (draftTaAmount === '') {
        const rates = getRates();
        const totalKm = draftIntervals.reduce((s, x) => s + Number(x.km || 0), 0);
        const autoTa = Math.round(totalKm * rates.taPerKm);
        const taInp = root.querySelector('#taAmountInput');
        if (taInp) taInp.value = autoTa;
        const hasStay = draftIntervals.some((x) => !!x.halt);
        const daVal = hasStay ? rates.daWithStay : rates.daWithoutStay;
        const lodgeVal = draftIntervals.reduce((s, x) => s + (x.halt ? Number(x.lodging || rates.fixedLodgeCost) : 0), 0);
        const sumEl = root.querySelector('#draftClaimSummary');
        if (sumEl) sumEl.textContent = `TA ${inr(autoTa)} + DA ${inr(daVal)} + Lodge ${inr(lodgeVal)}`;
      }
      toast(`Auto KM: ${res.km} km (${res.source})`);
    }

    // Dealer Multi-Select Checkbox Picker + Inline Add New Dealer
    root.querySelectorAll('[data-dp-toggle]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        if (ev.target?.dataset?.dpRemove != null) return;
        const idx = btn.dataset.dpToggle;
        const pop = root.querySelector(`[data-dp-pop="${idx}"]`);
        if (!pop) return;
        const willOpen = pop.style.display !== 'flex';
        root.querySelectorAll('.dealer-pick-pop').forEach((p) => { p.style.display = 'none'; });
        pop.style.display = willOpen ? 'flex' : 'none';
        if (willOpen) {
          const s = root.querySelector(`[data-dp-search="${idx}"]`);
          if (s) setTimeout(() => s.focus(), 40);
        }
      });
    });
    root.querySelectorAll('[data-dp-remove]').forEach((x) => {
      x.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const idx = Number(x.dataset.dpRemove);
        const nm = x.dataset.dpName;
        const iv = draftIntervals[idx];
        if (!iv) return;
        iv.dealers = String(iv.dealers || '').split(',').map((s) => s.trim()).filter((s) => s && s.toLowerCase() !== nm.toLowerCase()).join(', ');
        renderAll();
      });
    });
    root.querySelectorAll('[data-dp-close]').forEach((b) => {
      b.addEventListener('click', () => {
        const pop = root.querySelector(`[data-dp-pop="${b.dataset.dpClose}"]`);
        if (pop) pop.style.display = 'none';
      });
    });
    root.querySelectorAll('[data-dp-search]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = inp.dataset.dpSearch;
        const q = inp.value.trim().toLowerCase();
        root.querySelectorAll(`[data-dp-list="${idx}"] .dealer-pick-opt`).forEach((row) => {
          row.style.display = (!q || (row.dataset.dpOptName || '').includes(q)) ? 'flex' : 'none';
        });
      });
    });
    root.querySelectorAll('[data-dp-chk]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const idx = Number(chk.dataset.dpChk);
        const iv = draftIntervals[idx];
        if (!iv) return;
        const cur = String(iv.dealers || '').split(',').map((s) => s.trim()).filter(Boolean);
        if (chk.checked) {
          if (!cur.some((s) => s.toLowerCase() === chk.value.toLowerCase())) cur.push(chk.value);
        } else {
          const i = cur.findIndex((s) => s.toLowerCase() === chk.value.toLowerCase());
          if (i >= 0) cur.splice(i, 1);
        }
        iv.dealers = cur.join(', ');
        const trig = root.querySelector(`[data-dp-toggle="${idx}"]`);
        if (trig) {
          trig.innerHTML = cur.length
            ? cur.map((nm) => `<span class="dealer-chip">${esc(nm)}</span>`).join('')
            : `<span style="color:var(--text-secondary);font-size:13px;">Select or add dealers...</span>`;
        }
      });
    });
    root.querySelectorAll('[data-dp-new-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const box = root.querySelector(`[data-dp-new-box="${btn.dataset.dpNewToggle}"]`);
        if (box) box.style.display = box.style.display === 'flex' ? 'none' : 'flex';
      });
    });
    root.querySelectorAll('[data-dp-new-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.dpNewSave);
        const gstin = (root.querySelector(`[data-dp-new-gstin="${idx}"]`)?.value || '').trim().toUpperCase();
        const phone = (root.querySelector(`[data-dp-new-phone="${idx}"]`)?.value || '').trim();
        const name = (root.querySelector(`[data-dp-new-name="${idx}"]`)?.value || '').trim();
        const city = (root.querySelector(`[data-dp-new-city="${idx}"]`)?.value || '').trim();
        const gstOk = /^[0-9A-Z]{15}$/.test(gstin);
        const digits = phone.replace(/\D/g, '');
        if (!gstOk) return toast('Enter a valid 15-character GST Number first (mandatory).');
        if (digits.length < 10) return toast('Enter a valid Phone / Mobile Number with 10+ digits (mandatory).');
        if (!name) return toast('Enter the Dealer Name (mandatory).');
        const exists = state.dealers.find((d) => d.name.toLowerCase() === name.toLowerCase());
        if (!exists) {
          state.dealers.unshift({
            id: 'D-' + (100 + state.dealers.length + 1),
            name, phone, gstin, address: city || draftIntervals[idx]?.to || '', city: city || draftIntervals[idx]?.to || '',
            pin: '', creditLimit: 300000, due: 0, dueDate: '', overdueDays: 0, risk: 'Healthy',
            assignedEmployee: activeRoleId === 'sales' ? currentRole().name : (state.employeesList[0] || 'Rakesh Gowda'),
            isNewDealer: true
          });
        }
        const cur = String(draftIntervals[idx]?.dealers || '').split(',').map((s) => s.trim()).filter(Boolean);
        if (!cur.some((s) => s.toLowerCase() === name.toLowerCase())) cur.push(name);
        if (draftIntervals[idx]) draftIntervals[idx].dealers = cur.join(', ');
        saveState();
        renderAll();
        toast(`Added & ticked "${name}"!`);
      });
    });

    // Google Maps / Pre-loaded Lodge autocomplete + auto-fill Mobile/Phone
    root.querySelectorAll('[data-lodge-input]').forEach((inp) => {
      const idx = Number(inp.dataset.lodgeInput);
      const list = root.querySelector(`[data-lodge-list="${idx}"]`);
      if (!list || !window.IndiaPlaces?.suggestLodges) return;
      let timer = null;
      const renderLodges = (items) => {
        if (!items.length) {
          list.innerHTML = `<div style="padding:10px;font-size:12px;color:var(--text-secondary);">No lodges matched — keep typing or enter manually.</div>`;
          list.style.display = 'block';
          return;
        }
        list.innerHTML = items.map((it, i) => `
          <button type="button" class="place-ac-item" data-lodge-pick="${i}">
            <div class="place-ac-main">
              <div class="place-ac-title">${esc(it.name)}</div>
              <div class="place-ac-sub">${esc(it.city || '')}${it.phone ? ' · ' + esc(it.phone) : ''}</div>
            </div>
            <span class="place-ac-src">${esc(it.source || 'Maps')}</span>
          </button>`).join('');
        list.style.display = 'block';
        list.querySelectorAll('[data-lodge-pick]').forEach((btn) => {
          btn.onmousedown = async (ev) => {
            ev.preventDefault();
            const chosen = items[Number(btn.dataset.lodgePick)];
            if (!chosen) return;
            const iv = draftIntervals[idx];
            inp.value = chosen.name;
            if (iv) iv.lodgeName = chosen.name;
            list.style.display = 'none';
            let ph = chosen.phone || '';
            if (!ph && chosen.placeId && window.IndiaPlaces?.getGooglePlacePhone) {
              ph = await window.IndiaPlaces.getGooglePlacePhone(chosen.placeId);
            }
            if (iv && ph) iv.lodgePhone = ph;
            const phInp = root.querySelector(`[data-lodge-phone="${idx}"]`);
            if (phInp && ph) phInp.value = ph;
            toast(ph ? `Lodge: ${chosen.name} (${ph})` : `Lodge: ${chosen.name}`);
          };
        });
      };
      const triggerLodge = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const iv = draftIntervals[idx];
          const near = iv?.to || iv?.from || '';
          const items = await window.IndiaPlaces.suggestLodges(inp.value, near);
          renderLodges(items);
        }, 160);
      };
      inp.addEventListener('focus', triggerLodge);
      inp.addEventListener('input', triggerLodge);
      inp.addEventListener('blur', () => { setTimeout(() => { list.style.display = 'none'; }, 180); });
    });

    root.querySelector('#gmapsKeySaveBtn')?.addEventListener('click', () => {
      const k = (root.querySelector('#gmapsKeyInput')?.value || '').trim();
      if (!window.IndiaPlaces?.setGoogleKey) return;
      window.IndiaPlaces.setGoogleKey(k);
      if (k) window.IndiaPlaces.loadGoogleMaps(k);
      renderAll();
      toast(k ? 'Google Maps Places key saved — active on From, To & Lodges!' : 'Cleared key — using pre-loaded Pan-India places.');
    });
    root.querySelector('#gmapsKeyClearBtn')?.addEventListener('click', () => {
      window.IndiaPlaces?.setGoogleKey?.('');
      renderAll();
      toast('Cleared Google Maps key — using pre-loaded Pan-India places.');
    });
    root.querySelectorAll('[data-iv-halt]').forEach((el) => el.onchange = () => {
      const idx = Number(el.dataset.ivHalt);
      const iv = draftIntervals[idx];
      if (!iv) return;
      iv.halt = el.checked;
      if (iv.halt && !Number(iv.lodging)) {
        iv.lodging = getRates().fixedLodgeCost;
      } else if (!iv.halt) {
        iv.lodging = 0;
        iv.lodgeName = '';
        iv.lodgePhone = '';
      }
      renderAll();
    });
    root.querySelector('#pinSearchBtn')?.addEventListener('click', async () => {
      if (!window.IndiaPlaces) return;
      const out = await window.IndiaPlaces.lookupOnline(root.querySelector('#pinQuery').value);
      lastPinResults = out.results; lastPinSource = out.source === 'india-post-live' ? 'Live India Post API' : 'Pre-installed Pan-India DB'; renderAll();
    });
    root.querySelectorAll('[data-pick-place]').forEach((b) => b.onclick = () => {
      const p = lastPinResults[Number(b.dataset.pickPlace)];
      const label = `${p.village} (${p.pin})`;
      const target = draftIntervals.find((iv) => !iv.to) || draftIntervals[draftIntervals.length - 1];
      if (target) target.to = label;
      renderAll();
      toast(`Added ${label} to stop`);
    });
    root.querySelector('#taAmountInput')?.addEventListener('input', (e) => {
      draftTaAmount = String(e.target.value ?? '').trim();
      const rates = getRates();
      const km = draftIntervals.reduce((s, iv) => s + Number(iv.km || 0), 0);
      const hasStay = draftIntervals.some((iv) => !!iv.halt);
      const taVal = draftTaAmount !== '' && Number.isFinite(Number(draftTaAmount)) ? Math.max(0, Number(draftTaAmount)) : Math.round(km * rates.taPerKm);
      const daVal = hasStay ? rates.daWithStay : rates.daWithoutStay;
      const lodgeVal = draftIntervals.reduce((s, iv) => s + (iv.halt ? Number(iv.lodging || rates.fixedLodgeCost) : 0), 0);
      const sumEl = root.querySelector('#draftClaimSummary');
      if (sumEl) sumEl.textContent = `TA ${inr(taVal)} + DA ${inr(daVal)} + Lodge ${inr(lodgeVal)}`;
    });
    root.querySelector('#taNoteInput')?.addEventListener('input', (e) => {
      draftTaNote = String(e.target.value || '');
    });
    const updateOwnerClaimSummary = () => {
      const rates = getRates();
      const km = draftIntervals.reduce((s, iv) => s + Number(iv.km || 0), 0);
      const hasStay = draftIntervals.some((iv) => !!iv.halt);
      const taVal = draftTaAmount !== '' && Number.isFinite(Number(draftTaAmount)) ? Math.max(0, Number(draftTaAmount)) : Math.round(km * rates.taPerKm);
      const daInp = root.querySelector('#tourForm [name="da"]');
      const lodgeInp = root.querySelector('#draftLodgeSummaryInput');
      const daVal = daInp ? Math.max(0, Number(daInp.value || 0)) : (hasStay ? rates.daWithStay : rates.daWithoutStay);
      const lodgeVal = lodgeInp ? Math.max(0, Number(lodgeInp.value || 0)) : 0;
      const sumEl = root.querySelector('#draftClaimSummary');
      if (sumEl) sumEl.textContent = `TA ${inr(taVal)} + DA ${inr(daVal)} + Lodge ${inr(lodgeVal)}`;
    };
    if (activeRoleId === 'owner') {
      root.querySelector('#tourForm [name="da"]')?.addEventListener('input', updateOwnerClaimSummary);
      root.querySelector('#draftLodgeSummaryInput')?.addEventListener('input', updateOwnerClaimSummary);
    }
    root.querySelector('#tourForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rates = getRates();
      const km = draftIntervals.reduce((s, iv) => s + Number(iv.km || 0), 0);
      const autoTa = Math.round(km * rates.taPerKm);
      const rawTa = String(fd.get('taAmount') ?? '').trim();
      const taAmount = rawTa !== '' && Number.isFinite(Number(rawTa)) ? Math.max(0, Number(rawTa)) : autoTa;
      const taNote = String(fd.get('taNote') || '').trim();
      const rawOwnerLodge = activeRoleId === 'owner' ? String(fd.get('lodging') ?? '').trim() : '';
      const hasStay = draftIntervals.some((iv) => iv.halt) || (activeRoleId === 'owner' && Number(rawOwnerLodge) > 0);
      const perStopLodge = draftIntervals.reduce((s, iv) => {
        if (!iv.halt) return s;
        return s + (activeRoleId === 'owner' ? Number(iv.lodging || rates.fixedLodgeCost) : rates.fixedLodgeCost);
      }, 0);
      const fixedLodgeTotal = activeRoleId === 'owner' && rawOwnerLodge !== '' && Number.isFinite(Number(rawOwnerLodge))
        ? Math.max(0, Number(rawOwnerLodge))
        : perStopLodge;
      const daVal = activeRoleId === 'owner'
        ? Number(fd.get('da') || (hasStay ? rates.daWithStay : rates.daWithoutStay))
        : (hasStay ? rates.daWithStay : rates.daWithoutStay);
      const stops = [];
      draftIntervals.forEach((iv, i) => {
        if (i === 0 && iv.from) stops.push(iv.from);
        if (iv.to) stops.push(iv.to);
      });
      const dealerSet = new Set();
      draftIntervals.forEach((iv) => {
        String(iv.dealers || '').split(',').map((s) => s.trim()).filter(Boolean).forEach((d) => dealerSet.add(d));
      });
      const dealersVisited = Array.from(dealerSet);
      state.tours.unshift({
        id: 'TR-' + (100 + state.tours.length + 1),
        dayNumber: draftTourDay,
        employee: currentRole().name,
        date: String(fd.get('date') || addDaysIso(state.tourStartDate || new Date().toISOString().slice(0, 10), draftTourDay - 1)),
        period: state.claimCycle === '15d' ? '15-Day Cycle' : 'Monthly Cycle',
        stops: stops.length ? stops : ['Field Route'],
        intervals: JSON.parse(JSON.stringify(draftIntervals)),
        dealersVisited,
        km, taRate: rates.taPerKm, taAmount, taNote, da: daVal,
        stay: hasStay, lodging: fixedLodgeTotal, status: 'Pending Approval'
      });
      draftTaAmount = '';
      draftTaNote = '';
      saveState(); renderAll(); toast(`Saved Day ${draftTourDay} tour (TA ${inr(taAmount)}, ${dealersVisited.length} dealer${dealersVisited.length === 1 ? '' : 's'} visited)!`);
    });
    root.querySelectorAll('[data-ok-tour]').forEach((b) => b.onclick = () => { state.tours[Number(b.dataset.okTour)].status = 'Approved'; saveState(); renderAll(); toast('Tour approved!'); });

    // Employee Leave Requisition & Owner Approval
    root.querySelector('#leaveForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const fromDate = String(fd.get('fromDate') || '').trim();
      const toDate = String(fd.get('toDate') || fromDate).trim();
      const type = String(fd.get('type') || 'Casual').trim();
      const reason = String(fd.get('reason') || '').trim();
      if (!fromDate || !reason) return toast('Enter leave dates and reason.');
      if (!Array.isArray(state.leaveRequests)) state.leaveRequests = [];
      state.leaveRequests.unshift({
        id: 'LV-' + (100 + state.leaveRequests.length + 1),
        employee: currentRole().name,
        fromDate,
        toDate: toDate < fromDate ? fromDate : toDate,
        type,
        reason,
        status: 'Pending',
        appliedOn: new Date().toISOString().slice(0, 10)
      });
      saveState();
      renderAll();
      toast(`Leave request sent (${fmtDDMMYY(fromDate)} to ${fmtDDMMYY(toDate < fromDate ? fromDate : toDate)}).`);
    });
    root.querySelectorAll('[data-lv-ok]').forEach((b) => b.onclick = () => {
      if (activeRoleId !== 'owner') return toast('Only Owner can approve leave requests.');
      const lv = state.leaveRequests?.[Number(b.dataset.lvOk)];
      if (!lv) return;
      lv.status = 'Approved';
      saveState();
      renderAll();
      toast(`Approved leave for ${lv.employee}.`);
    });
    root.querySelectorAll('[data-lv-no]').forEach((b) => b.onclick = () => {
      if (activeRoleId !== 'owner') return toast('Only Owner can reject leave requests.');
      const lv = state.leaveRequests?.[Number(b.dataset.lvNo)];
      if (!lv) return;
      lv.status = 'Rejected';
      saveState();
      renderAll();
      toast(`Rejected leave for ${lv.employee}.`);
    });

    function triggerVoice(lang) {
      const txt = activeRoleId === 'owner'
        ? window.VoiceCoach.buildEmployerBriefing(state, 'owner')
        : window.VoiceCoach.buildEmployeeBriefing(state, currentRole().name);
      window.VoiceCoach.speak(txt, lang, (speaking, st) => { isSpeaking = speaking; voiceStatus = st; renderAll(); });
    }
    root.querySelector('#playCoachEnBtn')?.addEventListener('click', () => triggerVoice('en-IN'));
    root.querySelector('#playCoachKnBtn')?.addEventListener('click', () => triggerVoice('kn-IN'));
    root.querySelector('#stopVoiceBtn')?.addEventListener('click', () => { window.VoiceCoach.stop(); isSpeaking = false; voiceStatus = 'Stopped'; renderAll(); });
    root.querySelectorAll('[data-link-emp]').forEach((s) => s.onchange = () => {
      state.dealers[Number(s.dataset.linkEmp)].assignedEmployee = s.value;
      saveState();
      renderAll();
      toast(`Moved dealer under ${s.value}`);
    });
    root.querySelectorAll('[data-del-dealer]').forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.delDealer);
      const d = state.dealers[idx];
      if (!d) return;
      if (!confirm(`Delete dealer ledger "${d.name}"?\n\nThis removes the wrong ledger from the app.`)) return;
      state.dealers.splice(idx, 1);
      saveState();
      renderAll();
      toast(`Deleted dealer: ${d.name}`);
    });
    root.querySelector('#createEmpForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (activeRoleId !== 'owner') return toast('Only Owner can create employees.');
      const fd = new FormData(e.target);
      const name = String(fd.get('empName') || '').trim();
      const phone = String(fd.get('empPhone') || '').trim();
      const age = String(fd.get('empAge') || '').trim();
      const aadhaar = String(fd.get('empAadhaar') || '').trim();
      const pan = String(fd.get('empPan') || '').trim().toUpperCase();
      const userId = String(fd.get('empUserId') || '').trim();
      const password = String(fd.get('empPass') || '').trim();
      if (!name) return;
      if (state.employeesList.some((x) => x.toLowerCase() === name.toLowerCase())) {
        return toast(`Employee "${name}" already exists.`);
      }
      if (aadhaar && aadhaar.replace(/\D/g, '').length !== 12) {
        return toast('Aadhaar number must be 12 digits.');
      }
      if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        return toast('PAN number must be valid 10-character format (e.g. ABCDE1234F).');
      }
      state.employeesList.push(name);
      if (!state.employeeProfiles || typeof state.employeeProfiles !== 'object') state.employeeProfiles = {};
      state.employeeProfiles[name] = { phone, age, aadhaar, pan };
      if (userId && password.length >= 4) {
        const newId = 'staff_' + Date.now();
        state.roles.push({
          id: newId, userId, password, pin: password, roleKey: 'sales',
          label: `Field Sales (${name})`, name,
          access: ['dashboard', 'orderform', 'orders', 'tours', 'voice', 'dealers', 'godown', 'service', 'electricians', 'planner']
        });
      }
      saveState();
      renderAll();
      toast(userId && password.length >= 4
        ? `Created employee "${name}" with login (${userId})`
        : `Created employee "${name}"! Assign dealers or edit details below.`);
    });
    root.querySelectorAll('[data-toggle-editemp]').forEach((b) => b.onclick = () => {
      const form = root.querySelector(`[data-editemp-form="${b.dataset.toggleEditemp}"]`);
      if (form) form.style.display = form.style.display === 'none' ? 'grid' : 'none';
    });
    root.querySelectorAll('[data-editemp-form]').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (activeRoleId !== 'owner') return toast('Only Owner can edit employee details.');
        const fd = new FormData(form);
        const empName = form.dataset.empName;
        const phone = String(fd.get('phone') || '').trim();
        const age = String(fd.get('age') || '').trim();
        const aadhaar = String(fd.get('aadhaar') || '').trim();
        const pan = String(fd.get('pan') || '').trim().toUpperCase();
        const userId = String(fd.get('userId') || '').trim();
        const password = String(fd.get('password') || '').trim();
        if (aadhaar && aadhaar.replace(/\D/g, '').length !== 12) {
          return toast('Aadhaar number must be 12 digits.');
        }
        if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
          return toast('PAN number must be valid 10-character format (e.g. ABCDE1234F).');
        }
        if (userId && password.length > 0 && password.length < 4) {
          return toast('Staff login password must be at least 4 characters.');
        }
        if (!state.employeeProfiles || typeof state.employeeProfiles !== 'object') state.employeeProfiles = {};
        state.employeeProfiles[empName] = { phone, age, aadhaar, pan };

        if (userId && password.length >= 4) {
          const existingRole = state.roles.find((r) => r.roleKey === 'sales' && String(r.name || '').toLowerCase() === empName.toLowerCase());
          if (existingRole) {
            existingRole.userId = userId;
            existingRole.password = password;
            existingRole.pin = password;
          } else {
            state.roles.push({
              id: 'staff_' + Date.now(), userId, password, pin: password, roleKey: 'sales',
              label: `Field Sales (${empName})`, name: empName,
              access: ['dashboard', 'orderform', 'orders', 'tours', 'voice', 'dealers', 'godown', 'service', 'electricians', 'planner']
            });
          }
        }
        saveState();
        renderAll();
        toast(`Updated details & login for "${empName}"!`);
      });
    });
    root.querySelectorAll('[data-del-emp]').forEach((b) => b.onclick = () => {
      const empName = b.dataset.delEmp;
      if (!confirm(`Remove employee "${empName}"?\n\nTheir linked dealers will safely move to Unassigned Dealers (not deleted).`)) return;
      state.employeesList = state.employeesList.filter((x) => x !== empName);
      if (state.employeeProfiles && state.employeeProfiles[empName]) delete state.employeeProfiles[empName];
      state.dealers.forEach((d) => { if (d.assignedEmployee === empName) d.assignedEmployee = ''; });
      saveState();
      renderAll();
      toast(`Removed employee "${empName}". Linked dealers moved to Unassigned.`);
    });
    root.querySelectorAll('[data-assign-btn]').forEach((b) => b.onclick = () => {
      const gi = b.dataset.assignBtn;
      const empName = b.dataset.assignEmp;
      const sel = root.querySelector(`[data-assign-sel="${gi}"]`);
      const val = sel ? sel.value : '';
      if (val === '') return toast('Select an existing dealer first.');
      const d = state.dealers[Number(val)];
      if (!d) return;
      d.assignedEmployee = empName;
      saveState();
      renderAll();
      toast(`Assigned "${d.name}" under ${empName}!`);
    });
    root.querySelectorAll('[data-toggle-newdealer]').forEach((b) => b.onclick = () => {
      const form = root.querySelector(`[data-emp-newdealer-form="${b.dataset.toggleNewdealer}"]`);
      if (form) form.style.display = form.style.display === 'none' ? 'grid' : 'none';
    });
    root.querySelectorAll('[data-emp-newdealer-form]').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const empName = form.dataset.empName;
        const name = String(fd.get('name') || '').trim();
        const phone = String(fd.get('phone') || '').trim();
        const gstin = String(fd.get('gstin') || '').trim().toUpperCase();
        const address = String(fd.get('address') || '').trim();
        const due = Math.max(0, Number(fd.get('due') || 0));
        if (window.TallyParser?.validateDealer) {
          const v = window.TallyParser.validateDealer({ gstin, phone, address });
          if (!v.valid) return toast(`Please fix: ${v.missing.join(', ')}`);
        }
        state.dealers.unshift({
          id: 'D-' + (100 + state.dealers.length + 1),
          name, phone, gstin, address, city: address, pin: '',
          creditLimit: 300000, due, dueDate: '', overdueDays: 0,
          risk: due > 250000 ? 'Critical' : due > 100000 ? 'High' : 'Healthy',
          assignedEmployee: empName
        });
        saveState();
        renderAll();
        toast(`Added new dealer "${name}" under ${empName}!`);
      });
    });
    root.querySelectorAll('[data-stock-cat]').forEach((b) => b.onclick = () => {
      stockCategoryFilter = b.dataset.stockCat;
      renderAll();
    });
    root.querySelectorAll('[data-prod-cat]').forEach((s) => s.onchange = () => {
      const idx = Number(s.dataset.prodCat);
      const p = state.products[idx];
      if (!p) return;
      p.category = normalizeCategory(s.value, p.name);
      saveState();
      renderAll();
      toast(`${p.sku} → Category: ${p.category}`);
    });
    root.querySelectorAll('[data-del-prod]').forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.delProd);
      const p = state.products[idx];
      if (!p) return;
      if (!confirm(`Delete product / SKU "${p.name}" (${p.sku})?`)) return;
      state.products.splice(idx, 1);
      draftOrderLines = draftOrderLines.filter((l) => l.sku !== p.sku);
      saveState();
      renderAll();
      toast(`Deleted SKU: ${p.sku}`);
    });
    root.querySelectorAll('[data-save-phys]').forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.savePhys);
      const inp = root.querySelector(`[data-phys-input="${idx}"]`);
      const val = inp ? inp.value.trim() : '';
      state.products[idx].physicalQty = val === '' ? null : Math.max(0, Number(val));
      saveState();
      renderAll();
      const p = state.products[idx];
      if (p.physicalQty == null) toast(`Cleared count for ${p.sku}`);
      else {
        const diff = p.physicalQty - p.stock;
        toast(diff === 0 ? `${p.sku}: Matched Tally!` : `${p.sku}: Variance ${diff > 0 ? '+' + diff : diff} — recheck in Tally`);
      }
    });
    root.querySelector('#resetAuditBtn')?.addEventListener('click', () => {
      state.products.forEach((p) => { p.physicalQty = null; });
      saveState();
      renderAll();
      toast('Cleared physical verification counts.');
    });
    root.querySelector('#exportVarianceCsvBtn')?.addEventListener('click', () => {
      const rows = [['SKU', 'Product', 'Godown', 'Tally Qty', 'Physical Count', 'Variance', 'Status']];
      state.products.forEach((p) => {
        const has = p.physicalQty != null && p.physicalQty !== '';
        const diff = has ? Number(p.physicalQty) - Number(p.stock) : '';
        const st = !has ? 'Pending' : diff === 0 ? 'Matched' : 'Recheck in Tally';
        rows.push([p.sku, p.name, p.godown, p.stock, has ? p.physicalQty : '', diff, st]);
      });
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'v-control-nm-stock-verification-variance.csv';
      a.click();
      toast('Exported Physical Stock Variance CSV.');
    });
    root.querySelectorAll('[data-wa-select]').forEach((b) => b.onclick = () => { activeChatId = b.dataset.waSelect; const c = state.whatsappChats.find((x) => x.id === activeChatId); if (c) c.unread = 0; saveState(); renderAll(); });
    root.querySelector('#waSendForm')?.addEventListener('submit', (e) => { e.preventDefault(); const v = root.querySelector('#waInput').value.trim(); if (!v) return; state.whatsappChats.find((x) => x.id === activeChatId).messages.push({ from: 'us', text: v, time: 'Now', receipt: 'delivered' }); saveState(); renderAll(); });
    root.querySelector('#tallyFileInput')?.addEventListener('change', async (e) => {
      const files = [...(e.target.files || [])];
      if (!files.length) return;
      const combined = { format: 'Tally Prime Batch', fileName: files.map((f) => f.name).join(', '), fileSize: files.reduce((s, f) => s + f.size, 0), ledgers: [], bills: [], stockItems: [], vouchers: [], warnings: [], rawCount: 0, rawPreview: '' };
      for (const f of files) {
        try {
          const buf = await f.arrayBuffer();
          const res = window.TallyParser.parseArrayBuffer(buf, f.name);
          if (files.length === 1) combined.format = res.format;
          combined.ledgers.push(...(res.ledgers || []));
          combined.bills.push(...(res.bills || []));
          combined.stockItems.push(...(res.stockItems || []));
          combined.vouchers.push(...(res.vouchers || []));
          combined.warnings.push(...(res.warnings || []).map((w) => `${f.name}: ${w}`));
          if (res.rawCount === 0 && !combined.rawPreview) {
            combined.rawPreview = `${f.name}: ` + (window.TallyParser.decodeBuffer(buf).slice(0, 260) || '(empty file)');
          }
        } catch (err) {
          combined.warnings.push(`${f.name}: ${err.message}`);
        }
      }
      combined.rawCount = combined.ledgers.length + combined.bills.length + combined.stockItems.length + combined.vouchers.length;
      autofillLedgersFromKnown(combined);
      lastParsedTally = combined;
      e.target.value = '';
      renderAll();
      toast(combined.rawCount > 0 ? `Parsed & validated ${combined.rawCount} records from ${files.length} file(s)` : `Read ${files.length} file(s) — check warning/snippet`);
    });
    function autofillLedgersFromKnown(batch) {
      // 1) Cross-merge within the same uploaded batch (e.g. Master.xml + GrpBills.xml dropped together)
      const byName = new Map();
      (batch.ledgers || []).forEach((l) => {
        const k = String(l.name || '').trim().toLowerCase();
        if (!k) return;
        if (!byName.has(k)) { byName.set(k, l); return; }
        const target = byName.get(k);
        if (!target.gstin && l.gstin) target.gstin = l.gstin;
        if (!target.phone && l.phone) target.phone = l.phone;
        if (!(target.address || target.city) && (l.address || l.city)) { target.address = l.address || l.city; target.city = target.address; }
        if (l.due > 0 && target.due === 0) target.due = l.due;
        if (l.dueDate && !target.dueDate) target.dueDate = l.dueDate;
        target.overdueDays = Math.max(Number(target.overdueDays || 0), Number(l.overdueDays || 0));
        l._dup = true;
      });
      batch.ledgers = (batch.ledgers || []).filter((l) => !l._dup);

      // 2) Auto-fill from already-saved non-demo dealers in the app (Step 1 -> Step 2!)
      if (!state.isDemoMode && Array.isArray(state.dealers) && state.dealers.length) {
        batch.ledgers.forEach((l) => {
          const ex = state.dealers.find((d) => d.name.toLowerCase() === String(l.name || '').toLowerCase());
          if (!ex) return;
          let filled = false;
          if (!l.gstin && ex.gstin && ex.gstin !== '—') { l.gstin = ex.gstin; filled = true; }
          if (!l.phone && ex.phone) { l.phone = ex.phone; filled = true; }
          if (!(l.address || l.city) && (ex.address || ex.city)) { l.address = ex.address || ex.city; l.city = l.address; filled = true; }
          if (filled) l._autofilled = true;
        });
      }
    }
    root.querySelector('#parsePastedBtn')?.addEventListener('click', () => {
      const parsed = window.TallyParser.parse(root.querySelector('#tallyPasteArea').value, 'pasted');
      autofillLedgersFromKnown(parsed);
      lastParsedTally = parsed;
      renderAll();
    });
    async function runJsonUpsert(rawText, sourceLabel) {
      if (!window.JsonSyncPipeline) return toast('JSON Sync Pipeline module not loaded.');
      if (!rawText || !rawText.trim()) return toast('Upload a .json file or paste JSON records first.');
      const batchSize = Number(root.querySelector('#jsonSyncBatchSize')?.value || 150);
      const requireStrictContact = !!root.querySelector('#jsonSyncStrictChk')?.checked;
      // Isolate Demo Mode: clear sample dealers before syncing real data
      const baseDealers = state.isDemoMode ? [] : state.dealers;
      try {
        jsonSyncProgress = { done: 0, total: 0, batchIndex: 1, totalBatches: 1 };
        const { dealers, report } = await window.JsonSyncPipeline.syncJsonBatch(rawText, baseDealers, {
          batchSize,
          requireStrictContact,
          defaultEmployee: state.employeesList?.[0] || '',
          onProgress: (p) => { jsonSyncProgress = p; }
        });
        jsonSyncProgress = null;
        if (state.isDemoMode && (report.inserted > 0 || report.updated > 0)) {
          state.isDemoMode = false;
        }
        state.dealers = dealers;
        lastJsonSyncReport = report;
        saveState();
        renderAll();
        toast(`JSON Sync (${sourceLabel}): ${report.inserted} inserted, ${report.updated} updated, ${report.failed} failed.`);
      } catch (err) {
        jsonSyncProgress = null;
        renderAll();
        toast(`JSON Sync error: ${err.message}`);
      }
    }
    root.querySelector('#jsonSyncFileInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const text = await f.text();
      e.target.value = '';
      await runJsonUpsert(text, f.name);
    });
    root.querySelector('#jsonSyncRunBtn')?.addEventListener('click', async () => {
      const raw = root.querySelector('#jsonSyncPasteArea')?.value || '';
      await runJsonUpsert(raw, 'pasted JSON');
    });
    root.querySelector('#jsonSyncClearReportBtn')?.addEventListener('click', () => {
      lastJsonSyncReport = null;
      renderAll();
    });
    root.querySelector('#jsonSyncDownloadErrBtn')?.addEventListener('click', () => {
      if (!lastJsonSyncReport?.errors?.length || !window.JsonSyncPipeline?.errorsToCsv) return;
      const csv = window.JsonSyncPipeline.errorsToCsv(lastJsonSyncReport.errors);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `json-sync-errors-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('Downloaded row-level error log CSV.');
    });
    root.querySelectorAll('[data-fix-save]').forEach((btn) => btn.onclick = () => {
      const idx = Number(btn.dataset.fixSave);
      const l = lastParsedTally?.ledgers?.[idx];
      if (!l) return;
      const g = (root.querySelector(`[data-fix-gstin="${idx}"]`)?.value || '').trim().toUpperCase();
      const p = (root.querySelector(`[data-fix-phone="${idx}"]`)?.value || '').trim();
      const a = (root.querySelector(`[data-fix-addr="${idx}"]`)?.value || '').trim();
      l.gstin = g; l.phone = p; l.address = a; l.city = a;
      const check = window.TallyParser?.validateDealer ? window.TallyParser.validateDealer(l) : { valid: true, missing: [] };
      renderAll();
      toast(check.valid ? `✅ ${l.name} is now verified & Ready to Load!` : `Still missing: ${check.missing.join(', ')}`);
    });
    root.querySelectorAll('[data-fix-skip]').forEach((btn) => btn.onclick = () => {
      const idx = Number(btn.dataset.fixSkip);
      if (lastParsedTally?.ledgers?.[idx]) {
        lastParsedTally.ledgers[idx]._skipped = true;
        renderAll();
        toast('Skipped incomplete dealer.');
      }
    });
    root.querySelector('#skipAllIncompleteBtn')?.addEventListener('click', () => {
      if (!lastParsedTally) return;
      let count = 0;
      lastParsedTally.ledgers.forEach((l) => {
        if (!l._skipped && !window.TallyParser.validateDealer(l).valid) { l._skipped = true; count += 1; }
      });
      renderAll();
      toast(`Skipped ${count} incomplete dealer(s). Ready to load valid ones only.`);
    });
    root.querySelector('#exportIncompleteCsvBtn')?.addEventListener('click', () => {
      if (!lastParsedTally) return;
      const rows = [['Dealer Name', 'Missing / Invalid Info', 'GSTIN', 'Phone', 'Address', 'Due Amount', 'Due Date', 'Overdue Days']];
      lastParsedTally.ledgers.forEach((l) => {
        if (l._skipped) return;
        const v = window.TallyParser.validateDealer(l);
        if (!v.valid) {
          rows.push([l.name, v.missing.join('; '), l.gstin || '', l.phone || '', l.address || l.city || '', l.due || 0, l.dueDate || '', l.overdueDays || 0]);
        }
      });
      const csv = rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'v-control-nm-incomplete-dealers-fix-in-tally.csv';
      a.click();
      toast('Exported Incomplete Dealers CSV to fix in Tally & re-upload.');
    });
    async function applyTallyImport(replaceMode) {
      if (!lastParsedTally) return;
      const batch = lastParsedTally;
      const validLedgers = (batch.ledgers || []).filter((l) => !l._skipped && (!window.TallyParser?.validateDealer || window.TallyParser.validateDealer(l).valid));
      const skippedIncomplete = (batch.ledgers || []).length - validLedgers.length;
      // STRICT SEPARATION: Never mix Demo / Sample data with real uploaded Tally files!
      if (state.isDemoMode) {
        const clean = window.createEmptyVControlState(state.roles, state.employeesList, state.ownerWhatsApp, state.closedMonths);
        replaceStateInPlace(clean);
        toast('Demo data cleared automatically before importing your real Tally file.');
      }
      if (replaceMode && validLedgers.length) state.dealers = [];
      if (replaceMode && batch.stockItems.length) state.products = [];
      validLedgers.forEach((l) => {
        const ex = state.dealers.find((d) => d.name.toLowerCase() === l.name.toLowerCase());
        const od = Number(l.overdueDays || 0);
        const risk = od > 30 || l.due > 250000 ? 'Critical' : od > 10 || l.due > 100000 ? 'High' : 'Healthy';
        const addr = l.address || l.city || '';
        if (ex) {
          ex.due = l.due;
          if (l.dueDate) ex.dueDate = l.dueDate;
          if (od || l.dueDate) ex.overdueDays = od;
          if (l.phone) ex.phone = l.phone;
          if (l.gstin) ex.gstin = l.gstin;
          if (addr) { ex.address = addr; ex.city = addr; }
          ex.risk = risk;
        } else {
          state.dealers.push({ id: 'D-' + (100 + state.dealers.length + 1), name: l.name, city: addr, address: addr, pin: '', phone: l.phone, gstin: l.gstin, creditLimit: 300000, due: l.due, dueDate: l.dueDate || '', overdueDays: od, risk, assignedEmployee: state.employeesList[0] || 'Rakesh Gowda' });
        }
      });
      batch.stockItems.forEach((s) => {
        const ex = state.products.find((p) => p.name.toLowerCase() === s.name.toLowerCase());
        if (ex) ex.stock = s.qty;
        else state.products.push({ sku: 'TLY-' + (state.products.length + 1), name: s.name, category: normalizeCategory(s.category, s.name), unit: s.unit, price: s.rate || 500, stock: s.qty, reorderLevel: 20, hsn: s.hsn || '8536', godown: s.godown });
      });
      saveState();
      const cloudBatch = { ...batch, ledgers: validLedgers };
      if (window.VCONTROL_SUPABASE?.getSession?.()) {
        try { await window.VCONTROL_SUPABASE.pushTallyImport(cloudBatch, batch.fileName); toast(`Loaded ${validLedgers.length} verified dealers (${skippedIncomplete} skipped) & synced!`); }
        catch (err) { toast('Loaded locally (cloud warning: ' + err.message + ')'); }
      } else {
        toast(`Loaded ${validLedgers.length} verified dealers (${skippedIncomplete} incomplete skipped) & ${batch.stockItems.length} stock items!`);
      }
      lastParsedTally = null;
      if (validLedgers.length && canAccess('dealers')) activeView = 'dealers';
      else if (batch.stockItems.length && canAccess('godown')) activeView = 'godown';
      renderAll();
    }
    root.querySelector('#replaceTallyBtn')?.addEventListener('click', () => applyTallyImport(true));
    root.querySelector('#mergeTallyBtn')?.addEventListener('click', () => applyTallyImport(false));
    root.querySelector('#tallyLoadDemoBtn')?.addEventListener('click', () => {
      if (state.isDemoMode) clearAllDataFresh(false);
      else enterDemoMode();
    });
    root.querySelector('#tallyClearAllBtn')?.addEventListener('click', () => clearAllDataFresh(false));
    root.querySelector('#exportTallyXmlBtn')?.addEventListener('click', () => { const blob = new Blob([window.TallyParser.exportToTallyXML(state)], { type: 'application/xml' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'v-control-nm-tally-prime.xml'; a.click(); });

    // Month-End Closeout handlers
    root.querySelector('#mcMonthLabel')?.addEventListener('input', (e) => { monthCloseLabel = e.target.value; });
    root.querySelector('#mcSaveWaBtn')?.addEventListener('click', () => {
      state.ownerWhatsApp = (root.querySelector('#mcOwnerWa')?.value || '').trim();
      saveState();
      toast('Saved Owner WhatsApp number.');
    });
    root.querySelector('#mcPrintPdfBtn')?.addEventListener('click', () => {
      window.MonthClose?.printMonthlyReport(state, monthCloseLabel);
      toast('Opened Monthly Closeout A4 Print / Save PDF.');
    });
    root.querySelector('#mcSendWaBtn')?.addEventListener('click', async () => {
      const waVal = (root.querySelector('#mcOwnerWa')?.value || '').trim();
      if (waVal) { state.ownerWhatsApp = waVal; saveState(); }
      const res = await window.MonthClose?.sendToOwnerWhatsApp(state, monthCloseLabel, toast);
      if (res?.sent) {
        monthCloseSentAt = new Date().toLocaleString('en-IN');
        renderAll();
      }
    });
    root.querySelector('#mcApproveChk')?.addEventListener('change', (e) => {
      monthCloseApproved = e.target.checked;
      const btn = root.querySelector('#mcApproveResetBtn');
      if (btn) btn.disabled = !monthCloseApproved;
    });
    root.querySelector('#mcApproveResetBtn')?.addEventListener('click', () => {
      if (!monthCloseApproved) return toast('Check the approval box first.');
      if (!confirm(`Close "${monthCloseLabel}" and clear monthly Orders, Tours, Tickets, Chats, Electricians & Planner?\n\nDealers (${state.dealers.length}) and Stock (${state.products.length}) will be KEPT permanently.`)) return;
      state.closedMonths = state.closedMonths || [];
      state.closedMonths.unshift({
        month: monthCloseLabel || 'Closed Month',
        closedAt: new Date().toLocaleString('en-IN'),
        ordersCleared: (state.orders || []).length,
        toursCleared: (state.tours || []).length,
        dealersKept: (state.dealers || []).length,
        stockKept: (state.products || []).length
      });
      state.orders = [];
      state.tours = [];
      state.tickets = [];
      state.triageItems = [];
      state.whatsappChats = [];
      state.plannerEvents = [];
      state.electricians = [];
      state.products.forEach((p) => { p.physicalQty = null; });
      monthCloseApproved = false;
      monthCloseSentAt = '';
      saveState();
      renderAll();
      toast('Month closed! Dealers & Stock kept permanently — ready for the new month.');
    });

    root.querySelector('#elecForm')?.addEventListener('submit', (e) => { e.preventDefault(); const fd = new FormData(e.target); state.electricians.unshift({ id: 'E-' + (200 + state.electricians.length + 1), name: fd.get('name'), phone: fd.get('phone'), area: fd.get('place'), specialty: 'Wiring', addedBy: currentRole().name, status: 'Active' }); saveState(); renderAll(); toast('Electrician registered!'); });
    root.querySelectorAll('[data-resolve-tkt]').forEach((b) => b.onclick = () => { state.tickets[Number(b.dataset.resolveTkt)].status = 'Resolved'; saveState(); renderAll(); });
    root.querySelectorAll('[data-toggle-pin]').forEach((b) => b.onclick = () => { revealedPins[b.dataset.togglePin] = !revealedPins[b.dataset.togglePin]; renderAll(); });
    root.querySelector('#createStaffForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = String(fd.get('name')).trim();
      const userId = String(fd.get('userId')).trim();
      const password = String(fd.get('password')).trim();
      const roleKey = String(fd.get('role'));
      const accessMap = {
        sales: ['dashboard', 'orderform', 'orders', 'tours', 'voice', 'dealers', 'godown', 'service', 'electricians', 'planner'],
        accounts: ['dashboard', 'orderform', 'orders', 'tours', 'dealers', 'whatsapp', 'tally', 'planner'],
        store: ['orders', 'godown', 'service', 'tally']
      };
      const labelMap = { sales: 'Field Sales Exec', accounts: 'Accounts Desk', store: 'Godown Manager' };
      const newId = 'staff_' + Date.now();
      state.roles.push({ id: newId, userId, password, pin: password, roleKey, label: labelMap[roleKey] || 'Staff', name, access: accessMap[roleKey] || accessMap.sales });
      if (roleKey === 'sales' && !state.employeesList.includes(name)) state.employeesList.push(name);
      saveState(); renderAll(); toast(`Created account for ${name} (${userId})`);
    });
    root.querySelectorAll('[data-wa-cred]').forEach((b) => b.onclick = () => {
      const r = state.roles[Number(b.dataset.waCred)];
      const msg = `V-CONTROL (NM) App Login\nLink: https://raghavjoshi108-glitch.github.io/v-control-nm/\nName: ${r.name}\nRole: ${r.label}\nUser ID: ${r.userId || r.id}\nPassword: ${r.password || r.pin}`;
      window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
    });
    root.querySelectorAll('[data-del-staff]').forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.delStaff);
      const r = state.roles[idx];
      if (!r || r.id === 'owner') return;
      if (!confirm(`Delete staff account "${r.name}"?`)) return;
      state.roles.splice(idx, 1);
      if (activeRoleId === r.id) activeRoleId = 'owner';
      saveState(); renderAll(); toast(`Deleted ${r.name}`);
    });
    root.querySelector('#clearBlankDataBtn')?.addEventListener('click', () => clearAllDataFresh(false));
    root.querySelector('#resetDefaultDataBtn')?.addEventListener('click', () => enterDemoMode());
  }

  function renderAll() {
    renderNav(); renderRoleSelect(); renderHeader(); refreshDemoUI(); syncBottomTabs();
    const map = { dashboard: renderDashboard, orderform: renderOrderForm, orders: renderOrders, tours: renderTours, voice: renderVoice, dealers: renderDealers, godown: renderGodown, whatsapp: renderWhatsApp, tally: renderTally, monthclose: renderMonthClose, electricians: renderElectricians, service: renderService, team: renderTeam, planner: renderPlanner };
    const rootEl = document.getElementById('viewRoot');
    try {
      rootEl.innerHTML = (map[activeView] || renderDashboard)();
      bindViewEvents(rootEl);
    } catch (err) {
      console.error('[V-CONTROL render error]', activeView, err);
      rootEl.innerHTML = `<div class="card" style="border-color:#F43F5E;"><strong style="color:#F43F5E;">View Error (${esc(activeView)})</strong><p class="mono" style="font-size:12px;margin:8px 0 0;color:var(--text-muted);">${esc(err.message || err)}</p></div>`;
    }
  }

  async function runCloudSync(manual = false) {
    const supa = window.VCONTROL_SUPABASE;
    if (!supa || !supa.getSession || !supa.getSession()) {
      if (manual) toast('Local mode synced. Use Login for Supabase cloud sync.');
      return;
    }
    try {
      const data = await supa.syncPull();
      if (data) {
        if (Array.isArray(data.dealers) && data.dealers.length) {
          state.dealers = data.dealers.map((d) => ({
            id: d.id, name: d.tally_ledger_name, city: d.city || 'Karnataka', pin: '', phone: d.phone || '',
            gstin: d.gstin || '', creditLimit: Number(d.credit_limit || 300000), due: Number(d.due_amount || 0),
            overdueDays: Number(d.overdue_days || 0), risk: d.risk_tier || 'Healthy', assignedEmployee: state.employeesList[0] || 'Rakesh Gowda'
          }));
        }
        if (Array.isArray(data.stockItems) && data.stockItems.length) {
          state.products = data.stockItems.map((p) => ({
            sku: p.sku || p.tally_stock_name.slice(0, 12), name: p.tally_stock_name, category: p.category || 'Electrical',
            unit: p.base_unit || 'Nos', price: Number(p.rate || 0), stock: Number(p.closing_qty || 0),
            reorderLevel: Number(p.reorder_level || 20), hsn: p.hsn || '8536', godown: p.primary_godown || 'Main Godown'
          }));
        }
        saveState();
        renderAll();
        if (manual) toast('Cloud synced with Supabase (v-control-nm)!');
      }
    } catch (err) {
      if (manual) toast('Cloud sync error: ' + err.message);
    }
  }

  function refreshCloudBtn() {
    const btn = document.getElementById('cloudAuthBtn');
    const supa = window.VCONTROL_SUPABASE;
    if (!btn) return;
    const s = supa && supa.getSession ? supa.getSession() : null;
    const localUser = localStorage.getItem('v_control_nm_local_user');
    btn.textContent = s ? `Logout (${s.user?.email?.split('@')[0] || 'Cloud'})` : (localUser ? `Logout (${localUser})` : 'Login');
  }

  document.getElementById('cloudAuthBtn')?.addEventListener('click', async () => {
    const supa = window.VCONTROL_SUPABASE;
    const localUser = localStorage.getItem('v_control_nm_local_user');
    if (supa && supa.getSession && supa.getSession()) {
      await supa.signOut();
      localStorage.removeItem('v_control_nm_local_user');
      refreshCloudBtn();
      toast('Logged out.');
      return;
    }
    if (localUser) {
      localStorage.removeItem('v_control_nm_local_user');
      activeRoleId = 'owner';
      refreshCloudBtn();
      renderAll();
      toast('Logged out.');
      return;
    }
    const modal = document.getElementById('cloudAuthModal');
    if (modal) modal.style.display = 'flex';
  });
  document.getElementById('cloudCancelBtn')?.addEventListener('click', () => {
    const modal = document.getElementById('cloudAuthModal');
    if (modal) modal.style.display = 'none';
  });
  document.getElementById('cloudAuthForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const uid = document.getElementById('cloudEmail').value.trim();
    const pass = document.getElementById('cloudPass').value;
    // 1) Check Owner-assigned local Employee User ID & Password
    const matched = state.roles.find((r) =>
      ((r.userId && r.userId.toLowerCase() === uid.toLowerCase()) || r.id.toLowerCase() === uid.toLowerCase()) &&
      (r.password === pass || r.pin === pass)
    );
    if (matched) {
      activeRoleId = matched.id;
      localStorage.setItem('v_control_nm_local_user', matched.name);
      if (!canAccess(activeView)) activeView = matched.access[0] || 'orders';
      document.getElementById('cloudAuthModal').style.display = 'none';
      refreshCloudBtn();
      renderAll();
      toast(`Logged in as ${matched.name} (${matched.label})`);
      return;
    }
    // 2) Otherwise sign in via Supabase Cloud Auth
    try {
      await window.VCONTROL_SUPABASE.signIn(uid, pass);
      document.getElementById('cloudAuthModal').style.display = 'none';
      refreshCloudBtn();
      toast('Signed in to V-CONTROL (NM) cloud!');
      runCloudSync(true);
    } catch (err) {
      toast('Login failed: check User ID / Email & Password.');
    }
  });

  const SYNC_INTERVAL_SEC = 120;
  function formatCountdown(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  }
  function triggerManualSync() {
    countdown = SYNC_INTERVAL_SEC;
    document.getElementById('syncLabel').textContent = 'Synced · 2m 00s';
    runCloudSync(true);
  }
  document.getElementById('syncNowBtn')?.addEventListener('click', triggerManualSync);
  document.getElementById('syncPill')?.addEventListener('click', triggerManualSync);
  setInterval(() => {
    countdown -= 1;
    if (countdown <= 0) {
      countdown = SYNC_INTERVAL_SEC;
      runCloudSync(false);
    }
    const lbl = document.getElementById('syncLabel');
    if (lbl) lbl.textContent = `Synced · ${formatCountdown(countdown)}`;
  }, 1000);

  // Topbar Demo Mode & One-Button Clear All Data
  document.getElementById('demoModeBtn')?.addEventListener('click', () => {
    if (state.isDemoMode) clearAllDataFresh(false);
    else enterDemoMode();
  });
  document.getElementById('exitDemoBannerBtn')?.addEventListener('click', () => clearAllDataFresh(false));
  document.getElementById('topClearAllBtn')?.addEventListener('click', () => clearAllDataFresh(false));

  // Voice Command Dictation Modal
  const vcModal = document.getElementById('voiceCmdModal');
  const vcInput = document.getElementById('vcInput');
  const vcStatus = document.getElementById('vcStatus');
  const vcPreviewBox = document.getElementById('vcPreviewBox');
  const vcPreviewText = document.getElementById('vcPreviewText');
  const vcApplyBtn = document.getElementById('vcApplyBtn');
  const vcUndoBtn = document.getElementById('vcUndoBtn');
  const vcMicBtn = document.getElementById('vcMicBtn');

  function showVcPreview(cmd) {
    pendingVoiceCmd = cmd;
    vcPreviewBox.style.display = 'block';
    vcPreviewText.textContent = cmd.summary;
    const canApply = ['navigate', 'search_product', 'update_stock', 'update_dealer_phone', 'add_planner', 'draft_order', 'clear_all', 'load_demo'].includes(cmd.type);
    vcApplyBtn.style.display = canApply ? 'inline-flex' : 'none';
    vcApplyBtn.textContent = cmd.danger ? '⚠ Confirm Clear All' : (cmd.needsConfirm ? '✓ Apply Change' : '→ Go');
  }

  function applyVoiceCmd(cmd) {
    if (!cmd) return;
    if (cmd.type === 'navigate') {
      if (!canAccess(cmd.view)) return toast(`Restricted: ${currentRole().label} cannot open that view.`);
      activeView = cmd.view;
      vcModal.style.display = 'none';
      renderAll();
      toast(cmd.summary);
      return;
    }
    if (cmd.type === 'search_product') {
      stockSearchQuery = cmd.query;
      if (canAccess('godown')) activeView = 'godown';
      vcModal.style.display = 'none';
      renderAll();
      toast(cmd.summary);
      return;
    }
    if (cmd.type === 'clear_all') {
      vcModal.style.display = 'none';
      clearAllDataFresh(false);
      return;
    }
    if (cmd.type === 'load_demo') {
      vcModal.style.display = 'none';
      enterDemoMode();
      return;
    }
    // Snapshot for Undo before any record edit
    const snapshot = JSON.stringify(state);
    if (cmd.type === 'update_stock') {
      const p = state.products.find((x) => x.sku === cmd.sku);
      if (!p) return toast('Product not found.');
      p.physicalQty = cmd.newQty;
      activeView = canAccess('godown') ? 'godown' : activeView;
    } else if (cmd.type === 'update_dealer_phone') {
      const d = state.dealers.find((x) => x.id === cmd.dealerId);
      if (!d) return toast('Dealer not found.');
      d.phone = cmd.newPhone;
      activeView = canAccess('dealers') ? 'dealers' : activeView;
    } else if (cmd.type === 'add_planner') {
      state.plannerEvents.unshift({
        id: 'PL-' + Date.now().toString().slice(-4),
        date: new Date().toISOString().slice(0, 10),
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        type: 'Voice Note',
        title: cmd.title
      });
      activeView = canAccess('planner') ? 'planner' : activeView;
    } else if (cmd.type === 'draft_order') {
      draftIsNewDealer = false;
      draftOrderLines = [{ sku: cmd.sku, qty: cmd.qty }];
      activeView = canAccess('orderform') ? 'orderform' : activeView;
    }
    lastVoiceUndo = snapshot;
    if (vcUndoBtn) vcUndoBtn.style.display = 'inline-flex';
    saveState();
    pendingVoiceCmd = null;
    vcPreviewBox.style.display = 'none';
    vcModal.style.display = 'none';
    renderAll();
    toast('Applied: ' + cmd.summary);
  }

  document.getElementById('voiceCmdOpenBtn')?.addEventListener('click', () => {
    if (vcModal) vcModal.style.display = 'flex';
    if (vcPreviewBox) vcPreviewBox.style.display = 'none';
    if (vcInput) vcInput.focus();
  });
  document.getElementById('voiceCmdCloseBtn')?.addEventListener('click', () => {
    window.VoiceCommands?.stopListening();
    if (vcModal) vcModal.style.display = 'none';
  });
  vcMicBtn?.addEventListener('click', () => {
    const lang = document.getElementById('vcLangSelect')?.value || 'en-IN';
    window.VoiceCommands?.startListening(
      lang,
      (transcript, isFinal) => {
        if (vcInput) vcInput.value = transcript;
        if (isFinal) {
          const cmd = window.VoiceCommands.parseCommand(transcript, state, activeRoleId, currentRole().name);
          showVcPreview(cmd);
        }
      },
      (listening, st) => {
        if (vcStatus) vcStatus.textContent = st;
        if (vcMicBtn) vcMicBtn.textContent = listening ? '⏹ Listening...' : '🎤 Start Dictating';
      }
    );
  });
  document.getElementById('vcParseBtn')?.addEventListener('click', () => {
    const txt = (vcInput?.value || '').trim();
    const cmd = window.VoiceCommands?.parseCommand(txt, state, activeRoleId, currentRole().name);
    if (cmd) showVcPreview(cmd);
  });
  vcInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = window.VoiceCommands?.parseCommand(vcInput.value.trim(), state, activeRoleId, currentRole().name);
      if (cmd) showVcPreview(cmd);
    }
  });
  vcApplyBtn?.addEventListener('click', () => applyVoiceCmd(pendingVoiceCmd));
  document.getElementById('vcCancelPreviewBtn')?.addEventListener('click', () => {
    pendingVoiceCmd = null;
    if (vcPreviewBox) vcPreviewBox.style.display = 'none';
  });
  vcUndoBtn?.addEventListener('click', () => {
    if (!lastVoiceUndo) return;
    replaceStateInPlace(JSON.parse(lastVoiceUndo));
    lastVoiceUndo = null;
    vcUndoBtn.style.display = 'none';
    saveState();
    renderAll();
    toast('Undid last voice command.');
  });

  // Apple HIG Bottom Tab Bar & Progressive Disclosure Sheets
  const PRIMARY_TABS = ['dashboard', 'orders', 'dealers', 'tours'];
  function syncBottomTabs() {
    document.querySelectorAll('#bottomTabs [data-tab]').forEach((btn) => {
      const id = btn.getAttribute('data-tab');
      btn.classList.toggle('active', activeView === id);
      btn.style.opacity = canAccess(id) ? '1' : '0.35';
    });
    const moreBtn = document.getElementById('moreSheetBtn');
    if (moreBtn) moreBtn.classList.toggle('active', !PRIMARY_TABS.includes(activeView));

    const grid = document.getElementById('moreSheetGrid');
    if (grid) {
      const secondary = NAV_GROUPS.flatMap((g) => g.items).filter((i) => !PRIMARY_TABS.includes(i.id));
      grid.innerHTML = secondary.map((item) => {
        const locked = !canAccess(item.id);
        const isAct = activeView === item.id;
        return `<button class="sheet-row-item" type="button" data-more-nav="${item.id}" style="${isAct ? 'border-color:var(--border-strong);color:var(--primary);' : ''}${locked ? 'opacity:0.35;' : ''}">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(item.label)}</span>
          <span style="font-size:10px;color:var(--text-muted);">${locked ? 'PIN' : '›'}</span>
        </button>`;
      }).join('');
      grid.querySelectorAll('[data-more-nav]').forEach((b) => {
        b.onclick = () => {
          const id = b.getAttribute('data-more-nav');
          if (!canAccess(id)) return toast(`Restricted: ${currentRole().label} cannot access this module.`);
          activeView = id;
          const ms = document.getElementById('moreSheet');
          if (ms) ms.style.display = 'none';
          renderAll();
        };
      });
    }
  }

  document.querySelectorAll('#bottomTabs [data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-tab');
      if (!canAccess(id)) return toast(`Restricted: ${currentRole().label} cannot access this module.`);
      activeView = id;
      renderAll();
    });
  });

  function wireSheet(openBtnId, sheetId, closeBtnId) {
    const sheet = document.getElementById(sheetId);
    const openBtn = document.getElementById(openBtnId);
    const closeBtn = document.getElementById(closeBtnId);
    if (!sheet) return;
    openBtn?.addEventListener('click', () => { sheet.style.display = 'flex'; });
    closeBtn?.addEventListener('click', () => { sheet.style.display = 'none'; });
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.style.display = 'none'; });
  }
  wireSheet('controlsSheetBtn', 'controlsSheet', 'controlsSheetClose');
  wireSheet('moreSheetBtn', 'moreSheet', 'moreSheetClose');
  document.getElementById('controlsSheet')?.querySelectorAll('#syncNowBtn, #cloudAuthBtn, #demoModeBtn, #topClearAllBtn').forEach((el) => {
    el.addEventListener('click', () => {
      const cs = document.getElementById('controlsSheet');
      if (cs) cs.style.display = 'none';
    });
  });

  // Dual-Theme Controller: Executive Obsidian (Dark) <-> Crisp Alabaster (Light)
  const THEME_KEY = 'v_control_nm_theme';
  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement?.setAttribute?.('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
    const meta = document.getElementById('themeColorMeta');
    if (meta?.setAttribute) meta.setAttribute('content', t === 'light' ? '#F7F8FA' : '#0B0D10');
    const logo = document.getElementById('brandLogo');
    if (logo?.setAttribute) {
      logo.setAttribute('src', t === 'light'
        ? './assets/V-CONTROL_Wordmark_NoTagline_Light_Transparent.svg'
        : './assets/V-CONTROL_Wordmark_NoTagline_Dark_Transparent.svg');
    }
    const topBtn = document.getElementById('themeToggleBtn');
    if (topBtn) {
      topBtn.textContent = t === 'light' ? '☾' : '☀';
      topBtn.title = t === 'light' ? 'Switch to Dark Mode (Obsidian)' : 'Switch to Light Mode (Alabaster)';
    }
    const lbl = document.getElementById('sheetThemeLabel');
    if (lbl) lbl.textContent = t === 'light' ? 'Light (Alabaster)' : 'Dark (Obsidian)';
  }
  function toggleTheme() {
    const cur = (document.documentElement?.getAttribute?.('data-theme') || localStorage.getItem(THEME_KEY) || 'dark');
    const next = cur === 'light' ? 'dark' : 'light';
    applyTheme(next);
    toast(next === 'light' ? 'Crisp Alabaster (Light Mode)' : 'Executive Obsidian (Dark Mode)');
  }
  document.getElementById('themeToggleBtn')?.addEventListener('click', toggleTheme);
  document.getElementById('sheetThemeBtn')?.addEventListener('click', toggleTheme);
  applyTheme(localStorage.getItem(THEME_KEY) || 'dark');

  // Collapsible Left Rail (Tablet & Desktop, persisted)
  const RAIL_KEY = 'v_control_nm_rail_collapsed';
  function applyRail(collapsed) {
    document.getElementById('appShell')?.classList?.toggle?.('rail-collapsed', collapsed);
    document.getElementById('sidebar')?.classList?.toggle?.('collapsed', collapsed);
    try { localStorage.setItem(RAIL_KEY, collapsed ? '1' : '0'); } catch (_) {}
  }
  document.getElementById('railCollapseBtn')?.addEventListener('click', () => {
    const isCol = document.getElementById('sidebar')?.classList?.contains?.('collapsed');
    applyRail(!isCol);
  });
  applyRail(localStorage.getItem(RAIL_KEY) === '1');

  // Escape & Android back button close any open sheet
  function closeAllSheets() {
    ['controlsSheet', 'moreSheet', 'cloudAuthModal', 'voiceCmdModal'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
  }
  window.addEventListener?.('keydown', (e) => { if (e.key === 'Escape') closeAllSheets(); });
  window.addEventListener?.('popstate', closeAllSheets);

  refreshCloudBtn();
  renderAll();
})();


