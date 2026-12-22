(function () {
  'use strict';

  const ROLE_KEY = 'tt_active_role_v1';
  const EMAIL_KEY = 'tt_therapist_email_v1';
  const PIN_HASH_KEY = 'tt_therapist_pin_hash_v1';
  const APT_KEY = 'tt_appointments_v1';
  const SETTINGS_KEY = 'tt_clinic_settings_v1';

  const SERVICES = [
    { id: 'assessment', label: 'Initial Speech Assessment', duration: '45 min' },
    { id: 'individual', label: 'Individual Therapy Session', duration: '30 min' },
    { id: 'group', label: 'Group Therapy Session', duration: '45 min' },
    { id: 'parent', label: 'Parent Counseling / Guidance', duration: '30 min' },
    { id: 'followup', label: 'Follow-Up Review', duration: '20 min' }
  ];

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Deterministic salted SHA-256 hash using Web Crypto (works on localhost / https / Electron),
  // with a pure-JS fallback hash for plain file:// contexts where crypto.subtle may be absent.
  async function hashSecret(val) {
    const clean = 'TT_SALT_v1::' + String(val || '').trim();
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0xdeadbeef ^ clean.length, h2 = 0x41c6ce57 ^ clean.length;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function hasTherapistPassword() {
    return !!localStorage.getItem(PIN_HASH_KEY);
  }

  function getSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function getAppointments() {
    try {
      const raw = localStorage.getItem(APT_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function format12(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return hhmm || '';
    const [h0, m] = hhmm.split(':');
    let h = parseInt(h0, 10);
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + m + ' ' + ap;
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function normalizePhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '92' + digits.slice(1);
    return digits;
  }

  function injectStyles() {
    if (document.getElementById('tt-role-styles')) return;
    const style = document.createElement('style');
    style.id = 'tt-role-styles';
    style.textContent = `
      #tt-role-gate, #tt-parent-portal {
        position: fixed; inset: 0; z-index: 99999;
        background: linear-gradient(135deg, #071b26 0%, #0d5c75 60%, #0a3d52 100%);
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
        display: flex; align-items: center; justify-content: center;
        padding: 18px; overflow-y: auto;
      }
      #tt-parent-portal {
        background: #F1F5F9; align-items: flex-start; padding: 0;
      }
      .tt-gate-card {
        background: #FFFFFF; border-radius: 22px; width: min(760px, 100%);
        padding: 34px 28px; box-shadow: 0 28px 70px rgba(0,0,0,0.35);
        text-align: center;
      }
      .tt-gate-badge {
        display: inline-block; background: #E0F2FE; color: #075985;
        font-size: 0.72rem; font-weight: 800; padding: 5px 12px;
        border-radius: 999px; letter-spacing: 0.05em; text-transform: uppercase;
        margin-bottom: 12px;
      }
      .tt-gate-title { font-size: 1.75rem; font-weight: 800; color: #0A2533; margin: 0 0 6px; }
      .tt-gate-sub { font-size: 0.92rem; color: #475569; margin: 0 0 26px; }
      .tt-role-grid {
        display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px;
      }
      .tt-role-option {
        border: 2px solid #E2E8F0; border-radius: 16px; padding: 26px 20px;
        background: #F8FAFC; cursor: pointer; transition: all 0.18s ease;
        text-align: center;
      }
      .tt-role-option:hover {
        border-color: #0D5C75; background: #F0F9FF; transform: translateY(-2px);
        box-shadow: 0 10px 24px rgba(13,92,117,0.14);
      }
      .tt-role-icon { font-size: 2.6rem; margin-bottom: 10px; }
      .tt-role-name { font-size: 1.15rem; font-weight: 800; color: #0A2533; margin-bottom: 6px; }
      .tt-role-desc { font-size: 0.82rem; color: #475569; line-height: 1.45; }
      .tt-role-cta {
        display: inline-block; margin-top: 14px; background: #0D5C75; color: #FFFFFF;
        font-size: 0.8rem; font-weight: 800; padding: 8px 18px; border-radius: 9px;
      }
      .tt-role-option.parent .tt-role-cta { background: #16A34A; }
      .tt-pin-box {
        margin-top: 20px; background: #F8FAFC; border: 1.5px solid #CBD5E1;
        border-radius: 12px; padding: 18px; display: none; text-align: left;
      }
      .tt-pin-row { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
      .tt-pin-input {
        flex: 1; min-width: 140px; padding: 10px 12px; border: 1.5px solid #CBD5E1;
        border-radius: 8px; font-size: 0.95rem; font-weight: 700; width: 100%; box-sizing: border-box;
        font-family: inherit;
      }
      .tt-pin-link {
        background: none; border: none; color: #0D5C75; font-size: 0.76rem;
        font-weight: 700; cursor: pointer; padding: 0; margin-top: 8px; text-decoration: underline;
      }
      .tt-pp-wrap { width: 100%; min-height: 100vh; display: flex; flex-direction: column; }
      .tt-pp-nav {
        background: linear-gradient(135deg, #0A2533 0%, #0D5C75 100%);
        color: #FFFFFF; padding: 14px 20px;
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      }
      .tt-pp-body { max-width: 820px; width: 100%; margin: 22px auto; padding: 0 16px 40px; }
      .tt-pp-tabs { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
      .tt-pp-tab {
        padding: 10px 18px; border-radius: 10px; border: 1.5px solid #CBD5E1;
        background: #FFFFFF; color: #334155; font-size: 0.86rem; font-weight: 800; cursor: pointer;
      }
      .tt-pp-tab.active { background: #0D5C75; color: #FFFFFF; border-color: #0D5C75; }
      .tt-pp-card {
        background: #FFFFFF; border-radius: 16px; padding: 22px;
        box-shadow: 0 4px 16px rgba(15,23,42,0.06); border: 1px solid #E2E8F0;
      }
      .tt-pp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
      @media (max-width: 560px) { .tt-pp-grid { grid-template-columns: 1fr; } }
      .tt-pp-field label { display: block; font-size: 0.78rem; font-weight: 700; color: #334155; margin-bottom: 4px; }
      .tt-pp-field input, .tt-pp-field select, .tt-pp-field textarea {
        width: 100%; box-sizing: border-box; padding: 10px 12px;
        border: 1.5px solid #CBD5E1; border-radius: 9px; font-size: 0.88rem;
        font-family: inherit; color: #0F172A; background: #FFFFFF;
      }
      .tt-pp-slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; margin-top: 8px; }
      .tt-pp-slot {
        padding: 8px 4px; border: 1.5px solid #CBD5E1; border-radius: 8px;
        background: #FFFFFF; color: #0F172A; font-size: 0.78rem; font-weight: 700; cursor: pointer;
      }
      .tt-pp-slot.selected { background: #0D5C75; color: #FFFFFF; border-color: #0D5C75; }
      .tt-switch-role-fab {
        position: fixed; bottom: 16px; left: 16px; z-index: 99980;
        background: #0A2533; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.25);
        border-radius: 999px; padding: 8px 14px; font-size: 0.76rem; font-weight: 700;
        cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.25);
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      }
      .tt-switch-role-fab:hover { background: #0D5C75; }
    `;
    document.head.appendChild(style);
  }

  function removeOverlays() {
    const g = document.getElementById('tt-role-gate');
    const p = document.getElementById('tt-parent-portal');
    if (g) g.remove();
    if (p) p.remove();
  }

  function showSwitchButton() {
    if (document.getElementById('tt-switch-role-fab')) return;
    const btn = document.createElement('button');
    btn.id = 'tt-switch-role-fab';
    btn.className = 'tt-switch-role-fab';
    btn.type = 'button';
    btn.textContent = '⇄ Switch Role / Lock';
    btn.onclick = () => {
      sessionStorage.removeItem(ROLE_KEY);
      openRoleGate();
    };
    document.body.appendChild(btn);
  }

  function findChildProgress(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return null;

    const qDigits = q.replace(/\D/g, '');
    const apts = getAppointments().filter((a) =>
      String(a.childName || '').toLowerCase().includes(q) ||
      (qDigits.length >= 4 && String(a.parentPhone || '').replace(/\D/g, '').includes(qDigits))
    );

    let sessionsCount = 0;
    let lastDate = '';
    try {
      ['sessionRecords', 'therapySessions', 'tt_sessions'].forEach((k) => {
        const raw = localStorage.getItem(k);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
        list.forEach((s) => {
          const name = String(s && (s.studentName || s.childName || s.name) || '').toLowerCase();
          if (name && name.includes(q)) {
            sessionsCount++;
            const d = s.date || s.sessionDate || '';
            if (d > lastDate) lastDate = d;
          }
        });
      });
    } catch (e) {}

    const completedApts = apts.filter((a) => a.status === 'completed').length;
    const upcoming = apts.filter((a) => a.status === 'confirmed' || a.status === 'pending').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

    if (!apts.length && sessionsCount === 0) return null;

    const displayName = (apts[0] && apts[0].childName) || query.trim();
    const totalCompleted = Math.max(completedApts, sessionsCount);

    return {
      childName: displayName,
      completedSessions: totalCompleted,
      lastSessionDate: lastDate || (apts.filter((a) => a.status === 'completed').slice(-1)[0] || {}).date || '',
      nextAppointment: upcoming[0] || null,
      milestoneLabel: totalCompleted >= 12 ? 'Strong Steady Progress'
        : totalCompleted >= 5 ? 'Building Consistency'
        : totalCompleted >= 1 ? 'Early Progress Started'
        : 'Appointment Scheduled'
    };
  }

  function openParentPortal() {
    injectStyles();
    removeOverlays();
    sessionStorage.setItem(ROLE_KEY, 'parent');
    const settings = getSettings();

    const wrap = document.createElement('div');
    wrap.id = 'tt-parent-portal';
    wrap.innerHTML = `
      <div class="tt-pp-wrap">
        <div class="tt-pp-nav">
          <div>
            <div style="font-size:1.15rem; font-weight:800;">${esc(settings.clinicName || 'Speech Therapy Clinic')}</div>
            <div style="font-size:0.78rem; color:#BAE6FD;">Parent &amp; Client Portal &bull; Private &amp; Easy Access</div>
          </div>
          <button type="button" id="tt-pp-switch" style="background:rgba(255,255,255,0.16); color:#fff; border:1px solid rgba(255,255,255,0.3); padding:7px 14px; border-radius:8px; font-weight:700; cursor:pointer;">⇄ Switch Role</button>
        </div>
        <div class="tt-pp-body">
          <div class="tt-pp-tabs">
            <button type="button" class="tt-pp-tab active" data-pptab="book">📅 Book Appointment</button>
            <button type="button" class="tt-pp-tab" data-pptab="progress">📈 My Child's Progress</button>
          </div>
          <div id="tt-pp-content"></div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    document.getElementById('tt-pp-switch').onclick = () => {
      sessionStorage.removeItem(ROLE_KEY);
      openRoleGate();
    };

    let ppTab = 'book';
    let selTime = '';

    function renderPP() {
      const box = document.getElementById('tt-pp-content');
      if (!box) return;

      wrap.querySelectorAll('.tt-pp-tab').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-pptab') === ppTab);
      });

      if (ppTab === 'book') {
        const step = Math.max(15, parseInt(settings.slotMinutes, 10) || 30);
        const [sh, sm] = (settings.startTime || '09:00').split(':').map(Number);
        const [eh, em] = (settings.endTime || '17:00').split(':').map(Number);
        let cur = sh * 60 + sm;
        const end = eh * 60 + em;
        const slots = [];
        while (cur + step <= end) {
          slots.push(String(Math.floor(cur / 60)).padStart(2, '0') + ':' + String(cur % 60).padStart(2, '0'));
          cur += step;
        }

        box.innerHTML = `
          <div class="tt-pp-card">
            <h2 style="margin:0 0 4px; font-size:1.15rem; color:#0A2533;">Book an Appointment</h2>
            <p style="margin:0 0 16px; font-size:0.82rem; color:#64748B;">No login required. Select a service &amp; time slot to send your request to the therapist.</p>
            <form id="tt-pp-book-form">
              <div class="tt-pp-grid">
                <div class="tt-pp-field"><label>Service</label>
                  <select name="service">${SERVICES.map((s) => `<option value="${s.id}">${esc(s.label)} (${s.duration})</option>`).join('')}</select>
                </div>
                <div class="tt-pp-field"><label>Preferred Date *</label><input type="date" name="date" required value="${todayISO()}" min="${todayISO()}" /></div>
              </div>
              <div style="margin-top:12px;">
                <label style="display:block; font-size:0.78rem; font-weight:700; color:#334155;">Choose Time Slot *</label>
                <div class="tt-pp-slots">${slots.map((t) => `<button type="button" class="tt-pp-slot ${selTime === t ? 'selected' : ''}" data-t="${t}">${format12(t)}</button>`).join('')}</div>
              </div>
              <div class="tt-pp-grid" style="margin-top:14px;">
                <div class="tt-pp-field"><label>Child Name *</label><input name="childName" required placeholder="e.g. Ali Hassan" /></div>
                <div class="tt-pp-field"><label>Age</label><input name="age" placeholder="e.g. 5 years" /></div>
                <div class="tt-pp-field"><label>Parent Name *</label><input name="parentName" required placeholder="e.g. Muhammad Hassan" /></div>
                <div class="tt-pp-field"><label>WhatsApp Number *</label><input name="parentPhone" required placeholder="e.g. 03001234567" /></div>
              </div>
              <div class="tt-pp-field" style="margin-top:12px;">
                <label>Brief Concern (Optional)</label>
                <textarea name="notes" rows="2" placeholder="Speech delay, articulation, stammering..."></textarea>
              </div>
              <button type="submit" style="width:100%; margin-top:16px; padding:12px; border:none; border-radius:10px; background:#16A34A; color:#fff; font-size:0.95rem; font-weight:800; cursor:pointer;">Submit Appointment Request</button>
            </form>
            <div id="tt-pp-book-done" style="display:none; margin-top:16px; background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:12px; padding:16px;"></div>
          </div>
        `;

        box.querySelectorAll('.tt-pp-slot').forEach((sb) => {
          sb.onclick = () => {
            selTime = sb.getAttribute('data-t');
            box.querySelectorAll('.tt-pp-slot').forEach((x) => x.classList.remove('selected'));
            sb.classList.add('selected');
          };
        });

        document.getElementById('tt-pp-book-form').onsubmit = (e) => {
          e.preventDefault();
          if (!selTime) { alert('Please select a time slot.'); return; }
          const fd = new FormData(e.target);
          const payload = {
            childName: String(fd.get('childName') || '').trim(),
            age: String(fd.get('age') || '').trim(),
            parentName: String(fd.get('parentName') || '').trim(),
            parentPhone: String(fd.get('parentPhone') || '').trim(),
            service: String(fd.get('service') || 'assessment'),
            date: String(fd.get('date') || todayISO()),
            time: selTime,
            notes: String(fd.get('notes') || '').trim()
          };
          const list = getAppointments();
          list.push(Object.assign({}, payload, {
            id: 'APT-' + Date.now().toString(36).toUpperCase(),
            fee: Number(settings.defaultFee || 0),
            paid: false,
            status: 'pending',
            createdAt: new Date().toISOString()
          }));
          localStorage.setItem(APT_KEY, JSON.stringify(list));

          const svc = SERVICES.find((s) => s.id === payload.service) || SERVICES[0];
          const code = 'TTBOOK:' + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
          const waMsg = [
            'Assalam-o-Alaikum, I requested an appointment:',
            'Child: ' + payload.childName,
            'Service: ' + svc.label,
            'Date: ' + payload.date + ' at ' + format12(payload.time),
            'Parent: ' + payload.parentName + ' | ' + payload.parentPhone,
            '', code
          ].join('\n');
          const clinicWa = normalizePhone(settings.whatsapp);
          const waHref = clinicWa ? 'https://wa.me/' + clinicWa + '?text=' + encodeURIComponent(waMsg) : 'https://wa.me/?text=' + encodeURIComponent(waMsg);

          const done = document.getElementById('tt-pp-book-done');
          done.style.display = 'block';
          done.innerHTML = `
            <div style="font-weight:800; color:#166534; font-size:1rem; margin-bottom:6px;">✅ Request Sent!</div>
            <div style="font-size:0.85rem; color:#1E293B; margin-bottom:10px;">
              <strong>${esc(payload.childName)}</strong> — ${esc(svc.label)} on <strong>${esc(payload.date)}</strong> at <strong>${esc(format12(payload.time))}</strong>.
              Your request is saved as <strong>Pending</strong> for the therapist to approve.
            </div>
            <a href="${esc(waHref)}" target="_blank" rel="noopener" style="display:inline-block; background:#16A34A; color:#fff; padding:10px 16px; border-radius:8px; text-decoration:none; font-weight:800; font-size:0.84rem;">Notify Therapist on WhatsApp ➔</a>
          `;
          e.target.reset();
          selTime = '';
        };
      } else {
        box.innerHTML = `
          <div class="tt-pp-card">
            <h2 style="margin:0 0 4px; font-size:1.15rem; color:#0A2533;">My Child's Progress Summary</h2>
            <p style="margin:0 0 14px; font-size:0.82rem; color:#64748B;">For privacy, only your child's high-level summary is shown. Therapist clinical notes and other children's records are completely hidden.</p>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <input id="tt-pp-search" type="text" placeholder="Enter your child's name or registered phone number" style="flex:1; min-width:220px; padding:10px 12px; border:1.5px solid #CBD5E1; border-radius:9px; font-size:0.88rem;" />
              <button type="button" id="tt-pp-lookup-btn" style="background:#0D5C75; color:#fff; border:none; border-radius:9px; padding:10px 18px; font-weight:800; cursor:pointer;">View Progress</button>
            </div>
            <div id="tt-pp-progress-result" style="margin-top:16px;"></div>
          </div>
        `;
        document.getElementById('tt-pp-lookup-btn').onclick = () => {
          const val = document.getElementById('tt-pp-search').value;
          const res = findChildProgress(val);
          const out = document.getElementById('tt-pp-progress-result');
          if (!res) {
            out.innerHTML = `<div style="background:#F8FAFC; border:1px dashed #CBD5E1; border-radius:10px; padding:18px; text-align:center; color:#64748B; font-size:0.86rem;">
              No progress record found yet for <strong>${esc(val || 'this search')}</strong>. Please book an appointment or confirm the exact name with your therapist.
            </div>`;
            return;
          }
          const next = res.nextAppointment;
          out.innerHTML = `
            <div style="background:#F0F9FF; border:1.5px solid #BAE6FD; border-radius:12px; padding:18px;">
              <div style="font-size:1.1rem; font-weight:800; color:#0A2533; margin-bottom:4px;">${esc(res.childName)}</div>
              <div style="display:inline-block; background:#DCFCE7; color:#166534; font-size:0.74rem; font-weight:800; padding:3px 10px; border-radius:999px; margin-bottom:14px;">${esc(res.milestoneLabel)}</div>
              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:10px;">
                <div style="background:#fff; border-radius:10px; padding:12px; border:1px solid #E2E8F0;">
                  <div style="font-size:0.7rem; color:#64748B; font-weight:700; text-transform:uppercase;">Sessions Completed</div>
                  <div style="font-size:1.45rem; font-weight:800; color:#0D5C75;">${res.completedSessions}</div>
                </div>
                <div style="background:#fff; border-radius:10px; padding:12px; border:1px solid #E2E8F0;">
                  <div style="font-size:0.7rem; color:#64748B; font-weight:700; text-transform:uppercase;">Last Session</div>
                  <div style="font-size:0.95rem; font-weight:800; color:#0A2533; margin-top:4px;">${esc(res.lastSessionDate || '—')}</div>
                </div>
                <div style="background:#fff; border-radius:10px; padding:12px; border:1px solid #E2E8F0;">
                  <div style="font-size:0.7rem; color:#64748B; font-weight:700; text-transform:uppercase;">Next Appointment</div>
                  <div style="font-size:0.9rem; font-weight:800; color:#15803D; margin-top:4px;">${next ? esc(next.date + ' • ' + format12(next.time)) : 'Not scheduled yet'}</div>
                </div>
              </div>
              <p style="font-size:0.78rem; color:#475569; margin:12px 0 0;">For detailed clinical goals or home practice advice, please ask your therapist during your next Parent Counseling session.</p>
            </div>
          `;
        };
      }
    }

    wrap.querySelectorAll('.tt-pp-tab').forEach((b) => {
      b.onclick = () => { ppTab = b.getAttribute('data-pptab'); renderPP(); };
    });
    renderPP();
  }

  function openRoleGate() {
    injectStyles();
    removeOverlays();
    const settings = getSettings();
    const isSetupDone = hasTherapistPassword();

    const gate = document.createElement('div');
    gate.id = 'tt-role-gate';
    gate.innerHTML = `
      <div class="tt-gate-card">
        <div class="tt-gate-badge">${esc(settings.clinicName || 'TherapyTrack Pro • Clinical SLP Pro')}</div>
        <h1 class="tt-gate-title">Who is using the app?</h1>
        <p class="tt-gate-sub">Therapist records are completely separated from parent access for privacy and security.</p>
        <div class="tt-role-grid">
          <div class="tt-role-option" id="tt-pick-therapist" role="button" tabindex="0">
            <div class="tt-role-icon">🩺</div>
            <div class="tt-role-name">I am a Therapist</div>
            <div class="tt-role-desc">Full clinic dashboard: Appointments, Pending Requests, Students, Sessions, PGEE &amp; 6-Ling Tests, Planners &amp; Reports.</div>
            <span class="tt-role-cta">${isSetupDone ? 'Enter Password to Open' : 'Set Private Password'}</span>
          </div>
          <div class="tt-role-option parent" id="tt-pick-parent" role="button" tabindex="0">
            <div class="tt-role-icon">👨‍👩‍👧</div>
            <div class="tt-role-name">I am a Parent / Client</div>
            <div class="tt-role-desc">Book an appointment easily &amp; view a simple, reassuring progress summary for your child only.</div>
            <span class="tt-role-cta">Open Parent Portal</span>
          </div>
        </div>
        <div class="tt-pin-box" id="tt-pin-box"></div>
      </div>
    `;
    document.body.appendChild(gate);

    document.getElementById('tt-pick-parent').onclick = () => openParentPortal();

    const pinBox = document.getElementById('tt-pin-box');

    function showSetupBox() {
      const existingSettings = getSettings();
      pinBox.style.display = 'block';
      pinBox.innerHTML = `
        <div style="font-size:0.95rem; font-weight:800; color:#0A2533; margin-bottom:4px;">🔐 Therapist Sign Up (First Time)</div>
        <div style="font-size:0.78rem; color:#475569; margin-bottom:12px;">Enter your email, password, and clinic WhatsApp number so parent appointment requests come directly to you.</div>
        <div style="display:grid; gap:10px;">
          <input class="tt-pin-input" type="email" id="tt-new-email" placeholder="Your email address (e.g. doctor@gmail.com)" />
          <input class="tt-pin-input" type="password" id="tt-new-pin" placeholder="Create password (min 6 characters)" />
          <input class="tt-pin-input" type="tel" id="tt-new-wa" value="${esc(existingSettings.whatsapp || '')}" placeholder="Clinic WhatsApp Number (e.g. 03001234567)" />
          <input class="tt-pin-input" type="text" id="tt-new-clinic" value="${esc(existingSettings.clinicName || '')}" placeholder="Clinic Name (optional)" />
        </div>
        <div class="tt-pin-row" style="margin-top:12px;">
          <button type="button" id="tt-setup-save" style="background:#0D5C75; color:#fff; border:none; border-radius:8px; padding:10px 18px; font-weight:800; cursor:pointer;">Create Account &amp; Enter</button>
          <button type="button" id="tt-pin-cancel" style="background:#fff; color:#334155; border:1px solid #CBD5E1; border-radius:8px; padding:10px 14px; font-weight:700; cursor:pointer;">Cancel</button>
        </div>
        <div id="tt-pin-err" style="color:#B91C1C; font-size:0.78rem; font-weight:700; margin-top:8px;"></div>
      `;
      document.getElementById('tt-pin-cancel').onclick = () => { pinBox.style.display = 'none'; };
      document.getElementById('tt-setup-save').onclick = async () => {
        const em = (document.getElementById('tt-new-email').value || '').trim().toLowerCase();
        const p1 = (document.getElementById('tt-new-pin').value || '').trim();
        const wa = (document.getElementById('tt-new-wa').value || '').trim();
        const cn = (document.getElementById('tt-new-clinic').value || '').trim();
        const err = document.getElementById('tt-pin-err');
        if (!em || !em.includes('@') || !em.includes('.')) { err.textContent = 'Please enter a valid email address.'; return; }
        if (p1.length < 6) { err.textContent = 'Password must be at least 6 characters.'; return; }
        if (wa.replace(/\D/g, '').length < 10) { err.textContent = 'Please enter a valid WhatsApp number (e.g. 03001234567).'; return; }
        localStorage.setItem(EMAIL_KEY, em);
        localStorage.setItem(PIN_HASH_KEY, await hashSecret(p1));
        const merged = Object.assign({}, existingSettings, {
          whatsapp: wa,
          clinicName: cn || existingSettings.clinicName || 'Speech Therapy Clinic'
        });
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
        sessionStorage.setItem(ROLE_KEY, 'therapist');
        removeOverlays();
        showSwitchButton();
      };
    }

    function showRecoveryBox() {
      const savedEmail = localStorage.getItem(EMAIL_KEY) || '';
      pinBox.style.display = 'block';
      pinBox.innerHTML = `
        <div style="font-size:0.95rem; font-weight:800; color:#0A2533; margin-bottom:4px;">📧 Reset Password via Email</div>
        <div style="font-size:0.78rem; color:#475569; margin-bottom:10px;">Enter your registered therapist email to reset your password.</div>
        <div style="display:grid; gap:10px;">
          <input class="tt-pin-input" type="email" id="tt-rec-email" value="${esc(savedEmail)}" placeholder="Registered email address" />
          <input class="tt-pin-input" type="password" id="tt-reset-pin" placeholder="New password (min 6 characters)" />
        </div>
        <div class="tt-pin-row" style="margin-top:12px;">
          <button type="button" id="tt-rec-submit" style="background:#0D5C75; color:#fff; border:none; border-radius:8px; padding:10px 18px; font-weight:800; cursor:pointer;">Reset Password</button>
          <button type="button" id="tt-rec-back" style="background:#fff; color:#334155; border:1px solid #CBD5E1; border-radius:8px; padding:10px 14px; font-weight:700; cursor:pointer;">Back</button>
        </div>
        <div id="tt-pin-err" style="color:#B91C1C; font-size:0.78rem; font-weight:700; margin-top:8px;"></div>
      `;
      document.getElementById('tt-rec-back').onclick = showUnlockBox;
      document.getElementById('tt-rec-submit').onclick = async () => {
        const em = (document.getElementById('tt-rec-email').value || '').trim().toLowerCase();
        const np = (document.getElementById('tt-reset-pin').value || '').trim();
        const err = document.getElementById('tt-pin-err');
        const expected = (localStorage.getItem(EMAIL_KEY) || '').toLowerCase();
        if (!em || em !== expected) {
          err.textContent = 'This email does not match the registered therapist email.';
          return;
        }
        if (np.length < 6) { err.textContent = 'New password must be at least 6 characters.'; return; }
        localStorage.setItem(PIN_HASH_KEY, await hashSecret(np));
        sessionStorage.setItem(ROLE_KEY, 'therapist');
        removeOverlays();
        showSwitchButton();
      };
    }

    function showUnlockBox() {
      const savedEmail = localStorage.getItem(EMAIL_KEY) || '';
      pinBox.style.display = 'block';
      pinBox.innerHTML = `
        <div style="font-size:0.95rem; font-weight:800; color:#0A2533; margin-bottom:8px;">🔒 Therapist Sign In</div>
        <div style="display:grid; gap:10px;">
          <input class="tt-pin-input" type="email" id="tt-login-email" value="${esc(savedEmail)}" placeholder="Email address" />
          <input class="tt-pin-input" type="password" id="tt-pin-input" placeholder="Password" />
        </div>
        <div class="tt-pin-row" style="margin-top:12px;">
          <button type="button" id="tt-pin-submit" style="background:#0D5C75; color:#fff; border:none; border-radius:8px; padding:10px 18px; font-weight:800; cursor:pointer;">Sign In</button>
          <button type="button" id="tt-pin-cancel" style="background:#fff; color:#334155; border:1px solid #CBD5E1; border-radius:8px; padding:10px 14px; font-weight:700; cursor:pointer;">Cancel</button>
        </div>
        <button type="button" class="tt-pin-link" id="tt-forgot-btn">Forgot password?</button>
        <div id="tt-pin-err" style="color:#B91C1C; font-size:0.78rem; font-weight:700; margin-top:6px;"></div>
      `;
      const input = document.getElementById('tt-pin-input');
      const emailIn = document.getElementById('tt-login-email');
      if (savedEmail) input.focus(); else emailIn.focus();
      document.getElementById('tt-pin-cancel').onclick = () => { pinBox.style.display = 'none'; };
      document.getElementById('tt-forgot-btn').onclick = showRecoveryBox;

      async function tryUnlock() {
        const em = (emailIn.value || '').trim().toLowerCase();
        const entered = (input.value || '').trim();
        const storedEmail = (localStorage.getItem(EMAIL_KEY) || '').toLowerCase();
        const storedHash = localStorage.getItem(PIN_HASH_KEY);
        if (storedEmail && em !== storedEmail) {
          document.getElementById('tt-pin-err').textContent = 'Incorrect email or password.';
          return;
        }
        if (storedHash && (await hashSecret(entered)) === storedHash) {
          sessionStorage.setItem(ROLE_KEY, 'therapist');
          removeOverlays();
          showSwitchButton();
        } else {
          document.getElementById('tt-pin-err').textContent = 'Incorrect email or password.';
          input.value = '';
          input.focus();
        }
      }
      document.getElementById('tt-pin-submit').onclick = tryUnlock;
      input.onkeydown = (e) => { if (e.key === 'Enter') tryUnlock(); };
    }

    document.getElementById('tt-pick-therapist').onclick = () => {
      if (hasTherapistPassword()) {
        showUnlockBox();
      } else {
        showSetupBox();
      }
    };
  }

  window.openRoleGate = openRoleGate;
  window.openParentPortal = openParentPortal;

  function boot() {
    const role = sessionStorage.getItem(ROLE_KEY);
    if (role === 'therapist') {
      showSwitchButton();
    } else if (role === 'parent') {
      openParentPortal();
    } else {
      openRoleGate();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
