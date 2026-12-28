/**
 * V-CONTROL (NM) — Realistic AI Female Voice Coach (v3.5.0)
 * - ONLY uses realistic Gemini TTS Aoede female voice (NO robotic browser speechSynthesis fallback!)
 * - Display content is ALWAYS in English; ONLY the spoken audio switches between English (en-IN) and Kannada (kn-IN).
 * - Includes smart analytics, projections, and prioritized target-action tables for both Owner & Employee.
 * - Strict Privacy: Owner briefing throws ACCESS_DENIED for non-owner callers.
 */
window.VoiceCoach = (function () {
  'use strict';

  const VOICE_CONFIG = {
    voiceName: 'Aoede',
    edgeFunctionPath: '/functions/v1/gemini-tts'
  };

  let activeAudio = null;

  function getOwnerAnalytics(state) {
    const dealers = state.dealers || [];
    const products = state.products || [];
    const orders = state.orders || [];
    const totalDue = dealers.reduce((s, d) => s + Number(d.due || 0), 0);
    const critical = dealers.filter((d) => Number(d.overdueDays || 0) > 30);
    const withPhone = dealers.filter((d) => String(d.phone || '').replace(/\D/g, '').length >= 7).length;
    const withGstin = dealers.filter((d) => String(d.gstin || '').trim().length >= 10).length;
    const oos = products.filter((p) => Number(p.stock || 0) === 0);
    const variances = products.filter((p) => p.physicalQty != null && Number(p.physicalQty) !== Number(p.stock));
    const pendingOrders = orders.filter((o) => o.status === 'Pending Approval');
    const pendingTours = (state.tours || []).filter((t) => t.status !== 'Approved');
    const topDebtors = [...dealers].sort((a, b) => Number(b.due || 0) - Number(a.due || 0)).slice(0, 8);
    // Conservative projection: 55% of current dues in 15 days, 80% in 30 days
    const proj15 = Math.round(totalDue * 0.55);
    const proj30 = Math.round(totalDue * 0.80);

    return {
      totalDealers: dealers.length,
      withPhone,
      withGstin,
      totalDue,
      criticalCount: critical.length,
      criticalDue: critical.reduce((s, d) => s + Number(d.due || 0), 0),
      oosCount: oos.length,
      varianceCount: variances.length,
      pendingOrdersCount: pendingOrders.length,
      pendingToursCount: pendingTours.length,
      proj15,
      proj30,
      topDebtors
    };
  }

  function getEmployeeCoachPlan(state, empName) {
    const dealers = (state.dealers || []).filter((d) => d.assignedEmployee === empName);
    const totalDue = dealers.reduce((s, d) => s + Number(d.due || 0), 0);
    const missingContact = dealers.filter((d) => String(d.phone || '').replace(/\D/g, '').length < 7);
    const readyToPitch = dealers.filter((d) => Number(d.due || 0) === 0 || Number(d.overdueDays || 0) <= 10);
    const critical = dealers.filter((d) => Number(d.overdueDays || 0) > 30);

    // Build prioritized action rows for smart coaching
    const actionRows = dealers.map((d) => {
      const hasPhone = String(d.phone || '').replace(/\D/g, '').length >= 7;
      let priority = 3;
      let task = 'Routine visit & check reorder stock';
      let tag = 'Order';
      if (Number(d.overdueDays || 0) > 30) {
        priority = 1;
        task = 'Urgent collection follow-up before next dispatch';
        tag = 'Collect';
      } else if (Number(d.due || 0) > 100000) {
        priority = 2;
        task = 'Collect partial payment & confirm next order';
        tag = 'Follow-Up';
      } else if (!hasPhone) {
        priority = 2;
        task = 'Collect dealer mobile number & GSTIN';
        tag = 'Data';
      } else if (Number(d.due || 0) === 0) {
        priority = 2;
        task = 'High order potential — pitch fast-moving switchgear';
        tag = 'Pitch Order';
      }
      return { dealer: d, priority, task, tag };
    }).sort((a, b) => a.priority - b.priority || Number(b.dealer.due || 0) - Number(a.dealer.due || 0));

    const orderTarget = Math.max(50000, dealers.length * 15000);
    const collectionTarget = Math.round(totalDue * 0.6);

    return {
      empName,
      totalDealers: dealers.length,
      totalDue,
      criticalCount: critical.length,
      readyToPitchCount: readyToPitch.length,
      missingContactCount: missingContact.length,
      orderTarget,
      collectionTarget,
      actionRows
    };
  }

  function buildEmployerBriefing(state, callerRole = 'sales') {
    if (callerRole !== 'owner') {
      throw new Error('ACCESS_DENIED: Employer Smart Briefing is strictly restricted to Owner role.');
    }
    const a = getOwnerAnalytics(state);
    const topName = a.topDebtors[0]?.name || 'no dealers loaded yet';
    return `Good morning sir. Here is your V-CONTROL NM executive smart briefing. You currently have ${a.totalDealers} dealers loaded, with ${a.withPhone} having phone numbers and ${a.withGstin} having GSTIN. Total Tally outstanding is ${a.totalDue.toLocaleString('en-IN')} rupees. ${a.criticalCount} accounts are critical over 30 days overdue. Based on your ledger, projected 15-day collection is ${a.proj15.toLocaleString('en-IN')} rupees, and 30-day projection is ${a.proj30.toLocaleString('en-IN')} rupees. Top priority account is ${topName}. You have ${a.pendingOrdersCount} orders and ${a.pendingToursCount} tour claims waiting for approval, and ${a.varianceCount} stock items flagged for physical verification.`;
  }

  function buildEmployeeBriefing(state, empName) {
    const p = getEmployeeCoachPlan(state, empName);
    const topAction = p.actionRows[0];
    const focusLine = topAction
      ? `Start your day with ${topAction.dealer.name}: ${topAction.task}.`
      : 'Upload your dealer list and outstanding report to unlock route priorities.';
    const cyc = state.claimCycle === '15d' ? 'every 15 days' : 'once a month';
    return `Hello ${empName}. Here is your V-CONTROL NM field coach plan. You have ${p.totalDealers} linked dealers and ${p.totalDue.toLocaleString('en-IN')} rupees total outstanding. Your projected collection target is ${p.collectionTarget.toLocaleString('en-IN')} rupees, and recommended order generation target is ${p.orderTarget.toLocaleString('en-IN')} rupees. ${p.readyToPitchCount} dealers are healthy and ready for fresh orders, while ${p.missingContactCount} dealers need phone numbers updated. ${focusLine} Remember to log each day from Day 1 to Day 15 with every morning, afternoon, and night halt interval. Your travel claim cycle is ${cyc}.`;
  }

  function stop() {
    if (activeAudio) {
      try { activeAudio.pause(); activeAudio.currentTime = 0; } catch (_) {}
      activeAudio = null;
    }
  }

  async function speak(text, lang = 'en-IN', onStateChange) {
    stop();
    const langLabel = String(lang).startsWith('kn') ? 'Kannada' : 'English';
    if (onStateChange) onStateChange(true, `Generating realistic Aoede female voice (${langLabel})...`);

    const supa = window.VCONTROL_SUPABASE;
    const session = supa?.getSession ? supa.getSession() : null;
    const bearer = session?.access_token;

    if (!supa || !supa.url || !supa.publishableKey || !bearer) {
      if (onStateChange) {
        onStateChange(false, 'Please tap Login (top-right) and sign in with your Supabase account to play realistic Aoede female voice. (Robotic browser voice has been permanently removed.)');
      }
      return;
    }

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      const res = await fetch(`${supa.url}${VOICE_CONFIG.edgeFunctionPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supa.publishableKey,
          'Authorization': `Bearer ${bearer}`
        },
        body: JSON.stringify({
          text,
          lang,
          voiceName: VOICE_CONFIG.voiceName
        }),
        signal: ctrl.signal
      });
      clearTimeout(timer);

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err?.error || `Voice server HTTP ${res.status}`;
        if (onStateChange) onStateChange(false, `Aoede Voice unavailable: ${msg}`);
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      activeAudio = new Audio(url);
      activeAudio.onended = () => {
        URL.revokeObjectURL(url);
        activeAudio = null;
        if (onStateChange) onStateChange(false, `Finished playing realistic ${langLabel} voice (Aoede).`);
      };
      activeAudio.onerror = () => {
        URL.revokeObjectURL(url);
        activeAudio = null;
        if (onStateChange) onStateChange(false, 'Audio playback failed on this device.');
      };
      await activeAudio.play();
      if (onStateChange) onStateChange(true, `Playing realistic Aoede female voice (${langLabel})`);
    } catch (err) {
      const msg = err?.name === 'AbortError'
        ? 'Voice generation timed out (30s). Please try again.'
        : 'Could not reach Aoede voice server.';
      if (onStateChange) onStateChange(false, msg);
    }
  }

  return {
    VOICE_CONFIG,
    getOwnerAnalytics,
    getEmployeeCoachPlan,
    buildEmployerBriefing,
    buildEmployeeBriefing,
    speak,
    stop
  };
})();
