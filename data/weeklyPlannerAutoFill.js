(function () {
  function setNativeValue(el, value) {
    if (!el) return;
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function loadAllSessions() {
    const results = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      try {
        const val = JSON.parse(localStorage.getItem(k) || 'null');
        if (Array.isArray(val)) {
          val.forEach(item => {
            if (item && (item.studentName || item.name)) results.push(item);
          });
        }
      } catch (e) {}
    }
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
                        r.forEach(x => { if (x && (x.studentName || x.name)) results.push(x); });
                      } else if (r && (r.studentName || r.name)) {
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
      } catch (e) {}
    }
    return results;
  }

  function getPreviousMonthRange() {
    const now = new Date();
    let year = now.getFullYear();
    let month = now.getMonth();
    if (month === 0) {
      month = 12;
      year -= 1;
    }
    const mm = String(month).padStart(2, '0');
    const prefix = `${year}-${mm}`;
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return { prefix, label: `${monthNames[month - 1]} ${year}`, shortMonth: monthNames[month - 1] };
  }

  function findPlannerStudentInput() {
    const labels = Array.from(document.querySelectorAll('label'));
    for (const lbl of labels) {
      if (/^Student Name$/i.test((lbl.textContent || '').trim())) {
        const parent = lbl.parentElement;
        if (parent) {
          const inp = parent.querySelector('input');
          if (inp) return inp;
        }
      }
    }
    const inputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type])'));
    return inputs.find(inp => {
      const ph = (inp.placeholder || '').toLowerCase();
      return ph === 'full name' || ph.includes('student name');
    }) || null;
  }

  function findGoalsHeading() {
    const els = Array.from(document.querySelectorAll('h2, h3, h4, div'));
    return els.find(el => {
      const t = (el.textContent || '').trim();
      return t.startsWith('Two-Week Clinical Goals') && el.children.length <= 2;
    }) || null;
  }

  function formatHalfMonthGoal(sessions, halfLabel, objectiveIntro) {
    if (!sessions || sessions.length === 0) {
      return `${objectiveIntro}\n• Continue structured speech & language drills, articulation practice, and expressive vocabulary reinforcement.`;
    }
    const seen = new Set();
    const bullets = [];
    sessions.forEach(s => {
      const txt = (s.todaysPlan || s.activity || s.remarks || '').trim();
      if (txt && !seen.has(txt.toLowerCase())) {
        seen.add(txt.toLowerCase());
        bullets.push(txt.startsWith('•') ? txt : `• ${txt}`);
      }
    });
    return `${objectiveIntro}\n\n${bullets.join('\n')}`;
  }

  async function autoFillPlannerFromHistory(studentName, statusEl) {
    if (!studentName || !studentName.trim()) {
      if (statusEl) statusEl.textContent = 'Please select or enter a student name first.';
      return;
    }
    const cleanName = studentName.trim().toLowerCase();
    const { prefix, label, shortMonth } = getPreviousMonthRange();

    const allSessions = await loadAllSessions();
    const studentSessions = allSessions.filter(s => {
      const sName = (s.studentName || s.name || '').trim().toLowerCase();
      return sName === cleanName && (s.todaysPlan || s.activity || s.remarks);
    });

    let targetSessions = studentSessions.filter(s => {
      const d = (s.sessionDate || s.date || '').slice(0, 7);
      return d === prefix;
    });

    let sourceLabel = label;
    if (targetSessions.length === 0 && studentSessions.length > 0) {
      targetSessions = studentSessions;
      sourceLabel = 'Recent History';
    }

    if (targetSessions.length === 0) {
      if (statusEl) statusEl.textContent = `No past sessions found in history for "${studentName.trim()}".`;
      return;
    }

    // Sort chronologically ascending
    targetSessions.sort((a, b) => ((a.sessionDate || a.date || '') > (b.sessionDate || b.date || '') ? 1 : -1));

    // Split into 1st-15th (First 2 Weeks) and 16th-31st (Second 2 Weeks)
    const firstHalf = [];
    const secondHalf = [];
    targetSessions.forEach(s => {
      const dStr = (s.sessionDate || s.date || '').slice(0, 10);
      const dayNum = parseInt(dStr.split('-')[2] || '1', 10);
      if (!isNaN(dayNum) && dayNum <= 15) {
        firstHalf.push(s);
      } else {
        secondHalf.push(s);
      }
    });

    // If all sessions fell into one half, split evenly so both Goal 1 and Goal 2 are populated
    if (firstHalf.length === 0 && secondHalf.length > 1) {
      const mid = Math.ceil(secondHalf.length / 2);
      firstHalf.push(...secondHalf.splice(0, mid));
    } else if (secondHalf.length === 0 && firstHalf.length > 1) {
      const mid = Math.ceil(firstHalf.length / 2);
      secondHalf.push(...firstHalf.splice(mid));
    }

    const focusText = `Speech & Language Intervention Plan (${sourceLabel})\n• Weeks 1–2 (1st–15th): ${firstHalf.length} session(s)\n• Weeks 3–4 (16th–31st): ${secondHalf.length} session(s)`;

    const goal1Text = formatHalfMonthGoal(
      firstHalf,
      `${shortMonth} 1–15`,
      `Weeks 1–2 Objective (1st–15th): The student will be able to learn, practice, and demonstrate improved accuracy in the following targeted clinical tasks with structured therapist cues:`
    );

    const goal2Text = formatHalfMonthGoal(
      secondHalf,
      `${shortMonth} 16–31`,
      `Weeks 3–4 Objective (16th–31st): The student will be able to learn, generalize, and independently apply the following targeted speech & language skills:`
    );

    const plannerTables = Array.from(document.querySelectorAll('table'));
    let filled = false;
    for (const table of plannerTables) {
      const headerText = table.innerText || '';
      if (headerText.includes('Focus Area') || headerText.includes('Two Weeks Goal 1')) {
        const firstRow = table.querySelector('tbody tr');
        if (firstRow) {
          const textareas = Array.from(firstRow.querySelectorAll('textarea, input[type="text"]'));
          if (textareas.length >= 3) {
            setNativeValue(textareas[0], focusText);
            setNativeValue(textareas[1], goal1Text);
            setNativeValue(textareas[2], goal2Text);
            filled = true;
          }
        }
        break;
      }
    }

    if (statusEl) {
      statusEl.textContent = filled
        ? `✅ Loaded ${targetSessions.length} ${sourceLabel} session(s) for ${studentName.trim()} (1st–15th: ${firstHalf.length} | 16th–31st: ${secondHalf.length})`
        : `Could not locate planner goal fields.`;
    }
  }

  let lastAutoFilledStudent = '';
  let autoFillTimer = null;

  function attachWeeklyPlannerAutoFill() {
    const oldBar = document.getElementById('weekly-autofill-bar');
    const bodyText = document.body ? document.body.innerText : '';
    if (!bodyText.includes('Two-Week Clinical Goals') && !bodyText.includes('Individual Weekly Speech Therapy Planner')) {
      if (oldBar) oldBar.remove();
      lastAutoFilledStudent = '';
      return;
    }

    const studentInput = findPlannerStudentInput();
    const goalsHeading = findGoalsHeading();

    if (studentInput && goalsHeading && !document.getElementById('weekly-autofill-bar')) {
      const bar = document.createElement('div');
      bar.id = 'weekly-autofill-bar';
      bar.style.cssText = 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:10px 0 12px;padding:10px 14px;background:#F0F9FF;border:1.5px solid #BAE6FD;border-radius:10px;';
      const { label } = getPreviousMonthRange();
      bar.innerHTML = `
        <button id="weekly-autofill-btn" type="button" style="background:#0D5C75;color:#FFFFFF;border:none;border-radius:8px;padding:7px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">
          ✨ Auto-Fill from ${label} History
        </button>
        <span id="weekly-autofill-status" style="font-size:12px;font-weight:600;color:#0369A1;">
          Ready: Select a student to auto-load ${label} work (1st–15th & 16th–31st) into Individual Weekly Planner.
        </span>
      `;
      goalsHeading.parentElement.insertBefore(bar, goalsHeading);

      const btn = document.getElementById('weekly-autofill-btn');
      const statusEl = document.getElementById('weekly-autofill-status');
      btn.onclick = () => {
        const currentInp = findPlannerStudentInput();
        autoFillPlannerFromHistory(currentInp ? currentInp.value : '', statusEl);
      };
    }

    if (studentInput && studentInput.value && studentInput.value.trim().length > 2) {
      const val = studentInput.value.trim();
      if (val !== lastAutoFilledStudent) {
        lastAutoFilledStudent = val;
        clearTimeout(autoFillTimer);
        autoFillTimer = setTimeout(() => {
          const statusEl = document.getElementById('weekly-autofill-status');
          autoFillPlannerFromHistory(val, statusEl);
        }, 600);
      }
    }
  }

  setInterval(attachWeeklyPlannerAutoFill, 800);
})();
