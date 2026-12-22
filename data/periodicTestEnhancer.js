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

  function getActiveTerm() {
    const bodyText = document.body ? document.body.innerText : '';
    const btns = Array.from(document.querySelectorAll('button'));
    for (const b of btns) {
      const t = (b.textContent || '').trim();
      const style = window.getComputedStyle(b);
      const isPurpleOrActive = b.className.includes('active') || style.backgroundColor.includes('109, 40, 217') || style.backgroundColor.includes('124, 58, 237') || style.backgroundImage.includes('linear-gradient');
      if (isPurpleOrActive && /September Evaluation|December Term|Final Term|Monthly Assessment/i.test(t)) {
        return t;
      }
    }
    if (bodyText.includes('December Test')) return 'December Term Assessment';
    if (bodyText.includes('September')) return 'September Evaluation Test';
    if (bodyText.includes('Final Term')) return 'Final Term Speech Exam';
    return 'Monthly Assessment / Test';
  }

  function filterSessionsByTerm(sessions, termName) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const prevMonth = curMonth === 1 ? 12 : curMonth - 1;
    const prevMonthYear = curMonth === 1 ? curYear - 1 : curYear;

    return sessions.filter(s => {
      const d = (s.sessionDate || s.date || '').slice(0, 10);
      if (!d || d.length < 7) return false;
      const parts = d.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (isNaN(y) || isNaN(m)) return false;

      if (/September/i.test(termName)) {
        return y === curYear && m >= 4 && m <= 8;
      }
      if (/December/i.test(termName)) {
        return y === curYear && m >= 9 && m <= 11;
      }
      if (/Final Term/i.test(termName)) {
        return y === curYear || y === curYear - 1;
      }
      return y === prevMonthYear && m === prevMonth;
    });
  }

  function getTermRangeLabel(termName) {
    if (/September/i.test(termName)) return 'April – August';
    if (/December/i.test(termName)) return 'September – November';
    if (/Final Term/i.test(termName)) return 'Full Year';
    return 'Previous Month (1 Month)';
  }

  function findPeriodicStudentInput() {
    const inputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type])'));
    return inputs.find(inp => {
      const ph = (inp.placeholder || '').toLowerCase();
      return ph.includes('type or select student name');
    }) || null;
  }

  async function autoGenerateTermTest(studentName, statusEl) {
    if (!studentName || !studentName.trim()) {
      if (statusEl) statusEl.textContent = 'Please select or type a student name first.';
      return;
    }
    const termName = getActiveTerm();
    const rangeLabel = getTermRangeLabel(termName);
    const cleanName = studentName.trim().toLowerCase();

    const allSessions = await loadAllSessions();
    const studentSessions = allSessions.filter(s => (s.studentName || s.name || '').trim().toLowerCase() === cleanName);
    const termSessions = filterSessionsByTerm(studentSessions, termName);

    if (termSessions.length === 0) {
      if (statusEl) statusEl.textContent = `No sessions found for ${studentName.trim()} in ${rangeLabel}.`;
      return;
    }

    // Collect syllabus word buttons in the Complete Syllabus Bank
    const wordButtons = Array.from(document.querySelectorAll('button')).filter(b => /\+$/.test((b.textContent || '').trim()));
    const combinedText = termSessions.map(s => `${s.todaysPlan || ''} ${s.activity || ''} ${s.remarks || ''}`).join(' ').toLowerCase();

    let addedWords = 0;
    const maxWords = /Final Term/i.test(termName) ? 15 : /December|September/i.test(termName) ? 12 : 8;

    for (const btn of wordButtons) {
      if (addedWords >= maxWords) break;
      const raw = (btn.textContent || '').replace(/\+$/, '').trim();
      const parts = raw.split(/\s+for\s+/i);
      const word = (parts[1] || raw).toLowerCase();
      if (word.length >= 2 && combinedText.includes(word)) {
        btn.click();
        addedWords++;
      }
    }

    // Also populate Sentences Evaluation & Connected Speech textarea
    const sentencesTa = Array.from(document.querySelectorAll('textarea')).find(ta => {
      const ph = (ta.placeholder || '');
      return ph.includes('جملہ سازی') || ph.includes('Connected Speech') || ph.includes('رپورٹ');
    });

    if (sentencesTa) {
      const uniqueNotes = [];
      const seen = new Set();
      termSessions.forEach(s => {
        const txt = (s.todaysPlan || s.activity || '').trim();
        if (txt && !seen.has(txt.toLowerCase())) {
          seen.add(txt.toLowerCase());
          uniqueNotes.push(`• ${txt}`);
        }
      });
      const summary = `${termName} (${rangeLabel}) — Compiled from ${termSessions.length} clinical session(s):\n${uniqueNotes.slice(0, 10).join('\n')}`;
      setNativeValue(sentencesTa, summary);
    }

    if (statusEl) {
      statusEl.textContent = `✅ Auto-generated ${termName} (${rangeLabel}) from ${termSessions.length} session(s): ${addedWords} target word(s) + connected speech summary!`;
    }
  }

  function attachPeriodicSidebarAndAutoGen() {
    // 1. Add "Periodic Test" button to left sidebar
    const sidebarNav = document.querySelector('.tt-sidebar-nav');
    if (sidebarNav && !document.getElementById('sidebar-periodic-test-btn')) {
      const btn = document.createElement('button');
      btn.id = 'sidebar-periodic-test-btn';
      btn.className = 'tt-nav-item';
      btn.type = 'button';
      btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg><span style="flex:1; text-align:left;">Periodic Test</span>';
      btn.onclick = () => {
        const findAndClickPeriodic = () => {
          const topTabs = Array.from(document.querySelectorAll('.tt-workspace-pill, .session-tab, button'));
          const pTab = topTabs.find(el => /Periodic Test/i.test((el.textContent || '').trim()) && el.id !== 'sidebar-periodic-test-btn');
          if (pTab) { pTab.click(); return true; }
          return false;
        };
        if (!findAndClickPeriodic()) {
          const navBtns = Array.from(document.querySelectorAll('.tt-sidebar-nav .tt-nav-item, .tt-sidebar-nav button'));
          const clinicalBtn = navBtns.find(el => /Clinical Sessions/i.test(el.textContent || ''));
          if (clinicalBtn) {
            clinicalBtn.click();
            setTimeout(findAndClickPeriodic, 150);
            setTimeout(findAndClickPeriodic, 400);
          }
        }
      };
      sidebarNav.appendChild(btn);
    }

    // 2. Add Auto-Generate Term Test bar inside Periodic Test view
    const bodyText = document.body ? document.body.innerText : '';
    if (!bodyText.includes('Periodic Speech Evaluation & Assessment Proforma')) {
      const oldBar = document.getElementById('periodic-autogen-bar');
      if (oldBar) oldBar.remove();
      return;
    }

    const studentInp = findPeriodicStudentInput();
    if (studentInp && !document.getElementById('periodic-autogen-bar')) {
      const bar = document.createElement('div');
      bar.id = 'periodic-autogen-bar';
      bar.style.cssText = 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:10px 0 12px;padding:10px 14px;background:#F5F3FF;border:1.5px solid #DDD6FE;border-radius:10px;';
      bar.innerHTML = `
        <button id="periodic-autogen-btn" type="button" style="background:#6D28D9;color:#FFFFFF;border:none;border-radius:8px;padding:7px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">
          ✨ Auto-Generate Term Test from History
        </button>
        <span id="periodic-autogen-status" style="font-size:12px;font-weight:600;color:#5B21B6;">
          Monthly = 1 Month | September = Apr–Aug | December = Sep–Nov | Final = Full Year
        </span>
      `;
      const card = studentInp.closest('div')?.parentElement?.parentElement;
      if (card && card.parentElement) {
        card.parentElement.insertBefore(bar, card.nextSibling);
      }

      document.getElementById('periodic-autogen-btn').onclick = () => {
        const inp = findPeriodicStudentInput();
        const statusEl = document.getElementById('periodic-autogen-status');
        autoGenerateTermTest(inp ? inp.value : '', statusEl);
      };
    }
  }

  setInterval(attachPeriodicSidebarAndAutoGen, 800);
})();
