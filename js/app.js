(function () {
  'use strict';

  const STORAGE_KEY = 'v_control_nm_state_v1';
  const state = loadState();
  let activeView = 'dashboard';
  let activeRoleId = 'owner';
  let activeChatId = 'WA-1';
  let countdown = state.syncIntervalSec || 30;
  let revealedPins = {};
  let lastParsedTally = null;

  const NAV_GROUPS = [
    {
      label: 'Operations',
      items: [
        { id: 'dashboard', label: 'Executive Dashboard', sub: 'Action-first KPIs, triage & overdue risk' },
        { id: 'dealers', label: 'Dealers & Ledgers', sub: 'Accounts, credit limits, dues & aging' },
        { id: 'orders', label: 'Orders & Catalog', sub: '5-stage tracking & out-of-stock guards' },
        { id: 'godown', label: 'Godown & Restock', sub: 'Multi-warehouse stock & reorder workflow' }
      ]
    },
    {
      label: 'Comms & Automation',
      items: [
        { id: 'whatsapp', label: 'WhatsApp Inbox', sub: 'Owner & Accounts only · ledger-linked', badgeFn: () => state.whatsappChats.reduce((s, c) => s + (c.unread || 0), 0) },
        { id: 'briefing', label: 'Kannada Voice Briefing', sub: 'Auto 08:00 AM IST · Clears 11:59 PM' },
        { id: 'tally', label: 'Tally Prime Exchange', sub: 'Import/Export XML, JSON, Excel/CSV' }
      ]
    },
    {
      label: 'Field & Team',
      items: [
        { id: 'employees', label: 'Employees (TA/DA/BA)', sub: 'Routes, visits, daily & boarding allowance' },
        { id: 'service', label: 'Service Tickets', sub: 'Filter & track warranty/support tickets' },
        { id: 'team', label: 'Team & Access PINs', sub: 'Privacy-masked PINs & staff permissions' }
      ]
    },
    {
      label: 'Upcoming Additions',
      items: [
        { id: 'electricians', label: 'Electricians Directory', sub: 'Separated from dealer accounts' },
        { id: 'planner', label: 'Planner Calendar', sub: 'Collections, visits & restock schedule' }
      ]
    }
  ];

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return JSON.parse(JSON.stringify(window.VCONTROL_SEED));
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function currentRole() {
    return state.roles.find((r) => r.id === activeRoleId) || state.roles[0];
  }

  function canAccess(viewId) {
    return currentRole().access.includes(viewId);
  }

  function inr(n) {
    return '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 2800);
  }

  function renderNav() {
    const nav = document.getElementById('navContainer');
    nav.innerHTML = NAV_GROUPS.map((g) => `
      <div class="nav-group-label">${esc(g.label)}</div>
      ${g.items.map((item) => {
        const locked = !canAccess(item.id);
        const badge = item.badgeFn ? item.badgeFn() : 0;
        return `<button class="nav-btn ${activeView === item.id ? 'active' : ''} ${locked ? 'locked' : ''}" data-nav="${item.id}" type="button">
          <span>${esc(item.label)}</span>
          ${locked ? '<span style="font-size:10px">PIN</span>' : (badge > 0 ? `<span class="nav-badge">${badge}</span>` : '')}
        </button>`;
      }).join('')}
    `).join('');

    nav.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-nav');
        if (!canAccess(id)) {
          toast(`Restricted: ${currentRole().label} does not have access to this module.`);
          return;
        }
        activeView = id;
        renderAll();
      });
    });
  }

  function renderRoleSelect() {
    const sel = document.getElementById('roleSelect');
    sel.innerHTML = state.roles.map((r) => `<option value="${r.id}" ${r.id === activeRoleId ? 'selected' : ''}>${esc(r.label)} — ${esc(r.name)}</option>`).join('');
    sel.onchange = () => {
      activeRoleId = sel.value;
      if (!canAccess(activeView)) activeView = currentRole().access[0] || 'orders';
      toast(`Switched role to ${currentRole().label}`);
      renderAll();
    };
  }

  function renderHeader() {
    const meta = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeView);
    document.getElementById('pageTitle').textContent = meta ? meta.label : 'V-CONTROL (NM)';
    document.getElementById('pageSubtitle').textContent = meta ? meta.sub : '';
  }

  function renderDashboard() {
    const totalDue = state.dealers.reduce((s, d) => s + Number(d.due || 0), 0);
    const criticalDealers = state.dealers.filter((d) => d.overdueDays > 30);
    const criticalDue = criticalDealers.reduce((s, d) => s + d.due, 0);
    const lowStock = state.products.filter((p) => p.stock <= p.reorderLevel);
    const oos = state.products.filter((p) => p.stock === 0);
    const activeOrders = state.orders.filter((o) => o.stage !== 'Delivered');
    const unreadWA = state.whatsappChats.reduce((s, c) => s + (c.unread || 0), 0);

    return `
      <section class="grid-4">
        <button class="kpi-card" data-jump="dealers" type="button">
          <div class="kpi-label">Total Receivables (Tally)</div>
          <div class="kpi-value mono">${inr(totalDue)}</div>
          <div class="kpi-sub">${state.dealers.length} active dealer ledgers</div>
        </button>
        <button class="kpi-card" data-jump="dealers" type="button">
          <div class="kpi-label">Critical Overdue (&gt;30 days)</div>
          <div class="kpi-value mono" style="color:var(--danger)">${inr(criticalDue)}</div>
          <div class="kpi-sub">${criticalDealers.length} high-risk accounts</div>
        </button>
        <button class="kpi-card" data-jump="orders" type="button">
          <div class="kpi-label">Open 5-Stage Orders</div>
          <div class="kpi-value mono">${activeOrders.length}</div>
          <div class="kpi-sub">${inr(activeOrders.reduce((s, o) => s + o.amount, 0))} in pipeline</div>
        </button>
        <button class="kpi-card" data-jump="godown" type="button">
          <div class="kpi-label">Restock Alerts</div>
          <div class="kpi-value mono" style="color:var(--warn)">${lowStock.length}</div>
          <div class="kpi-sub">${oos.length} out-of-stock SKUs guarded</div>
        </button>
      </section>

      <section class="grid-2">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="margin:0;font-size:15px;">Daily Decision Triage Bar</h3>
            <span class="badge b-danger">${state.triageItems.length} Action Items</span>
          </div>
          <div class="triage-bar">
            ${state.triageItems.map((t, idx) => `
              <div class="triage-row">
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:600;">${esc(t.title)}</div>
                  <div style="font-size:12px;color:var(--text-muted);">${esc(t.detail)}</div>
                </div>
                <button class="btn btn-primary btn-sm" data-triage-resolve="${idx}" type="button">${esc(t.action)}</button>
              </div>
            `).join('') || '<div style="color:var(--ok);font-weight:600;">All daily decisions cleared.</div>'}
          </div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="margin:0;font-size:15px;">Overdue Payment Risk Breakdown</h3>
            <button class="btn btn-sm" data-jump="dealers" type="button">View Ledgers</button>
          </div>
          ${['Critical', 'High', 'Watch', 'Healthy'].map((tier) => {
            const sum = state.dealers.filter((d) => d.risk === tier).reduce((s, d) => s + d.due, 0);
            const pct = totalDue ? Math.round((sum / totalDue) * 100) : 0;
            const color = tier === 'Critical' ? '#b91c1c' : tier === 'High' ? '#d97706' : tier === 'Watch' ? '#0284c7' : '#047857';
            return `
              <div style="margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                  <span><strong>${tier}</strong></span>
                  <span class="mono">${inr(sum)} (${pct}%)</span>
                </div>
                <div style="height:8px;background:var(--surface-subtle);border-radius:99px;overflow:hidden;">
                  <div style="height:100%;width:${pct}%;background:${color};border-radius:99px;"></div>
                </div>
              </div>`;
          }).join('')}
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;font-size:15px;">Live WhatsApp Sync (Every 30s)</h3>
            <span class="badge b-warn">${unreadWA} Unread</span>
          </div>
          ${state.whatsappChats.map((c) => {
            const d = state.dealers.find((x) => x.id === c.dealerId);
            const last = c.messages[c.messages.length - 1];
            return `<div class="triage-row" style="margin-bottom:8px;">
              <div style="min-width:0;flex:1;">
                <div style="font-weight:600;">${esc(d ? d.name : c.dealerId)} ${c.unread ? `<span class="badge b-danger">${c.unread}</span>` : ''}</div>
                <div style="font-size:12px;color:var(--text-muted);">${esc(last ? last.text : '')}</div>
              </div>
              <button class="btn btn-sm" data-open-wa="${c.id}" type="button">Open</button>
            </div>`;
          }).join('')}
        </div>
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;font-size:15px;">Today's Kannada Audio Briefing</h3>
            <span class="badge b-info">${esc(state.briefingKannada.generatedAt)}</span>
          </div>
          <p style="margin:0 0 8px;font-size:13px;">${esc(state.briefingKannada.scriptKn)}</p>
          <p style="margin:0 0 12px;font-size:12px;color:var(--text-muted);">Auto-clears at <strong>${esc(state.briefingKannada.expiresAt)}</strong></p>
          <button class="btn btn-primary btn-sm" data-jump="briefing" type="button">Open Audio Briefing</button>
        </div>
      </section>
    `;
  }

  function renderDealers() {
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <input id="dealerSearch" placeholder="Search dealer, city, or GSTIN..." style="min-width:260px;" />
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="dealerRiskFilter">
              <option value="all">All Risk Tiers</option>
              <option value="Critical">Critical (&gt;30d)</option>
              <option value="High">High</option>
              <option value="Watch">Watch</option>
              <option value="Healthy">Healthy</option>
            </select>
            <button class="btn btn-primary btn-sm" data-jump="tally" type="button">Import Tally Ledgers</button>
          </div>
        </div>
        <div class="table-wrap">
          <table id="dealerTable">
            <thead>
              <tr><th>Dealer</th><th>City</th><th>GSTIN</th><th>Due (Tally)</th><th>Credit Limit</th><th>Overdue</th><th>Risk</th></tr>
            </thead>
            <tbody>
              ${state.dealers.map((d) => {
                const cls = d.risk === 'Critical' ? 'b-danger' : d.risk === 'High' ? 'b-warn' : d.risk === 'Watch' ? 'b-info' : 'b-ok';
                return `<tr data-risk="${d.risk}">
                  <td><strong>${esc(d.name)}</strong><br><small style="color:var(--text-muted)">${esc(d.phone)}</small></td>
                  <td>${esc(d.city)}</td>
                  <td class="mono" style="font-size:12px;">${esc(d.gstin || '—')}</td>
                  <td class="mono"><strong>${inr(d.due)}</strong></td>
                  <td class="mono">${inr(d.creditLimit || 300000)}</td>
                  <td class="mono">${d.overdueDays > 0 ? d.overdueDays + ' days' : 'Current'}</td>
                  <td><span class="badge ${cls}">${esc(d.risk)}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderOrders() {
    const stages = state.orderStages;
    return `
      <div class="card">
        <h3 style="margin:0 0 12px;font-size:15px;">Five-Stage Order Tracking</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Order</th><th>Dealer</th><th>Items</th><th>Amount</th><th>5-Stage Progress</th><th>Action</th></tr></thead>
            <tbody>
              ${state.orders.map((o, idx) => {
                const sIdx = stages.indexOf(o.stage);
                return `<tr>
                  <td class="mono"><strong>${esc(o.id)}</strong><br><small>${esc(o.date)}</small></td>
                  <td>${esc(o.dealer)}</td>
                  <td>${esc(o.items)}</td>
                  <td class="mono">${inr(o.amount)}</td>
                  <td style="min-width:190px;">
                    <div style="font-size:12px;font-weight:600;margin-bottom:4px;">${esc(o.stage)} (${sIdx + 1}/5)</div>
                    <div class="stage-bar">${stages.map((_, i) => `<span class="stage-dot ${i <= sIdx ? 'done' : ''}"></span>`).join('')}</div>
                  </td>
                  <td>${sIdx < 4 ? `<button class="btn btn-primary btn-sm" data-advance-order="${idx}" type="button">Next Stage</button>` : '<span class="badge b-ok">Completed</span>'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">Searchable Dealer Catalog (Out-of-Stock Guards Active)</h3>
          <input id="catalogSearch" placeholder="Search SKU or product..." />
        </div>
        <div class="grid-3" id="catalogGrid">
          ${state.products.map((p, idx) => {
            const isOOS = p.stock === 0;
            const isLow = p.stock > 0 && p.stock <= p.reorderLevel;
            return `<div class="card" style="box-shadow:none;background:var(--surface-subtle);">
              <div style="display:flex;justify-content:space-between;align-items:start;gap:6px;">
                <strong style="font-size:13px;">${esc(p.name)}</strong>
                <span class="badge ${isOOS ? 'b-danger' : isLow ? 'b-warn' : 'b-ok'}">${isOOS ? 'OUT OF STOCK' : isLow ? 'Low: ' + p.stock : p.stock + ' ' + p.unit}</span>
              </div>
              <div class="mono" style="font-size:12px;color:var(--text-muted);margin:6px 0;">SKU: ${esc(p.sku)} · HSN: ${esc(p.hsn)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
                <span class="mono" style="font-weight:700;">${inr(p.price)} / ${esc(p.unit)}</span>
                <button class="btn btn-sm ${isOOS ? '' : 'btn-primary'}" ${isOOS ? 'disabled title="Out-of-stock guard blocked ordering"' : `data-add-order="${idx}"`} type="button">
                  ${isOOS ? 'Guarded (0 Stock)' : '+ Quick Order'}
                </button>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderGodown() {
    const godowns = [...new Set(state.products.map((p) => p.godown))];
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <input id="stockSearch" placeholder="Filter SKU or item..." style="min-width:240px;" />
          <select id="godownFilter">
            <option value="all">All Godowns</option>
            ${godowns.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}
          </select>
        </div>
        <div class="table-wrap">
          <table id="stockTable">
            <thead><tr><th>SKU / Product</th><th>Godown</th><th>On Hand</th><th>Reorder Level</th><th>Rate</th><th>Restock Workflow</th></tr></thead>
            <tbody>
              ${state.products.map((p, idx) => {
                const needs = p.stock <= p.reorderLevel;
                return `<tr data-godown="${esc(p.godown)}">
                  <td><strong>${esc(p.name)}</strong><br><small class="mono" style="color:var(--text-muted)">${esc(p.sku)}</small></td>
                  <td>${esc(p.godown)}</td>
                  <td class="mono"><strong style="color:${p.stock === 0 ? 'var(--danger)' : needs ? 'var(--warn)' : 'var(--ok)'}">${p.stock} ${esc(p.unit)}</strong></td>
                  <td class="mono">${p.reorderLevel} ${esc(p.unit)}</td>
                  <td class="mono">${inr(p.price)}</td>
                  <td><button class="btn ${needs ? 'btn-primary' : ''} btn-sm" data-restock="${idx}" type="button">+ Restock 50</button></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderWhatsApp() {
    const chat = state.whatsappChats.find((c) => c.id === activeChatId) || state.whatsappChats[0];
    const dealer = state.dealers.find((d) => d.id === chat.dealerId);
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <div>
            <span class="badge b-ok">Owner & Accounts Restricted</span>
            <span style="font-size:12px;color:var(--text-muted);margin-left:8px;">Auto-linked to Tally dealer ledgers & dues</span>
          </div>
          <span class="mono" style="font-size:12px;color:var(--primary);">Unread & read receipts live</span>
        </div>
        <div class="wa-layout">
          <div class="wa-list">
            ${state.whatsappChats.map((c) => {
              const d = state.dealers.find((x) => x.id === c.dealerId);
              return `<button class="wa-item ${c.id === chat.id ? 'active' : ''}" data-wa-select="${c.id}" type="button">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong>${esc(d ? d.name : c.dealerId)}</strong>
                  ${c.unread ? `<span class="badge b-danger">${c.unread}</span>` : ''}
                </div>
                <div class="mono" style="font-size:11px;color:var(--text-muted);margin-top:3px;">Due: ${inr(d ? d.due : 0)} · ${d ? d.overdueDays + 'd' : ''}</div>
              </button>`;
            }).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div style="background:var(--surface-subtle);padding:10px 12px;border-radius:9px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
              <div><strong>${esc(dealer ? dealer.name : '')}</strong> <small style="color:var(--text-muted)">(${esc(dealer ? dealer.phone : '')})</small></div>
              <div class="mono" style="font-weight:700;color:${dealer && dealer.overdueDays > 30 ? 'var(--danger)' : 'var(--primary)'};">Ledger Due: ${inr(dealer ? dealer.due : 0)}</div>
            </div>
            <div class="wa-thread">
              ${chat.messages.map((m) => `
                <div class="msg ${m.from}">
                  <div>${esc(m.text)}</div>
                  <div class="msg-meta">${esc(m.time)} ${m.from === 'us' ? (m.receipt === 'read' ? '✓✓ Read' : '✓✓ Delivered') : ''}</div>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${state.waTemplates.map((tpl, i) => `<button class="btn btn-sm" data-wa-tpl="${i}" type="button">Template ${i + 1}</button>`).join('')}
            </div>
            <form id="waSendForm" style="display:flex;gap:8px;">
              <input id="waInput" placeholder="Type WhatsApp message to dealer..." style="flex:1;" />
              <button class="btn btn-primary" type="submit">Send</button>
            </form>
          </div>
        </div>
      </div>
    `;
  }

  function renderBriefing() {
    const b = state.briefingKannada;
    return `
      <div class="grid-2">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;font-size:16px;">Daily Kannada Audio Briefing</h3>
            <span class="badge b-ok">Active Today</span>
          </div>
          <p style="font-size:12px;color:var(--text-muted);margin:0 0 12px;">Schedule: Generates automatically at <strong>08:00 AM IST</strong> · Auto-clears at <strong>11:59 PM IST</strong></p>
          <div style="background:var(--surface-subtle);padding:14px;border-radius:10px;margin-bottom:12px;font-size:15px;line-height:1.7;">
            ${esc(b.scriptKn)}
          </div>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:14px;"><strong>English translation:</strong> ${esc(b.scriptEn)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="playBriefingBtn" type="button">▶ Play Kannada Briefing</button>
            <button class="btn" id="stopBriefingBtn" type="button">■ Stop</button>
            <button class="btn" id="regenBriefingBtn" type="button">Regenerate From Live Dues</button>
          </div>
        </div>
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:15px;">Retention & Schedule Policy</h3>
          <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--text-muted);display:flex;flex-direction:column;gap:8px;">
            <li><strong>08:00 AM IST:</strong> Summarizes Tally receivable dues, &gt;30-day risk accounts, zero-stock SKUs, and unread WhatsApp messages into Kannada audio.</li>
            <li><strong>11:59 PM IST:</strong> Audio file and daily cache are automatically purged so next morning starts fresh.</li>
            <li>Uses browser <code>kn-IN</code> SpeechSynthesis for preview playback; connects to Cloud TTS / Gemini TTS in production.</li>
          </ul>
        </div>
      </div>
    `;
  }

  function renderTally() {
    const parsedHtml = lastParsedTally ? `
      <div class="card" style="margin-top:14px;border-color:var(--primary);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div><strong>Parsed ${esc(lastParsedTally.format)}</strong> · ${esc(lastParsedTally.fileName)}</div>
          <button class="btn btn-primary btn-sm" id="mergeTallyBtn" type="button">Merge Into V-CONTROL (${lastParsedTally.rawCount} records)</button>
        </div>
        <div class="grid-3">
          <div style="background:var(--surface-subtle);padding:10px;border-radius:8px;"><strong>${lastParsedTally.ledgers.length}</strong> Dealer Ledgers</div>
          <div style="background:var(--surface-subtle);padding:10px;border-radius:8px;"><strong>${lastParsedTally.stockItems.length}</strong> Stock Items</div>
          <div style="background:var(--surface-subtle);padding:10px;border-radius:8px;"><strong>${lastParsedTally.vouchers.length}</strong> Vouchers</div>
        </div>
      </div>` : '';

    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:16px;">Tally Prime Exchange Hub</h3>
            <small style="color:var(--text-muted)">Compatible with Tally Prime XML (ENVELOPE/TALLYMESSAGE), JSON, CSV, and Excel (.xls XML / HTML)</small>
          </div>
          <button class="btn btn-primary" id="exportTallyXmlBtn" type="button">Download Tally Prime XML</button>
        </div>
        <label class="dropzone" style="display:block;">
          <input type="file" id="tallyFileInput" accept=".xml,.json,.csv,.tsv,.xls,.txt" style="display:none;" />
          <div style="font-weight:700;font-size:15px;margin-bottom:4px;">Drop or Click to Upload Tally Prime File</div>
          <div style="font-size:12px;color:var(--text-muted);">Supports Ledgers (Sundry Debtors), Stock Items, Godown Balances, &amp; Sales/Receipt Vouchers</div>
        </label>
        <div style="margin-top:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:13px;">Or Paste Raw Tally XML / JSON / CSV</strong>
            <button class="btn btn-sm" id="loadSampleXmlBtn" type="button">Load Sample Tally XML</button>
          </div>
          <textarea id="tallyPasteArea" rows="5" style="width:100%;" placeholder="Paste Tally Prime <ENVELOPE> XML, JSON export, or CSV rows here..."></textarea>
          <button class="btn btn-primary btn-sm" id="parsePastedBtn" style="margin-top:8px;" type="button">Parse &amp; Preview</button>
        </div>
        ${parsedHtml}
      </div>
    `;
  }

  function renderEmployees() {
    return `
      <div class="card">
        <h3 style="margin:0 0 12px;font-size:15px;">Daily Travel (TA), Dearness (DA), Boarding (BA) &amp; Dealer Visits</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Employee</th><th>Route (From → To)</th><th>Dealers Visited</th><th>TA (km × rate)</th><th>DA</th><th>Boarding (Stay)</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              ${state.employees.map((e, idx) => {
                const ta = e.km * e.taRate;
                const total = ta + e.da + (e.stay ? e.boarding : 0);
                return `<tr>
                  <td><strong>${esc(e.name)}</strong><br><small style="color:var(--text-muted)">${esc(e.vehicle)} · ${esc(e.date)}</small></td>
                  <td><strong>${esc(e.from)}</strong> → ${esc(e.to)}<br><small class="mono">${e.km} km</small></td>
                  <td>${e.dealersVisited.map((d) => esc(d)).join(', ')}</td>
                  <td class="mono">${inr(ta)}</td>
                  <td class="mono">${inr(e.da)}</td>
                  <td class="mono">${e.stay ? inr(e.boarding) + ' <span class="badge b-info">Stay</span>' : '—'}</td>
                  <td class="mono"><strong>${inr(total)}</strong></td>
                  <td>${e.status === 'Approved' ? '<span class="badge b-ok">Approved</span>' : `<button class="btn btn-primary btn-sm" data-approve-emp="${idx}" type="button">Approve</button>`}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:15px;">Log New Field Visit &amp; Allowance Claim</h3>
        <form id="empClaimForm" class="grid-3">
          <input name="name" placeholder="Employee Name" required />
          <input name="from" placeholder="From Place (e.g. Mysuru)" required />
          <input name="to" placeholder="To Place / Route" required />
          <input name="km" type="number" min="1" placeholder="Distance (km)" required />
          <input name="taRate" type="number" step="0.5" value="4.5" placeholder="TA Rate (₹/km)" />
          <input name="da" type="number" value="350" placeholder="DA (₹)" />
          <input name="dealers" placeholder="Dealers Visited" />
          <input name="boarding" type="number" value="0" placeholder="Boarding if Stay (₹)" />
          <button class="btn btn-primary" type="submit">Add Visit Claim</button>
        </form>
      </div>
    `;
  }

  function renderService() {
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <h3 style="margin:0;font-size:15px;">Service Tickets</h3>
          <select id="ticketStatusFilter">
            <option value="all">All Statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>
        <div class="table-wrap">
          <table id="ticketTable">
            <thead><tr><th>Ticket</th><th>Dealer</th><th>Issue</th><th>Priority</th><th>Assigned</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${state.tickets.map((t, idx) => `
                <tr data-status="${esc(t.status)}">
                  <td class="mono"><strong>${esc(t.id)}</strong></td>
                  <td>${esc(t.dealer)}</td>
                  <td>${esc(t.issue)}</td>
                  <td><span class="badge ${t.priority === 'High' ? 'b-danger' : t.priority === 'Medium' ? 'b-warn' : 'b-info'}">${esc(t.priority)}</span></td>
                  <td>${esc(t.assigned)}</td>
                  <td><span class="badge ${t.status === 'Resolved' ? 'b-ok' : t.status === 'In Progress' ? 'b-warn' : 'b-danger'}">${esc(t.status)}</span></td>
                  <td>${t.status !== 'Resolved' ? `<button class="btn btn-sm" data-resolve-tkt="${idx}" type="button">Mark Resolved</button>` : '—'}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderTeam() {
    return `
      <div class="card">
        <h3 style="margin:0 0 12px;font-size:15px;">Staff Permissions &amp; Privacy-Masked Access PINs</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Staff Member</th><th>Role</th><th>Access PIN</th><th>Permitted Modules</th></tr></thead>
            <tbody>
              ${state.roles.map((r) => `
                <tr>
                  <td><strong>${esc(r.name)}</strong></td>
                  <td>${esc(r.label)}</td>
                  <td>
                    <span class="mono" style="margin-right:8px;">${revealedPins[r.id] ? esc(r.pin) : '••••'}</span>
                    <button class="btn btn-sm" data-toggle-pin="${r.id}" type="button">${revealedPins[r.id] ? 'Mask' : 'Reveal'}</button>
                  </td>
                  <td>${r.access.map((a) => `<span class="badge b-info" style="margin:2px;">${esc(a)}</span>`).join('')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderElectricians() {
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">Electricians Directory (Separate from Dealers)</h3>
          <span class="badge b-info">Upcoming Addition · Preview</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Electrician</th><th>Area</th><th>Specialty</th><th>Points</th><th>Status</th></tr></thead>
            <tbody>
              ${state.electricians.map((e) => `
                <tr>
                  <td class="mono">${esc(e.id)}</td>
                  <td><strong>${esc(e.name)}</strong><br><small>${esc(e.phone)}</small></td>
                  <td>${esc(e.area)}</td>
                  <td>${esc(e.specialty)}</td>
                  <td class="mono">${e.points}</td>
                  <td><span class="badge ${e.status === 'Active' ? 'b-ok' : 'b-warn'}">${esc(e.status)}</span></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderPlanner() {
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:15px;">In-App Planner Calendar</h3>
          <span class="badge b-info">Upcoming Addition · Preview</span>
        </div>
        <div class="triage-bar">
          ${state.plannerEvents.map((ev) => `
            <div class="triage-row">
              <div>
                <div class="mono" style="font-size:12px;color:var(--primary);">${esc(ev.date)} · ${esc(ev.time)}</div>
                <div style="font-weight:600;">${esc(ev.title)}</div>
              </div>
              <span class="badge b-info">${esc(ev.type)}</span>
            </div>`).join('')}
        </div>
      </div>
    `;
  }

  function renderView() {
    const root = document.getElementById('viewRoot');
    const map = {
      dashboard: renderDashboard,
      dealers: renderDealers,
      orders: renderOrders,
      godown: renderGodown,
      whatsapp: renderWhatsApp,
      briefing: renderBriefing,
      tally: renderTally,
      employees: renderEmployees,
      service: renderService,
      team: renderTeam,
      electricians: renderElectricians,
      planner: renderPlanner
    };
    root.innerHTML = (map[activeView] || renderDashboard)();
    bindViewEvents(root);
  }

  function bindViewEvents(root) {
    root.querySelectorAll('[data-jump]').forEach((el) => {
      el.addEventListener('click', () => {
        const dest = el.getAttribute('data-jump');
        if (canAccess(dest)) { activeView = dest; renderAll(); }
        else toast('Restricted for current role.');
      });
    });

    root.querySelectorAll('[data-triage-resolve]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.triageItems.splice(Number(btn.dataset.triageResolve), 1);
        saveState(); renderAll(); toast('Decision logged & synced.');
      });
    });

    root.querySelectorAll('[data-open-wa]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!canAccess('whatsapp')) return toast('WhatsApp inbox is restricted to Owner & Accounts.');
        activeChatId = btn.dataset.openWa;
        activeView = 'whatsapp';
        renderAll();
      });
    });

    const dSearch = root.querySelector('#dealerSearch');
    const dRisk = root.querySelector('#dealerRiskFilter');
    if (dSearch || dRisk) {
      const filterDealers = () => {
        const q = (dSearch?.value || '').toLowerCase();
        const r = dRisk?.value || 'all';
        root.querySelectorAll('#dealerTable tbody tr').forEach((tr) => {
          const okQ = tr.textContent.toLowerCase().includes(q);
          const okR = r === 'all' || tr.dataset.risk === r;
          tr.style.display = okQ && okR ? '' : 'none';
        });
      };
      dSearch?.addEventListener('input', filterDealers);
      dRisk?.addEventListener('change', filterDealers);
    }

    root.querySelectorAll('[data-advance-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const o = state.orders[Number(btn.dataset.advanceOrder)];
        const i = state.orderStages.indexOf(o.stage);
        if (i < 4) { o.stage = state.orderStages[i + 1]; saveState(); renderAll(); toast(`${o.id} moved to ${o.stage}`); }
      });
    });

    root.querySelectorAll('[data-add-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = state.products[Number(btn.dataset.addOrder)];
        if (p.stock <= 0) return toast('Out-of-stock guard prevented order.');
        const qty = Math.min(5, p.stock);
        p.stock -= qty;
        state.orders.unshift({
          id: 'ORD-' + (2600 + state.orders.length + 1),
          dealerId: 'D-101', dealer: state.dealers[0].name,
          items: `${qty}x ${p.name}`, amount: qty * p.price,
          stage: 'Order Placed', date: '2026-12-27', assignedTo: currentRole().name
        });
        saveState(); renderAll(); toast(`Order created for ${qty}x ${p.sku}`);
      });
    });

    const sSearch = root.querySelector('#stockSearch');
    const gFilter = root.querySelector('#godownFilter');
    if (sSearch || gFilter) {
      const filterStock = () => {
        const q = (sSearch?.value || '').toLowerCase();
        const g = gFilter?.value || 'all';
        root.querySelectorAll('#stockTable tbody tr').forEach((tr) => {
          tr.style.display = tr.textContent.toLowerCase().includes(q) && (g === 'all' || tr.dataset.godown === g) ? '' : 'none';
        });
      };
      sSearch?.addEventListener('input', filterStock);
      gFilter?.addEventListener('change', filterStock);
    }

    root.querySelectorAll('[data-restock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = state.products[Number(btn.dataset.restock)];
        p.stock += 50;
        saveState(); renderAll(); toast(`Restocked +50 ${p.unit} of ${p.sku}`);
      });
    });

    root.querySelectorAll('[data-wa-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeChatId = btn.dataset.waSelect;
        const chat = state.whatsappChats.find((c) => c.id === activeChatId);
        if (chat) chat.unread = 0;
        saveState(); renderAll();
      });
    });

    root.querySelectorAll('[data-wa-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chat = state.whatsappChats.find((c) => c.id === activeChatId);
        const d = state.dealers.find((x) => x.id === chat.dealerId);
        const tpl = state.waTemplates[Number(btn.dataset.waTpl)]
          .replace('{{dealer}}', d ? d.name : 'Dealer')
          .replace('{{due}}', d ? d.due.toLocaleString('en-IN') : '0');
        root.querySelector('#waInput').value = tpl;
      });
    });

    root.querySelector('#waSendForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = root.querySelector('#waInput');
      const text = input.value.trim();
      if (!text) return;
      const chat = state.whatsappChats.find((c) => c.id === activeChatId);
      chat.messages.push({ from: 'us', text, time: 'Just now', receipt: 'delivered' });
      input.value = '';
      saveState(); renderAll(); toast('Message sent via WhatsApp Business.');
    });

    root.querySelector('#playBriefingBtn')?.addEventListener('click', () => {
      if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(state.briefingKannada.scriptKn);
        u.lang = 'kn-IN';
        speechSynthesis.speak(u);
        toast('Playing Kannada audio briefing...');
      } else {
        toast('Speech playback unavailable in this browser.');
      }
    });
    root.querySelector('#stopBriefingBtn')?.addEventListener('click', () => {
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    });
    root.querySelector('#regenBriefingBtn')?.addEventListener('click', () => {
      const total = state.dealers.reduce((s, d) => s + d.due, 0);
      state.briefingKannada.scriptEn = `Live update: Total dealer outstanding is ${inr(total)} across ${state.dealers.length} accounts. ${state.products.filter((p) => p.stock === 0).length} SKU(s) are out of stock.`;
      saveState(); renderAll(); toast('Briefing refreshed from live Tally data.');
    });

    root.querySelector('#tallyFileInput')?.addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = window.TallyParser.decodeBuffer(reader.result);
        lastParsedTally = window.TallyParser.parse(text, f.name);
        renderAll();
        toast(`Parsed ${lastParsedTally.rawCount} records from ${f.name}${lastParsedTally.warnings.length ? ' (with warnings)' : ''}`);
      };
      reader.readAsArrayBuffer(f);
    });

    root.querySelector('#loadSampleXmlBtn')?.addEventListener('click', () => {
      root.querySelector('#tallyPasteArea').value = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE><BODY><IMPORTDATA><REQUESTDATA>
<TALLYMESSAGE><LEDGER NAME="Kaveri Hardware &amp; Electricals"><PARENT>Sundry Debtors</PARENT><CLOSINGBALANCE>-145000.00</CLOSINGBALANCE><BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD><LEDGERMOBILE>9845099812</LEDGERMOBILE><PARTYGSTIN>29AAFCK1209M1Z6</PARTYGSTIN><STATENAME>Karnataka</STATENAME></LEDGER></TALLYMESSAGE>
<TALLYMESSAGE><STOCKITEM NAME="V-CONTROL 63A TPN Isolator"><PARENT>Switchgear</PARENT><BASEUNITS>Nos</BASEUNITS><CLOSINGBALANCE>85 Nos</CLOSINGBALANCE><CLOSINGRATE>920.00/Nos</CLOSINGRATE><REORDERBASE>25 Nos</REORDERBASE></STOCKITEM></TALLYMESSAGE>
</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
    });

    root.querySelector('#parsePastedBtn')?.addEventListener('click', () => {
      const txt = root.querySelector('#tallyPasteArea').value.trim();
      if (!txt) return toast('Paste Tally XML, JSON, or CSV content first.');
      lastParsedTally = window.TallyParser.parse(txt, 'pasted-tally-data');
      renderAll();
      toast(`Parsed ${lastParsedTally.rawCount} records.`);
    });

    root.querySelector('#mergeTallyBtn')?.addEventListener('click', () => {
      if (!lastParsedTally) return;
      lastParsedTally.ledgers.forEach((l) => {
        const existing = state.dealers.find((d) => d.name.toLowerCase() === l.name.toLowerCase());
        if (existing) { existing.due = l.due; existing.ledgerBalance = -l.due; }
        else state.dealers.push({ id: 'D-' + (100 + state.dealers.length + 1), name: l.name, city: l.city, phone: l.phone || '—', gstin: l.gstin || '—', creditLimit: 300000, due: l.due, overdueDays: l.due > 100000 ? 15 : 0, creditDays: l.creditDays, risk: l.due > 250000 ? 'Critical' : l.due > 100000 ? 'High' : 'Healthy', lastOrder: 'Imported', ledgerBalance: -l.due });
      });
      lastParsedTally.stockItems.forEach((s) => {
        const ex = state.products.find((p) => p.name.toLowerCase() === s.name.toLowerCase());
        if (ex) { ex.stock = s.qty; if (s.rate) ex.price = s.rate; }
        else state.products.push({ sku: 'TLY-' + (state.products.length + 1), name: s.name, category: s.category, unit: s.unit, price: s.rate || 500, stock: s.qty, reorderLevel: s.reorderLevel || 20, hsn: s.hsn || '8536', godown: s.godown });
      });
      saveState();
      toast(`Merged ${lastParsedTally.ledgers.length} ledgers & ${lastParsedTally.stockItems.length} stock items.`);
      lastParsedTally = null;
      renderAll();
    });

    root.querySelector('#exportTallyXmlBtn')?.addEventListener('click', () => {
      const xml = window.TallyParser.exportToTallyXML(state);
      const blob = new Blob([xml], { type: 'application/xml' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'v-control-nm-tally-prime.xml';
      a.click();
      toast('Downloaded Tally Prime XML exchange file.');
    });

    root.querySelectorAll('[data-approve-emp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.employees[Number(btn.dataset.approveEmp)].status = 'Approved';
        saveState(); renderAll(); toast('Employee TA/DA/BA claim approved.');
      });
    });

    root.querySelector('#empClaimForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const boarding = Number(fd.get('boarding') || 0);
      state.employees.unshift({
        id: 'EMP-0' + (state.employees.length + 1),
        name: fd.get('name'), role: 'Field Executive', vehicle: 'Two-Wheeler',
        from: fd.get('from'), to: fd.get('to'), km: Number(fd.get('km')),
        taRate: Number(fd.get('taRate') || 4.5), da: Number(fd.get('da') || 350),
        stay: boarding > 0, boarding,
        dealersVisited: [String(fd.get('dealers') || 'Assigned Dealer')],
        date: '2026-12-27', status: 'Pending Approval'
      });
      saveState(); renderAll(); toast('Visit & TA/DA/BA claim added.');
    });

    const tFilter = root.querySelector('#ticketStatusFilter');
    tFilter?.addEventListener('change', () => {
      const val = tFilter.value;
      root.querySelectorAll('#ticketTable tbody tr').forEach((tr) => {
        tr.style.display = val === 'all' || tr.dataset.status === val ? '' : 'none';
      });
    });
    root.querySelectorAll('[data-resolve-tkt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tickets[Number(btn.dataset.resolveTkt)].status = 'Resolved';
        saveState(); renderAll(); toast('Ticket resolved.');
      });
    });

    root.querySelectorAll('[data-toggle-pin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.togglePin;
        revealedPins[id] = !revealedPins[id];
        renderAll();
      });
    });
  }

  function renderAll() {
    renderNav();
    renderRoleSelect();
    renderHeader();
    renderView();
  }

  document.getElementById('syncNowBtn').addEventListener('click', () => {
    countdown = 30;
    document.getElementById('syncLabel').textContent = 'Synced · 30s';
    toast('All devices & live chat synced.');
  });

  setInterval(() => {
    countdown -= 1;
    if (countdown <= 0) countdown = 30;
    document.getElementById('syncLabel').textContent = `Synced · ${countdown}s`;
  }, 1000);

  renderAll();
})();
