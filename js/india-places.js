/**
 * V-CONTROL (NM) — Pan-India Places & PIN Code Directory
 * Features:
 *   1. Pre-installed offline index of States, Districts, Taluks, Villages & PINs (Karnataka-deep + Pan-India hubs)
 *   2. Instant live lookup for ANY 6-digit Indian PIN code or village/post office name via India Post public API
 */
window.IndiaPlaces = (function () {
  'use strict';

  const LOCAL_DB = [
    // Karnataka — Kalaburagi (HQ) & Kalyana-Karnataka
    { pin: '585101', village: 'Kalaburagi HO', taluk: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585102', village: 'Super Market / Jagat', taluk: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585103', village: 'Brahmpur', taluk: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585104', village: 'M.S.K. Mill', taluk: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585105', village: 'Sedam Road / Jewargi Cross', taluk: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585222', village: 'Sedam', taluk: 'Sedam', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585301', village: 'Aland', taluk: 'Aland', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585302', village: 'Afzalpur', taluk: 'Afzalpur', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585305', village: 'Chincholi', taluk: 'Chincholi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585211', village: 'Chittapur', taluk: 'Chittapur', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585310', village: 'Jewargi', taluk: 'Jewargi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585312', village: 'Kalagi', taluk: 'Kalagi', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585313', village: 'Shahabad', taluk: 'Shahabad', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585325', village: 'Wadi', taluk: 'Chittapur', district: 'Kalaburagi', state: 'Karnataka' },
    { pin: '585401', village: 'Bidar HO', taluk: 'Bidar', district: 'Bidar', state: 'Karnataka' },
    { pin: '585326', village: 'Aurad', taluk: 'Aurad', district: 'Bidar', state: 'Karnataka' },
    { pin: '585327', village: 'Basavakalyan', taluk: 'Basavakalyan', district: 'Bidar', state: 'Karnataka' },
    { pin: '585328', village: 'Bhalki', taluk: 'Bhalki', district: 'Bidar', state: 'Karnataka' },
    { pin: '585330', village: 'Humnabad', taluk: 'Humnabad', district: 'Bidar', state: 'Karnataka' },
    { pin: '585201', village: 'Yadgir HO', taluk: 'Yadgir', district: 'Yadgir', state: 'Karnataka' },
    { pin: '585223', village: 'Shahapur', taluk: 'Shahapur', district: 'Yadgir', state: 'Karnataka' },
    { pin: '585224', village: 'Shorapur', taluk: 'Shorapur', district: 'Yadgir', state: 'Karnataka' },
    { pin: '585214', village: 'Gurmitkal', taluk: 'Gurmitkal', district: 'Yadgir', state: 'Karnataka' },
    { pin: '584101', village: 'Raichur HO', taluk: 'Raichur', district: 'Raichur', state: 'Karnataka' },
    { pin: '584115', village: 'Devadurga', taluk: 'Devadurga', district: 'Raichur', state: 'Karnataka' },
    { pin: '584122', village: 'Lingasugur', taluk: 'Lingasugur', district: 'Raichur', state: 'Karnataka' },
    { pin: '584123', village: 'Manvi', taluk: 'Manvi', district: 'Raichur', state: 'Karnataka' },
    { pin: '584128', village: 'Sindhanur', taluk: 'Sindhanur', district: 'Raichur', state: 'Karnataka' },
    { pin: '586101', village: 'Vijayapura HO', taluk: 'Vijayapura', district: 'Vijayapura', state: 'Karnataka' },
    { pin: '586113', village: 'Basavana Bagewadi', taluk: 'Basavana Bagewadi', district: 'Vijayapura', state: 'Karnataka' },
    { pin: '586209', village: 'Indi', taluk: 'Indi', district: 'Vijayapura', state: 'Karnataka' },
    { pin: '586212', village: 'Muddebihal', taluk: 'Muddebihal', district: 'Vijayapura', state: 'Karnataka' },
    { pin: '586128', village: 'Sindagi', taluk: 'Sindagi', district: 'Vijayapura', state: 'Karnataka' },
    { pin: '587101', village: 'Bagalkot HO', taluk: 'Bagalkot', district: 'Bagalkot', state: 'Karnataka' },
    { pin: '583231', village: 'Koppal HO', taluk: 'Koppal', district: 'Koppal', state: 'Karnataka' },
    { pin: '583227', village: 'Gangavathi', taluk: 'Gangavathi', district: 'Koppal', state: 'Karnataka' },
    { pin: '583101', village: 'Ballari HO', taluk: 'Ballari', district: 'Ballari', state: 'Karnataka' },
    { pin: '583201', village: 'Hosapete', taluk: 'Hosapete', district: 'Vijayanagara', state: 'Karnataka' },
    // Karnataka — Rest of State
    { pin: '560058', village: 'Peenya Industrial Area', taluk: 'Bengaluru North', district: 'Bengaluru Urban', state: 'Karnataka' },
    { pin: '560002', village: 'S.P. Road / Chickpet', taluk: 'Bengaluru South', district: 'Bengaluru Urban', state: 'Karnataka' },
    { pin: '570001', village: 'Mysuru HO', taluk: 'Mysuru', district: 'Mysuru', state: 'Karnataka' },
    { pin: '570017', village: 'Vijayanagar', taluk: 'Mysuru', district: 'Mysuru', state: 'Karnataka' },
    { pin: '571401', village: 'Mandya HO', taluk: 'Mandya', district: 'Mandya', state: 'Karnataka' },
    { pin: '571428', village: 'Maddur', taluk: 'Maddur', district: 'Mandya', state: 'Karnataka' },
    { pin: '573201', village: 'Hassan HO', taluk: 'Hassan', district: 'Hassan', state: 'Karnataka' },
    { pin: '577101', village: 'Chikkamagaluru HO', taluk: 'Chikkamagaluru', district: 'Chikkamagaluru', state: 'Karnataka' },
    { pin: '577201', village: 'Shivamogga HO', taluk: 'Shivamogga', district: 'Shivamogga', state: 'Karnataka' },
    { pin: '577301', village: 'Bhadravati', taluk: 'Bhadravati', district: 'Shivamogga', state: 'Karnataka' },
    { pin: '577001', village: 'Davanagere HO', taluk: 'Davanagere', district: 'Davanagere', state: 'Karnataka' },
    { pin: '572101', village: 'Tumakuru HO', taluk: 'Tumakuru', district: 'Tumakuru', state: 'Karnataka' },
    { pin: '580020', village: 'Hubballi HO', taluk: 'Hubballi', district: 'Dharwad', state: 'Karnataka' },
    { pin: '590001', village: 'Belagavi HO', taluk: 'Belagavi', district: 'Belagavi', state: 'Karnataka' },
    { pin: '575001', village: 'Mangaluru HO', taluk: 'Mangaluru', district: 'Dakshina Kannada', state: 'Karnataka' },
    // Pan-India Key Distribution Hubs
    { pin: '413001', village: 'Solapur HO', taluk: 'Solapur North', district: 'Solapur', state: 'Maharashtra' },
    { pin: '411002', village: 'Pune City', taluk: 'Pune', district: 'Pune', state: 'Maharashtra' },
    { pin: '400002', village: 'Lohar Chawl / Kalbadevi', taluk: 'Mumbai City', district: 'Mumbai', state: 'Maharashtra' },
    { pin: '413512', village: 'Latur HO', taluk: 'Latur', district: 'Latur', state: 'Maharashtra' },
    { pin: '500003', village: 'Secunderabad / Ranigunj', taluk: 'Secunderabad', district: 'Hyderabad', state: 'Telangana' },
    { pin: '509001', village: 'Mahabubnagar HO', taluk: 'Mahabubnagar', district: 'Mahabubnagar', state: 'Telangana' },
    { pin: '518001', village: 'Kurnool HO', taluk: 'Kurnool', district: 'Kurnool', state: 'Andhra Pradesh' },
    { pin: '515001', village: 'Anantapur HO', taluk: 'Anantapur', district: 'Anantapur', state: 'Andhra Pradesh' },
    { pin: '600001', village: 'Parrys / Broadway', taluk: 'Chennai', district: 'Chennai', state: 'Tamil Nadu' },
    { pin: '641001', village: 'Coimbatore HO', taluk: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu' },
    { pin: '682001', village: 'Ernakulam / Kochi', taluk: 'Kanayannur', district: 'Ernakulam', state: 'Kerala' },
    { pin: '380001', village: 'Ahmedabad GPO', taluk: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat' },
    { pin: '302001', village: 'Jaipur GPO', taluk: 'Jaipur', district: 'Jaipur', state: 'Rajasthan' },
    { pin: '110006', village: 'Bhagirath Palace / Chandni Chowk', taluk: 'Central Delhi', district: 'Delhi', state: 'Delhi' },
    { pin: '226001', village: 'Lucknow GPO', taluk: 'Lucknow', district: 'Lucknow', state: 'Uttar Pradesh' },
    { pin: '700001', village: 'Kolkata GPO', taluk: 'Kolkata', district: 'Kolkata', state: 'West Bengal' },
    { pin: '452001', village: 'Indore GPO', taluk: 'Indore', district: 'Indore', state: 'Madhya Pradesh' },
    { pin: '141001', village: 'Ludhiana HO', taluk: 'Ludhiana', district: 'Ludhiana', state: 'Punjab' },
    { pin: '751001', village: 'Bhubaneswar GPO', taluk: 'Bhubaneswar', district: 'Khordha', state: 'Odisha' },
    { pin: '800001', village: 'Patna GPO', taluk: 'Patna', district: 'Patna', state: 'Bihar' }
  ];

  function searchLocal(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return LOCAL_DB.slice(0, 12);
    return LOCAL_DB.filter((p) =>
      p.pin.includes(q) ||
      p.village.toLowerCase().includes(q) ||
      p.taluk.toLowerCase().includes(q) ||
      p.district.toLowerCase().includes(q) ||
      p.state.toLowerCase().includes(q)
    );
  }

  /**
   * Lookup ANY Indian PIN code (6 digits) or post office/village name online via India Post API,
   * automatically falling back to LOCAL_DB when offline.
   */
  async function lookupOnline(query) {
    const q = String(query || '').trim();
    const localHits = searchLocal(q);
    if (!q || (localHits.length > 0 && !/^\d{6}$/.test(q))) {
      return { results: localHits, source: 'offline-db' };
    }
    const isPin = /^\d{6}$/.test(q);
    const url = isPin
      ? `https://api.postalpincode.in/pincode/${encodeURIComponent(q)}`
      : `https://api.postalpincode.in/postoffice/${encodeURIComponent(q)}`;
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      const offices = data?.[0]?.PostOffice || [];
      if (offices.length === 0) return { results: localHits, source: 'offline-db' };
      const mapped = offices.map((o) => ({
        pin: o.Pincode || q,
        village: o.Name || '',
        taluk: o.Block && o.Block !== 'NA' ? o.Block : (o.Division || o.District || ''),
        district: o.District || '',
        state: o.State || 'India'
      }));
      return { results: mapped, source: 'india-post-live' };
    } catch (_) {
      return { results: localHits, source: 'offline-db' };
    }
  }

  const GMAPS_KEY_STORAGE = 'v_control_nm_gmaps_key';
  let gmapsLoading = null;
  let gmapsService = null;

  function getGoogleKey() {
    try { return (localStorage.getItem(GMAPS_KEY_STORAGE) || '').trim(); } catch (_) { return ''; }
  }

  function setGoogleKey(key) {
    const clean = String(key || '').trim();
    try {
      if (clean) localStorage.setItem(GMAPS_KEY_STORAGE, clean);
      else localStorage.removeItem(GMAPS_KEY_STORAGE);
    } catch (_) {}
    gmapsService = null;
    gmapsLoading = null;
    return clean;
  }

  function loadGoogleMaps(apiKey) {
    const key = (apiKey || getGoogleKey()).trim();
    if (!key) return Promise.resolve(null);
    if (window.google?.maps?.places?.AutocompleteService) {
      if (!gmapsService) gmapsService = new window.google.maps.places.AutocompleteService();
      return Promise.resolve(gmapsService);
    }
    if (gmapsLoading) return gmapsLoading;
    gmapsLoading = new Promise((resolve) => {
      const existing = document.getElementById('gmapsPlacesSdk');
      if (existing) existing.remove();
      const s = document.createElement('script');
      s.id = 'gmapsPlacesSdk';
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places`;
      s.async = true;
      s.defer = true;
      s.onload = () => {
        if (window.google?.maps?.places?.AutocompleteService) {
          gmapsService = new window.google.maps.places.AutocompleteService();
          resolve(gmapsService);
        } else {
          resolve(null);
        }
      };
      s.onerror = () => {
        gmapsLoading = null;
        resolve(null);
      };
      document.head.appendChild(s);
    });
    return gmapsLoading;
  }

  function queryGooglePredictions(query) {
    return new Promise((resolve) => {
      loadGoogleMaps().then((svc) => {
        if (!svc) return resolve([]);
        try {
          svc.getPlacePredictions(
            { input: query, componentRestrictions: { country: 'in' } },
            (predictions, status) => {
              if (status === 'OK' && Array.isArray(predictions)) {
                resolve(predictions.map((p) => ({
                  label: p.structured_formatting?.main_text || p.description.split(',')[0],
                  sub: p.structured_formatting?.secondary_text || p.description,
                  value: p.description.replace(/, India$/i, ''),
                  source: 'Google Maps'
                })));
              } else {
                resolve([]);
              }
            }
          );
        } catch (_) {
          resolve([]);
        }
      });
    });
  }

  /**
   * Unified live autocomplete for From / To inputs:
   * 1. Google Maps Places API (when API key is configured)
   * 2. Pre-loaded Pan-India directory (instant, works offline)
   * 3. India Post live PIN/post-office fallback (when online & no local hit)
   */
  async function suggestPlaces(query) {
    const q = String(query || '').trim();
    if (!q) {
      return LOCAL_DB.slice(0, 8).map((p) => ({
        label: p.village,
        sub: `${p.taluk}, ${p.district} · ${p.pin}`,
        value: `${p.village} (${p.pin})`,
        source: 'Pre-loaded'
      }));
    }

    const hasKey = !!getGoogleKey();
    if (hasKey && q.length >= 2) {
      const gHits = await queryGooglePredictions(q);
      if (gHits.length) return gHits.slice(0, 8);
    }

    const localHits = searchLocal(q).slice(0, 8).map((p) => ({
      label: p.village,
      sub: `${p.taluk}, ${p.district}, ${p.state} · ${p.pin}`,
      value: `${p.village} (${p.pin})`,
      source: 'Pre-loaded'
    }));

    if (localHits.length > 0 && !/^\d{6}$/.test(q)) {
      return localHits;
    }

    const online = await lookupOnline(q);
    if (online.source === 'india-post-live' && online.results.length) {
      return online.results.slice(0, 8).map((p) => ({
        label: p.village,
        sub: `${p.taluk}, ${p.district}, ${p.state} · ${p.pin}`,
        value: `${p.village} (${p.pin})`,
        source: 'India Post'
      }));
    }
    return localHits;
  }

  function formatLabel(p) {
    return `${p.village} (${p.taluk}, ${p.district}, ${p.state} - ${p.pin})`;
  }

  return {
    LOCAL_DB, searchLocal, lookupOnline, formatLabel,
    getGoogleKey, setGoogleKey, loadGoogleMaps, suggestPlaces
  };
})();
