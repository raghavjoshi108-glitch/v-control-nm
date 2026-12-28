/**
 * V-CONTROL (NM) — Tally Prime Exchange File Parser (v3 — Real Report Ready)
 * Supports ALL Tally Prime export formats:
 *   1. Master.xml (ENVELOPE -> TALLYMESSAGE: LEDGER, STOCKITEM, BATCHALLOCATIONS.LIST, VOUCHER)
 *   2. GrpBills.xml (Group Outstandings / Bills Receivable: BILLFIXED, BILLDATE, BILLREF, BILLPARTY, BILLCL, BILLDUE, BILLOVERDUE)
 *   3. GrpSum.xml (Group Summary: DSPACCNAME/DSPDISPNAME + DSPACCINFO/DSPCLDRAMT/DSPCLDRAMTA/DSPCLCRAMTA)
 *   4. GrpSum.json / GrpBills.json / Tally JSON (flat, keyed, DSPACCNAME, BILLFIXED, ENVELOPE.TALLYMESSAGE)
 *   5. GrpSum.xlsx / .xls / .csv / .tsv (binary .xlsx via SheetJS when available, Excel XML, HTML .xls, CSV/TSV)
 *   6. Windows UTF-16LE/BE/UTF-8 BOM, illegal &#4; control chars, bare '&' escaping, Indian Dr/Cr signs
 */

window.TallyParser = (function () {
  'use strict';

  function cleanText(val) {
    return String(val == null ? '' : val).replace(/\s+/g, ' ').trim();
  }

  function sanitizeRaw(content) {
    let s = String(content == null ? '' : content);
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    if (s.indexOf('\u0000') !== -1) s = s.replace(/\u0000/g, '');
    return s;
  }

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
    if (/<\?xml|<ENVELOPE|<TALLYMESSAGE|<BILLFIXED|<DSPACCNAME|<Workbook/i.test(trimmed) || lower.endsWith('.xml')) {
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
      bills: [],
      stockItems: [],
      vouchers: [],
      warnings: [],
      rawCount: 0
    };
  }

  function parseAnyDate(str) {
    const s = cleanText(str);
    if (!s) return null;
    if (/^\d{8}$/.test(s)) {
      const d = new Date(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)));
      return isNaN(d.getTime()) ? null : d;
    }
    const dmy = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3,}|\d{1,2})[-/\s](\d{2,4})$/);
    if (dmy) {
      const day = Number(dmy[1]);
      const monMap = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
      const mon = isNaN(Number(dmy[2])) ? monMap[dmy[2].slice(0, 3).toLowerCase()] : Number(dmy[2]) - 1;
      let yr = Number(dmy[3]);
      if (yr < 100) yr += 2000;
      if (mon != null && mon >= 0 && mon <= 11) {
        const d = new Date(yr, mon, day);
        return isNaN(d.getTime()) ? null : d;
      }
    }
    const parsed = new Date(s);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  function computeOverdueFromDate(dateStr) {
    const d = parseAnyDate(dateStr);
    if (!d) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);
    const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
    return diff > 0 ? diff : 0;
  }

  function normalizeDueDateLabel(dateStr) {
    const d = parseAnyDate(dateStr);
    if (!d) return cleanText(dateStr);
    return d.toISOString().slice(0, 10);
  }

  function isValidGstin(gstin) {
    const g = String(gstin || '').trim().toUpperCase().replace(/\s+/g, '');
    return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g);
  }

  function isValidPhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    return digits.length >= 10;
  }

  function isValidAddress(addr) {
    const a = String(addr || '').trim();
    if (!a || a === '—' || a === '-' || a.toLowerCase() === 'n/a') return false;
    return a.length >= 3;
  }

  function validateDealer(dealer) {
    const gstin = String(dealer?.gstin || '').trim().toUpperCase().replace(/\s+/g, '');
    const phone = String(dealer?.phone || '').trim();
    const address = String(dealer?.address || dealer?.city || '').trim();
    const missing = [];
    if (!gstin || gstin === '—' || gstin === '-') {
      missing.push('GSTIN');
    } else if (!isValidGstin(gstin)) {
      missing.push('GSTIN (invalid 15-char format)');
    }
    if (!phone) {
      missing.push('Phone');
    } else if (!isValidPhone(phone)) {
      missing.push('Phone (need 10+ digits)');
    }
    if (!isValidAddress(address)) {
      missing.push('Address');
    }
    return {
      valid: missing.length === 0,
      missing,
      gstin,
      phone,
      address
    };
  }

  function extractAddressFromNode(node) {
    const parts = [];
    const addrNodes = node.getElementsByTagName('ADDRESS');
    for (let i = 0; i < addrNodes.length; i++) {
      const t = cleanText(addrNodes[i].textContent);
      if (t && !parts.includes(t)) parts.push(t);
    }
    const city = firstText(node, ['CITY']);
    if (city && !parts.some((p) => p.toLowerCase().includes(city.toLowerCase()))) parts.push(city);
    const pin = firstText(node, ['PINCODE', 'PIN']);
    if (pin && !parts.some((p) => p.includes(pin))) parts.push(pin);
    const stateName = firstText(node, ['STATENAME']);
    if (parts.length && stateName && !parts.some((p) => p.toLowerCase().includes(stateName.toLowerCase()))) parts.push(stateName);
    return parts.join(', ');
  }

  function aggregateBillsIntoLedgers(res) {
    if (!res.bills.length || res.ledgers.length > 0) return;
    const byParty = new Map();
    for (const b of res.bills) {
      const key = b.party.toLowerCase();
      const computedOd = b.overdueDays > 0 ? b.overdueDays : computeOverdueFromDate(b.dueDate);
      const normDue = normalizeDueDateLabel(b.dueDate);
      if (!byParty.has(key)) {
        byParty.set(key, {
          name: b.party,
          parent: 'Sundry Debtors',
          due: 0,
          openingBalance: 0,
          closingBalance: 0,
          creditDays: 30,
          overdueDays: 0,
          dueDate: normDue || '',
          phone: '',
          gstin: '',
          address: '',
          city: '',
          billCount: 0,
          source: res.format
        });
      }
      const d = byParty.get(key);
      d.due += b.pending;
      d.closingBalance = -d.due;
      d.overdueDays = Math.max(d.overdueDays, computedOd || 0);
      if (normDue && (!d.dueDate || normDue < d.dueDate)) d.dueDate = normDue;
      d.billCount += 1;
    }
    res.ledgers = [...byParty.values()];
  }

  function detectUnsupportedReport(text) {
    const sample = String(text || '').slice(0, 4000);
    if (/\b(BALANCE\s*SHEET)\b/i.test(sample) && !/BILLFIXED|LEDGER\s+NAME=/i.test(sample)) return 'Balance Sheet';
    if (/\b(PROFIT\s*(&amp;|&|AND)\s*LOSS|P\s*&\s*L\s*ACCOUNT)\b/i.test(sample) && !/BILLFIXED|LEDGER\s+NAME=/i.test(sample)) return 'Profit & Loss Account';
    if (/\b(TRIAL\s*BALANCE)\b/i.test(sample) && !/BILLFIXED|LEDGER\s+NAME=/i.test(sample)) return 'Trial Balance';
    if (/\b(CASH\s*FLOW|FUNDS\s*FLOW|RATIO\s*ANALYSIS|PAYROLL|ATTENDANCE)\b/i.test(sample) && !/BILLFIXED|LEDGER\s+NAME=/i.test(sample)) return 'Unsupported Financial / Payroll Report';
    return null;
  }

  function extractPhoneFromNode(node) {
    const direct = firstText(node, [
      'LEDGERMOBILE', 'LEDGERPHONE', 'MOBILENUMBER', 'PHONENUMBER',
      'MOBILE', 'PHONE', 'MOBILENO', 'PHONENO', 'TELEPHONE',
      'LEDGERCONTACT', 'CONTACTNO', 'WHATSAPP', 'LEDGERFAX'
    ]);
    if (direct && /\d{6,}/.test(direct.replace(/\D/g, ''))) return direct;
    const contactLists = node.getElementsByTagName('CONTACTDETAILS.LIST');
    for (let c = 0; c < contactLists.length; c++) {
      const p = firstText(contactLists[c], ['PHONENUMBER', 'MOBILENUMBER', 'PHONE', 'MOBILE']);
      if (p && /\d{6,}/.test(p.replace(/\D/g, ''))) return p;
    }
    const addrLists = node.getElementsByTagName('ADDRESS');
    for (let a = 0; a < addrLists.length; a++) {
      const txt = cleanText(addrLists[a].textContent);
      const m = txt.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/);
      if (m) return m[0];
    }
    return '';
  }

  function parseXML(content, fileName) {
    const res = emptyResult('Tally Prime XML', fileName);
    const cleaned = sanitizeTallyXML(content);
    const unsupported = detectUnsupportedReport(cleaned);
    if (unsupported) {
      res.warnings.push(`Unsupported report detected: "${unsupported}". This app reads Sundry Debtors & subgroups (GrpSum / GrpBills / Master XML), Stock Items, and Sales/Receipt Vouchers — NOT Balance Sheet, P&L, or Trial Balance.`);
      return res;
    }
    const doc = new DOMParser().parseFromString(cleaned, 'text/xml');
    if (doc.getElementsByTagName('parsererror')[0]) {
      res.warnings.push('XML parser recovered from malformed tags.');
    }

    // 1. GrpBills.xml — Group Outstandings / Bills Receivable (BILLFIXED + BILLCL + BILLDUE + BILLOVERDUE)
    const billFixed = doc.getElementsByTagName('BILLFIXED');
    if (billFixed.length > 0) {
      res.format = 'Tally Prime GrpBills XML';
      const billCl = doc.getElementsByTagName('BILLCL');
      const billDue = doc.getElementsByTagName('BILLDUE');
      const billOverdue = doc.getElementsByTagName('BILLOVERDUE');
      for (let i = 0; i < billFixed.length; i++) {
        const bf = billFixed[i];
        const party = firstText(bf, ['BILLPARTY', 'PARTYNAME']);
        const ref = firstText(bf, ['BILLREF', 'BILLNAME']) || `BILL-${i + 1}`;
        const date = formatTallyDate(firstText(bf, ['BILLDATE', 'DATE']));
        const pending = billCl[i] ? Math.abs(parseTallyNumber(billCl[i].textContent)) : 0;
        const dueDateRaw = billDue[i] ? cleanText(billDue[i].textContent) : firstText(bf, ['BILLDUE', 'DUEON', 'DUEDATE']);
        const dueDate = normalizeDueDateLabel(dueDateRaw);
        const explicitOd = billOverdue[i] ? Math.max(0, parseInt(String(billOverdue[i].textContent).match(/\d+/)?.[0] || '0', 10)) : 0;
        const overdueDays = explicitOd > 0 ? explicitOd : computeOverdueFromDate(dueDateRaw);
        if (party) {
          res.bills.push({ ref, date, party, pending, dueDate, overdueDays, source: 'GrpBills XML' });
        }
      }
      aggregateBillsIntoLedgers(res);
    }

    // 2. Master.xml — LEDGER nodes
    const ledgers = doc.getElementsByTagName('LEDGER');
    for (let i = 0; i < ledgers.length; i++) {
      const node = ledgers[i];
      const name = cleanText(node.getAttribute('NAME')) || firstText(node, ['NAME', 'LANGUAGENAME']);
      if (!name) continue;
      const parent = firstText(node, ['PARENT']) || 'Sundry Debtors';
      const closingRaw = firstText(node, ['CLOSINGBALANCE', 'OPENINGBALANCE']);
      const closingNum = parseTallyNumber(closingRaw);
      const creditDaysRaw = firstText(node, ['BILLCREDITPERIOD', 'CREDITPERIOD']);
      const creditDays = parseInt(creditDaysRaw.match(/\d+/)?.[0] || '30', 10);
      const address = extractAddressFromNode(node);
      const dueDateRaw = firstText(node, ['BILLDUE', 'DUEON', 'DUEDATE']);
      const dueDate = normalizeDueDateLabel(dueDateRaw);
      res.ledgers.push({
        name,
        parent,
        due: Math.abs(closingNum),
        openingBalance: parseTallyNumber(firstText(node, ['OPENINGBALANCE'])),
        closingBalance: closingNum,
        creditDays,
        dueDate,
        overdueDays: computeOverdueFromDate(dueDateRaw),
        phone: extractPhoneFromNode(node),
        gstin: firstText(node, ['PARTYGSTIN', 'GSTIN', 'INCOMETAXNUMBER']),
        address,
        city: address || firstText(node, ['CITY', 'STATENAME']) || '',
        source: 'Master XML'
      });
    }

    // 3. Master.xml — STOCKITEM nodes with multi-godown BATCHALLOCATIONS.LIST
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
        name, category: parent, qty: qtyObj.qty, unit, rate,
        reorderLevel: reorderObj.qty || 20, hsn,
        godown: batches[0]?.godown || firstText(node, ['GODOWNNAME']) || 'Main Godown',
        batches, source: 'Master XML'
      });
    }

    // 4. VOUCHER nodes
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
        res.vouchers.push({ voucherNo: vchNo, type: vchType, date, party: party || 'Cash / Counter', amount, items, narration, source: 'Tally XML' });
      }
    }

    // 5. GrpSum.xml — Group Summary Report XML (DSPACCNAME / DSPACCINFO / DSPCLDRAMTA / DSPCLCRAMTA / DSPCLAMTA)
    if (res.ledgers.length === 0 && res.bills.length === 0 && res.stockItems.length === 0) {
      const names = doc.getElementsByTagName('DSPACCNAME');
      const infos = doc.getElementsByTagName('DSPACCINFO');
      const clAmts = doc.getElementsByTagName('DSPCLAMTA');
      if (names.length > 0) {
        res.format = 'Tally Prime GrpSum XML';
        for (let i = 0; i < names.length; i++) {
          const name = firstText(names[i], ['DSPDISPNAME']) || cleanText(names[i].textContent);
          if (!name) continue;
          let dr = 0, cr = 0, fallback = 0;
          if (infos[i]) {
            dr = Math.abs(parseTallyNumber(firstText(infos[i], ['DSPCLDRAMTA', 'DSPCLDRAMT'])));
            cr = Math.abs(parseTallyNumber(firstText(infos[i], ['DSPCLCRAMTA', 'DSPCLCRAMT'])));
            fallback = Math.abs(parseTallyNumber(firstText(infos[i], ['DSPCLAMTA', 'DSPNETAMTA'])));
          }
          if (!dr && !cr && !fallback && clAmts[i]) {
            fallback = Math.abs(parseTallyNumber(clAmts[i].textContent));
          }
          const due = dr || cr || fallback;
          res.ledgers.push({
            name, parent: 'Sundry Debtors', due,
            openingBalance: 0, closingBalance: -due,
            creditDays: 30, overdueDays: 0,
            phone: '', gstin: '', city: 'Karnataka',
            source: 'GrpSum XML'
          });
        }
      }
    }

    res.rawCount = res.ledgers.length + res.bills.length + res.stockItems.length + res.vouchers.length;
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

      // Handle GrpSum.json nested DSPACCNAME / DSPACCINFO
      if (keys.dspaccname || keys.dspdispname) {
        const name = cleanText(
          typeof keys.dspaccname === 'object' ? (keys.dspaccname?.DSPDISPNAME || keys.dspaccname?.dspdispname) : (keys.dspdispname || keys.dspaccname)
        );
        const info = keys.dspaccinfo || keys;
        const dr = Math.abs(parseTallyNumber(info?.DSPCLDRAMT?.DSPCLDRAMTA ?? info?.DSPCLDRAMTA ?? info?.dspcldramta ?? keys.debit ?? keys.dr));
        const cr = Math.abs(parseTallyNumber(info?.DSPCLCRAMT?.DSPCLCRAMTA ?? info?.DSPCLCRAMTA ?? info?.dspclcramta ?? keys.credit ?? keys.cr));
        const amt = dr || cr || Math.abs(parseTallyNumber(info?.DSPCLAMTA ?? keys.closingbalance ?? keys.amount));
        if (name) {
          res.format = 'Tally Prime GrpSum JSON';
          res.ledgers.push({ name, parent: 'Sundry Debtors', due: amt, openingBalance: 0, closingBalance: -amt, creditDays: 30, overdueDays: 0, phone: '', gstin: '', city: 'Karnataka', source: 'GrpSum JSON' });
        }
        return;
      }

      // Handle GrpBills.json BILLFIXED / BILLPARTY / BILLCL
      if (keys.billfixed || keys.billparty || keys.billref) {
        const bf = keys.billfixed || keys;
        const party = cleanText(bf.BILLPARTY || bf.billparty || keys.party);
        const ref = cleanText(bf.BILLREF || bf.billref || `BILL-${res.bills.length + 1}`);
        const pending = Math.abs(parseTallyNumber(keys.billcl ?? keys.closingbalance ?? keys.pending ?? keys.amount));
        const overdueDays = Math.max(0, parseInt(String(keys.billoverdue ?? keys.overdue ?? 0).match(/\d+/)?.[0] || '0', 10));
        if (party) {
          res.format = 'Tally Prime GrpBills JSON';
          res.bills.push({ ref, date: formatTallyDate(bf.BILLDATE || bf.billdate), party, pending, dueDate: cleanText(keys.billdue || ''), overdueDays, source: 'GrpBills JSON' });
        }
        return;
      }

      const name = keys.name || keys.ledgername || keys.party || keys.partyledgername || keys.dealer || keys.particulars;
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
          qty: q.qty, unit: cleanText(keys.baseunits || keys.unit || q.unit),
          rate: Math.abs(parseTallyNumber(keys.closingrate ?? keys.rate ?? keys.price ?? 0)),
          reorderLevel: Math.abs(parseTallyNumber(keys.reorderlevel ?? keys.reorder ?? 20)),
          hsn: cleanText(keys.hsn || keys.hsncode || '8536'),
          godown: cleanText(keys.godown || keys.godownname || 'Main Godown'),
          batches: [], source: 'Tally JSON'
        });
      } else if (name) {
        const drAmt = Math.abs(parseTallyNumber(keys.debit ?? keys.dr ?? 0));
        const crAmt = Math.abs(parseTallyNumber(keys.credit ?? keys.cr ?? 0));
        const due = Math.abs(parseTallyNumber(keys.closingbalance ?? keys.closing_balance ?? keys.due ?? keys.balance ?? keys.amount ?? (drAmt || crAmt)));
        res.ledgers.push({
          name: cleanText(name),
          parent: cleanText(keys.parent || keys.group || 'Sundry Debtors'),
          due, openingBalance: 0, closingBalance: -due,
          creditDays: parseInt(keys.creditdays || keys.billcreditperiod || 30, 10) || 30,
          overdueDays: 0,
          phone: cleanText(keys.phone || keys.mobile || keys.ledgermobile || keys.ledgerphone || keys.phonenumber || keys.mobilenumber || keys.ledgercontact || keys.contactno || keys.whatsapp || ''),
          gstin: cleanText(keys.gstin || keys.partygstin || ''),
          city: cleanText(keys.city || keys.state || 'Karnataka'),
          source: 'Tally JSON'
        });
      }
    };

    const seen = new WeakSet();
    const unwrap = (node) => {
      if (!node || typeof node !== 'object') return;
      if (seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) { node.forEach(unwrap); return; }

      const lk = {};
      for (const k of Object.keys(node)) lk[k.toLowerCase()] = node[k];

      if (lk.ledger && typeof lk.ledger === 'object') { pushRow(lk.ledger); return; }
      if (lk.stockitem && typeof lk.stockitem === 'object') { pushRow({ ...lk.stockitem, stockitemname: lk.stockitem.NAME || lk.stockitem.name }); return; }
      if (lk.voucher && typeof lk.voucher === 'object') { pushRow({ ...lk.voucher, vouchernumber: lk.voucher.VOUCHERNUMBER || lk.voucher.vouchernumber || 'VCH' }); return; }

      if (lk.dspaccname || lk.dspdispname || lk.billfixed || lk.billparty || lk.billref ||
          lk.name || lk.ledgername || lk.party || lk.partyledgername || lk.particulars || lk.stockitemname) {
        pushRow(node);
        return;
      }

      // Otherwise recursively descend into any container object/array (ENVELOPE, BODY, DATA, COLLECTION, Group Summary, etc.)
      for (const k of Object.keys(node)) {
        const val = node[k];
        if (val && typeof val === 'object') unwrap(val);
      }
    };

    unwrap(data);
    aggregateBillsIntoLedgers(res);
    res.rawCount = res.ledgers.length + res.bills.length + res.stockItems.length + res.vouchers.length;
    return res;
  }

  function parseCSVLine(line, delimiter) {
    const out = [];
    let cur = '', inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim()); cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  function ingestRows(rows, res, sourceLabel) {
    // Auto-find header row (Tally Excel exports often have 3–6 title rows above "Particulars"!)
    let headerIdx = 0;
    for (let i = 0; i < Math.min(12, rows.length); i++) {
      const joined = rows[i].map((c) => cleanText(c).toLowerCase()).join(' ');
      if (/particulars|party|ledger|stock item|vch no|debit|credit|pending/.test(joined)) {
        headerIdx = i; break;
      }
    }
    if (rows.length <= headerIdx + 1) return res;
    const headers = rows[headerIdx].map((h) => cleanText(h).toLowerCase());
    const idx = (patterns) => headers.findIndex((h) => patterns.some((p) => h.includes(p)));

    const iName = idx(['party', 'ledger', 'dealer', 'particulars', 'name']);
    const iItem = idx(['stock item', 'item', 'product', 'sku']);
    const iQty = idx(['qty', 'quantity', 'stock']);
    const iRate = idx(['rate', 'price', 'mrp']);
    const iDebit = idx(['debit']);
    const iCredit = idx(['credit']);
    const iAmt = idx(['closing', 'amount', 'pending', 'due', 'balance', 'total']);
    const iVch = idx(['vch no', 'voucher', 'invoice', 'bill no', 'ref no']);
    const iDate = idx(['date']);
    const iType = idx(['vch type', 'voucher type', 'type']);
    const iCity = idx(['city', 'place', 'state', 'area']);
    const iAddr = idx(['address', 'street', 'addr', 'location']);
    const iPhone = idx(['phone', 'mobile', 'contact', 'whatsapp']);
    const iGstin = idx(['gstin', 'gst no', 'gst number', 'gst', 'party gst']);
    const iDueDate = idx(['due on', 'due date', 'duedate', 'bill due']);
    const iOverdue = idx(['overdue', 'over due', 'days overdue', 'ageing']);
    const iGodown = idx(['godown', 'warehouse']);
    const iUnit = idx(['unit', 'uom']);

    for (let r = headerIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.every((c) => !cleanText(c))) continue;
      const get = (i) => (i >= 0 && row[i] != null ? cleanText(row[i]) : '');
      const party = get(iName);
      if (/^(grand total|total|closing balance|opening balance)$/i.test(party)) continue;

      if (iVch >= 0 && get(iVch)) {
        res.vouchers.push({
          voucherNo: get(iVch), type: get(iType) || 'Sales',
          date: formatTallyDate(get(iDate)), party: party || 'Cash / Counter',
          amount: Math.abs(parseTallyNumber(get(iAmt) || get(iDebit) || get(iCredit))),
          items: [], narration: '', source: sourceLabel
        });
      } else if (iItem >= 0 && get(iItem) && (iRate >= 0 || iGodown >= 0 || iUnit >= 0)) {
        const q = parseTallyQty(get(iQty));
        res.stockItems.push({
          name: get(iItem), category: 'Electrical Goods', qty: q.qty,
          unit: get(iUnit) || q.unit, rate: Math.abs(parseTallyNumber(get(iRate))),
          reorderLevel: 20, hsn: '8536', godown: get(iGodown) || 'Main Godown',
          batches: [], source: sourceLabel
        });
      } else if (party) {
        const due = Math.abs(parseTallyNumber(get(iDebit) || get(iCredit) || get(iAmt) || get(iQty)));
        const dueDateRaw = get(iDueDate);
        const dueDate = normalizeDueDateLabel(dueDateRaw);
        const explicitOd = get(iOverdue) ? Math.max(0, parseInt(get(iOverdue).match(/\d+/)?.[0] || '0', 10)) : 0;
        const overdueDays = explicitOd > 0 ? explicitOd : computeOverdueFromDate(dueDateRaw);
        const addr = [get(iAddr), get(iCity)].filter(Boolean).join(', ');
        res.ledgers.push({
          name: party, parent: 'Sundry Debtors', due,
          openingBalance: 0, closingBalance: -due,
          creditDays: 30, dueDate, overdueDays,
          phone: get(iPhone), gstin: get(iGstin), address: addr, city: addr || '',
          source: sourceLabel
        });
      }
    }
    res.rawCount = res.ledgers.length + res.bills.length + res.stockItems.length + res.vouchers.length;
    return res;
  }

  function parseCSV(content, fileName) {
    const res = emptyResult('Tally CSV / Excel', fileName);
    const lines = sanitizeRaw(content).split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return res;
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    return ingestRows(lines.map((l) => parseCSVLine(l, delimiter)), res, 'Tally CSV/Excel');
  }

  function parseSpreadsheetXML(content, fileName) {
    const res = emptyResult('Tally Excel XML (.xls)', fileName);
    const doc = new DOMParser().parseFromString(sanitizeTallyXML(content), 'text/xml');
    const rows = [...doc.getElementsByTagName('Row')]
      .map((rn) => [...rn.getElementsByTagName('Data')].map((d) => cleanText(d.textContent)))
      .filter((r) => r.length);
    return ingestRows(rows, res, 'Tally Excel XML');
  }

  function parseHtmlXls(content, fileName) {
    const res = emptyResult('Tally Excel HTML (.xls)', fileName);
    const doc = new DOMParser().parseFromString(sanitizeRaw(content), 'text/html');
    const rows = [...doc.querySelectorAll('table tr')]
      .map((tr) => [...tr.querySelectorAll('th, td')].map((td) => cleanText(td.textContent)))
      .filter((r) => r.length);
    return ingestRows(rows, res, 'Tally Excel HTML');
  }

  /**
   * Parses binary Excel (.xlsx / .xls) using SheetJS if loaded on window.XLSX,
   * otherwise falls back cleanly to text/XML/CSV parsing.
   */
  function parseArrayBuffer(arrayBuffer, fileName = '') {
    const lower = (fileName || '').toLowerCase();
    if ((lower.endsWith('.xlsx') || lower.endsWith('.xls')) && window.XLSX) {
      try {
        const wb = window.XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
        const sheetName = wb.SheetNames[0];
        const sheet = wb.Sheets[sheetName];
        const rows = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        const res = emptyResult('Tally Prime Excel (.xlsx)', fileName);
        return ingestRows(rows, res, 'Tally Excel .xlsx');
      } catch (err) {
        const res = emptyResult('Tally Prime Excel (.xlsx)', fileName);
        res.warnings.push(`Excel parse error: ${err.message}`);
        return res;
      }
    }
    return parse(decodeBuffer(arrayBuffer), fileName);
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
    return `<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>V-CONTROL (NM)</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${ledgerMsgs}${stockMsgs}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
  }

  return {
    parse, parseArrayBuffer, decodeBuffer, sanitizeTallyXML, parseTallyNumber,
    exportToTallyXML, detectFormat,
    validateDealer, isValidGstin, isValidPhone, isValidAddress, computeOverdueFromDate
  };
})();
