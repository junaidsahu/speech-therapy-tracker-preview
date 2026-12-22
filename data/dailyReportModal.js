(function () {
  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  async function loadAllSessions() {
    const results = [];
    // 1. Check localStorage keys
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      try {
        const val = JSON.parse(localStorage.getItem(k) || 'null');
        if (Array.isArray(val)) {
          val.forEach(item => {
            if (item && (item.studentName || item.name || item.groupName || item.totalStudents !== undefined || item.activity || item.isGroup || item.sessionType === 'group' || Array.isArray(item.students) || Array.isArray(item.selectedStudents))) {
              results.push(item);
            }
          });
        }
      } catch (e) { }
    }

    // 2. Check IndexedDB (localforage / therapy DBs)
    if (window.indexedDB && indexedDB.databases) {
      try {
        const dbs = await indexedDB.databases();
        for (const dbInfo of dbs) {
          if (!dbInfo.name) continue;
          await new Promise((resolve) => {
            const req = indexedDB.open(dbInfo.name);
            req.onsuccess = () => {
              const db = req.result;
              const storeNames = Array.from(db.objectStoreNames || []);
              if (storeNames.length === 0) { db.close(); resolve(); return; }
              let pending = storeNames.length;
              storeNames.forEach(sn => {
                try {
                  const tx = db.transaction(sn, 'readonly');
                  const store = tx.objectStore(sn);
                  const getAll = store.getAll();
                  getAll.onsuccess = () => {
                    const rows = getAll.result || [];
                    rows.forEach(r => {
                      if (Array.isArray(r)) {
                        r.forEach(x => { if (x && (x.studentName || x.name || x.groupName || x.totalStudents !== undefined || x.activity || Array.isArray(x.students))) results.push(x); });
                      } else if (r && (r.studentName || r.name || r.groupName || r.totalStudents !== undefined || r.activity || Array.isArray(r.students))) {
                        results.push(r);
                      }
                    });
                    if (--pending === 0) { db.close(); resolve(); }
                  };
                  getAll.onerror = () => { if (--pending === 0) { db.close(); resolve(); } };
                } catch (e) {
                  if (--pending === 0) { db.close(); resolve(); }
                }
              });
            };
            req.onblocked = () => resolve();
            req.onupgradeneeded = () => { try { req.result.close(); } catch(e){} resolve(); };
            req.onerror = () => resolve();
          });
        }
      } catch (e) { }
    }

    // Deduplicate by id or studentName+sessionDate
    const seen = new Set();
    return results.filter(item => {
      const key = item.id || `${item.studentName || item.name}_${item.sessionDate || item.date || ''}_${item.todayPlan || item.sPlan || ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  async function renderDailyReport(targetDate) {
    const container = document.getElementById('daily-report-body');
    if (!container) return;
    container.innerHTML = '<div style="padding:24px;text-align:center;color:#475569;font-weight:600;">Loading today\'s clinical sessions...</div>';

    const all = await loadAllSessions();
    const filtered = all.filter(s => {
      const d = (s.sessionDate || s.date || s.createdAt || '').slice(0, 10);
      return d === targetDate;
    });

    const summaryEl = document.getElementById('daily-report-count');
    if (summaryEl) summaryEl.textContent = String(filtered.length);

    if (filtered.length === 0) {
      container.innerHTML = `
        <div style="padding:32px;text-align:center;background:#F8FAFC;border:1.5px dashed #CBD5E1;border-radius:10px;color:#475569;">
          <div style="font-size:16px;font-weight:700;margin-bottom:6px;">No sessions found for ${escapeHtml(targetDate)}</div>
          <div style="font-size:13px;">Save a clinical session for this date and it will automatically appear here.</div>
        </div>`;
      return;
    }

    container.innerHTML = `
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead>
          <tr style="background:#0a2533;color:#FFFFFF;text-align:left;">
            <th style="padding:10px 12px;border:1px solid #0a2533;">#</th>
            <th style="padding:10px 12px;border:1px solid #0a2533;">Student Name</th>
            <th style="padding:10px 12px;border:1px solid #0a2533;">Class / Grade</th>
            <th style="padding:10px 12px;border:1px solid #0a2533;">Category</th>
            <th style="padding:10px 12px;border:1px solid #0a2533;">Work / Task Done Today</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map((s, idx) => {
      const isGroup = Boolean(s.groupName || s.totalStudents !== undefined || (s.activity && !s.studentName) || Array.isArray(s.students));
      const groupStudents = Array.isArray(s.students)
        ? s.students.map(st => typeof st === 'string' ? st : (st.studentName || st.name || '')).filter(Boolean).join(', ')
        : '';
      const countLabel = s.totalStudents !== undefined ? ` (${s.totalStudents} Students)` : '';
      const name = isGroup
        ? `${s.groupName || 'Group Session'}${countLabel}${groupStudents ? ' — ' + groupStudents : ''}`
        : (s.studentName || s.name || 'N/A');
      const cls = s.studentClass || s.className || s.groupClass || s.grade || (isGroup ? 'Group' : 'N/A');
      const cat = s.disabilityCategory || s.category || s.disability || (isGroup ? 'Group Session' : 'N/A');
      const work = s.todaysPlan || s.activity || s.todayPlan || s.groupPlan || s.sessionPlan || s.sPlan || s.clinicalPlan || s.plan || s.notes || '—';
      return `
              <tr style="background:${idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC'};">
                <td style="padding:9px 12px;border:1px solid #E2E8F0;font-weight:700;">${idx + 1}</td>
                <td style="padding:9px 12px;border:1px solid #E2E8F0;font-weight:700;color:#0F172A;">${escapeHtml(name)}</td>
                <td style="padding:9px 12px;border:1px solid #E2E8F0;">${escapeHtml(cls)}</td>
                <td style="padding:9px 12px;border:1px solid #E2E8F0;">${escapeHtml(cat)}</td>
                <td dir="auto" style="padding:9px 12px;border:1px solid #E2E8F0;white-space:pre-wrap;line-height:1.5;">${escapeHtml(work)}</td>
              </tr>`;
    }).join('')}
        </tbody>
      </table>`;
  }

  function openDailyReportModal() {
    let modal = document.getElementById('daily-report-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'daily-report-modal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;';
      modal.innerHTML = `
        <div style="background:#FFFFFF;width:100%;max-width:1000px;max-height:90vh;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 50px -12px rgba(0,0,0,0.35);">
          <div style="background:#0a2533;color:#FFFFFF;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:18px;font-weight:800;">Daily Clinical Work Report (آج کی رپورٹ)</div>
              <div style="font-size:12px;color:#94A3B8;">Automatic compilation of today's students, classes, categories &amp; tasks</div>
            </div>
            <button id="daily-report-close" style="background:rgba(255,255,255,0.15);color:#FFF;border:none;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:700;">✕ Close</button>
          </div>
          <div style="padding:14px 22px;background:#F1F5F9;border-bottom:1px solid #E2E8F0;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:12px;">
              <label style="font-size:13px;font-weight:700;color:#0F172A;">Date:</label>
              <input id="daily-report-date" type="date" value="${getTodayISO()}" style="padding:6px 10px;border:1px solid #CBD5E1;border-radius:6px;font-size:13px;font-weight:600;" />
              <div style="background:#0EA5E9;color:#FFF;padding:6px 12px;border-radius:6px;font-size:13px;font-weight:800;">
                Total Students Today: <span id="daily-report-count">0</span>
              </div>
            </div>
            <button id="daily-report-print" style="background:#10B981;color:#FFF;border:none;border-radius:8px;padding:8px 16px;font-size:13px;font-weight:700;cursor:pointer;">🖨️ Print Daily Report</button>
          </div>
          <div id="daily-report-body" style="padding:20px 22px;overflow-y:auto;flex:1;"></div>
        </div>`;
      document.body.appendChild(modal);

      document.getElementById('daily-report-close').onclick = () => { modal.style.display = 'none'; };
      document.getElementById('daily-report-date').onchange = (e) => renderDailyReport(e.target.value);
      document.getElementById('daily-report-print').onclick = () => {
        const bodyHtml = document.getElementById('daily-report-body').innerHTML;
        const dateVal = document.getElementById('daily-report-date').value;
        const countVal = document.getElementById('daily-report-count').textContent;
        const sigHtml = `
          <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-top:36px;padding-top:10px;page-break-inside:avoid;break-inside:avoid;">
            <div style="width:230px;text-align:center;">
              <div style="height:36px;"></div>
              <div style="border-top:1.5px solid #0F172A;margin-bottom:4px;"></div>
              <div style="font-size:12px;font-weight:800;color:#0F172A;">Speech Therapist</div>
              <div style="font-size:10px;color:#64748B;">(Official Signature)</div>
              <div style="font-size:10px;font-weight:700;color:#334155;margin-top:2px;">Date: ${escapeHtml(dateVal)}</div>
            </div>
            <div style="width:230px;text-align:center;">
              <div style="height:36px;"></div>
              <div style="border-top:1.5px solid #0F172A;margin-bottom:4px;"></div>
              <div style="font-size:12px;font-weight:800;color:#0F172A;">Headmistress / Head of Institute</div>
              <div style="font-size:10px;color:#64748B;">(Official Signature)</div>
              <div style="font-size:10px;font-weight:700;color:#334155;margin-top:2px;">Date: ${escapeHtml(dateVal)}</div>
            </div>
          </div>`;
        const fullHtml = `<!doctype html><html><head><title>Daily Report - ${escapeHtml(dateVal)}</title><style>body{font-family:sans-serif;padding:14px;font-size:11px;color:#0F172A;}table{width:100%;border-collapse:collapse;font-size:11px;}th,td{border:1px solid #CBD5E1;padding:5px 7px;text-align:left;vertical-align:top;}tr{page-break-inside:avoid;}</style></head><body><h2 style="margin:0 0 6px;">Daily Clinical Work Report (${escapeHtml(dateVal)})</h2><p style="margin:0 0 10px;"><strong>Total Sessions / Students:</strong> ${escapeHtml(countVal)}</p>${bodyHtml}${sigHtml}</body></html>`;

        let iframe = document.getElementById('daily-report-print-iframe');
        if (iframe) iframe.remove();
        iframe = document.createElement('iframe');
        iframe.id = 'daily-report-print-iframe';
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(fullHtml);
        doc.close();
        setTimeout(() => {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        }, 200);
      };
    } else {
      modal.style.display = 'flex';
    }
    const dateInput = document.getElementById('daily-report-date');
    renderDailyReport(dateInput ? dateInput.value : getTodayISO());
  }

  function attachDailyReportTab() {
    const sidebarNav = document.querySelector('.tt-sidebar-nav');
    if (sidebarNav && !document.getElementById('sidebar-daily-report-btn')) {
      const btn = document.createElement('button');
      btn.id = 'sidebar-daily-report-btn';
      btn.className = 'tt-nav-item';
      btn.type = 'button';
      btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg><span style="flex:1; text-align:left;">Daily Report</span>';
      btn.onclick = openDailyReportModal;
      sidebarNav.appendChild(btn);
    }
  }

  setInterval(attachDailyReportTab, 1000);
  if (document.readyState === 'complete') attachDailyReportTab();

  // Fix scroll-to-top when switching tabs or opening Individual/Group sessions (PC & Mobile)
  function scrollAllToTop() {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const all = document.querySelectorAll('div, main, section, article, aside');
    for (let i = 0; i < all.length; i++) {
      if (all[i].scrollTop > 0) {
        all[i].scrollTop = 0;
      }
    }
  }

  document.addEventListener('click', function (e) {
    const target = e.target && e.target.closest ? e.target.closest('.tt-sidebar-nav .tt-nav-item, .tt-workspace-session-pills .tt-workspace-pill, .session-tabs-header .session-tab, .tt-launcher-card') : null;
    if (!target) return;
    requestAnimationFrame(scrollAllToTop);
    setTimeout(scrollAllToTop, 60);
    setTimeout(scrollAllToTop, 180);
    setTimeout(scrollAllToTop, 350);
  }, true);
})();
