/**
 * V-CONTROL (NM) — Month-End Closeout & Multi-Page Archive PDF Generator
 * Generates ONE complete A4 PDF with all monthly data (KPIs, Orders, Tours/TA/DA,
 * Physical Stock Audit, Dealer Dues Snapshot, Tickets, Electricians & Planner),
 * sends it to the Owner's WhatsApp, and resets monthly transactions after approval
 * while PERMANENTLY keeping Dealers and Stock master lists.
 */
window.MonthClose = (function () {
  'use strict';

  function sanitizeAscii(str) {
    return String(str == null ? '' : str)
      .replace(/₹/g, 'Rs. ')
      .replace(/→/g, '->')
      .replace(/–|—/g, '-')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  }

  function fmtInr(n) {
    return 'Rs. ' + Math.round(Number(n || 0)).toLocaleString('en-IN');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function currentMonthLabel() {
    const d = new Date();
    return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }

  function computeSummary(state) {
    const dealers = state.dealers || [];
    const products = state.products || [];
    const orders = state.orders || [];
    const tours = state.tours || [];
    const tickets = state.tickets || [];
    const electricians = state.electricians || [];
    const planner = state.plannerEvents || [];

    const totalDue = dealers.reduce((s, d) => s + Number(d.due || 0), 0);
    const critDue = dealers.filter((d) => Number(d.overdueDays || 0) > 30).reduce((s, d) => s + Number(d.due || 0), 0);
    const orderTotal = orders.reduce((s, o) => s + Number(o.amount || 0), 0);
    const tourClaimTotal = tours.reduce((s, t) => {
      const ta = Number(t.km || 0) * Number(t.taRate || 4.5);
      const da = Number(t.da || 0);
      const lodge = t.stay ? Number(t.lodging || 0) : 0;
      return s + ta + da + lodge;
    }, 0);
    const auditVerified = products.filter((p) => p.physicalQty != null && p.physicalQty !== '').length;
    const auditMismatched = products.filter((p) => p.physicalQty != null && p.physicalQty !== '' && Number(p.physicalQty) !== Number(p.stock)).length;

    return {
      dealersCount: dealers.length,
      productsCount: products.length,
      totalDue,
      critDue,
      ordersCount: orders.length,
      orderTotal,
      toursCount: tours.length,
      tourClaimTotal,
      auditVerified,
      auditMismatched,
      ticketsCount: tickets.length,
      electriciansCount: electricians.length,
      plannerCount: planner.length
    };
  }

  /**
   * Builds a multi-page A4 vector PDF Blob with all monthly data.
   */
  function generateMonthlyPdfBlob(state, monthLabel) {
    const W = 595, H = 842, M = 32;
    const pages = [];
    let ops = [];
    let y = H - M;
    const label = monthLabel || currentMonthLabel();
    const sum = computeSummary(state);

    function newPage() {
      if (ops.length) pages.push(ops.join('\n'));
      ops = [];
      y = H - M - 8;
      text(M, y, `V-CONTROL (NM) - MONTHLY CLOSEOUT REPORT (${label})`, 11, true);
      text(W - M - 110, y, `Page ${pages.length + 1}`, 9, false);
      y -= 10;
      hline(y);
      y -= 16;
    }

    function ensureSpace(minNeeded = 28) {
      if (y - minNeeded < M + 20) newPage();
    }

    function text(x, yy, str, size = 9, bold = false) {
      ops.push('BT');
      ops.push(`/${bold ? 'F2' : 'F1'} ${size} Tf`);
      ops.push(`${x.toFixed(1)} ${yy.toFixed(1)} Td`);
      ops.push(`(${sanitizeAscii(str)}) Tj`);
      ops.push('ET');
    }

    function hline(yy) {
      ops.push(`0.5 w ${M} ${yy.toFixed(1)} m ${(W - M).toFixed(1)} ${yy.toFixed(1)} l S`);
    }

    function sectionTitle(title) {
      ensureSpace(38);
      y -= 6;
      text(M, y, title, 11, true);
      y -= 6;
      hline(y);
      y -= 14;
    }

    function row(lineStr, size = 8.5, bold = false) {
      ensureSpace(14);
      text(M, y, lineStr.slice(0, 108), size, bold);
      y -= 12;
    }

    // Cover / Page 1
    text(M, y - 10, 'V-CONTROL (NM) - MONTHLY ARCHIVE REPORT', 16, true);
    y -= 26;
    text(M, y, `Nakshatra Marketing, Kalaburagi  |  Period: ${label}  |  Generated: ${new Date().toLocaleString('en-IN')}`, 8.5, false);
    y -= 10;
    hline(y);
    y -= 18;

    sectionTitle('1. EXECUTIVE SUMMARY');
    row(`Permanent Master - Dealers: ${sum.dealersCount}  |  Stock SKUs: ${sum.productsCount}`);
    row(`Total Receivables (Tally): ${fmtInr(sum.totalDue)}  |  Critical Overdue (>30d): ${fmtInr(sum.critDue)}`);
    row(`Monthly Orders: ${sum.ordersCount} orders  |  Total Value: ${fmtInr(sum.orderTotal)}`);
    row(`Employee Tours & Visits: ${sum.toursCount} tours  |  Total TA/DA/Lodging Claim: ${fmtInr(sum.tourClaimTotal)}`);
    row(`Physical Stock Audit: ${sum.auditVerified}/${sum.productsCount} verified  |  Variances: ${sum.auditMismatched}`);
    row(`Service Tickets: ${sum.ticketsCount}  |  Electricians Registered: ${sum.electriciansCount}  |  Planner Events: ${sum.plannerCount}`);

    sectionTitle(`2. ORDERS REGISTER (${sum.ordersCount})`);
    if (!(state.orders || []).length) {
      row('No orders recorded this month.');
    } else {
      row('Order ID | Date | Dealer | Stage | Status | Amount', 8, true);
      (state.orders || []).forEach((o) => {
        row(`${o.id} | ${o.date || ''} | ${String(o.dealer || '').slice(0, 26)} | ${o.stage || ''} | ${o.status || ''} | ${fmtInr(o.amount)}`);
      });
    }

    sectionTitle(`3. EMPLOYEE TOURS, TA/DA & LODGING (${sum.toursCount})`);
    if (!(state.tours || []).length) {
      row('No tour entries recorded this month.');
    } else {
      row('ID | Day | Employee | Stops | KM | DA | Lodge | Total | Status', 8, true);
      (state.tours || []).forEach((t) => {
        const ta = Number(t.km || 0) * Number(t.taRate || 4.5);
        const da = Number(t.da || 0);
        const lg = t.stay ? Number(t.lodging || 0) : 0;
        const stops = (t.stops || []).join(' -> ').slice(0, 28);
        row(`${t.id} | D${t.dayNumber || '-'} | ${String(t.employee || '').slice(0, 14)} | ${stops} | ${t.km || 0} | ${fmtInr(da)} | ${fmtInr(lg)} | ${fmtInr(ta + da + lg)} | ${t.status || ''}`);
      });
    }

    sectionTitle(`4. PHYSICAL STOCK AUDIT & VARIANCE (${sum.productsCount} SKUs)`);
    if (!(state.products || []).length) {
      row('No stock items loaded.');
    } else {
      row('SKU | Product | Godown | Tally Qty | Physical | Variance', 8, true);
      (state.products || []).forEach((p) => {
        const has = p.physicalQty != null && p.physicalQty !== '';
        const diff = has ? Number(p.physicalQty) - Number(p.stock) : 'Pending';
        row(`${p.sku} | ${String(p.name || '').slice(0, 30)} | ${String(p.godown || '').slice(0, 15)} | ${p.stock} ${p.unit || ''} | ${has ? p.physicalQty : '-'} | ${diff}`);
      });
    }

    sectionTitle(`5. DEALER MASTER & DUES SNAPSHOT (${sum.dealersCount} - KEPT PERMANENTLY)`);
    if (!(state.dealers || []).length) {
      row('No dealers loaded.');
    } else {
      row('Dealer | City | Phone | GSTIN | Due | Overdue Days', 8, true);
      (state.dealers || []).forEach((d) => {
        row(`${String(d.name || '').slice(0, 26)} | ${String(d.city || '').slice(0, 12)} | ${d.phone || '-'} | ${d.gstin || '-'} | ${fmtInr(d.due)} | ${d.overdueDays || 0}d`);
      });
    }

    sectionTitle(`6. SERVICE TICKETS (${sum.ticketsCount})`);
    if (!(state.tickets || []).length) {
      row('No service tickets recorded.');
    } else {
      (state.tickets || []).forEach((t) => {
        row(`${t.id} | ${String(t.dealer || '').slice(0, 22)} | ${String(t.issue || '').slice(0, 38)} | ${t.status}`);
      });
    }

    sectionTitle(`7. ELECTRICIANS (${sum.electriciansCount}) & PLANNER EVENTS (${sum.plannerCount})`);
    (state.electricians || []).forEach((e) => {
      row(`Electrician: ${e.name} | ${e.phone} | ${e.area} | Added by ${e.addedBy || 'Team'}`);
    });
    (state.plannerEvents || []).forEach((ev) => {
      row(`Event: ${ev.date} ${ev.time} | [${ev.type}] ${ev.title}`);
    });
    if (!(state.electricians || []).length && !(state.plannerEvents || []).length) {
      row('No electricians or planner events recorded.');
    }

    ensureSpace(46);
    y -= 10;
    hline(y);
    y -= 16;
    text(M, y, 'Owner Approval Signature: ___________________________', 9, true);
    text(W - M - 200, y, 'Dealers & Stock Kept Permanently', 8.5, false);

    if (ops.length) pages.push(ops.join('\n'));

    // Assemble multi-page PDF
    const objs = [];
    const addObj = (body) => { objs.push(body); return objs.length; };

    const catalogId = addObj(''); // placeholder 1
    const pagesId = addObj('');   // placeholder 2
    const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

    const pageIds = [];
    pages.forEach((stream) => {
      const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >> >> /Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    });

    objs[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objs.forEach((body, idx) => {
      offsets.push(pdf.length);
      pdf += `${idx + 1} 0 obj ${body} endobj\n`;
    });
    const xrefPos = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) {
      pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    }
    pdf += `trailer << /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

    return new Blob([pdf], { type: 'application/pdf' });
  }

  /**
   * Opens a clean printable HTML view of the entire Monthly Report.
   */
  function printMonthlyReport(state, monthLabel) {
    const label = monthLabel || currentMonthLabel();
    const sum = computeSummary(state);
    const inr = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>V-CONTROL (NM) Monthly Closeout — ${esc(label)}</title>
    <style>
      @page { size: A4 portrait; margin: 12mm; }
      body { font-family: system-ui, -apple-system, sans-serif; color: #111; font-size: 11px; margin: 0; }
      .top { border-bottom: 3px solid #F2A900; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
      h1 { margin: 0; font-size: 20px; } h2 { font-size: 13px; margin: 14px 0 6px; border-bottom: 1px solid #ccc; padding-bottom: 3px; }
      .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
      .kpi { border: 1px solid #ddd; border-radius: 6px; padding: 8px; }
      .kpi strong { display: block; font-size: 14px; margin-top: 2px; font-family: monospace; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10px; }
      th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; }
      th { background: #f3f4f6; } .num { text-align: right; font-family: monospace; }
      .sig { margin-top: 24px; display: flex; justify-content: space-between; font-size: 11px; }
    </style></head><body>
      <div class="top">
        <div><h1>V-CONTROL (NM) — Monthly Closeout Report</h1><div>Nakshatra Marketing, Kalaburagi · Period: <strong>${esc(label)}</strong></div></div>
        <div>Generated: ${esc(new Date().toLocaleString('en-IN'))}</div>
      </div>
      <div class="kpis">
        <div class="kpi">Dealers (Kept)<strong>${sum.dealersCount}</strong></div>
        <div class="kpi">Total Receivables<strong>${inr(sum.totalDue)}</strong></div>
        <div class="kpi">Monthly Orders<strong>${sum.ordersCount} (${inr(sum.orderTotal)})</strong></div>
        <div class="kpi">TA/DA/Lodging<strong>${inr(sum.tourClaimTotal)}</strong></div>
      </div>
      <h2>1. Orders Register (${sum.ordersCount})</h2>
      <table><thead><tr><th>Order</th><th>Date</th><th>Dealer</th><th>Stage</th><th>Status</th><th class="num">Amount</th></tr></thead>
      <tbody>${(state.orders || []).map((o) => `<tr><td>${esc(o.id)}</td><td>${esc(o.date)}</td><td>${esc(o.dealer)}</td><td>${esc(o.stage)}</td><td>${esc(o.status)}</td><td class="num">${inr(o.amount)}</td></tr>`).join('') || '<tr><td colspan="6">No orders</td></tr>'}</tbody></table>
      <h2>2. Employee Tours, TA/DA &amp; Lodging (${sum.toursCount})</h2>
      <table><thead><tr><th>ID</th><th>Day</th><th>Employee</th><th>Stops</th><th class="num">KM</th><th class="num">Claim</th><th>Status</th></tr></thead>
      <tbody>${(state.tours || []).map((t) => { const cl = Number(t.km || 0) * Number(t.taRate || 4.5) + Number(t.da || 0) + (t.stay ? Number(t.lodging || 0) : 0); return `<tr><td>${esc(t.id)}</td><td>D${t.dayNumber || '-'}</td><td>${esc(t.employee)}</td><td>${esc((t.stops || []).join(' → '))}</td><td class="num">${t.km || 0}</td><td class="num">${inr(cl)}</td><td>${esc(t.status)}</td></tr>`; }).join('') || '<tr><td colspan="7">No tours</td></tr>'}</tbody></table>
      <h2>3. Physical Stock Verification (${sum.productsCount} SKUs — Master Kept)</h2>
      <table><thead><tr><th>SKU</th><th>Product</th><th>Godown</th><th class="num">Tally Qty</th><th class="num">Physical</th><th class="num">Variance</th></tr></thead>
      <tbody>${(state.products || []).map((p) => { const has = p.physicalQty != null && p.physicalQty !== ''; const diff = has ? Number(p.physicalQty) - Number(p.stock) : '—'; return `<tr><td>${esc(p.sku)}</td><td>${esc(p.name)}</td><td>${esc(p.godown)}</td><td class="num">${p.stock}</td><td class="num">${has ? p.physicalQty : '—'}</td><td class="num">${diff}</td></tr>`; }).join('') || '<tr><td colspan="6">No stock items</td></tr>'}</tbody></table>
      <h2>4. Dealers Dues Snapshot (${sum.dealersCount} — Master Kept)</h2>
      <table><thead><tr><th>Dealer</th><th>City</th><th>Phone</th><th>GSTIN</th><th class="num">Due</th><th class="num">Overdue</th></tr></thead>
      <tbody>${(state.dealers || []).map((d) => `<tr><td>${esc(d.name)}</td><td>${esc(d.city)}</td><td>${esc(d.phone || '—')}</td><td>${esc(d.gstin || '—')}</td><td class="num">${inr(d.due)}</td><td class="num">${d.overdueDays || 0}d</td></tr>`).join('') || '<tr><td colspan="6">No dealers</td></tr>'}</tbody></table>
      <h2>5. Service Tickets (${sum.ticketsCount}), Electricians (${sum.electriciansCount}) &amp; Planner (${sum.plannerCount})</h2>
      <table><thead><tr><th>Type</th><th>Title / Issue</th><th>Details</th></tr></thead>
      <tbody>
        ${(state.tickets || []).map((t) => `<tr><td>Ticket</td><td>${esc(t.id)} · ${esc(t.dealer)}</td><td>${esc(t.issue)} (${esc(t.status)})</td></tr>`).join('')}
        ${(state.electricians || []).map((e) => `<tr><td>Electrician</td><td>${esc(e.name)}</td><td>${esc(e.phone)} · ${esc(e.area)}</td></tr>`).join('')}
        ${(state.plannerEvents || []).map((ev) => `<tr><td>Planner</td><td>${esc(ev.date)} ${esc(ev.time)}</td><td>${esc(ev.title)}</td></tr>`).join('')}
      </tbody></table>
      <div class="sig"><span>Owner Approval Signature</span><span>Dealers &amp; Stock Lists Permanently Retained</span></div>
      <script>window.onload = function(){ window.print(); };</script>
    </body></html>`;

    const win = window.open('', '_blank');
    if (win) { win.document.write(html); win.document.close(); return true; }
    window.print();
    return false;
  }

  /**
   * Downloads or shares the complete Monthly Closeout PDF directly to the Owner's WhatsApp.
   */
  async function sendToOwnerWhatsApp(state, monthLabel, onToast) {
    const label = monthLabel || currentMonthLabel();
    const sum = computeSummary(state);
    const blob = generateMonthlyPdfBlob(state, label);
    const safeName = label.replace(/[^a-zA-Z0-9]+/g, '-');
    const fileName = `V-CONTROL-NM-Monthly-Closeout-${safeName}.pdf`;
    const file = new File([blob], fileName, { type: 'application/pdf' });

    const summaryText =
      `V-CONTROL (NM) Monthly Closeout Report — ${label}\n` +
      `Dealers (Kept): ${sum.dealersCount} | Stock SKUs (Kept): ${sum.productsCount}\n` +
      `Receivables: Rs. ${Math.round(sum.totalDue).toLocaleString('en-IN')}\n` +
      `Orders: ${sum.ordersCount} (Rs. ${Math.round(sum.orderTotal).toLocaleString('en-IN')})\n` +
      `Tours TA/DA/Lodging: ${sum.toursCount} tours (Rs. ${Math.round(sum.tourClaimTotal).toLocaleString('en-IN')})\n` +
      `Stock Audit Verified: ${sum.auditVerified}/${sum.productsCount} (Variances: ${sum.auditMismatched})\n` +
      `Full monthly report PDF attached. After saving, approve reset inside the app to start next month fresh.`;

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title: fileName, text: summaryText, files: [file] });
        if (onToast) onToast(`Sent ${fileName} via WhatsApp / Share sheet!`);
        return { sent: true, fileName };
      } catch (err) {
        if (err?.name === 'AbortError') return { sent: false, cancelled: true };
      }
    }

    // Desktop fallback: download PDF + open WhatsApp pre-filled to Owner number
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    const digits = String(state.ownerWhatsApp || '').replace(/\D/g, '');
    const waTarget = digits.length >= 10 ? (digits.length === 10 ? '91' + digits : digits) : '';
    window.open(`https://wa.me/${waTarget}?text=${encodeURIComponent(summaryText)}`, '_blank');
    if (onToast) onToast(`Downloaded ${fileName} & opened Owner WhatsApp — attach the PDF!`);
    return { sent: true, fileName };
  }

  return {
    currentMonthLabel,
    computeSummary,
    generateMonthlyPdfBlob,
    printMonthlyReport,
    sendToOwnerWhatsApp
  };
})();
