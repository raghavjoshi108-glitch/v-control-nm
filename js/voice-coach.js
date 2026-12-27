/**
 * V-CONTROL (NM) — Realistic Female Voice Coach Engine
 * Inspired by the Aoede realistic female voice profile (sweet, warm, clear Kannada & English)
 * Supports:
 *   1. Live Gemini TTS Edge Function (`gemini-tts` with voiceName: 'Aoede') when deployed on v-control-nm Supabase
 *   2. Instant smart browser female voice fallback (tuned pitch/rate, prefers natural female kn-IN / en-IN voices)
 *   3. Separate briefings for Employer (Owner Smart Briefing) and Employee (Field Tour Voice Coach)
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

  function pickFemaleVoice(lang) {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const prefix = lang.toLowerCase().slice(0, 2);
    const femaleHints = /female|aoede|neerja|heera|kalpana|priya|aditi|raveena|samantha|victoria|karen|zira|google.*(ಕನ್ನಡ|हिन्दी|indian|india)/i;
    const matchingLang = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    return (
      matchingLang.find((v) => femaleHints.test(v.name)) ||
      matchingLang[0] ||
      voices.find((v) => /en-in/i.test(v.lang) && femaleHints.test(v.name)) ||
      voices.find((v) => femaleHints.test(v.name)) ||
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
    const pendingDealers = (state.pendingDealerApprovals || []).length;
    const pendingClaims = (state.employees || []).filter((e) => e.status !== 'Approved').length;
    const unreadWA = (state.whatsappChats || []).reduce((s, c) => s + (c.unread || 0), 0);

    if (lang === 'kn-IN') {
      return `ನಮಸ್ಕಾರ ಸರ್. ವಿ-ಕಂಟ್ರೋಲ್ ಎನ್.ಎಂ ಇಂದಿನ ಸ್ಮಾರ್ಟ್ ಬ್ರೀಫಿಂಗ್. ಒಟ್ಟು ಡೀಲರ್ ಬಾಕಿ ₹${totalDue.toLocaleString('en-IN')}. ${critical.length} ಖಾತೆಗಳು 30 ದಿನಕ್ಕಿಂತ ಹೆಚ್ಚು ಬಾಕಿ ಇವೆ. ಗೋದಾಮಿನಲ್ಲಿ ${oos.length} ಉತ್ಪನ್ನಗಳು ಸ್ಟಾಕ್ ಶೂನ್ಯವಾಗಿವೆ. ಅನುಮೋದನೆಗೆ ${pendingDealers} ಹೊಸ ಡೀಲರ್ ಅರ್ಜಿಗಳು ಮತ್ತು ${pendingClaims} ಉದ್ಯೋಗಿ ಪ್ರವಾಸ ಭತ್ಯೆ ಕ್ಲೈಮ್‌ಗಳು ಬಾಕಿ ಇವೆ. ${unreadWA} ವಾಟ್ಸಾಪ್ ಸಂದೇಶಗಳಿಗೆ ಉತ್ತರ ಬಾಕಿ ಇದೆ. ಶುಭ ದಿನ!`;
    }
    return `Good morning. Here is your V-CONTROL (NM) smart briefing. Total Tally receivables are ₹${totalDue.toLocaleString('en-IN')}. ${critical.length} accounts are overdue by more than 30 days. ${oos.length} SKUs are out of stock and guarded from ordering. You have ${pendingDealers} new dealer approvals, ${pendingClaims} pending travel allowance claims, and ${unreadWA} unread WhatsApp messages.`;
  }

  function buildEmployeeBriefing(state, empName, lang = 'kn-IN') {
    const linked = (state.dealers || []).filter((d) => d.assignedEmployee === empName);
    const cycle = state.claimCycle === '15d' ? '15 ದಿನಗಳಿಗೊಮ್ಮೆ' : 'ತಿಂಗಳಿಗೊಮ್ಮೆ';
    const cycleEn = state.claimCycle === '15d' ? 'every 15 days (Fortnightly)' : 'once a month (Monthly)';
    const firstDue = linked.reduce((s, d) => s + Number(d.due || 0), 0);

    if (lang === 'kn-IN') {
      return `ನಮಸ್ಕಾರ ${empName} ಅವರಿಗೆ. ನಿಮ್ಮ ಇಂದಿನ ಪ್ರವಾಸ ಮಾರ್ಗದರ್ಶಿ ಸಿದ್ಧವಾಗಿದೆ. ನಿಮಗೆ ${linked.length} ಡೀಲರ್‌ಗಳು ಲಿಂಕ್ ಆಗಿದ್ದಾರೆ. ಒಟ್ಟು ಸಂಗ್ರಹಿಸಬೇಕಾದ ಬಾಕಿ ₹${firstDue.toLocaleString('en-IN')}. ದಯವಿಟ್ಟು ಪ್ರವಾಸದ ಎಲ್ಲಾ ಊರುಗಳು ಮತ್ತು ಡೀಲರ್ ಭೇಟಿಗಳನ್ನು ಒಂದೇ ಟೂರ್‌ನಲ್ಲಿ ಸೇರಿಸಿ. ನಿಮ್ಮ TA, DA ಮತ್ತು ವಸತಿ ಭತ್ಯೆಯನ್ನು ${cycle} ಕ್ಲೈಮ್ ಮಾಡಬಹುದು. ಹೊಸ ಡೀಲರ್ ಅಥವಾ ಎಲೆಕ್ಟ್ರಿಷಿಯನ್‌ಗಳನ್ನು ತಕ್ಷಣ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಶುಭ ಪ್ರವಾಸ!`;
    }
    return `Hello ${empName}. Here is your daily field voice coach briefing. You have ${linked.length} linked dealers with ₹${firstDue.toLocaleString('en-IN')} total dues to follow up. Please log all stops and dealer visits under a single tour entry. Your TA, DA, and lodging expenses are set to claim ${cycleEn}. Remember to submit any new dealer orders with GSTIN for owner approval and register new electricians you meet.`;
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
    if (onStateChange) onStateChange(true, 'Connecting Aoede female voice...');

    // 1) Try live realistic Gemini TTS Aoede Edge Function on standalone v-control-nm Supabase
    const supa = window.VCONTROL_SUPABASE;
    if (supa && supa.url && supa.publishableKey) {
      const session = supa.getSession ? supa.getSession() : null;
      const bearer = session?.access_token;
      if (bearer) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 15000);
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
            activeAudio.onended = () => { if (onStateChange) onStateChange(false, 'Done'); };
            activeAudio.onerror = () => { if (onStateChange) onStateChange(false, 'Playback error'); };
            await activeAudio.play();
            if (onStateChange) onStateChange(true, 'Playing Aoede AI Female Voice');
            return;
          }
        } catch (_) {
          // Gracefully fall back to tuned browser female voice
        }
      }
    }

    // 2) Tuned browser female voice fallback
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const v = pickFemaleVoice(lang);
      if (v) u.voice = v;
      u.rate = 0.94;
      u.pitch = 1.06;
      u.onend = () => { if (onStateChange) onStateChange(false, 'Done'); };
      u.onerror = () => { if (onStateChange) onStateChange(false, 'Stopped'); };
      window.speechSynthesis.speak(u);
      if (onStateChange) onStateChange(true, `Playing Female Voice (${v ? v.name : lang})`);
    } else {
      if (onStateChange) onStateChange(false, 'Speech unavailable in this browser');
    }
  }

  return { VOICE_CONFIG, buildEmployerBriefing, buildEmployeeBriefing, speak, stop };
})();
