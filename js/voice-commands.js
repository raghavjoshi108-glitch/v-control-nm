/**
 * V-CONTROL (NM) — Voice Interaction / Dictation Command Engine
 * Uses browser SpeechRecognition (speech-to-text INPUT ONLY — no robotic TTS output!)
 * Parses spoken or typed natural commands and previews every data change before applying.
 */
window.VoiceCommands = (function () {
  'use strict';

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let activeRec = null;

  function isSupported() {
    return !!SpeechRec;
  }

  function startListening(lang, onResult, onStatus) {
    if (!SpeechRec) {
      onStatus?.(false, 'Microphone dictation is not supported in this browser — type your command below.');
      return false;
    }
    stopListening();
    try {
      const rec = new SpeechRec();
      activeRec = rec;
      rec.lang = lang || 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = () => onStatus?.(true, 'Listening... speak your command clearly.');
      rec.onresult = (ev) => {
        let transcript = '';
        let isFinal = false;
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          transcript += ev.results[i][0].transcript;
          if (ev.results[i].isFinal) isFinal = true;
        }
        onResult?.(transcript.trim(), isFinal);
      };
      rec.onerror = (ev) => {
        onStatus?.(false, `Mic stopped: ${ev.error || 'permission denied'}`);
      };
      rec.onend = () => {
        if (activeRec === rec) activeRec = null;
        onStatus?.(false, 'Ready — tap Mic to dictate again.');
      };
      rec.start();
      return true;
    } catch (err) {
      onStatus?.(false, 'Could not start microphone: ' + (err.message || err));
      return false;
    }
  }

  function stopListening() {
    if (activeRec) {
      try { activeRec.stop(); } catch (_) {}
      activeRec = null;
    }
  }

  function norm(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function findProduct(state, query) {
    const q = norm(query);
    if (!q) return null;
    const words = q.split(' ').filter((w) => w.length >= 2);
    return (state.products || []).find((p) => {
      const hay = norm(`${p.name} ${p.sku} ${p.hsn || ''}`);
      return hay.includes(q) || (words.length && words.every((w) => hay.includes(w)));
    }) || (state.products || []).find((p) => {
      const hay = norm(`${p.name} ${p.sku}`);
      return words.some((w) => w.length >= 3 && hay.includes(w));
    }) || null;
  }

  function findDealer(state, query, roleId, roleName) {
    const q = norm(query);
    if (!q) return null;
    const pool = roleId === 'sales'
      ? (state.dealers || []).filter((d) => d.assignedEmployee === roleName)
      : (state.dealers || []);
    const words = q.split(' ').filter((w) => w.length >= 2);
    return pool.find((d) => {
      const hay = norm(`${d.name} ${d.city || ''}`);
      return hay.includes(q) || (words.length && words.every((w) => hay.includes(w)));
    }) || pool.find((d) => {
      const hay = norm(d.name);
      return words.some((w) => w.length >= 3 && hay.includes(w));
    }) || null;
  }

  /**
   * Parses a spoken/typed command into a structured preview action.
   * Never mutates state directly — app.js asks the user to confirm write actions.
   */
  function parseCommand(rawText, state, roleId, roleName) {
    const text = String(rawText || '').trim();
    const lower = text.toLowerCase();
    if (!text) return { type: 'empty', summary: 'Speak or type a command first.' };

    // 1) Navigation commands
    const navMap = [
      { keys: ['month close', 'month end', 'monthly report', 'close month', 'monthly pdf'], view: 'monthclose', label: 'Month-End Closeout' },
      { keys: ['command center', 'dashboard', 'home'], view: 'dashboard', label: 'Command Center' },
      { keys: ['order form', 'new order', 'take order'], view: 'orderform', label: 'Order Form' },
      { keys: ['pipeline', 'orders'], view: 'orders', label: '5-Stage Orders' },
      { keys: ['dealers', 'dealer list', 'employees'], view: 'dealers', label: 'Employees & Dealers' },
      { keys: ['stock', 'godown', 'audit', 'inventory'], view: 'godown', label: 'Physical Stock Audit' },
      { keys: ['voice coach', 'briefing', 'coach'], view: 'voice', label: 'Voice Coach (Aoede)' },
      { keys: ['whatsapp', 'inbox', 'chats'], view: 'whatsapp', label: 'WhatsApp Inbox' },
      { keys: ['tally', 'upload', 'import'], view: 'tally', label: 'Tally Prime Sync' },
      { keys: ['tour', 'tours', 'visit', 'visits', 'ta da'], view: 'tours', label: 'Multi-Stop Tours' },
      { keys: ['ticket', 'service'], view: 'service', label: 'Service Tickets' },
      { keys: ['team', 'staff', 'pin', 'account'], view: 'team', label: 'Team & Settings' },
      { keys: ['electrician', 'electricians'], view: 'electricians', label: 'Electricians' },
      { keys: ['planner', 'calendar', 'schedule'], view: 'planner', label: 'Planner Calendar' }
    ];
    if (/^(open|go to|show|navigate to|view)\b/.test(lower) && !/\b(order for|stock of|phone of)\b/.test(lower)) {
      for (const n of navMap) {
        if (n.keys.some((k) => lower.includes(k))) {
          return { type: 'navigate', view: n.view, summary: `Open ${n.label}`, needsConfirm: false };
        }
      }
    }

    // 2) Clear all data (always requires explicit UI confirm)
    if (/\b(clear all|wipe all|reset all|delete all data)\b/.test(lower)) {
      return {
        type: 'clear_all',
        summary: 'Clear ALL data (dealers, stock, orders, tours, tickets) to start fresh',
        needsConfirm: true,
        danger: true
      };
    }

    // 3) Load demo mode
    if (/\b(load demo|demo mode|sample mode|load sample)\b/.test(lower)) {
      return {
        type: 'load_demo',
        summary: 'Switch to isolated Demo / Sample Mode (never mixes with original Tally data)',
        needsConfirm: true
      };
    }

    // 4) Update physical stock count: "update stock of <product> to <qty>"
    let m = text.match(/(?:update|set|change|count)\s+(?:physical\s+)?(?:stock|count|qty|quantity)\s+(?:of|for)\s+(.+?)\s+(?:to|as|=)\s+(\d+)/i);
    if (m) {
      const prod = findProduct(state, m[1]);
      const qty = Math.max(0, Number(m[2]));
      if (!prod) return { type: 'not_found', summary: `Could not find product matching "${m[1]}".` };
      return {
        type: 'update_stock',
        sku: prod.sku,
        productName: prod.name,
        oldVal: prod.physicalQty != null ? prod.physicalQty : `Tally ${prod.stock}`,
        newQty: qty,
        summary: `Set Physical Count for "${prod.name}" (${prod.sku}) → ${qty} ${prod.unit || 'Nos'} (Tally: ${prod.stock})`,
        needsConfirm: true
      };
    }

    // 5) Update dealer phone: "set phone of <dealer> to <number>"
    m = text.match(/(?:update|set|change)\s+(?:phone|mobile|number|whatsapp)\s+(?:of|for)\s+(.+?)\s+(?:to|as|=)\s+([+\d\s-]{7,18})/i);
    if (m) {
      const dealer = findDealer(state, m[1], roleId, roleName);
      const phone = m[2].replace(/[^\d+]/g, '');
      if (!dealer) return { type: 'not_found', summary: `Could not find dealer matching "${m[1]}".` };
      return {
        type: 'update_dealer_phone',
        dealerId: dealer.id,
        dealerName: dealer.name,
        oldVal: dealer.phone || 'Empty',
        newPhone: phone,
        summary: `Update phone of "${dealer.name}" from ${dealer.phone || 'empty'} → ${phone}`,
        needsConfirm: true
      };
    }

    // 6) Add reminder / note to planner: "add reminder <text>" / "add note <text>"
    m = text.match(/(?:add|create|set)\s+(?:a\s+)?(?:reminder|note|event|task)\s+(.+)/i);
    if (m) {
      const note = m[1].trim();
      return {
        type: 'add_planner',
        title: note,
        summary: `Add Planner reminder: "${note}"`,
        needsConfirm: true
      };
    }

    // 7) Search product: "search product <query>" / "find <query>"
    m = text.match(/(?:search|find|lookup)\s+(?:product\s+)?(.+)/i);
    if (m) {
      return {
        type: 'search_product',
        query: m[1].trim(),
        summary: `Search Stock Audit for "${m[1].trim()}"`,
        needsConfirm: false
      };
    }

    // 8) Draft order: "add order for <dealer> <qty> <product>"
    m = text.match(/(?:add|create|place|take)\s+order\s+(?:for\s+)?(.+?)\s+(\d+)\s+(.+)/i);
    if (m) {
      const dealer = findDealer(state, m[1], roleId, roleName);
      const qty = Math.max(1, Number(m[2]));
      const prod = findProduct(state, m[3]);
      if (!dealer) return { type: 'not_found', summary: `Could not find dealer matching "${m[1]}".` };
      if (!prod) return { type: 'not_found', summary: `Could not find product matching "${m[3]}".` };
      return {
        type: 'draft_order',
        dealerId: dealer.id,
        dealerName: dealer.name,
        sku: prod.sku,
        productName: prod.name,
        qty,
        summary: `Create Order Draft for "${dealer.name}": ${qty} × ${prod.name}`,
        needsConfirm: true
      };
    }

    return {
      type: 'unknown',
      summary: `Didn't recognize "${text}". Try: "Update stock of MCB to 40", "Set phone of Sri Lakshmi to 9845011204", "Add reminder call Bidar dealer", or "Open month close".`
    };
  }

  return { isSupported, startListening, stopListening, parseCommand };
})();
