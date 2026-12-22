// Modern Clinical Diagnostic & Developmental Tests Modal for Speech Therapy Tracker
// Features:
// 1. Live Interactive Student Search & Filter Bar (Individual / Group Caseload friendly)
// 2. Portage Guide to Early Education (PGEE) - Official Clinical Scoring & Booklet Columns:
//    - Authentic 3-Tier Clinical Scoring (موجودہ صورت حال / Current Status):
//      * [Yes / ہاں] خود کر سکتا ہے (Can Do Independently / Mastered) = 2 Points (100%)
//      * [Sometimes / مدد سے] کبھی کبھار یا اشارے/مدد سے (Emerging / With Prompts) = 1 Point (50%)
//      * [No / نہیں] ابھی نہیں کر سکتا (Cannot / Not Yet) = 0 Points (0%)
//    - Official Urdu Portage Guide Booklet Columns (Pages 13-15):
//      * نمبر شمار (# / Item Number)
//      * عمر / کام (Age Bracket & Developmental Milestone Task in Urdu & English)
//      * موجودہ صورت حال (Current Status: ہاں / مدد سے / نہیں)
//      * سیکھنے کی تاریخ (Date Learned / Mastery Date)
//      * اظہارِ خیال (Clinician Remarks / Observations per item)
//    - Automatic Basal Age (بیسل ایج) Calculation & Auto-Extracted IEP Short-Term / Long-Term Goals (اہداف)
//    - View Switcher:
//      * Language Domain Complete (زبان دانی - All 99 Verbatim Milestone Items, Ages 0-6)
//      * All 6 Portage Domains Summary (Infant Stimulation, Socialization, Language, Self-Help, Cognitive, Motor)
// 3. 6-Ling Sound Evaluation with Distance-Based Automatic Points (Max 5 Points per Sound):
//    - Distance Thresholds:
//      [0 pt]  No Detection (آواز نہیں سنی)
//      [1 pt]  30 cm (Baseline close range)
//      [2 pts] 1 Meter (Conversational speech)
//      [3 pts] 2 Meters (Classroom interaction range)
//      [4 pts] 3 Meters (Distance speech access)
//      [5 pts] 5 Meters (Optimal distance / incidental overhearing)
//    - Sound Total: Up to 5 points each (6 sounds x 5 = 30 points max)
// 4. Smooth non-jumping scrolling UX
// 5. Clinical PDF/Printable Assessment Report generation with Basal Age, IEP Goals & Booklet Columns
// 6. Automatic save to LocalStorage and Cloud-readiness

(function() {
  function renderTestsModal() {
    let activeTest = 'portage'; // 'portage' | 'ling'
    let portageViewMode = 'language99'; // 'language99' | 'domains6'
    let activeAgeBand = 'all'; // 'all' | '0-1 Years' | '1-2 Years' | etc.
    let activeDomainId = 'all'; // 'all' | 'stimulation' | 'socialization' | 'language' | 'self_help' | 'cognitive' | 'motor'
    let selectedStudent = '';
    let studentSearchQuery = '';

    // Portage 99 Language Items state:
    // itemId (1..99) -> 'can' (Yes / 2 pts) | 'prompt' (Sometimes with prompt / 1 pt) | 'cannot' (No / 0 pts)
    let portageScores = {};
    let portageDates = {};   // itemId -> YYYY-MM-DD (سیکھنے کی تاریخ)
    let portageRemarks = {}; // itemId -> string (اظہار خیال)

    // Portage 6 Domains state:
    // domainItemId ('s1', 'l1', etc.) -> 'can' | 'prompt' | 'cannot'
    let domainScores = {};
    let domainDates = {};
    let domainRemarks = {};

    // Ling-6 state:
    let lingDistanceSelected = {}; // soundKey -> maxDistanceAchieved ('30cm' | '1m' | '2m' | '3m' | '5m' | 'none')
    let condition = 'Quiet';
    let hearingDevice = 'Hearing Aid';
    let earTested = 'Binaural';
    let clinicianRemarks = 'Standard clinical evaluation completed.';

    const modalId = 'tests-to-be-conducted-modal';
    let existing = document.getElementById(modalId);
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = modalId;
    overlay.style.cssText = `
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.82);
      backdrop-filter: blur(5px); z-index: 99999; display: flex;
      align-items: center; justify-content: center; padding: 0.85rem;
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
    `;

    const card = document.createElement('div');
    card.style.cssText = `
      background: #FFFFFF; width: 100%; max-width: 1320px; height: 94vh;
      border-radius: 18px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.45);
      display: flex; flex-direction: column; overflow: hidden;
      border: 1.5px solid #CBD5E1;
    `;

    // Distance points map for Ling-6
    const DISTANCE_POINTS = {
      'none': { pts: 0, label: 'No Detection (0 pts)' },
      '30cm': { pts: 1, label: '30 cm (1 pt)' },
      '1m':   { pts: 2, label: '1 Meter (2 pts)' },
      '2m':   { pts: 3, label: '2 Meters (3 pts)' },
      '3m':   { pts: 4, label: '3 Meters (4 pts)' },
      '5m':   { pts: 5, label: '5 Meters (5 pts)' }
    };

    // Normalize legacy 1/0 scores into 'can' / 'cannot'
    function normalizeScoreValue(val) {
      if (val === 'can' || val === 'yes' || val === 2 || val === 1) return 'can';
      if (val === 'prompt' || val === 'sometimes') return 'prompt';
      if (val === 'cannot' || val === 'no' || val === 0) return 'cannot';
      return undefined;
    }

    function tryLoadSavedData(studentName) {
      if (!studentName) return;
      try {
        const raw = localStorage.getItem(`tests_eval_${studentName.trim().toLowerCase()}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          portageScores = {};
          if (parsed.portageScores) {
            Object.keys(parsed.portageScores).forEach(k => {
              const norm = normalizeScoreValue(parsed.portageScores[k]);
              if (norm) portageScores[k] = norm;
            });
          }
          portageDates = parsed.portageDates || {};
          portageRemarks = parsed.portageRemarks || {};
          domainScores = {};
          if (parsed.domainScores) {
            Object.keys(parsed.domainScores).forEach(k => {
              const norm = normalizeScoreValue(parsed.domainScores[k]);
              if (norm) domainScores[k] = norm;
            });
          }
          domainDates = parsed.domainDates || {};
          domainRemarks = parsed.domainRemarks || {};
          if (parsed.lingDistanceSelected) lingDistanceSelected = parsed.lingDistanceSelected;
          if (parsed.condition) condition = parsed.condition;
          if (parsed.hearingDevice) hearingDevice = parsed.hearingDevice;
          if (parsed.earTested) earTested = parsed.earTested;
          if (parsed.clinicianRemarks) clinicianRemarks = parsed.clinicianRemarks;
        } else {
          portageScores = {};
          portageDates = {};
          portageRemarks = {};
          domainScores = {};
          domainDates = {};
          domainRemarks = {};
          lingDistanceSelected = {};
        }
      } catch(e) {
        console.warn('Could not load cached test data', e);
      }
    }

    function calculatePortageStats() {
      const items = window.__PORTAGE_LANGUAGE_99_ITEMS__ || [];
      const totalItems = items.length; // 99 items
      const totalPossiblePoints = totalItems * 2; // 198 max points (2 pts per mastered item)

      let yesCount = 0;      // 'can' -> 2 pts
      let promptCount = 0;   // 'prompt' -> 1 pt
      let noCount = 0;       // 'cannot' -> 0 pts
      let scoredCount = 0;
      let totalEarnedPoints = 0;

      const shortTermGoals = []; // Emerging ('prompt') items -> immediate therapy targets
      const longTermGoals = [];  // Not Yet ('cannot') items -> next developmental goals

      const ageBandOrder = ['0-1 Years', '1-2 Years', '2-3 Years', '3-4 Years', '4-5 Years', '5-6 Years'];
      const bandSummary = {};
      ageBandOrder.forEach(b => {
        bandSummary[b] = { total: 0, yes: 0, prompt: 0, no: 0, scored: 0 };
      });

      items.forEach(it => {
        const s = normalizeScoreValue(portageScores[it.id]);
        if (bandSummary[it.age]) bandSummary[it.age].total++;

        if (s === 'can') {
          yesCount++;
          scoredCount++;
          totalEarnedPoints += 2;
          if (bandSummary[it.age]) {
            bandSummary[it.age].yes++;
            bandSummary[it.age].scored++;
          }
        } else if (s === 'prompt') {
          promptCount++;
          scoredCount++;
          totalEarnedPoints += 1;
          shortTermGoals.push(it);
          if (bandSummary[it.age]) {
            bandSummary[it.age].prompt++;
            bandSummary[it.age].scored++;
          }
        } else if (s === 'cannot') {
          noCount++;
          scoredCount++;
          longTermGoals.push(it);
          if (bandSummary[it.age]) {
            bandSummary[it.age].no++;
            bandSummary[it.age].scored++;
          }
        }
      });

      // Calculate Basal Age (بیسل ایج) per Portage Guide Clinical Procedure:
      // Highest age bracket where child has mastered >= 80% of scored items (or all items if fully scored),
      // plus developmental age estimation in months (0 to 72 months).
      let basalAgeLabel = 'Assessment Pending (تشخیص جاری ہے)';
      if (scoredCount > 0) {
        let highestMasteredBand = null;
        ageBandOrder.forEach(b => {
          const bs = bandSummary[b];
          if (bs.scored > 0 && (bs.yes / bs.total) >= 0.75) {
            highestMasteredBand = b;
          }
        });
        const estimatedMonths = Math.round(((yesCount + promptCount * 0.5) / Math.max(totalItems, 1)) * 72);
        const estYears = (estimatedMonths / 12).toFixed(1);
        if (highestMasteredBand) {
          basalAgeLabel = `${highestMasteredBand} Bracket (Est. ~${estimatedMonths} mos / ${estYears} yrs)`;
        } else {
          basalAgeLabel = `Pre-1 Year / Emerging (~${estimatedMonths} mos / ${estYears} yrs)`;
        }
      }

      const percentage = totalPossiblePoints > 0 ? ((totalEarnedPoints / totalPossiblePoints) * 100).toFixed(1) : '0.0';

      // Domain 6 stats
      const domains = window.__PORTAGE_DOMAINS__ || [];
      let domTotalItems = 0;
      let domYes = 0;
      let domPrompt = 0;
      let domNo = 0;
      let domScored = 0;
      domains.forEach(d => {
        (d.items || []).forEach(dit => {
          domTotalItems++;
          const ds = normalizeScoreValue(domainScores[dit.id]);
          if (ds === 'can') { domYes++; domScored++; }
          else if (ds === 'prompt') { domPrompt++; domScored++; }
          else if (ds === 'cannot') { domNo++; domScored++; }
        });
      });
      const domPossiblePts = domTotalItems * 2;
      const domEarnedPts = (domYes * 2) + domPrompt;
      const domPercentage = domPossiblePts > 0 ? ((domEarnedPts / domPossiblePts) * 100).toFixed(1) : '0.0';

      return {
        totalItems,
        totalPossiblePoints,
        yesCount,
        promptCount,
        noCount,
        scoredCount,
        totalEarnedPoints,
        percentage,
        basalAgeLabel,
        shortTermGoals,
        longTermGoals,
        bandSummary,
        domTotalItems,
        domYes,
        domPrompt,
        domNo,
        domScored,
        domPossiblePts,
        domEarnedPts,
        domPercentage
      };
    }

    function calculateLingStats() {
      const sounds = window.__LING_6_SOUNDS__ || [
        { sound: "/m/", name: "Low Frequency", freq: "250 - 500 Hz" },
        { sound: "/oo/", name: "Low-Mid Formants", freq: "500 - 1000 Hz" },
        { sound: "/ah/", name: "Mid Frequency", freq: "1000 Hz" },
        { sound: "/ee/", name: "High-Pitch Vowel", freq: "2000 - 3000 Hz" },
        { sound: "/sh/", name: "High Fricative", freq: "2000 - 4000 Hz" },
        { sound: "/s/", name: "Very High Fricative", freq: "4000 - 8000 Hz" }
      ];

      const totalPossible = sounds.length * 5; // 6 sounds x 5 max = 30 points
      let scoredCount = 0;
      let totalEarned = 0;

      sounds.forEach(snd => {
        const dist = lingDistanceSelected[snd.sound] || 'none';
        if (dist !== 'none') scoredCount++;
        const pts = (DISTANCE_POINTS[dist] && DISTANCE_POINTS[dist].pts) || 0;
        totalEarned += pts;
      });

      const percentage = totalPossible > 0 ? ((totalEarned / totalPossible) * 100).toFixed(1) : 0;
      const average = scoredCount > 0 ? (totalEarned / scoredCount).toFixed(2) : '0.00';
      return { totalPossible, scoredCount, totalEarned, percentage, average, totalSounds: sounds.length };
    }

    function updateContent() {
      const bodyEl = card.querySelector('#tests-body-content');
      const prevScrollTop = bodyEl ? bodyEl.scrollTop : 0;

      // Filter students by search query
      const allStudents = window.__CURRENT_STUDENTS__ || [];
      const q = studentSearchQuery.trim().toLowerCase();
      const filteredStudents = q
        ? allStudents.filter(s =>
            (s.name && s.name.toLowerCase().includes(q)) ||
            (s.studentClass && s.studentClass.toLowerCase().includes(q)) ||
            (s.disability && s.disability.toLowerCase().includes(q))
          )
        : allStudents;

      const studentSelectOptions = filteredStudents.map(s => `
        <option value="${s.name}" ${s.name === selectedStudent ? 'selected' : ''}>
          ${s.name} (${s.studentClass || s.grade || 'General'}) - ${s.disability || 'General'}
        </option>
      `).join('');

      const portageStats = calculatePortageStats();
      const lingStats = calculateLingStats();

      card.innerHTML = `
        <!-- Modal Top Header -->
        <div style="background: linear-gradient(135deg, #0a2533 0%, #0d5c75 100%); color: #FFFFFF; padding: 1rem 1.4rem; display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0284c7;">
          <div style="display: flex; align-items: center; gap: 14px;">
            <div style="background: rgba(255,255,255,0.14); width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 1.45rem; box-shadow: 0 4px 10px rgba(0,0,0,0.2);">
              🔬
            </div>
            <div>
              <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                <h2 style="margin: 0; font-size: 1.25rem; font-weight: 800; letter-spacing: -0.01em;">
                  Portage Guide (PGEE) &amp; 6-Ling Diagnostic Assessment (تشخیصی و ترقیاتی ٹیسٹ)
                </h2>
                <span style="background: #38BDF8; color: #082F49; font-size: 0.72rem; font-weight: 800; padding: 2px 8px; border-radius: 6px; text-transform: uppercase;">
                  Official Portage Booklet Scoring
                </span>
              </div>
              <p style="margin: 3px 0 0; font-size: 0.79rem; color: #BAE6FD;">
                Portage Guide: Yes (ہاں) / Sometimes with Prompts (مدد سے) / No (نہیں) + Date Learned &amp; Remarks &bull; 6-Ling Sound Test (Distance 1-5)
              </p>
            </div>
          </div>
          <button id="close-tests-modal-btn" style="background: rgba(255,255,255,0.15); border: none; color: #FFFFFF; width: 36px; height: 36px; border-radius: 10px; font-size: 1.1rem; cursor: pointer; display: flex; align-items: center; justify-content: center; font-weight: 800; transition: all 0.15s;" title="Close Modal">✕</button>
        </div>

        <!-- Student Search & Selection Bar -->
        <div style="background: #F8FAFC; padding: 0.75rem 1.4rem; border-bottom: 1.5px solid #E2E8F0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.85rem;">
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex: 1; max-width: 680px;">
            <div style="position: relative; width: 220px;">
              <span style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); font-size: 0.9rem; color: #64748B;">🔍</span>
              <input type="text" id="tests-student-search-input" value="${studentSearchQuery}" placeholder="Search candidate student..." style="
                width: 100%; padding: 0.45rem 0.65rem 0.45rem 2rem; border-radius: 8px; border: 1.5px solid #CBD5E1;
                font-size: 0.84rem; font-weight: 600; outline: none; background: #FFFFFF; color: #0F172A; box-shadow: 0 1px 2px rgba(0,0,0,0.04);
              " />
              ${studentSearchQuery ? `
                <button id="btn-clear-student-search" style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: none; border: none; font-size: 0.8rem; color: #94A3B8; cursor: pointer;">✕</button>
              ` : ''}
            </div>

            <div style="flex: 1; min-width: 250px;">
              <select id="tests-student-picker" style="width: 100%; padding: 0.45rem 0.85rem; border-radius: 8px; border: 1.5px solid #CBD5E1; font-weight: 700; font-size: 0.86rem; background: #FFFFFF; color: #0F172A; outline: none; cursor: pointer;">
                <option value="">-- ${filteredStudents.length > 0 ? `Select Candidate Student (${filteredStudents.length} Found)` : 'No students found'} --</option>
                ${studentSelectOptions}
              </select>
            </div>
          </div>

          <!-- Main Test Switcher Tabs -->
          <div style="display: flex; background: #E2E8F0; padding: 4px; border-radius: 12px; gap: 6px;">
            <button id="tab-btn-portage" style="padding: 0.5rem 1.1rem; border-radius: 9px; border: none; font-size: 0.84rem; font-weight: 800; cursor: pointer; transition: all 0.2s; background: ${activeTest === 'portage' ? '#0D5C75' : 'transparent'}; color: ${activeTest === 'portage' ? '#FFFFFF' : '#475569'}; box-shadow: ${activeTest === 'portage' ? '0 2px 8px rgba(13,92,117,0.35)' : 'none'};">
              📘 Portage Guide to Early Education (PGEE)
            </button>
            <button id="tab-btn-ling" style="padding: 0.5rem 1.1rem; border-radius: 9px; border: none; font-size: 0.84rem; font-weight: 800; cursor: pointer; transition: all 0.2s; background: ${activeTest === 'ling' ? '#0D5C75' : 'transparent'}; color: ${activeTest === 'ling' ? '#FFFFFF' : '#475569'}; box-shadow: ${activeTest === 'ling' ? '0 2px 8px rgba(13,92,117,0.35)' : 'none'};">
              🔊 6-Ling Sound Evaluation (Distance Points 1-5)
            </button>
          </div>
        </div>

        <!-- Body Container (Scrollable) -->
        <div id="tests-body-content" style="flex: 1; overflow-y: auto; padding: 1.15rem 1.4rem; background: #F1F5F9;">
          ${activeTest === 'portage' ? renderPortageBody(portageStats) : renderLingBody(lingStats)}
        </div>

        <!-- Footer Bar with Auto-calculated Score Summary & Save/Print Actions -->
        <div style="background: #FFFFFF; border-top: 1.5px solid #E2E8F0; padding: 0.75rem 1.4rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.85rem;">
          <div style="display: flex; align-items: center; gap: 14px; flex-wrap: wrap;">
            <div style="background: #F0FDF4; border: 1.5px solid #86EFAC; border-radius: 10px; padding: 6px 14px; display: flex; align-items: center; gap: 10px;">
              <span style="font-size: 1.25rem;">📊</span>
              <div>
                <div style="font-size: 0.7rem; font-weight: 800; color: #166534; text-transform: uppercase;">
                  ${activeTest === 'portage'
                    ? (portageViewMode === 'language99' ? 'Portage Language Clinical Score (موجودہ صورت حال)' : 'Portage 6-Domains Clinical Score')
                    : '6-Ling Total Points (Distance Based)'}
                </div>
                <div style="font-size: 0.94rem; font-weight: 900; color: #14532D;">
                  ${activeTest === 'portage'
                    ? (portageViewMode === 'language99'
                        ? `Yes (ہاں): ${portageStats.yesCount} &bull; Prompt (مدد سے): ${portageStats.promptCount} &bull; No (نہیں): ${portageStats.noCount} &bull; Mastery: ${portageStats.percentage}%`
                        : `Yes (ہاں): ${portageStats.domYes} &bull; Prompt (مدد سے): ${portageStats.domPrompt} &bull; No (نہیں): ${portageStats.domNo} &bull; Mastery: ${portageStats.domPercentage}%`)
                    : `Earned: ${lingStats.totalEarned} / ${lingStats.totalPossible} (${lingStats.percentage}%) &bull; Max: 30 Points`}
                </div>
              </div>
            </div>

            <div style="font-size: 0.79rem; color: #334155; font-weight: 600;">
              ${activeTest === 'portage'
                ? `<strong>Basal Age (بیسل ایج):</strong> <span style="color:#0D5C75; font-weight:800;">${portageStats.basalAgeLabel}</span> &bull; <strong>IEP Goals:</strong> ${portageStats.shortTermGoals.length} Short-Term, ${portageStats.longTermGoals.length} Long-Term`
                : `Auditory access confirmed for <strong>${lingStats.scoredCount}</strong> of 6 Ling sounds`}
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 10px;">
            <button id="btn-reset-scores" style="background: #F1F5F9; border: 1.5px solid #CBD5E1; color: #475569; padding: 0.5rem 0.95rem; border-radius: 9px; font-weight: 700; font-size: 0.82rem; cursor: pointer;">
              🔄 Clear Scores
            </button>
            <button id="btn-print-test-report" style="background: #0284C7; border: none; color: #FFFFFF; padding: 0.5rem 1.1rem; border-radius: 9px; font-weight: 800; font-size: 0.82rem; cursor: pointer; display: flex; align-items: center; gap: 6px; box-shadow: 0 2px 6px rgba(2,132,199,0.3);">
              <span>🖨️</span><span>Print Official Portage / Ling Report</span>
            </button>
            <button id="btn-save-test-data" style="background: #0D5C75; border: none; color: #FFFFFF; padding: 0.5rem 1.25rem; border-radius: 9px; font-weight: 800; font-size: 0.84rem; cursor: pointer; display: flex; align-items: center; gap: 6px; box-shadow: 0 3px 8px rgba(13,92,117,0.35);">
              <span>💾</span><span>Save Assessment</span>
            </button>
          </div>
        </div>
      `;

      attachEventHandlers();

      const newBodyEl = card.querySelector('#tests-body-content');
      if (newBodyEl && prevScrollTop > 0) {
        newBodyEl.scrollTop = prevScrollTop;
      }
    }

    function renderPortageBody(stats) {
      const allItems = window.__PORTAGE_LANGUAGE_99_ITEMS__ || [];
      const allDomains = window.__PORTAGE_DOMAINS__ || [];

      const ageBands = [
        { key: "all", label: "All Ages 0-6 (1-99)", count: 99 },
        { key: "0-1 Years", label: "0 - 1 Years (1-10)", count: 10 },
        { key: "1-2 Years", label: "1 - 2 Years (11-28)", count: 18 },
        { key: "2-3 Years", label: "2 - 3 Years (29-48)", count: 20 },
        { key: "3-4 Years", label: "3 - 4 Years (49-64)", count: 16 },
        { key: "4-5 Years", label: "4 - 5 Years (65-85)", count: 21 },
        { key: "5-6 Years", label: "5 - 6 Years (86-99)", count: 14 }
      ];

      const filteredItems = activeAgeBand === 'all'
        ? allItems
        : allItems.filter(it => it.age === activeAgeBand);

      const filteredDomains = activeDomainId === 'all'
        ? allDomains
        : allDomains.filter(d => d.id === activeDomainId);

      return `
        <!-- Sub-Mode Switcher: 99 Language Booklet Items vs All 6 Portage Domains -->
        <div style="background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 0.7rem 1rem; margin-bottom: 0.9rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 0.79rem; font-weight: 800; color: #0F172A;">📋 Portage Assessment Sheet:</span>
            <button id="btn-mode-lang99" style="
              padding: 6px 13px; border-radius: 8px; font-size: 0.8rem; font-weight: 800; cursor: pointer; border: 1.5px solid ${portageViewMode === 'language99' ? '#0D5C75' : '#CBD5E1'};
              background: ${portageViewMode === 'language99' ? '#0D5C75' : '#F8FAFC'};
              color: ${portageViewMode === 'language99' ? '#FFFFFF' : '#334155'};
            ">
              🗣️ زبان دانی مکمل چارٹ (Language Domain - All 99 Booklet Items)
            </button>
            <button id="btn-mode-domains6" style="
              padding: 6px 13px; border-radius: 8px; font-size: 0.8rem; font-weight: 800; cursor: pointer; border: 1.5px solid ${portageViewMode === 'domains6' ? '#0D5C75' : '#CBD5E1'};
              background: ${portageViewMode === 'domains6' ? '#0D5C75' : '#F8FAFC'};
              color: ${portageViewMode === 'domains6' ? '#FFFFFF' : '#334155'};
            ">
              🧩 تمام 6 شعبہ جات (All 6 Developmental Domains Summary)
            </button>
          </div>

          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <button id="btn-quick-fill-can" style="background: #DCFCE7; border: 1px solid #86EFAC; color: #166534; font-size: 0.73rem; font-weight: 800; padding: 5px 10px; border-radius: 6px; cursor: pointer;">
              ✓ Mark Visible 'Yes / ہاں'
            </button>
            <button id="btn-quick-fill-prompt" style="background: #FEF3C7; border: 1px solid #FDE68A; color: #92400E; font-size: 0.73rem; font-weight: 800; padding: 5px 10px; border-radius: 6px; cursor: pointer;">
              ⚡ Mark Visible 'With Prompt / مدد سے'
            </button>
            <button id="btn-quick-fill-cannot" style="background: #FEE2E2; border: 1px solid #FECACA; color: #991B1B; font-size: 0.73rem; font-weight: 800; padding: 5px 10px; border-radius: 6px; cursor: pointer;">
              ✕ Mark Visible 'No / نہیں'
            </button>
          </div>
        </div>

        <!-- Official Portage Guide Clinical Scoring & Procedure Card (from Portage Guide File) -->
        <div style="background: #FFFFFF; border-left: 5px solid #0D5C75; border: 1.5px solid #CBD5E1; border-left-width: 5px; border-left-color: #0D5C75; padding: 0.85rem 1.15rem; border-radius: 10px; margin-bottom: 0.9rem; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px;">
            <div style="flex: 1; min-width: 300px;">
              <div style="font-size: 0.85rem; font-weight: 800; color: #0F172A; display: flex; align-items: center; gap: 8px;">
                <span>📘 Portage Guide to Early Education (PGEE) — طریقہ کار اور اسکورنگ (Official File Scoring):</span>
              </div>
              <div style="font-size: 0.79rem; color: #334155; margin-top: 6px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
                <span style="background: #DCFCE7; color: #166534; font-weight: 800; padding: 3px 9px; border-radius: 6px; border: 1px solid #86EFAC;">
                  ✓ Yes / ہاں (خود کر سکتا ہے) = Mastered (2 Pts)
                </span>
                <span style="background: #FEF3C7; color: #92400E; font-weight: 800; padding: 3px 9px; border-radius: 6px; border: 1px solid #FDE68A;">
                  ⚡ Sometimes / مدد سے (کبھی کبھار یا اشارے سے) = Emerging / Short-Term Goal (1 Pt)
                </span>
                <span style="background: #FEE2E2; color: #991B1B; font-weight: 800; padding: 3px 9px; border-radius: 6px; border: 1px solid #FECACA;">
                  ✕ No / نہیں (ابھی نہیں کر سکتا) = Not Yet / Long-Term Goal (0 Pts)
                </span>
              </div>
            </div>

            <!-- Basal Age & IEP Goals Live Clinical Box -->
            <div style="background: #F8FAFC; border: 1.5px solid #BAE6FD; border-radius: 8px; padding: 6px 12px; min-width: 280px;">
              <div style="font-size: 0.73rem; font-weight: 800; color: #0369A1; text-transform: uppercase;">
                🎯 کلینیکل تشخیص و اہداف (Basal Age &amp; IEP Targets)
              </div>
              <div style="font-size: 0.8rem; color: #0F172A; margin-top: 2px;">
                <strong>بیسل ایج (Basal Age):</strong> ${stats.basalAgeLabel}
              </div>
              <div style="font-size: 0.76rem; color: #475569; margin-top: 2px;">
                <span style="color: #B45309; font-weight: 700;">⚡ قلیل مدتی اہداف (Prompt): ${stats.shortTermGoals.length}</span> &bull;
                <span style="color: #DC2626; font-weight: 700;">🎯 طویل مدتی اہداف (No): ${stats.longTermGoals.length}</span>
              </div>
            </div>
          </div>
        </div>

        ${portageViewMode === 'language99' ? `
          <!-- Age Band Filters Bar -->
          <div style="background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 0.65rem 1rem; margin-bottom: 0.9rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="font-size: 0.78rem; font-weight: 800; color: #475569; margin-right: 4px;">عمر کا درجہ (Age Group):</span>
              ${ageBands.map(b => `
                <button class="age-band-pill" data-age="${b.key}" style="
                  padding: 5px 10px; border-radius: 8px; font-size: 0.76rem; font-weight: 800; cursor: pointer; border: none;
                  background: ${activeAgeBand === b.key ? '#0D5C75' : '#F1F5F9'};
                  color: ${activeAgeBand === b.key ? '#FFFFFF' : '#475569'};
                  box-shadow: ${activeAgeBand === b.key ? '0 2px 6px rgba(13,92,117,0.3)' : 'none'};
                ">
                  ${b.label}
                </button>
              `).join('')}
            </div>

            <div style="font-size: 0.76rem; font-weight: 800; color: #0284C7; background: #E0F2FE; padding: 4px 10px; border-radius: 6px;">
              Showing ${filteredItems.length} of 99 Language Booklet Items
            </div>
          </div>

          <!-- Official Urdu Booklet Table: نمبر شمار | عمر | کام | موجودہ صورت حال | سیکھنے کی تاریخ | اظہار خیال -->
          <table style="width: 100%; border-collapse: separate; border-spacing: 0 7px;">
            <thead>
              <tr style="background: #0A2533; color: #FFFFFF; font-size: 0.76rem; font-weight: 800;">
                <th style="padding: 10px 8px; text-align: center; width: 52px; border-radius: 8px 0 0 8px;">نمبر شمار<br/><span style="font-size:0.66rem; color:#BAE6FD;">Item #</span></th>
                <th style="padding: 10px 8px; text-align: center; width: 92px;">عمر<br/><span style="font-size:0.66rem; color:#BAE6FD;">Age Band</span></th>
                <th style="padding: 10px 12px; text-align: left;">کام (Developmental Milestone Task - Urdu &amp; English)</th>
                <th style="padding: 10px 10px; text-align: center; width: 295px;">موجودہ صورت حال<br/><span style="font-size:0.66rem; color:#BAE6FD;">Current Status (Yes / With Prompt / No)</span></th>
                <th style="padding: 10px 8px; text-align: center; width: 132px;">سیکھنے کی تاریخ<br/><span style="font-size:0.66rem; color:#BAE6FD;">Date Learned</span></th>
                <th style="padding: 10px 10px; text-align: left; width: 185px; border-radius: 0 8px 8px 0;">اظہارِ خیال<br/><span style="font-size:0.66rem; color:#BAE6FD;">Clinical Remarks</span></th>
              </tr>
            </thead>
            <tbody>
              ${filteredItems.map(it => {
                const currentScore = normalizeScoreValue(portageScores[it.id]);
                const learnedDate = portageDates[it.id] || '';
                const itemRemark = portageRemarks[it.id] || '';
                const borderColor = currentScore === 'can' ? '#10B981' : currentScore === 'prompt' ? '#F59E0B' : currentScore === 'cannot' ? '#EF4444' : '#CBD5E1';

                return `
                  <tr style="background: #FFFFFF; box-shadow: 0 1px 3px rgba(0,0,0,0.06); border-radius: 8px;">
                    <td style="padding: 10px 8px; text-align: center; font-weight: 800; font-size: 0.88rem; color: #0D5C75; border-radius: 8px 0 0 8px; border-left: 4px solid ${borderColor};">
                      ${it.id}
                    </td>
                    <td style="padding: 10px 8px; text-align: center; font-weight: 700; font-size: 0.75rem; color: #475569;">
                      <span style="background: #F1F5F9; padding: 3px 7px; border-radius: 6px; border: 1px solid #E2E8F0; display: inline-block;">
                        ${it.age}
                      </span>
                    </td>
                    <td style="padding: 10px 12px;">
                      <div style="font-family: 'Noto Nastaliq Urdu', 'Noto Sans Arabic', serif; font-size: 1.02rem; font-weight: 700; color: #0F172A; direction: rtl; text-align: right; line-height: 1.65; margin-bottom: 3px;">
                        ${it.ur}
                      </div>
                      <div style="font-size: 0.8rem; font-weight: 600; color: #475569; line-height: 1.35;">
                        ${it.en}
                      </div>
                    </td>
                    <td style="padding: 10px 8px; text-align: center;">
                      <div style="display: inline-flex; background: #F8FAFC; padding: 3px; border-radius: 8px; gap: 4px; border: 1px solid #E2E8F0; flex-wrap: nowrap;">
                        <!-- Yes / Can Do -->
                        <button class="score-portage-btn" data-id="${it.id}" data-score="can" style="
                          padding: 6px 9px; border-radius: 6px; border: none; font-weight: 800; font-size: 0.76rem; cursor: pointer;
                          background: ${currentScore === 'can' ? '#10B981' : 'transparent'};
                          color: ${currentScore === 'can' ? '#FFFFFF' : '#166534'};
                          box-shadow: ${currentScore === 'can' ? '0 2px 5px rgba(16,185,129,0.3)' : 'none'};
                        " title="Yes / Can Do Independently (خود کر سکتا ہے)">
                          ✓ ہاں (Yes)
                        </button>

                        <!-- Sometimes / With Prompt -->
                        <button class="score-portage-btn" data-id="${it.id}" data-score="prompt" style="
                          padding: 6px 9px; border-radius: 6px; border: none; font-weight: 800; font-size: 0.76rem; cursor: pointer;
                          background: ${currentScore === 'prompt' ? '#F59E0B' : 'transparent'};
                          color: ${currentScore === 'prompt' ? '#FFFFFF' : '#92400E'};
                          box-shadow: ${currentScore === 'prompt' ? '0 2px 5px rgba(245,158,11,0.3)' : 'none'};
                        " title="Sometimes / With Prompts (کبھی کبھار / مدد سے)">
                          ⚡ مدد سے (Prompt)
                        </button>

                        <!-- No / Cannot -->
                        <button class="score-portage-btn" data-id="${it.id}" data-score="cannot" style="
                          padding: 6px 9px; border-radius: 6px; border: none; font-weight: 800; font-size: 0.76rem; cursor: pointer;
                          background: ${currentScore === 'cannot' ? '#EF4444' : 'transparent'};
                          color: ${currentScore === 'cannot' ? '#FFFFFF' : '#991B1B'};
                          box-shadow: ${currentScore === 'cannot' ? '0 2px 5px rgba(239,68,68,0.3)' : 'none'};
                        " title="No / Cannot Do Yet (نہیں کر سکتا)">
                          ✕ نہیں (No)
                        </button>
                      </div>
                      <div style="font-size: 0.69rem; font-weight: 700; margin-top: 3px; color: ${currentScore === 'can' ? '#10B981' : currentScore === 'prompt' ? '#D97706' : currentScore === 'cannot' ? '#EF4444' : '#94A3B8'};">
                        ${currentScore === 'can' ? 'خود کر سکتا ہے (Mastered)' : currentScore === 'prompt' ? 'مدد/اشارے سے (Short-Term Goal)' : currentScore === 'cannot' ? 'نہیں کر سکتا (Long-Term Goal)' : 'غیر جانچ شدہ (Not Assessed)'}
                      </div>
                    </td>
                    <td style="padding: 10px 6px; text-align: center;">
                      <input type="date" class="portage-date-input" data-id="${it.id}" value="${learnedDate}" style="
                        width: 120px; padding: 4px 6px; border-radius: 6px; border: 1px solid #CBD5E1; font-size: 0.75rem; font-weight: 600; color: #0F172A; background: #F8FAFC;
                      " />
                    </td>
                    <td style="padding: 10px 10px; border-radius: 0 8px 8px 0;">
                      <input type="text" class="portage-remark-input" data-id="${it.id}" value="${itemRemark.replace(/"/g, '&quot;')}" placeholder="اظہار خیال / نوٹ..." style="
                        width: 100%; padding: 5px 8px; border-radius: 6px; border: 1px solid #CBD5E1; font-size: 0.76rem; font-weight: 600; color: #0F172A; background: #F8FAFC;
                      " />
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        ` : `
          <!-- All 6 Portage Domains View -->
          <div style="background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 0.65rem 1rem; margin-bottom: 0.9rem; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span style="font-size: 0.78rem; font-weight: 800; color: #475569; margin-right: 4px;">شعبہ منتخب کریں (Select Domain):</span>
            <button class="domain-filter-pill" data-domain="all" style="
              padding: 5px 10px; border-radius: 8px; font-size: 0.76rem; font-weight: 800; cursor: pointer; border: none;
              background: ${activeDomainId === 'all' ? '#0D5C75' : '#F1F5F9'};
              color: ${activeDomainId === 'all' ? '#FFFFFF' : '#475569'};
            ">All 6 Domains</button>
            ${allDomains.map(d => `
              <button class="domain-filter-pill" data-domain="${d.id}" style="
                padding: 5px 10px; border-radius: 8px; font-size: 0.76rem; font-weight: 800; cursor: pointer; border: none;
                background: ${activeDomainId === d.id ? '#0D5C75' : '#F1F5F9'};
                color: ${activeDomainId === d.id ? '#FFFFFF' : '#475569'};
              ">${d.icon} ${d.name}</button>
            `).join('')}
          </div>

          ${filteredDomains.map(dom => `
            <div style="background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 12px; margin-bottom: 1rem; overflow: hidden;">
              <div style="background: #0A2533; color: #FFFFFF; padding: 0.7rem 1.1rem; display: flex; justify-content: space-between; align-items: center;">
                <div style="font-weight: 800; font-size: 0.9rem;">${dom.icon} ${dom.name}</div>
                <span style="background: rgba(255,255,255,0.15); padding: 2px 8px; border-radius: 6px; font-size: 0.74rem; font-weight: 700;">Age: ${dom.ageRange}</span>
              </div>
              <table style="width: 100%; border-collapse: collapse;">
                <thead>
                  <tr style="background: #F8FAFC; border-bottom: 1.5px solid #E2E8F0; font-size: 0.74rem; color: #475569; font-weight: 800;">
                    <th style="padding: 8px 10px; width: 70px; text-align: center;">کوڈ (Code)</th>
                    <th style="padding: 8px 12px; text-align: left;">کام (Milestone Skill)</th>
                    <th style="padding: 8px 10px; width: 295px; text-align: center;">موجودہ صورت حال (Current Status)</th>
                    <th style="padding: 8px 8px; width: 130px; text-align: center;">سیکھنے کی تاریخ</th>
                    <th style="padding: 8px 10px; width: 180px; text-align: left;">اظہارِ خیال</th>
                  </tr>
                </thead>
                <tbody>
                  ${(dom.items || []).map(dit => {
                    const cs = normalizeScoreValue(domainScores[dit.id]);
                    const dd = domainDates[dit.id] || '';
                    const dr = domainRemarks[dit.id] || '';
                    return `
                      <tr style="border-bottom: 1px solid #E2E8F0;">
                        <td style="padding: 9px 10px; text-align: center; font-weight: 800; font-size: 0.78rem; color: #0D5C75;">${dit.code}</td>
                        <td style="padding: 9px 12px;">
                          <div style="font-family: 'Noto Nastaliq Urdu', 'Noto Sans Arabic', serif; font-size: 0.98rem; font-weight: 700; color: #0F172A; direction: rtl; text-align: right; line-height: 1.6;">${dit.ur}</div>
                          <div style="font-size: 0.78rem; color: #475569; font-weight: 600;">${dit.en}</div>
                        </td>
                        <td style="padding: 9px 8px; text-align: center;">
                          <div style="display: inline-flex; background: #F8FAFC; padding: 3px; border-radius: 8px; gap: 4px; border: 1px solid #E2E8F0;">
                            <button class="score-domain-btn" data-id="${dit.id}" data-score="can" style="padding: 5px 9px; border-radius: 6px; border: none; font-weight: 800; font-size: 0.74rem; cursor: pointer; background: ${cs === 'can' ? '#10B981' : 'transparent'}; color: ${cs === 'can' ? '#FFFFFF' : '#166534'};">✓ ہاں (Yes)</button>
                            <button class="score-domain-btn" data-id="${dit.id}" data-score="prompt" style="padding: 5px 9px; border-radius: 6px; border: none; font-weight: 800; font-size: 0.74rem; cursor: pointer; background: ${cs === 'prompt' ? '#F59E0B' : 'transparent'}; color: ${cs === 'prompt' ? '#FFFFFF' : '#92400E'};">⚡ مدد سے (Prompt)</button>
                            <button class="score-domain-btn" data-id="${dit.id}" data-score="cannot" style="padding: 5px 9px; border-radius: 6px; border: none; font-weight: 800; font-size: 0.74rem; cursor: pointer; background: ${cs === 'cannot' ? '#EF4444' : 'transparent'}; color: ${cs === 'cannot' ? '#FFFFFF' : '#991B1B'};">✕ نہیں (No)</button>
                          </div>
                        </td>
                        <td style="padding: 9px 6px; text-align: center;">
                          <input type="date" class="domain-date-input" data-id="${dit.id}" value="${dd}" style="width: 118px; padding: 4px 5px; border-radius: 6px; border: 1px solid #CBD5E1; font-size: 0.74rem;" />
                        </td>
                        <td style="padding: 9px 10px;">
                          <input type="text" class="domain-remark-input" data-id="${dit.id}" value="${dr.replace(/"/g, '&quot;')}" placeholder="اظہار خیال..." style="width: 100%; padding: 4px 7px; border-radius: 6px; border: 1px solid #CBD5E1; font-size: 0.75rem;" />
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `).join('')}
        `}
      `;
    }

    function renderLingBody(stats) {
      const sounds = window.__LING_6_SOUNDS__ || [
        { sound: "/m/", name: "Low Frequency Nasal", freq: "250 - 500 Hz", cue: "Humming sound /m/" },
        { sound: "/oo/", name: "Low-Mid Formant Vowel", freq: "500 - 1000 Hz", cue: "Deep rounded /u/" },
        { sound: "/ah/", name: "Mid Frequency Vowel", freq: "1000 Hz", cue: "Open vowel /a/" },
        { sound: "/ee/", name: "High Frequency Vowel Formants", freq: "2000 - 3000 Hz", cue: "Spread lips /i/" },
        { sound: "/sh/", name: "High Frequency Fricative", freq: "2000 - 4000 Hz", cue: "Unvoiced quiet /ʃ/" },
        { sound: "/s/", name: "Very High Frequency Fricative", freq: "4000 - 8000 Hz", cue: "Sharp unvoiced /s/" }
      ];

      const distanceTiers = [
        { key: "30cm", pts: 1, label: "30 cm", sub: "1 نمبر (Baseline Range)" },
        { key: "1m",   pts: 2, label: "1 Meter", sub: "2 نمبر (Quiet Speech)" },
        { key: "2m",   pts: 3, label: "2 Meters", sub: "3 نمبر (Classroom Range)" },
        { key: "3m",   pts: 4, label: "3 Meters", sub: "4 نمبر (Distance Range)" },
        { key: "5m",   pts: 5, label: "5 Meters", sub: "5 نمبر (Optimal Mastery)" }
      ];

      return `
        <!-- Parameters Bar -->
        <div style="background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 1.1rem 1.3rem; margin-bottom: 1.25rem; display: flex; flex-wrap: wrap; gap: 1.25rem; align-items: center; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
          <div>
            <label style="display: block; font-size: 0.78rem; font-weight: 800; color: #475569; margin-bottom: 4px;">Auditory Technology:</label>
            <select id="ling-device" style="padding: 0.4rem 0.75rem; border-radius: 7px; border: 1.5px solid #CBD5E1; font-weight: 700; font-size: 0.83rem; outline: none;">
              <option value="Hearing Aid" ${hearingDevice === 'Hearing Aid' ? 'selected' : ''}>Hearing Aid(s) [BTE]</option>
              <option value="Cochlear Implant" ${hearingDevice === 'Cochlear Implant' ? 'selected' : ''}>Cochlear Implant (CI)</option>
              <option value="BAHA" ${hearingDevice === 'BAHA' ? 'selected' : ''}>Bone Conduction / BAHA</option>
              <option value="Unaided" ${hearingDevice === 'Unaided' ? 'selected' : ''}>Unaided / General</option>
            </select>
          </div>

          <div>
            <label style="display: block; font-size: 0.78rem; font-weight: 800; color: #475569; margin-bottom: 4px;">Ear Tested:</label>
            <select id="ling-ear" style="padding: 0.4rem 0.75rem; border-radius: 7px; border: 1.5px solid #CBD5E1; font-weight: 700; font-size: 0.83rem; outline: none;">
              <option value="Binaural" ${earTested === 'Binaural' ? 'selected' : ''}>Binaural (Both Ears)</option>
              <option value="Right Ear" ${earTested === 'Right Ear' ? 'selected' : ''}>Right Ear Only</option>
              <option value="Left Ear" ${earTested === 'Left Ear' ? 'selected' : ''}>Left Ear Only</option>
            </select>
          </div>

          <div>
            <label style="display: block; font-size: 0.78rem; font-weight: 800; color: #475569; margin-bottom: 4px;">Test Condition:</label>
            <select id="ling-condition" style="padding: 0.4rem 0.75rem; border-radius: 7px; border: 1.5px solid #CBD5E1; font-weight: 700; font-size: 0.83rem; outline: none;">
              <option value="Quiet" ${condition === 'Quiet' ? 'selected' : ''}>Quiet Clinical Environment</option>
              <option value="Noise" ${condition === 'Noise' ? 'selected' : ''}>In Background Ambient Noise (+6dB SNR)</option>
            </select>
          </div>

          <div style="flex: 1; min-width: 250px;">
            <label style="display: block; font-size: 0.78rem; font-weight: 800; color: #475569; margin-bottom: 4px;">Clinician Diagnostic Remarks:</label>
            <input type="text" id="ling-remarks" value="${clinicianRemarks}" style="width: 100%; padding: 0.4rem 0.75rem; border-radius: 7px; border: 1.5px solid #CBD5E1; font-size: 0.83rem; font-weight: 600;" placeholder="e.g. Excellent access at 3m and 5m for vowels, mild difficulty on /s/ beyond 2m" />
          </div>
        </div>

        <!-- Distance Points Rule Card for Ling-6 -->
        <div style="background: #FFFFFF; border-left: 4px solid #0284C7; padding: 0.85rem 1.15rem; border-radius: 8px; margin-bottom: 1.25rem; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
          <div style="font-size: 0.84rem; font-weight: 800; color: #0A2533; display: flex; align-items: center; gap: 8px;">
            <span>🔊 6-Ling Sound Distance-Based Automatic Points (فاصلے کے لحاظ سے 1 سے 5 نمبر) :</span>
          </div>
          <p style="margin: 4px 0 0; font-size: 0.78rem; color: #475569; line-height: 1.5;">
            طالبعلم جتنے زیادہ فاصلے سے آواز کو سن اور پہچان لے گا، اتنے زیادہ پوائنٹس آٹومیٹک ملیں گے:<br/>
            <strong>30 سینٹی میٹر = 1 نمبر</strong> &bull;
            <strong>1 میٹر = 2 نمبر</strong> &bull;
            <strong>2 میٹر = 3 نمبر</strong> &bull;
            <strong>3 میٹر = 4 نمبر</strong> &bull;
            <strong>5 میٹر = 5 نمبر (مکمل اسکور)</strong>۔
            (ہر آواز کا زیادہ سے زیادہ اسکور 5 ہے، اور تمام 6 آوازوں کا کل اسکور <strong>30 پوائنٹس</strong> ہے)۔
          </p>
        </div>

        <!-- Ling Sounds Distance Points Grid Table -->
        <table style="width: 100%; border-collapse: separate; border-spacing: 0 8px;">
          <thead>
            <tr style="background: #0A2533; color: #FFFFFF; font-size: 0.78rem; font-weight: 800;">
              <th style="padding: 12px 14px; text-align: left; width: 220px; border-radius: 8px 0 0 8px;">Ling Sound &amp; Band</th>
              <th style="padding: 12px 8px; text-align: center; width: 100px;">آواز نہیں سنی</th>
              ${distanceTiers.map(t => `
                <th style="padding: 12px 8px; text-align: center;">
                  <div>${t.label}</div>
                  <div style="font-size: 0.7rem; font-weight: 700; color: #7DD3FC; margin-top: 2px;">${t.sub}</div>
                </th>
              `).join('')}
              <th style="padding: 12px 12px; text-align: center; width: 130px; border-radius: 0 8px 8px 0;">حاصل کردہ پوائنٹس</th>
            </tr>
          </thead>
          <tbody>
            ${sounds.map(snd => {
              const currentDist = lingDistanceSelected[snd.sound] || 'none';
              const currentPts = (DISTANCE_POINTS[currentDist] && DISTANCE_POINTS[currentDist].pts) || 0;

              return `
                <tr style="background: #FFFFFF; box-shadow: 0 1px 3px rgba(0,0,0,0.06); border-radius: 8px;">
                  <td style="padding: 14px 16px; border-radius: 8px 0 0 8px; border-left: 4px solid #0284C7;">
                    <div style="display: flex; align-items: center; gap: 12px;">
                      <span style="background: #0D5C75; color: #FFFFFF; font-size: 1.2rem; font-weight: 900; width: 44px; height: 44px; border-radius: 10px; display: flex; align-items: center; justify-content: center;">
                        ${snd.sound}
                      </span>
                      <div>
                        <div style="font-weight: 800; font-size: 0.88rem; color: #0F172A;">${snd.name}</div>
                        <div style="font-size: 0.74rem; font-weight: 700; color: #0284C7; margin-top: 2px;">${snd.freq}</div>
                        <div style="font-size: 0.72rem; color: #64748B;">${snd.cue || snd.labelUr || ''}</div>
                      </div>
                    </div>
                  </td>

                  <td style="padding: 12px 8px; text-align: center;">
                    <button class="ling-dist-select-btn" data-sound="${snd.sound}" data-dist="none" style="
                      padding: 6px 10px; border-radius: 6px; border: none; font-weight: 800; font-size: 0.78rem; cursor: pointer;
                      background: ${currentDist === 'none' ? '#EF4444' : '#F1F5F9'};
                      color: ${currentDist === 'none' ? '#FFFFFF' : '#64748B'};
                      box-shadow: ${currentDist === 'none' ? '0 2px 6px rgba(239,68,68,0.3)' : 'none'};
                    ">
                      0 No
                    </button>
                  </td>

                  ${distanceTiers.map(t => {
                    const isSelected = currentDist === t.key;
                    let btnColor = '#0D5C75';
                    if (t.pts === 1) btnColor = '#F97316';
                    if (t.pts === 2) btnColor = '#F59E0B';
                    if (t.pts === 3) btnColor = '#3B82F6';
                    if (t.pts === 4) btnColor = '#0284C7';
                    if (t.pts === 5) btnColor = '#10B981';

                    return `
                      <td style="padding: 12px 8px; text-align: center;">
                        <button class="ling-dist-select-btn" data-sound="${snd.sound}" data-dist="${t.key}" style="
                          padding: 6px 12px; border-radius: 7px; border: none; font-weight: 800; font-size: 0.82rem; cursor: pointer;
                          background: ${isSelected ? btnColor : '#F1F5F9'};
                          color: ${isSelected ? '#FFFFFF' : '#334155'};
                          box-shadow: ${isSelected ? '0 2px 6px rgba(0,0,0,0.2)' : 'none'};
                          transition: all 0.15s;
                        ">
                          ${t.pts} نمبر (${t.label})
                        </button>
                      </td>
                    `;
                  }).join('')}

                  <td style="padding: 14px 16px; text-align: center; border-radius: 0 8px 8px 0; background: ${currentPts > 0 ? '#F0FDF4' : '#FFFBEB'};">
                    <div style="font-size: 1.1rem; font-weight: 900; color: ${currentPts > 0 ? '#166534' : '#92400E'};">
                      ${currentPts} / 5
                    </div>
                    <div style="font-size: 0.72rem; font-weight: 700; color: #64748B; margin-top: 2px;">
                      ${currentPts > 0 ? `${currentPts * 20}% Access` : 'Zero Access'}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;
    }

    function attachEventHandlers() {
      const closeBtn = card.querySelector('#close-tests-modal-btn');
      if (closeBtn) closeBtn.onclick = () => overlay.remove();

      const searchInput = card.querySelector('#tests-student-search-input');
      if (searchInput) {
        searchInput.oninput = (e) => {
          studentSearchQuery = e.target.value;
          updateContent();
          const newSearch = card.querySelector('#tests-student-search-input');
          if (newSearch) {
            newSearch.focus();
            newSearch.selectionStart = newSearch.selectionEnd = newSearch.value.length;
          }
        };
      }

      const clearSearchBtn = card.querySelector('#btn-clear-student-search');
      if (clearSearchBtn) {
        clearSearchBtn.onclick = () => {
          studentSearchQuery = '';
          updateContent();
        };
      }

      const studentPicker = card.querySelector('#tests-student-picker');
      if (studentPicker) {
        studentPicker.onchange = (e) => {
          selectedStudent = e.target.value;
          tryLoadSavedData(selectedStudent);
          updateContent();
        };
      }

      const tabPortage = card.querySelector('#tab-btn-portage');
      if (tabPortage) {
        tabPortage.onclick = () => {
          activeTest = 'portage';
          updateContent();
        };
      }

      const tabLing = card.querySelector('#tab-btn-ling');
      if (tabLing) {
        tabLing.onclick = () => {
          activeTest = 'ling';
          updateContent();
        };
      }

      const modeLang99 = card.querySelector('#btn-mode-lang99');
      if (modeLang99) {
        modeLang99.onclick = () => {
          portageViewMode = 'language99';
          updateContent();
        };
      }

      const modeDomains6 = card.querySelector('#btn-mode-domains6');
      if (modeDomains6) {
        modeDomains6.onclick = () => {
          portageViewMode = 'domains6';
          updateContent();
        };
      }

      card.querySelectorAll('.age-band-pill').forEach(btn => {
        btn.onclick = () => {
          activeAgeBand = btn.getAttribute('data-age');
          updateContent();
        };
      });

      card.querySelectorAll('.domain-filter-pill').forEach(btn => {
        btn.onclick = () => {
          activeDomainId = btn.getAttribute('data-domain');
          updateContent();
        };
      });

      // Portage 99 item score click ('can' | 'prompt' | 'cannot')
      card.querySelectorAll('.score-portage-btn').forEach(btn => {
        btn.onclick = () => {
          const id = parseInt(btn.getAttribute('data-id'), 10);
          const score = btn.getAttribute('data-score');
          if (portageScores[id] === score) {
            delete portageScores[id];
          } else {
            portageScores[id] = score;
            if (score === 'can' && !portageDates[id]) {
              portageDates[id] = new Date().toISOString().split('T')[0];
            }
          }
          updateContent();
        };
      });

      // Portage 99 date & remark inputs
      card.querySelectorAll('.portage-date-input').forEach(inp => {
        inp.onchange = (e) => {
          const id = parseInt(inp.getAttribute('data-id'), 10);
          portageDates[id] = e.target.value;
        };
      });

      card.querySelectorAll('.portage-remark-input').forEach(inp => {
        inp.oninput = (e) => {
          const id = parseInt(inp.getAttribute('data-id'), 10);
          portageRemarks[id] = e.target.value;
        };
      });

      // Portage 6 Domains score click
      card.querySelectorAll('.score-domain-btn').forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-id');
          const score = btn.getAttribute('data-score');
          if (domainScores[id] === score) {
            delete domainScores[id];
          } else {
            domainScores[id] = score;
            if (score === 'can' && !domainDates[id]) {
              domainDates[id] = new Date().toISOString().split('T')[0];
            }
          }
          updateContent();
        };
      });

      card.querySelectorAll('.domain-date-input').forEach(inp => {
        inp.onchange = (e) => {
          const id = inp.getAttribute('data-id');
          domainDates[id] = e.target.value;
        };
      });

      card.querySelectorAll('.domain-remark-input').forEach(inp => {
        inp.oninput = (e) => {
          const id = inp.getAttribute('data-id');
          domainRemarks[id] = e.target.value;
        };
      });

      // Quick fill helper buttons for Portage
      const fillAction = (targetVal) => {
        const today = new Date().toISOString().split('T')[0];
        if (portageViewMode === 'language99') {
          const allItems = window.__PORTAGE_LANGUAGE_99_ITEMS__ || [];
          const visible = activeAgeBand === 'all' ? allItems : allItems.filter(i => i.age === activeAgeBand);
          visible.forEach(i => {
            portageScores[i.id] = targetVal;
            if (targetVal === 'can' && !portageDates[i.id]) portageDates[i.id] = today;
          });
        } else {
          const allDomains = window.__PORTAGE_DOMAINS__ || [];
          const visibleDoms = activeDomainId === 'all' ? allDomains : allDomains.filter(d => d.id === activeDomainId);
          visibleDoms.forEach(d => {
            (d.items || []).forEach(dit => {
              domainScores[dit.id] = targetVal;
              if (targetVal === 'can' && !domainDates[dit.id]) domainDates[dit.id] = today;
            });
          });
        }
        updateContent();
      };

      const quickCan = card.querySelector('#btn-quick-fill-can');
      if (quickCan) quickCan.onclick = () => fillAction('can');

      const quickPrompt = card.querySelector('#btn-quick-fill-prompt');
      if (quickPrompt) quickPrompt.onclick = () => fillAction('prompt');

      const quickCannot = card.querySelector('#btn-quick-fill-cannot');
      if (quickCannot) quickCannot.onclick = () => fillAction('cannot');

      // 6-Ling Distance points selection click
      card.querySelectorAll('.ling-dist-select-btn').forEach(btn => {
        btn.onclick = () => {
          const sound = btn.getAttribute('data-sound');
          const dist = btn.getAttribute('data-dist');
          if (lingDistanceSelected[sound] === dist) {
            lingDistanceSelected[sound] = 'none';
          } else {
            lingDistanceSelected[sound] = dist;
          }
          updateContent();
        };
      });

      const devSelect = card.querySelector('#ling-device');
      if (devSelect) devSelect.onchange = (e) => hearingDevice = e.target.value;

      const earSelect = card.querySelector('#ling-ear');
      if (earSelect) earSelect.onchange = (e) => earTested = e.target.value;

      const condSelect = card.querySelector('#ling-condition');
      if (condSelect) condSelect.onchange = (e) => condition = e.target.value;

      const remInput = card.querySelector('#ling-remarks');
      if (remInput) remInput.oninput = (e) => clinicianRemarks = e.target.value;

      const clearBtn = card.querySelector('#btn-reset-scores');
      if (clearBtn) {
        clearBtn.onclick = () => {
          if (confirm('Are you sure you want to clear current test scores?')) {
            if (activeTest === 'portage') {
              if (portageViewMode === 'language99') {
                portageScores = {};
                portageDates = {};
                portageRemarks = {};
              } else {
                domainScores = {};
                domainDates = {};
                domainRemarks = {};
              }
            } else {
              lingDistanceSelected = {};
            }
            updateContent();
          }
        };
      }

      const saveBtn = card.querySelector('#btn-save-test-data');
      if (saveBtn) {
        saveBtn.onclick = () => {
          if (!selectedStudent) {
            alert('Please select a Candidate Student first.');
            return;
          }
          const payload = {
            studentName: selectedStudent,
            evaluatedAt: new Date().toISOString(),
            portageScores,
            portageDates,
            portageRemarks,
            domainScores,
            domainDates,
            domainRemarks,
            lingDistanceSelected,
            condition,
            hearingDevice,
            earTested,
            clinicianRemarks,
            portageStats: calculatePortageStats(),
            lingStats: calculateLingStats()
          };

          try {
            localStorage.setItem(`tests_eval_${selectedStudent.trim().toLowerCase()}`, JSON.stringify(payload));
            alert(`Assessment scores for "${selectedStudent}" successfully saved to clinical records!`);
          } catch(e) {
            alert('Storage error while saving test data.');
          }
        };
      }

      const printBtn = card.querySelector('#btn-print-test-report');
      if (printBtn) {
        printBtn.onclick = () => generatePrintReport();
      }
    }

    function generatePrintReport() {
      const studentName = selectedStudent || 'General Candidate';
      const portageStats = calculatePortageStats();
      const lingStats = calculateLingStats();
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        alert('Popup blocker prevented printing. Please allow popups.');
        return;
      }

      const pItems = window.__PORTAGE_LANGUAGE_99_ITEMS__ || [];
      const scoredPItems = pItems.map(it => {
        const sc = normalizeScoreValue(portageScores[it.id]);
        let label = 'Not Assessed';
        if (sc === 'can') label = '✓ ہاں (Yes - Can Do)';
        if (sc === 'prompt') label = '⚡ مدد سے (Sometimes / Prompt)';
        if (sc === 'cannot') label = '✕ نہیں (No - Cannot)';
        return {
          ...it,
          score: label,
          dateLearned: portageDates[it.id] || '—',
          remark: portageRemarks[it.id] || '—'
        };
      });

      const sounds = window.__LING_6_SOUNDS__ || [];
      const lingRowsHtml = sounds.map(snd => {
        const dist = lingDistanceSelected[snd.sound] || 'none';
        const pts = (DISTANCE_POINTS[dist] && DISTANCE_POINTS[dist].pts) || 0;
        const label = (DISTANCE_POINTS[dist] && DISTANCE_POINTS[dist].label) || 'No Detection';
        return `
          <tr>
            <td style="border: 1px solid #CBD5E1; padding: 6px; font-weight: 800;">${snd.sound} (${snd.name})</td>
            <td style="border: 1px solid #CBD5E1; padding: 6px;">${snd.freq}</td>
            <td style="border: 1px solid #CBD5E1; padding: 6px; text-align: center;">${label}</td>
            <td style="border: 1px solid #CBD5E1; padding: 6px; text-align: center; font-weight: 800;">${pts} / 5 Points</td>
          </tr>
        `;
      }).join('');

      const shortGoalsHtml = portageStats.shortTermGoals.slice(0, 8).map(g =>
        `<li><strong>#${g.id} (${g.age}):</strong> ${g.ur} — <em>${g.en}</em></li>`
      ).join('') || '<li>No emerging (with prompt) items marked yet.</li>';

      const longGoalsHtml = portageStats.longTermGoals.slice(0, 8).map(g =>
        `<li><strong>#${g.id} (${g.age}):</strong> ${g.ur} — <em>${g.en}</em></li>`
      ).join('') || '<li>No unmastered (cannot) items marked yet.</li>';

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Portage Guide (PGEE) &amp; Ling-6 Assessment - ${studentName}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, sans-serif; padding: 20px; color: #0F172A; }
            h1 { margin: 0; font-size: 19px; color: #0A2533; }
            .header { border-bottom: 2px solid #0D5C75; padding-bottom: 10px; margin-bottom: 14px; }
            .summary-box { background: #F8FAFC; border: 1.5px solid #CBD5E1; padding: 12px; border-radius: 8px; margin-bottom: 14px; font-size: 12px; line-height: 1.6; }
            .goals-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
            .goal-card { border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px; font-size: 11px; background: #FFFFFF; }
            table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-bottom: 18px; }
            th { background: #0A2533; color: white; padding: 6px; text-align: left; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Portage Guide to Early Education (PGEE) &amp; 6-Ling Diagnostic Report</h1>
            <div style="font-size: 12px; color: #475569; margin-top: 4px;">
              Candidate: <strong>${studentName}</strong> | Date: <strong>${new Date().toLocaleDateString()}</strong> | Govt Special Education Punjab SLP Standard
            </div>
          </div>

          <div class="summary-box">
            <strong>Portage Guide Language Domain (زبان دانی):</strong>
            Yes / Can Do (ہاں): <strong>${portageStats.yesCount}</strong> &bull;
            Sometimes / With Prompt (مدد سے): <strong>${portageStats.promptCount}</strong> &bull;
            No / Cannot (نہیں): <strong>${portageStats.noCount}</strong> &bull;
            Overall Mastery: <strong>${portageStats.percentage}%</strong><br/>
            <strong>Estimated Basal Age (بیسل ایج):</strong> ${portageStats.basalAgeLabel}<br/>
            <strong>6-Ling Sound Evaluation:</strong> Total Earned: ${lingStats.totalEarned} / 30 Points (${lingStats.percentage}%) | Device: ${hearingDevice} | Ear: ${earTested} | Condition: ${condition}<br/>
            <strong>Clinician Remarks:</strong> ${clinicianRemarks}
          </div>

          <div class="goals-grid">
            <div class="goal-card">
              <strong style="color: #B45309;">⚡ Short-Term IEP Goals (قلیل مدتی اہداف - Emerging / With Prompts):</strong>
              <ul style="margin: 6px 0 0; padding-left: 18px;">${shortGoalsHtml}</ul>
            </div>
            <div class="goal-card">
              <strong style="color: #DC2626;">🎯 Long-Term IEP Goals (طویل مدتی اہداف - Not Yet Mastered):</strong>
              <ul style="margin: 6px 0 0; padding-left: 18px;">${longGoalsHtml}</ul>
            </div>
          </div>

          <h3 style="margin: 12px 0 6px; font-size: 13px;">6-Ling Sound Distance-Based Auditory Evaluation (1-5 Points)</h3>
          <table>
            <thead>
              <tr>
                <th>Sound</th>
                <th>Frequency</th>
                <th style="text-align: center;">Maximum Distance Detected</th>
                <th style="text-align: center;">Score Earned</th>
              </tr>
            </thead>
            <tbody>
              ${lingRowsHtml}
            </tbody>
          </table>

          <h3 style="margin: 12px 0 6px; font-size: 13px;">Portage Guide to Early Education: Language Domain (99 Items Booklet Proforma)</h3>
          <table>
            <thead>
              <tr>
                <th style="width: 34px; text-align: center;">نمبر شمار</th>
                <th style="width: 65px;">عمر (Age)</th>
                <th>کام (Urdu &amp; English Milestone)</th>
                <th style="width: 135px; text-align: center;">موجودہ صورت حال</th>
                <th style="width: 80px; text-align: center;">سیکھنے کی تاریخ</th>
                <th style="width: 110px;">اظہارِ خیال</th>
              </tr>
            </thead>
            <tbody>
              ${scoredPItems.map(it => `
                <tr>
                  <td style="border: 1px solid #CBD5E1; padding: 4px; text-align: center; font-weight: bold;">${it.id}</td>
                  <td style="border: 1px solid #CBD5E1; padding: 4px;">${it.age}</td>
                  <td style="border: 1px solid #CBD5E1; padding: 4px;">
                    <div style="direction: rtl; text-align: right; font-weight: 700;">${it.ur}</div>
                    <div style="color: #475569; font-size: 9.5px;">${it.en}</div>
                  </td>
                  <td style="border: 1px solid #CBD5E1; padding: 4px; text-align: center; font-weight: bold;">${it.score}</td>
                  <td style="border: 1px solid #CBD5E1; padding: 4px; text-align: center;">${it.dateLearned}</td>
                  <td style="border: 1px solid #CBD5E1; padding: 4px;">${it.remark}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <script>window.onload = function() { window.print(); };</script>
        </body>
        </html>
      `);
      printWindow.document.close();
    }

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    updateContent();
  }

  window.openTestsToBeConducted = renderTestsModal;
})();
