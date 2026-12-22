(function () {
  'use strict';

  const STORAGE_KEY = 'tt_appointments_v1';
  const SETTINGS_KEY = 'tt_clinic_settings_v1';

  const DEFAULT_SETTINGS = {
    clinicName: 'Speech Therapy Clinic',
    clinicianName: 'Speech-Language Pathologist',
    whatsapp: '',
    address: '',
    slotMinutes: 30,
    workDays: [1, 2, 3, 4, 5, 6], // Mon-Sat
    startTime: '09:00',
    endTime: '17:00',
    defaultFee: 1500
  };

  const SERVICES = [
    { id: 'assessment', label: 'Initial Speech Assessment', duration: 45 },
    { id: 'individual', label: 'Individual Therapy Session', duration: 30 },
    { id: 'group', label: 'Group Therapy Session', duration: 45 },
    { id: 'parent', label: 'Parent Counseling / Guidance', duration: 30 },
    { id: 'followup', label: 'Follow-Up Review', duration: 20 }
  ];

  const STATUS_META = {
    pending: { label: 'Pending', bg: '#FEF3C7', color: '#92400E', border: '#F59E0B' },
    confirmed: { label: 'Confirmed', bg: '#E0F2FE', color: '#075985', border: '#0284C7' },
    in_session: { label: 'In Session', bg: '#EDE9FE', color: '#5B21B6', border: '#7C3AED' },
    completed: { label: 'Completed', bg: '#DCFCE7', color: '#166534', border: '#16A34A' },
    no_show: { label: 'No-Show', bg: '#FEE2E2', color: '#991B1B', border: '#DC2626' },
    cancelled: { label: 'Cancelled', bg: '#F1F5F9', color: '#475569', border: '#94A3B8' }
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function tomorrowISO() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? Object.assign({}, DEFAULT_SETTINGS, JSON.parse(raw)) : Object.assign({}, DEFAULT_SETTINGS);
    } catch (e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(s) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }

  function loadAppointments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveAppointments(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function getStudents() {
    try {
      if (Array.isArray(window.__CURRENT_STUDENTS__) && window.__CURRENT_STUDENTS__.length) {
        return window.__CURRENT_STUDENTS__;
      }
      const raw = localStorage.getItem('customStudents');
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function makeId() {
    return 'APT-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 5).toUpperCase();
  }

  function normalizePhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '92' + digits.slice(1);
    if (digits.startsWith('92')) return digits;
    return digits;
  }

  function formatTime12(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return hhmm || '';
    const parts = hhmm.split(':');
    let h = parseInt(parts[0], 10);
    const m = parts[1];
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + m + ' ' + ampm;
  }

  function generateTimeSlots(settings) {
    const slots = [];
    const step = Math.max(15, parseInt(settings.slotMinutes, 10) || 30);
    const [sh, sm] = (settings.startTime || '09:00').split(':').map(Number);
    const [eh, em] = (settings.endTime || '17:00').split(':').map(Number);
    let cur = sh * 60 + sm;
    const end = eh * 60 + em;
    while (cur + step <= end) {
      const h = String(Math.floor(cur / 60)).padStart(2, '0');
      const m = String(cur % 60).padStart(2, '0');
      slots.push(h + ':' + m);
      cur += step;
    }
    return slots;
  }

  function buildWhatsAppUrl(apt, settings) {
    const phone = normalizePhone(apt.parentPhone);
    const svc = SERVICES.find((s) => s.id === apt.service) || { label: apt.service || 'Speech Therapy' };
    const statusText = apt.status === 'confirmed' ? 'CONFIRMED' : (apt.status || 'BOOKED').toUpperCase();
    const lines = [
      'Assalam-o-Alaikum ' + (apt.parentName || 'Parent') + ',',
      '',
      'Appointment Update (' + statusText + '):',
      'Clinic: ' + (settings.clinicName || 'Speech Therapy Clinic'),
      'Child: ' + (apt.childName || ''),
      'Service: ' + svc.label,
      'Date: ' + (apt.date || ''),
      'Time: ' + formatTime12(apt.time || ''),
      settings.address ? 'Address: ' + settings.address : '',
      apt.fee ? 'Fee: PKR ' + apt.fee + ' (' + (apt.paid ? 'Paid' : 'Pending') + ')' : '',
      '',
      'Please reply to confirm. Thank you!'
    ].filter(Boolean);
    const text = encodeURIComponent(lines.join('\n'));
    return phone ? 'https://wa.me/' + phone + '?text=' + text : 'https://wa.me/?text=' + text;
  }

  function injectStyles() {
    if (document.getElementById('tt-apt-styles')) return;
    const style = document.createElement('style');
    style.id = 'tt-apt-styles';
    style.textContent = `
      #tt-apt-overlay {
        position: fixed; inset: 0; z-index: 99990;
        background: rgba(10, 37, 51, 0.72);
        backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center;
        padding: 16px;
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      }
      #tt-apt-modal {
        background: #F8FAFC; color: #0F172A;
        width: min(1160px, 100%); max-height: 92vh;
        border-radius: 16px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
      }
      .tt-apt-header {
        background: linear-gradient(135deg, #0A2533 0%, #0D5C75 100%);
        color: #FFFFFF; padding: 16px 22px;
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
      }
      .tt-apt-header h2 { margin: 0; font-size: 1.2rem; font-weight: 800; display: flex; align-items: center; gap: 8px; }
      .tt-apt-header p { margin: 2px 0 0; font-size: 0.8rem; color: #BAE6FD; }
      .tt-apt-close {
        background: rgba(255,255,255,0.14); color: #fff; border: 1px solid rgba(255,255,255,0.3);
        border-radius: 8px; padding: 6px 12px; font-weight: 700; cursor: pointer;
      }
      .tt-apt-close:hover { background: rgba(255,255,255,0.25); }
      .tt-apt-body { padding: 18px 22px; overflow-y: auto; flex: 1; }
      .tt-apt-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
      .tt-apt-tab {
        padding: 7px 14px; border-radius: 8px; border: 1px solid #CBD5E1;
        background: #FFFFFF; color: #334155; font-size: 0.82rem; font-weight: 700; cursor: pointer;
      }
      .tt-apt-tab.active { background: #0D5C75; color: #FFFFFF; border-color: #0D5C75; }
      .tt-apt-kpis {
        display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 10px; margin-bottom: 16px;
      }
      .tt-apt-kpi {
        background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px 14px;
      }
      .tt-apt-kpi-label { font-size: 0.72rem; color: #64748B; font-weight: 700; text-transform: uppercase; }
      .tt-apt-kpi-val { font-size: 1.4rem; font-weight: 800; color: #0A2533; margin-top: 2px; }
      .tt-apt-toolbar {
        display: flex; align-items: center; justify-content: space-between;
        gap: 10px; flex-wrap: wrap; margin-bottom: 12px;
      }
      .tt-apt-btn {
        background: #0D5C75; color: #fff; border: none; border-radius: 8px;
        padding: 8px 14px; font-size: 0.82rem; font-weight: 700; cursor: pointer;
        display: inline-flex; align-items: center; gap: 6px;
      }
      .tt-apt-btn:hover { background: #0A465A; }
      .tt-apt-btn-sec {
        background: #FFFFFF; color: #0F172A; border: 1px solid #CBD5E1;
        border-radius: 8px; padding: 7px 12px; font-size: 0.8rem; font-weight: 700; cursor: pointer;
        display: inline-flex; align-items: center; gap: 5px;
      }
      .tt-apt-btn-sec:hover { background: #F1F5F9; }
      .tt-apt-btn-wa { background: #16A34A; color: #fff; border: none; border-radius: 6px; padding: 5px 9px; font-size: 0.74rem; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; }
      .tt-apt-list { display: flex; flex-direction: column; gap: 10px; }
      .tt-apt-card {
        background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px;
        padding: 14px 16px; display: flex; justify-content: space-between; align-items: flex-start;
        gap: 12px; flex-wrap: wrap;
        box-shadow: 0 1px 4px rgba(15,23,42,0.04);
      }
      .tt-apt-card-title { font-size: 0.96rem; font-weight: 800; color: #0A2533; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .tt-apt-badge {
        font-size: 0.7rem; font-weight: 800; padding: 2px 8px; border-radius: 999px; border: 1px solid transparent;
      }
      .tt-apt-meta { font-size: 0.8rem; color: #475569; margin-top: 4px; display: flex; gap: 12px; flex-wrap: wrap; }
      .tt-apt-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .tt-apt-form-grid {
        display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 12px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 16px;
      }
      .tt-apt-field label { display: block; font-size: 0.76rem; font-weight: 700; color: #334155; margin-bottom: 4px; }
      .tt-apt-field input, .tt-apt-field select, .tt-apt-field textarea {
        width: 100%; box-sizing: border-box; padding: 8px 10px;
        border: 1px solid #CBD5E1; border-radius: 8px; font-size: 0.84rem;
        font-family: inherit; background: #FFFFFF; color: #0F172A;
      }
      .tt-apt-empty {
        text-align: center; padding: 36px 20px; background: #FFFFFF;
        border: 1px dashed #CBD5E1; border-radius: 12px; color: #64748B;
      }
      .tt-apt-chip {
        padding: 4px 10px; border-radius: 6px; border: 1px solid #CBD5E1;
        background: #F8FAFC; font-size: 0.74rem; font-weight: 700; cursor: pointer;
      }
      .tt-apt-chip:hover { background: #E0F2FE; border-color: #0284C7; }
    `;
    document.head.appendChild(style);
  }

  let activeTab = 'today'; // today | tomorrow | week | pending | all | new | import | settings

  function printDailySchedule(items, label, settings) {
    const rows = items.map((a, i) => {
      const svc = SERVICES.find((s) => s.id === a.service) || { label: a.service };
      const st = STATUS_META[a.status] || STATUS_META.confirmed;
      return `<tr>
        <td>${i + 1}</td>
        <td>${esc(formatTime12(a.time))}</td>
        <td><strong>${esc(a.childName)}</strong>${a.age ? ' (' + esc(a.age) + ')' : ''}</td>
        <td>${esc(a.parentName || '-')}</td>
        <td>${esc(a.parentPhone || '-')}</td>
        <td>${esc(svc.label)}</td>
        <td>${esc(st.label)}</td>
        <td>${a.fee ? 'PKR ' + esc(a.fee) + (a.paid ? ' (Paid)' : ' (Pending)') : '-'}</td>
      </tr>`;
    }).join('');

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Clinic Schedule - ${esc(label)}</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#0F172A;}
        h1{margin:0;font-size:18px;color:#0A2533;}
        p{margin:4px 0 14px;font-size:12px;color:#475569;}
        table{width:100%;border-collapse:collapse;font-size:12px;}
        th,td{border:1px solid #CBD5E1;padding:7px 8px;text-align:left;}
        th{background:#0D5C75;color:#fff;}
        @media print { @page { size: landscape; margin: 10mm; } }
      </style></head><body>
      <h1>${esc(settings.clinicName)} — Appointment Schedule (${esc(label)})</h1>
      <p>${esc(settings.clinicianName)}${settings.address ? ' | ' + esc(settings.address) : ''}${settings.whatsapp ? ' | WhatsApp: ' + esc(settings.whatsapp) : ''}</p>
      <table><thead><tr><th>#</th><th>Time</th><th>Client / Child</th><th>Parent</th><th>Phone</th><th>Service</th><th>Status</th><th>Fee</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" style="text-align:center;">No appointments scheduled.</td></tr>'}</tbody></table>
      <script>window.onload=function(){window.print();};</script></body></html>`;

    const win = window.open('', '_blank');
    if (win) { win.document.write(html); win.document.close(); }
  }

  function render() {
    const body = document.getElementById('tt-apt-body');
    if (!body) return;

    const settings = loadSettings();
    const all = loadAppointments().slice().sort((a, b) => (a.date + ' ' + a.time).localeCompare(b.date + ' ' + b.time));
    const today = todayISO();
    const tomorrow = tomorrowISO();
    const weekEndDate = new Date();
    weekEndDate.setDate(weekEndDate.getDate() + 7);
    const weekEnd = weekEndDate.getFullYear() + '-' + String(weekEndDate.getMonth() + 1).padStart(2, '0') + '-' + String(weekEndDate.getDate()).padStart(2, '0');

    const todayCount = all.filter((a) => a.date === today && a.status !== 'cancelled').length;
    const pendingCount = all.filter((a) => a.status === 'pending').length;
    const confirmedCount = all.filter((a) => a.status === 'confirmed').length;
    const completedCount = all.filter((a) => a.date === today && a.status === 'completed').length;

    let filtered = all;
    let printLabel = 'All Appointments';
    if (activeTab === 'today') { filtered = all.filter((a) => a.date === today); printLabel = 'Today (' + today + ')'; }
    else if (activeTab === 'tomorrow') { filtered = all.filter((a) => a.date === tomorrow); printLabel = 'Tomorrow (' + tomorrow + ')'; }
    else if (activeTab === 'week') { filtered = all.filter((a) => a.date >= today && a.date <= weekEnd); printLabel = 'Next 7 Days'; }
    else if (activeTab === 'pending') { filtered = all.filter((a) => a.status === 'pending'); printLabel = 'Pending Requests'; }

    let contentHtml = `
      ${!settings.whatsapp ? `
        <div style="background:#FEF3C7; border:1px solid #F59E0B; color:#92400E; padding:10px 14px; border-radius:10px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.82rem; font-weight:700;">
          <span>⚠️ Clinic WhatsApp number is not set yet. Add it so parent booking requests come directly to your WhatsApp.</span>
          <button type="button" class="tt-apt-btn" style="background:#B45309; padding:5px 10px; font-size:0.76rem;" id="tt-apt-set-wa-now">Set WhatsApp Number</button>
        </div>
      ` : ''}
      <div class="tt-apt-kpis">
        <div class="tt-apt-kpi"><div class="tt-apt-kpi-label">Today's Appointments</div><div class="tt-apt-kpi-val">${todayCount}</div></div>
        <div class="tt-apt-kpi"><div class="tt-apt-kpi-label">Pending Requests</div><div class="tt-apt-kpi-val" style="color:#B45309;">${pendingCount}</div></div>
        <div class="tt-apt-kpi"><div class="tt-apt-kpi-label">Confirmed</div><div class="tt-apt-kpi-val" style="color:#0284C7;">${confirmedCount}</div></div>
        <div class="tt-apt-kpi"><div class="tt-apt-kpi-label">Completed Today</div><div class="tt-apt-kpi-val" style="color:#16A34A;">${completedCount}</div></div>
      </div>

      <div class="tt-apt-tabs">
        ${[
          ['today', 'Today'],
          ['tomorrow', 'Tomorrow'],
          ['week', 'Next 7 Days'],
          ['pending', 'Pending Requests (' + pendingCount + ')'],
          ['all', 'All (' + all.length + ')'],
          ['new', '+ New Appointment'],
          ['import', 'Import Booking Code'],
          ['settings', 'Clinic Settings']
        ].map(([id, label]) => `<button type="button" class="tt-apt-tab ${activeTab === id ? 'active' : ''}" data-tab="${id}">${esc(label)}</button>`).join('')}
      </div>
    `;

    if (activeTab === 'new') {
      const students = getStudents();
      const slots = generateTimeSlots(settings);
      contentHtml += `
        <form id="tt-apt-new-form" class="tt-apt-form-grid">
          <div class="tt-apt-field">
            <label>Child / Client Name *</label>
            <input name="childName" list="tt-apt-student-list" required placeholder="Type or select student name" />
            <datalist id="tt-apt-student-list">
              ${students.map((s) => `<option value="${esc(s.name || s.studentName || '')}"></option>`).join('')}
            </datalist>
          </div>
          <div class="tt-apt-field">
            <label>Age</label>
            <input name="age" placeholder="e.g. 5 yrs" />
          </div>
          <div class="tt-apt-field">
            <label>Parent / Guardian Name</label>
            <input name="parentName" placeholder="e.g. Ahmed Khan" />
          </div>
          <div class="tt-apt-field">
            <label>WhatsApp / Phone *</label>
            <input name="parentPhone" required placeholder="e.g. 03001234567" />
          </div>
          <div class="tt-apt-field">
            <label>Service</label>
            <select name="service">
              ${SERVICES.map((s) => `<option value="${s.id}">${esc(s.label)} (${s.duration} min)</option>`).join('')}
            </select>
          </div>
          <div class="tt-apt-field">
            <label>Date *</label>
            <input type="date" name="date" required value="${today}" />
          </div>
          <div class="tt-apt-field">
            <label>Time Slot *</label>
            <select name="time" required>
              ${slots.map((t) => `<option value="${t}">${esc(formatTime12(t))}</option>`).join('')}
            </select>
          </div>
          <div class="tt-apt-field">
            <label>Fee (PKR)</label>
            <input type="number" name="fee" value="${esc(settings.defaultFee)}" min="0" />
          </div>
          <div class="tt-apt-field">
            <label>Status</label>
            <select name="status">
              <option value="confirmed">Confirmed (Direct Booking)</option>
              <option value="pending">Pending Request</option>
            </select>
          </div>
          <div class="tt-apt-field" style="grid-column: 1 / -1;">
            <label>Brief Concern / Clinical Note</label>
            <textarea name="notes" rows="2" placeholder="e.g. Speech delay, articulation, stammering, follow-up..."></textarea>
          </div>
          <div style="grid-column: 1 / -1; display: flex; gap: 10px; align-items: center;">
            <button type="submit" class="tt-apt-btn">Save Appointment</button>
            <button type="button" class="tt-apt-btn-sec" id="tt-apt-cancel-new">Cancel</button>
          </div>
        </form>
      `;
    } else if (activeTab === 'import') {
      contentHtml += `
        <div class="tt-apt-form-grid" style="grid-template-columns: 1fr;">
          <div class="tt-apt-field">
            <label>Paste Booking Code from Parent WhatsApp Message</label>
            <textarea id="tt-apt-import-code" rows="4" placeholder="Paste the booking text or code starting with TTBOOK:..."></textarea>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <button type="button" class="tt-apt-btn" id="tt-apt-import-btn">Import Booking Request</button>
            <a href="./book.html" target="_blank" class="tt-apt-btn-sec" style="text-decoration:none;">Open Client Booking Portal (book.html)</a>
          </div>
          <p style="font-size:0.78rem; color:#475569; margin:0;">
            Tip: Parents can open <strong>book.html</strong> on their mobile (no login required), pick a service &amp; time slot, and send their request on WhatsApp. Paste that message here to add it to your schedule instantly — 100% offline capable!
          </p>
        </div>
      `;
    } else if (activeTab === 'settings') {
      contentHtml += `
        <form id="tt-apt-settings-form" class="tt-apt-form-grid">
          <div class="tt-apt-field"><label>Clinic Name</label><input name="clinicName" value="${esc(settings.clinicName)}" /></div>
          <div class="tt-apt-field"><label>Doctor / Therapist Name</label><input name="clinicianName" value="${esc(settings.clinicianName)}" /></div>
          <div class="tt-apt-field"><label>Clinic WhatsApp Number</label><input name="whatsapp" value="${esc(settings.whatsapp)}" placeholder="e.g. 03027334996" /></div>
          <div class="tt-apt-field"><label>Clinic Address</label><input name="address" value="${esc(settings.address)}" placeholder="Room / Street / City" /></div>
          <div class="tt-apt-field"><label>Opening Time</label><input type="time" name="startTime" value="${esc(settings.startTime)}" /></div>
          <div class="tt-apt-field"><label>Closing Time</label><input type="time" name="endTime" value="${esc(settings.endTime)}" /></div>
          <div class="tt-apt-field"><label>Slot Duration (Minutes)</label>
            <select name="slotMinutes">
              ${[15, 20, 30, 45, 60].map((v) => `<option value="${v}" ${Number(settings.slotMinutes) === v ? 'selected' : ''}>${v} min</option>`).join('')}
            </select>
          </div>
          <div class="tt-apt-field"><label>Default Session Fee (PKR)</label><input type="number" name="defaultFee" value="${esc(settings.defaultFee)}" min="0" /></div>
          <div style="grid-column: 1 / -1; display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="tt-apt-btn">Save Clinic Settings</button>
            <button type="button" class="tt-apt-btn-sec" id="tt-apt-export-json">Export Appointments Backup (.json)</button>
            <a href="./book.html" target="_blank" class="tt-apt-btn-sec" style="text-decoration:none;">Preview Parent Booking Page</a>
          </div>
        </form>
      `;
    } else {
      contentHtml += `
        <div class="tt-apt-toolbar">
          <div style="font-size:0.86rem; font-weight:700; color:#334155;">Showing ${filtered.length} appointment(s) — ${esc(printLabel)}</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <a href="./book.html" target="_blank" class="tt-apt-btn-sec" style="text-decoration:none;">Client Booking Page</a>
            <button type="button" class="tt-apt-btn-sec" id="tt-apt-print-btn">Print Schedule</button>
            <button type="button" class="tt-apt-btn" id="tt-apt-quick-new">+ New Appointment</button>
          </div>
        </div>
      `;

      if (!filtered.length) {
        contentHtml += `
          <div class="tt-apt-empty">
            <div style="font-size:1.8rem; margin-bottom:6px;">📅</div>
            <div style="font-weight:800; color:#0A2533; margin-bottom:4px;">No appointments in this view</div>
            <div style="font-size:0.82rem;">Click <strong>+ New Appointment</strong> or import a parent booking code from WhatsApp.</div>
          </div>
        `;
      } else {
        contentHtml += `<div class="tt-apt-list">` + filtered.map((a) => {
          const st = STATUS_META[a.status] || STATUS_META.confirmed;
          const svc = SERVICES.find((s) => s.id === a.service) || { label: a.service };
          const waUrl = buildWhatsAppUrl(a, settings);
          return `
            <div class="tt-apt-card">
              <div style="flex:1; min-width:240px;">
                <div class="tt-apt-card-title">
                  <span>${esc(a.childName)}</span>
                  ${a.age ? `<span style="font-size:0.78rem; font-weight:600; color:#64748B;">(${esc(a.age)})</span>` : ''}
                  <span class="tt-apt-badge" style="background:${st.bg}; color:${st.color}; border-color:${st.border};">${esc(st.label)}</span>
                  <span class="tt-apt-badge" style="background:${a.paid ? '#DCFCE7' : '#F1F5F9'}; color:${a.paid ? '#166534' : '#475569'}; border-color:${a.paid ? '#16A34A' : '#CBD5E1'};">${a.paid ? 'Paid' : 'Unpaid'}${a.fee ? ' • PKR ' + esc(a.fee) : ''}</span>
                </div>
                <div class="tt-apt-meta">
                  <span>📅 ${esc(a.date)}</span>
                  <span>⏰ ${esc(formatTime12(a.time))}</span>
                  <span>🩺 ${esc(svc.label)}</span>
                  ${a.parentName ? `<span>👤 ${esc(a.parentName)}</span>` : ''}
                  ${a.parentPhone ? `<span>📞 ${esc(a.parentPhone)}</span>` : ''}
                </div>
                ${a.notes ? `<div style="font-size:0.78rem; color:#334155; margin-top:6px; background:#F8FAFC; padding:5px 8px; border-radius:6px;">${esc(a.notes)}</div>` : ''}
              </div>
              <div class="tt-apt-actions">
                ${a.status === 'pending' ? `<button type="button" class="tt-apt-chip" data-act="status" data-id="${esc(a.id)}" data-val="confirmed">Approve</button>` : ''}
                ${a.status === 'confirmed' ? `<button type="button" class="tt-apt-chip" data-act="status" data-id="${esc(a.id)}" data-val="in_session">Start Session</button>` : ''}
                ${a.status !== 'completed' ? `<button type="button" class="tt-apt-chip" data-act="status" data-id="${esc(a.id)}" data-val="completed">Complete</button>` : ''}
                ${a.status !== 'no_show' && a.status !== 'completed' ? `<button type="button" class="tt-apt-chip" data-act="status" data-id="${esc(a.id)}" data-val="no_show">No-Show</button>` : ''}
                <button type="button" class="tt-apt-chip" data-act="toggle-paid" data-id="${esc(a.id)}">${a.paid ? 'Mark Unpaid' : 'Mark Paid'}</button>
                <a class="tt-apt-btn-wa" href="${esc(waUrl)}" target="_blank" rel="noopener">WhatsApp</a>
                <button type="button" class="tt-apt-chip" style="color:#B91C1C;" data-act="delete" data-id="${esc(a.id)}">Delete</button>
              </div>
            </div>
          `;
        }).join('') + `</div>`;
      }
    }

    body.innerHTML = contentHtml;

    body.querySelectorAll('.tt-apt-tab').forEach((btn) => {
      btn.onclick = () => { activeTab = btn.getAttribute('data-tab'); render(); };
    });

    const setWaNow = document.getElementById('tt-apt-set-wa-now');
    if (setWaNow) setWaNow.onclick = () => { activeTab = 'settings'; render(); };

    const quickNew = document.getElementById('tt-apt-quick-new');
    if (quickNew) quickNew.onclick = () => { activeTab = 'new'; render(); };

    const printBtn = document.getElementById('tt-apt-print-btn');
    if (printBtn) printBtn.onclick = () => printDailySchedule(filtered, printLabel, settings);

    const cancelNew = document.getElementById('tt-apt-cancel-new');
    if (cancelNew) cancelNew.onclick = () => { activeTab = 'today'; render(); };

    const newForm = document.getElementById('tt-apt-new-form');
    if (newForm) {
      newForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(newForm);
        const date = String(fd.get('date') || '').trim();
        const time = String(fd.get('time') || '').trim();
        const list = loadAppointments();
        const conflict = list.find((x) => x.date === date && x.time === time && x.status !== 'cancelled');
        if (conflict && !confirm('Slot ' + formatTime12(time) + ' on ' + date + ' is already booked for ' + conflict.childName + '. Book anyway?')) {
          return;
        }
        list.push({
          id: makeId(),
          childName: String(fd.get('childName') || '').trim(),
          age: String(fd.get('age') || '').trim(),
          parentName: String(fd.get('parentName') || '').trim(),
          parentPhone: String(fd.get('parentPhone') || '').trim(),
          service: String(fd.get('service') || 'individual'),
          date,
          time,
          fee: Number(fd.get('fee') || 0),
          paid: false,
          status: String(fd.get('status') || 'confirmed'),
          notes: String(fd.get('notes') || '').trim(),
          createdAt: new Date().toISOString()
        });
        saveAppointments(list);
        activeTab = date === tomorrow ? 'tomorrow' : (date === today ? 'today' : 'all');
        render();
      };
    }

    const importBtn = document.getElementById('tt-apt-import-btn');
    if (importBtn) {
      importBtn.onclick = () => {
        const raw = (document.getElementById('tt-apt-import-code').value || '').trim();
        const match = raw.match(/TTBOOK:([A-Za-z0-9+/=]+)/);
        if (!match) {
          alert('No valid TTBOOK code found. Please paste the full WhatsApp booking message.');
          return;
        }
        try {
          const decoded = JSON.parse(decodeURIComponent(escape(atob(match[1]))));
          const list = loadAppointments();
          list.push({
            id: makeId(),
            childName: String(decoded.childName || 'Client').trim(),
            age: String(decoded.age || '').trim(),
            parentName: String(decoded.parentName || '').trim(),
            parentPhone: String(decoded.parentPhone || '').trim(),
            service: String(decoded.service || 'assessment'),
            date: String(decoded.date || today),
            time: String(decoded.time || '10:00'),
            fee: Number(settings.defaultFee || 0),
            paid: false,
            status: 'pending',
            notes: String(decoded.notes || '').trim(),
            createdAt: new Date().toISOString()
          });
          saveAppointments(list);
          alert('Booking request imported for ' + (decoded.childName || 'Client') + '!');
          activeTab = 'pending';
          render();
        } catch (err) {
          alert('Could not decode booking code. Please check that the entire code was copied.');
        }
      };
    }

    const settingsForm = document.getElementById('tt-apt-settings-form');
    if (settingsForm) {
      settingsForm.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(settingsForm);
        saveSettings({
          clinicName: String(fd.get('clinicName') || DEFAULT_SETTINGS.clinicName).trim(),
          clinicianName: String(fd.get('clinicianName') || DEFAULT_SETTINGS.clinicianName).trim(),
          whatsapp: String(fd.get('whatsapp') || '').trim(),
          address: String(fd.get('address') || '').trim(),
          startTime: String(fd.get('startTime') || '09:00'),
          endTime: String(fd.get('endTime') || '17:00'),
          slotMinutes: Number(fd.get('slotMinutes') || 30),
          defaultFee: Number(fd.get('defaultFee') || 0),
          workDays: settings.workDays
        });
        alert('Clinic settings saved!');
        render();
      };
    }

    const exportBtn = document.getElementById('tt-apt-export-json');
    if (exportBtn) {
      exportBtn.onclick = () => {
        const blob = new Blob([JSON.stringify({ settings: loadSettings(), appointments: loadAppointments() }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'appointments_backup_' + todayISO() + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
    }

    body.querySelectorAll('[data-act]').forEach((el) => {
      el.onclick = () => {
        const act = el.getAttribute('data-act');
        const id = el.getAttribute('data-id');
        const list = loadAppointments();
        const idx = list.findIndex((x) => x.id === id);
        if (idx === -1) return;
        if (act === 'status') {
          list[idx].status = el.getAttribute('data-val');
        } else if (act === 'toggle-paid') {
          list[idx].paid = !list[idx].paid;
        } else if (act === 'delete') {
          if (!confirm('Delete appointment for ' + list[idx].childName + '?')) return;
          list.splice(idx, 1);
        }
        saveAppointments(list);
        render();
      };
    });
  }

  window.openAppointmentsModal = function (tab) {
    injectStyles();
    if (tab) activeTab = tab;
    let overlay = document.getElementById('tt-apt-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'tt-apt-overlay';
      overlay.innerHTML = `
        <div id="tt-apt-modal" role="dialog" aria-modal="true" aria-label="Appointments & Clinic Booking">
          <div class="tt-apt-header">
            <div>
              <h2>📅 Appointments &amp; Clinic Schedule</h2>
              <p>Simple doctor-style booking, pending requests, WhatsApp reminders &amp; printable daily schedule</p>
            </div>
            <button type="button" class="tt-apt-close" id="tt-apt-close-btn">✕ Close</button>
          </div>
          <div id="tt-apt-body" class="tt-apt-body"></div>
        </div>
      `;
      document.body.appendChild(overlay);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
      document.getElementById('tt-apt-close-btn').onclick = () => overlay.remove();
    }
    render();
  };
})();
