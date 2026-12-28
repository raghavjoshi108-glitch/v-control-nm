/**
 * V-CONTROL (NM) — Realistic Female Voice Coach Engine (v3.3.0)
 * Primary: Live Gemini TTS Edge Function (`gemini-tts` with voiceName: 'Aoede', warm realistic female tone)
 * Fallback: Smart browser female voice selector (explicitly avoids male voices, tuned natural pitch/rate)
 * Strict Privacy: Employer Smart Briefing is strictly Owner-only.
 */
window.VoiceCoach = (function () {
  'use strict';

  const VOICE_CONFIG = {
    voiceName: 'Aoede',
    voiceStyle: 'sweet_female_intimate',
    lang: 'kn-IN',
    edgeFunctionPath: '/functions/v1/gemini-tts'
  };

  let activeAudio = null;
  let lastFallbackReason = '';

  // Pre-warm voices list so browsers populate female voices before first tap
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
    } catch (_) {}
  }

  function pickFemaleVoice(lang) {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const prefix = lang.toLowerCase().slice(0, 2);
    const maleAvoid = /\b(male|man|ravi|prabhat|mark|david|daniel|george|james|alex|fred|thomas|arthur|richard)\b/i;
    const femaleHints = /\b(female|woman|aoede|neerja|heera|kalpana|priya|aditi|raveena|kavya|ananya|samantha|victoria|karen|zira|veena|lekha|tessa|moira|aria|jenny|sonia)\b|google\s*(ಕನ್ನಡ|हिन्दी|uk english female|us english female|indian)/i;

    const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix) && !maleAvoid.test(v.name));
    const inVoices = voices.filter((v) => /en[-_]in|hi[-_]in|kn[-_]in/i.test(v.lang) && !maleAvoid.test(v.name));
    const allNonMale = voices.filter((v) => !maleAvoid.test(v.name));

    return (
      langVoices.find((v) => femaleHints.test(v.name)) ||
      inVoices.find((v) => femaleHints.test(v.name)) ||
      langVoices[0] ||
      allNonMale.find((v) => femaleHints.test(v.name)) ||
      inVoices[0] ||
      null
    );
  }

  function buildEmployerBriefing(state, lang = 'kn-IN', callerRole = 'sales') {
    if (callerRole !== 'owner') {
      throw new Error('ACCESS_DENIED: Employer Smart Briefing is strictly restricted to Owner role.');
    }
    const totalDue = (state.dealers || []).reduce((s, d) => s + Number(d.due || 0), 0);
    const critical = (state.dealers || []).filter((d) => d.overdueDays > 30);
    const oos = (state.products || []).filter((p) => p.stock === 0);
    const pendingOrders = (state.orders || []).filter((o) => o.status === 'Pending Approval').length;
    const variances = (state.products || []).filter((p) => p.physicalQty != null && Number(p.physicalQty) !== Number(p.stock)).length;
    const unreadWA = (state.whatsappChats || []).reduce((s, c) => s + (c.unread || 0), 0);

    if (lang === 'kn-IN') {
      return `ನಮಸ್ಕಾರ ಸರ್. ವಿ-ಕಂಟ್ರೋಲ್ ಎನ್.ಎಂ ಇಂದಿನ ಸ್ಮಾರ್ಟ್ ಬ್ರೀಫಿಂಗ್. ಒಟ್ಟು ಡೀಲರ್ ಬಾಕಿ ₹${totalDue.toLocaleString('en-IN')}. ${critical.length} ಖಾತೆಗಳು 30 ದಿನಕ್ಕಿಂತ ಹೆಚ್ಚು ಬಾಕಿ ಇವೆ. ಗೋದಾಮಿನಲ್ಲಿ ${oos.length} ಉತ್ಪನ್ನಗಳು ಸ್ಟಾಕ್ ಶೂನ್ಯವಾಗಿವೆ, ಮತ್ತು ${variances} ಐಟಂಗಳಿಗೆ ಭೌತಿಕ ಸ್ಟಾಕ್ ವ್ಯತ್ಯಾಸ ಕಂಡುಬಂದಿದೆ. ಅನುಮೋದನೆಗೆ ${pendingOrders} ಹೊಸ ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ${unreadWA} ವಾಟ್ಸಾಪ್ ಸಂದೇಶಗಳು ಬಾಕಿ ಇವೆ. ಶುಭ ದಿನ!`;
    }
    return `Good morning sir. Here is your V-CONTROL NM smart briefing. Total Tally receivables are ₹${totalDue.toLocaleString('en-IN')}. ${critical.length} accounts are overdue by more than 30 days. ${oos.length} SKUs are out of stock, and ${variances} items show physical stock variance to recheck in Tally. You have ${pendingOrders} orders pending approval and ${unreadWA} unread WhatsApp messages.`;
  }

  function buildEmployeeBriefing(state, empName, lang = 'kn-IN') {
    const linked = (state.dealers || []).filter((d) => d.assignedEmployee === empName);
    const cycle = state.claimCycle === '15d' ? '15 ದಿನಗಳಿಗೊಮ್ಮೆ' : 'ತಿಂಗಳಿಗೊಮ್ಮೆ';
    const cycleEn = state.claimCycle === '15d' ? 'every 15 days (Fortnightly)' : 'once a month (Monthly)';
    const firstDue = linked.reduce((s, d) => s + Number(d.due || 0), 0);

    if (lang === 'kn-IN') {
      return `ನಮಸ್ಕಾರ ${empName} ಅವರಿಗೆ. ನಿಮ್ಮ ಇಂದಿನ ಪ್ರವಾಸ ಮಾರ್ಗದರ್ಶಿ ಸಿದ್ಧವಾಗಿದೆ. ನಿಮಗೆ ${linked.length} ಡೀಲರ್‌ಗಳು ಲಿಂಕ್ ಆಗಿದ್ದಾರೆ. ಒಟ್ಟು ಸಂಗ್ರಹಿಸಬೇಕಾದ ಬಾಕಿ ₹${firstDue.toLocaleString('en-IN')}. ದಯವಿಟ್ಟು ಪ್ರವಾಸದ ಎಲ್ಲಾ ಊರುಗಳು ಮತ್ತು ಡೀಲರ್ ಭೇಟಿಗಳನ್ನು ಒಂದೇ ಟೂರ್‌ನಲ್ಲಿ ಸೇರಿಸಿ. ನಿಮ್ಮ TA, DA ಮತ್ತು ವಸತಿ ಭತ್ಯೆಯನ್ನು ${cycle} ಕ್ಲೈಮ್ ಮಾಡಬಹುದು. ಶುಭ ಪ್ರವಾಸ!`;
    }
    return `Hello ${empName}. Here is your daily field voice coach briefing. You have ${linked.length} linked dealers with ₹${firstDue.toLocaleString('en-IN')} total dues to follow up. Please log all stops and dealer visits under a single tour entry. Your TA, DA, and lodging expenses are set to claim ${cycleEn}. Have a productive day!`;
  }

  function stop() {
    if (activeAudio) {
      try { activeAudio.pause(); activeAudio.currentTime = 0; } catch (_) {}
      activeAudio = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  async function speak(text, lang = 'kn-IN', onStateChange) {
    stop();
    lastFallbackReason = '';
    if (onStateChange) onStateChange(true, 'Connecting Aoede realistic female voice...');

    const supa = window.VCONTROL_SUPABASE;
    const session = supa?.getSession ? supa.getSession() : null;
    const bearer = session?.access_token;

    // 1) Primary: Realistic AI Female Voice (Aoede) via Supabase gemini-tts Edge Function
    if (supa && supa.url && supa.publishableKey && bearer) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 25000);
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
            voiceName: VOICE_CONFIG.voiceName,
            voiceStyle: VOICE_CONFIG.voiceStyle
          }),
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          activeAudio = new Audio(url);
          activeAudio.onended = () => {
            URL.revokeObjectURL(url);
            if (onStateChange) onStateChange(false, 'Finished (Aoede AI Female Voice)');
          };
          activeAudio.onerror = () => {
            URL.revokeObjectURL(url);
            if (onStateChange) onStateChange(false, 'Audio playback error');
          };
          await activeAudio.play();
          if (onStateChange) onStateChange(true, 'Playing Aoede AI Female Voice (Realistic)');
          return;
        } else {
          const errJson = await res.json().catch(() => ({}));
          lastFallbackReason = errJson?.error || `Edge Function HTTP ${res.status}`;
        }
      } catch (err) {
        lastFallbackReason = err?.name === 'AbortError' ? 'Aoede AI voice timed out' : 'Aoede AI voice unreachable';
      }
    } else if (!bearer) {
      lastFallbackReason = 'Sign in via Cloud Sign In to unlock Aoede AI realistic voice';
    }

    // 2) Tuned browser female voice fallback (never silently drops to male voice)
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const v = pickFemaleVoice(lang);
      if (v) u.voice = v;
      u.rate = 0.92;
      u.pitch = 1.08;
      u.onend = () => {
        if (onStateChange) onStateChange(false, lastFallbackReason ? `Done (Browser fallback · ${lastFallbackReason})` : 'Done');
      };
      u.onerror = () => {
        if (onStateChange) onStateChange(false, 'Stopped');
      };
      window.speechSynthesis.speak(u);
      const label = v ? `${v.name}` : `Female fallback (${lang})`;
      if (onStateChange) {
        onStateChange(true, lastFallbackReason ? `Fallback: ${label} — ${lastFallbackReason}` : `Playing Female Voice (${label})`);
      }
    } else {
      if (onStateChange) onStateChange(false, 'Speech unavailable in this browser');
    }
  }

  return { VOICE_CONFIG, buildEmployerBriefing, buildEmployeeBriefing, speak, stop };
})();
