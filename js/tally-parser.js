/**
 * V-CONTROL (NM) — Hardened Tally Prime Exchange File Parser (v2)
 * Stress-tested against real Tally Prime Windows/Cloud export quirks:
 *   - UTF-16LE / UTF-16BE / UTF-8 BOM & null-byte stripping
 *   - Illegal XML 1.0 control characters (e.g., Tally's classic &#4; Not Applicable)
 *   - Unescaped bare ampersands in party/item names (e.g., "Om Sai & Sons")
 *   - Indian comma formatting & Dr/Cr accounting signs
 *   - Multi-godown BATCHALLOCATIONS.LIST preservation
 *   - XML ENVELOPE/TALLYMESSAGE + Display Report XML (DSPACCNAME/DSPCLAMTA)
 *   - JSON (flat, keyed, tallymessage, nested ENVELOPE.BODY.IMPORTDATA.REQUESTDATA)
 *   - CSV / TSV / Excel 2003 SpreadsheetML (.xls) / HTML-table (.xls)
 */

window.TallyParser = (function () {
  'use strict';

  function cleanText(val) {
    return String(val == null ? '' : val).replace(/\s+/g, ' ').trim();
  }

  /**
   * Sanitizes raw Tally text (handles UTF-8/16 BOM, null bytes from UTF-16LE read as UTF-8).
   */
  function sanitizeRaw(content) {
    let s = String(content == null ? '' : content);
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    // Strip UTF-16 null padding if file was decoded as UTF-8/Latin1
    if (s.indexOf('\u0000') !== -1) s = s.replace(/\u0000/g, '');
    return s;
  }

  /**
   * Sanitizes XML 1.0 content for Tally Prime quirks:
   *  - removes &#4; and other illegal numeric control entities
   *  - removes raw ASCII control chars outside tab/LF/CR
   *  - escapes bare '&' not part of a valid XML entity
   */
  function sanitizeTallyXML(raw) {
    let s = sanitizeRaw(raw);
    s = s.replace(/&#(?:[0-8]|1[124-9]|2\d|3[01]);/g, '');
    s = s.replace(/&#x(?:0?[0-8BbCc]|0?[Ee]|1[0-9A-Fa-f]);/g, '');
    s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
    s = s.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
    return s;
  }

  function decodeBuffer(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function parseTallyNumber(raw) {
    if (raw == null || raw === '') return 0;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    let s = String(raw).replace(/,/g, '').replace(/₹|INR|Rs\.?/gi, '').trim();
    const isCr = /\bCr\.?$/i.test(s);
    const isDr = /\bDr\.?$/i.test(s);
    s = s.replace(/\s*(Dr|Cr)\.?$/i, '');
    const m = s.match(/-?\d+(\.\d+)?/);
    if (!m) return 0;
    let n = parseFloat(m[0]);
    if (isCr && n > 0) n = -n;
    if (isDr && n < 0) n = Math.abs(n);
    return Number.isFinite(n) ? n : 0;
  }

  function parseTallyQty(raw) {
    if (raw == null || raw === '') return { qty: 0, unit: 'Nos' };
    const s = cleanText(raw);
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*([A-Za-z]+)?/);
    if (!m) return { qty: 0, unit: 'Nos' };
    return { qty: Math.abs(parseFloat(m[1])), unit: m[2] || 'Nos' };
  }

  function formatTallyDate(raw) {
    const s = cleanText(raw);
    if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    return s || new Date().toISOString().slice(0, 10);
  }

  function firstText(el, tagNames) {
    for (const tag of tagNames) {
      const node = el.getElementsByTagName(tag)[0];
      if (node && node.textContent) return cleanText(node.textContent);
    }
    return '';
  }

  function detectFormat(content, fileName = '') {
    const lower = (fileName || '').toLowerCase();
    const trimmed = sanitizeRaw(content).trim();
    if (lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
    if (/<html|<table/i.test(trimmed) && lower.endsWith('.xls')) return 'html-xls';
    if (/<\?xml|<ENVELOPE|<TALLYMESSAGE|<Workbook/i.test(trimmed) || lower.endsWith('.xml')) {
      if (/<Workbook/i.test(trimmed)) return 'spreadsheet-xml';
      return 'xml';
    }
    return 'csv';
  }

  function emptyResult(format, fileName) {
    return {
      format,
      fileName: fileName || 'tally-import',
      importedAt: new Date().toISOString(),
      ledgers: [],
      stockItems: [],
      vouchers: [],
      warnings: [],
      rawCount: 0
    };
  }

  function parseXML(content, fileName) {
    const res = emptyResult('Tally Prime XML', fileName);
    const cleaned = sanitizeTallyXML(content);
    const parser = new DOMParser();
    const doc = parser.parseFromString(cleaned, 'text/xml');
    const parseErr = doc.getElementsByTagName('parsererror')[0];
    if (parseErr) {
      res.warnings.push('XML parser reported a recovery warning on malformed tags.');
    }

    // 1. LEDGER nodes
    const ledgers = doc.getElementsByTagName('LEDGER');
    for (let i = 0; i < ledgers.length; i++) {
      const node = ledgers[i];
      const name = cleanText(node.getAttribute('NAME')) || firstText(node, ['NAME', 'LANGUAGENAME']);
      if (!name) continue;
      const parent = firstText(node, ['PARENT']) || 'Sundry Debtors';
      const closingRaw = firstText(node, ['CLOSINGBALANCE', 'OPENINGBALANCE']);
      const closingNum = parseTallyNumber(closingRaw);
      const due = Math.abs(closingNum);
      const creditDaysRaw = firstText(node, ['BILLCREDITPERIOD', 'CREDITPERIOD']);
      const creditDays = parseInt(creditDaysRaw.match(/\d+/)?.[0] || '30', 10);
      res.ledgers.push({
        name,
        parent,
        due,
        openingBalance: parseTallyNumber(firstText(node, ['OPENINGBALANCE'])),
        closingBalance: closingNum,
        creditDays,
        phone: firstText(node, ['LEDGERMOBILE', 'LEDGERPHONE', 'PHONE', 'MOBILE']),
        gstin: firstText(node, ['PARTYGSTIN', 'GSTIN', 'INCOMETAXNUMBER']),
        city: firstText(node, ['STATENAME', 'CITY', 'ADDRESS']) || 'Karnataka',
        source: 'Tally XML'
      });
    }

    // 2. STOCKITEM nodes with full multi-godown BATCHALLOCATIONS.LIST support
    const stocks = doc.getElementsByTagName('STOCKITEM');
    for (let i = 0; i < stocks.length; i++) {
      const node = stocks[i];
      const name = cleanText(node.getAttribute('NAME')) || firstText(node, ['NAME']);
      if (!name) continue;
      const parent = firstText(node, ['PARENT']) || 'Electrical Goods';
      const qtyObj = parseTallyQty(firstText(node, ['CLOSINGBALANCE', 'OPENINGBALANCE']));
      const unit = firstText(node, ['BASEUNITS']) || qtyObj.unit;
      const rate = Math.abs(parseTallyNumber(firstText(node, ['CLOSINGRATE', 'OPENINGRATE', 'STANDARDPRICE', 'RATE'])));
      const reorderObj = parseTallyQty(firstText(node, ['REORDERBASE', 'MINIMUMLEVEL']));
      const hsn = firstText(node, ['HSNCODE']) || '8536';

      const batchNodes = node.getElementsByTagName('BATCHALLOCATIONS.LIST');
      const batches = [];
      for (let b = 0; b < batchNodes.length; b++) {
        const bn = batchNodes[b];
        const bGodown = firstText(bn, ['GODOWNNAME']) || 'Main Godown';
        const bQty = parseTallyQty(firstText(bn, ['CLOSINGBALANCE', 'OPENINGBALANCE']));
        const bRate = Math.abs(parseTallyNumber(firstText(bn, ['CLOSINGRATE', 'RATE'])));
        batches.push({ godown: bGodown, qty: bQty.qty, unit: bQty.unit || unit, rate: bRate || rate });
      }

      res.stockItems.push({
        name,
        category: parent,
        qty: qtyObj.qty,
        unit,
        rate,
        reorderLevel: reorderObj.qty || 20,
        hsn,
        godown: batches[0]?.godown || firstText(node, ['GODOWNNAME']) || 'Main Godown',
        batches,
        source: 'Tally XML'
      });
    }

    // 3. VOUCHER nodes
    const vouchers = doc.getElementsByTagName('VOUCHER');
    for (let i = 0; i < vouchers.length; i++) {
      const node = vouchers[i];
      const vchType = cleanText(node.getAttribute('VCHTYPE')) || firstText(node, ['VOUCHERTYPENAME']) || 'Sales';
      const vchNo = firstText(node, ['VOUCHERNUMBER']) || `VCH-${i + 1}`;
      const date = formatTallyDate(firstText(node, ['DATE', 'EFFECTIVEDATE']));
      const party = firstText(node, ['PARTYLEDGERNAME', 'PARTYNAME']);
      const narration = firstText(node, ['NARRATION']);

      let amount = 0;
      const ledgerEntries = node.getElementsByTagName('ALLLEDGERENTRIES.LIST');
      for (let j = 0; j < ledgerEntries.length; j++) {
        const le = ledgerEntries[j];
        const leName = firstText(le, ['LEDGERNAME']);
        const leAmt = parseTallyNumber(firstText(le, ['AMOUNT']));
        if (party && leName.toLowerCase() === party.toLowerCase()) amount = Math.abs(leAmt);
        else if (amount === 0 && Math.abs(leAmt) > 0) amount = Math.abs(leAmt);
      }

      const invEntries = node.getElementsByTagName('ALLINVENTORYENTRIES.LIST');
      const items = [];
      for (let j = 0; j < invEntries.length; j++) {
        const ie = invEntries[j];
        const itemName = firstText(ie, ['STOCKITEMNAME']);
        const q = parseTallyQty(firstText(ie, ['ACTUALQTY', 'BILLEDQTY']));
        const r = Math.abs(parseTallyNumber(firstText(ie, ['RATE'])));
        const a = Math.abs(parseTallyNumber(firstText(ie, ['AMOUNT'])));
        if (itemName) items.push({ name: itemName, qty: q.qty, unit: q.unit, rate: r, amount: a });
      }

      if (party || amount > 0 || items.length > 0) {
        res.vouchers.push({
          voucherNo: vchNo,
          type: vchType,
          date,
          party: party || 'Cash / Counter',
          amount,
          items,
          narration,
          source: 'Tally XML'
        });
      }
    }

    // 4. Fallback for Display Report XML (DSPACCNAME / DSPCLAMTA)
    if (res.ledgers.length === 0 && res.stockItems.length === 0 && res.vouchers.length === 0) {
      const names = doc.getElementsByTagName('DSPACCNAME');
      const amts = doc.getElementsByTagName('DSPCLAMTA');
      for (let i = 0; i < names.length; i++) {
        const name = firstText(names[i], ['DSPDISPNAME']) || cleanText(names[i].textContent);
        const amt = amts[i] ? Math.abs(parseTallyNumber(amts[i].textContent)) : 0;
        if (name) {
          res.ledgers.push({ name, parent: 'Sundry Debtors', due: amt, creditDays: 30, city: 'Karnataka', source: 'Tally Report XML' });
        }
      }
    }

    res.rawCount = res.ledgers.length + res.stockItems.length + res.vouchers.length;
    return res;
  }

  function parseJSON(content, fileName) {
    const res = emptyResult('Tally Prime JSON', fileName);
    let data;
    try {
      data = JSON.parse(sanitizeRaw(content));
    } catch (err) {
      res.warnings.push(`Invalid JSON syntax: ${err.message}`);
      return res;
    }

    const pushRow = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      const keys = Object.keys(obj).reduce((acc, k) => { acc[k.toLowerCase()] = obj[k]; return acc; }, {});
      const name = keys.name || keys.ledgername || keys.party || keys.partyledgername || keys.dealer;
      const itemName = keys.stockitemname || keys.sku || keys.product || keys.item;
      const vchNo = keys.vouchernumber || keys.voucherno || keys.invoice;

      if (vchNo || ((keys.vchtype || keys.vouchertype) && (keys.amount != null || keys.total != null))) {
        res.vouchers.push({
          voucherNo: cleanText(vchNo || `VCH-${res.vouchers.length + 1}`),
          type: cleanText(keys.vchtype || keys.vouchertype || 'Sales'),
          date: formatTallyDate(keys.date),
          party: cleanText(name || 'Unknown Party'),
          amount: Math.abs(parseTallyNumber(keys.amount ?? keys.total)),
          items: Array.isArray(keys.items) ? keys.items : [],
          narration: cleanText(keys.narration || ''),
          source: 'Tally JSON'
        });
      } else if (itemName || keys.godown || keys.baseunits || (keys.qty != null && keys.rate != null)) {
        const q = parseTallyQty(keys.closingbalance ?? keys.qty ?? keys.stock ?? 0);
        res.stockItems.push({
          name: cleanText(itemName || name),
          category: cleanText(keys.parent || keys.category || keys.group || 'Electrical Goods'),
          qty: q.qty,
          unit: cleanText(keys.baseunits || keys.unit || q.unit),
          rate: Math.abs(parseTallyNumber(keys.closingrate ?? keys.rate ?? keys.price ?? 0)),
          reorderLevel: Math.abs(parseTallyNumber(keys.reorderlevel ?? keys.reorder ?? 20)),
          hsn: cleanText(keys.hsn || keys.hsncode || '8536'),
          godown: cleanText(keys.godown || keys.godownname || 'Main Godown'),
          batches: [],
          source: 'Tally JSON'
        });
      } else if (name) {
        res.ledgers.push({
          name: cleanText(name),
          parent: cleanText(keys.parent || keys.group || 'Sundry Debtors'),
          due: Math.abs(parseTallyNumber(keys.closingbalance ?? keys.due ?? keys.balance ?? keys.amount ?? 0)),
          creditDays: parseInt(keys.creditdays || keys.billcreditperiod || 30, 10) || 30,
          phone: cleanText(keys.phone || keys.mobile || keys.ledgermobile || ''),
          gstin: cleanText(keys.gstin || keys.partygstin || ''),
          city: cleanText(keys.city || keys.state || 'Karnataka'),
          source: 'Tally JSON'
        });
      }
    };

    const unwrapTallyMessages = (msgs) => {
      (Array.isArray(msgs) ? msgs : [msgs]).forEach((m) => {
        if (!m || typeof m !== 'object') return;
        if (m.LEDGER) pushRow(m.LEDGER);
        if (m.STOCKITEM) pushRow({ ...m.STOCKITEM, stockitemname: m.STOCKITEM.NAME });
        if (m.VOUCHER) pushRow({ ...m.VOUCHER, vouchernumber: m.VOUCHER.VOUCHERNUMBER || 'VCH' });
        if (!m.LEDGER && !m.STOCKITEM && !m.VOUCHER) pushRow(m);
      });
    };

    if (Array.isArray(data)) {
      data.forEach(pushRow);
    } else if (data && typeof data === 'object') {
      if (Array.isArray(data.ledgers)) data.ledgers.forEach((l) => pushRow(l));
      if (Array.isArray(data.stockItems)) data.stockItems.forEach((s) => pushRow({ ...s, stockitemname: s.name || s.stockitemname }));
      if (Array.isArray(data.vouchers)) data.vouchers.forEach((v) => pushRow({ ...v, vouchernumber: v.voucherNo || v.vouchernumber || 'VCH' }));
      if (data.tallymessage) unwrapTallyMessages(data.tallymessage);
      const envMsgs = data.ENVELOPE?.BODY?.IMPORTDATA?.REQUESTDATA?.TALLYMESSAGE;
      if (envMsgs) unwrapTallyMessages(envMsgs);
    }

    res.rawCount = res.ledgers.length + res.stockItems.length + res.vouchers.length;
    return res;
  }

  function parseCSVLine(line, delimiter) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function ingestRows(rows, res, sourceLabel) {
    if (rows.length < 2) return res;
    const headers = rows[0].map((h) => cleanText(h).toLowerCase());
    const idx = (patterns) => headers.findIndex((h) => patterns.some((p) => h.includes(p)));

    const iName = idx(['party', 'ledger', 'dealer', 'particulars', 'name']);
    const iItem = idx(['stock item', 'item', 'product', 'sku']);
    const iQty = idx(['qty', 'quantity', 'closing balance', 'stock']);
    const iRate = idx(['rate', 'price', 'mrp']);
    const iAmt = idx(['amount', 'pending', 'due', 'balance', 'total']);
    const iVch = idx(['vch no', 'voucher', 'invoice', 'bill no']);
    const iDate = idx(['date']);
    const iType = idx(['vch type', 'voucher type', 'type']);
    const iCity = idx(['city', 'place', 'state', 'area']);
    const iPhone = idx(['phone', 'mobile', 'contact']);
    const iGodown = idx(['godown', 'warehouse']);
    const iUnit = idx(['unit', 'uom']);

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.every((c) => !cleanText(c))) continue;
      const get = (i) => (i >= 0 && row[i] != null ? cleanText(row[i]) : '');

      if (iVch >= 0 && get(iVch)) {
        res.vouchers.push({
          voucherNo: get(iVch),
          type: get(iType) || 'Sales',
          date: formatTallyDate(get(iDate)),
          party: get(iName) || 'Cash / Counter',
          amount: Math.abs(parseTallyNumber(get(iAmt))),
          items: [],
          narration: '',
          source: sourceLabel
        });
      } else if (iItem >= 0 && get(iItem) && (iRate >= 0 || iGodown >= 0 || iUnit >= 0)) {
        const q = parseTallyQty(get(iQty));
        res.stockItems.push({
          name: get(iItem),
          category: 'Electrical Goods',
          qty: q.qty,
          unit: get(iUnit) || q.unit,
          rate: Math.abs(parseTallyNumber(get(iRate))),
          reorderLevel: 20,
          hsn: '8536',
          godown: get(iGodown) || 'Main Godown',
          batches: [],
          source: sourceLabel
        });
      } else if (iName >= 0 && get(iName)) {
        res.ledgers.push({
          name: get(iName),
          parent: 'Sundry Debtors',
          due: Math.abs(parseTallyNumber(get(iAmt) || get(iQty))),
          creditDays: 30,
          phone: get(iPhone),
          gstin: '',
          city: get(iCity) || 'Karnataka',
          source: sourceLabel
        });
      }
    }
    res.rawCount = res.ledgers.length + res.stockItems.length + res.vouchers.length;
    return res;
  }

  function parseCSV(content, fileName) {
    const res = emptyResult('Tally CSV / Excel', fileName);
    const lines = sanitizeRaw(content).split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return res;
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    const rows = lines.map((l) => parseCSVLine(l, delimiter));
    return ingestRows(rows, res, 'Tally CSV/Excel');
  }

  function parseSpreadsheetXML(content, fileName) {
    const res = emptyResult('Tally Excel XML (.xls)', fileName);
    const doc = new DOMParser().parseFromString(sanitizeTallyXML(content), 'text/xml');
    const rowNodes = doc.getElementsByTagName('Row');
    const rows = [];
    for (let i = 0; i < rowNodes.length; i++) {
      const cells = rowNodes[i].getElementsByTagName('Data');
      const r = [];
      for (let j = 0; j < cells.length; j++) r.push(cleanText(cells[j].textContent));
      if (r.length) rows.push(r);
    }
    return ingestRows(rows, res, 'Tally Excel XML');
  }

  function parseHtmlXls(content, fileName) {
    const res = emptyResult('Tally Excel HTML (.xls)', fileName);
    const doc = new DOMParser().parseFromString(sanitizeRaw(content), 'text/html');
    const trs = doc.querySelectorAll('table tr');
    const rows = [];
    trs.forEach((tr) => {
      const cells = [...tr.querySelectorAll('th, td')].map((td) => cleanText(td.textContent));
      if (cells.length) rows.push(cells);
    });
    return ingestRows(rows, res, 'Tally Excel HTML');
  }

  function parse(content, fileName) {
    const fmt = detectFormat(content, fileName);
    if (fmt === 'json') return parseJSON(content, fileName);
    if (fmt === 'xml') return parseXML(content, fileName);
    if (fmt === 'spreadsheet-xml') return parseSpreadsheetXML(content, fileName);
    if (fmt === 'html-xls') return parseHtmlXls(content, fileName);
    return parseCSV(content, fileName);
  }

  function exportToTallyXML(state) {
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ledgerMsgs = (state.dealers || []).map((d) => `
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <LEDGER NAME="${esc(d.name)}" ACTION="Alter">
          <NAME>${esc(d.name)}</NAME>
          <PARENT>Sundry Debtors</PARENT>
          <OPENINGBALANCE>-${Number(d.due || 0).toFixed(2)}</OPENINGBALANCE>
          <BILLCREDITPERIOD>${d.creditDays || 30} Days</BILLCREDITPERIOD>
          <LEDGERMOBILE>${esc(d.phone)}</LEDGERMOBILE>
          <PARTYGSTIN>${esc(d.gstin)}</PARTYGSTIN>
          <STATENAME>Karnataka</STATENAME>
        </LEDGER>
      </TALLYMESSAGE>`).join('');

    const stockMsgs = (state.products || []).map((p) => `
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <STOCKITEM NAME="${esc(p.name)}" ACTION="Alter">
          <NAME>${esc(p.name)}</NAME>
          <PARENT>${esc(p.category)}</PARENT>
          <BASEUNITS>${esc(p.unit)}</BASEUNITS>
          <CLOSINGBALANCE>${p.stock} ${esc(p.unit)}</CLOSINGBALANCE>
          <CLOSINGRATE>${Number(p.price || 0).toFixed(2)}/${esc(p.unit)}</CLOSINGRATE>
          <REORDERBASE>${p.reorderLevel} ${esc(p.unit)}</REORDERBASE>
          <HSNDETAILS.LIST><HSNCODE>${esc(p.hsn)}</HSNCODE></HSNDETAILS.LIST>
        </STOCKITEM>
      </TALLYMESSAGE>`).join('');

    return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES><SVCURRENTCOMPANY>V-CONTROL (NM)</SVCURRENTCOMPANY></STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>${ledgerMsgs}${stockMsgs}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
  }

  return { parse, decodeBuffer, sanitizeTallyXML, parseTallyNumber, exportToTallyXML, detectFormat };
})();
