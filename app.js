/* ============================================================
   WORTH IT? — app controller (v2)
   ------------------------------------------------------------
   Active question list is computed per-test from the live price
   baseline, since the OIS question only shows up below £250.
   ============================================================ */

(function () {
  const state = {
    price: null,
    baseline: null,
    activeQuestions: [],
    qIndex: 0,
    answers: {}
  };

  const screens = {
    intro: document.getElementById('screen-intro'),
    question: document.getElementById('screen-question'),
    result: document.getElementById('screen-result')
  };

  const priceInput = document.getElementById('price');
  const tierReadout = document.getElementById('tierReadout');
  const startBtn = document.getElementById('startBtn');
  const chargeFill = document.getElementById('chargeFill');
  const chargeLabel = document.getElementById('chargeLabel');
  const qScreenInner = document.getElementById('qScreenInner');
  const resultInner = document.getElementById('resultInner');

  function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
  }

  function setCharge(pct) {
    chargeFill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    chargeLabel.textContent = Math.round(pct) + '%';
  }

  // ---------- INTRO ----------
  priceInput.addEventListener('input', () => {
    const val = parseFloat(priceInput.value);
    if (!val || val <= 0) {
      tierReadout.innerHTML = '&nbsp;';
      startBtn.disabled = true;
      return;
    }
    const displayName = getDisplayTierName(val);
    tierReadout.innerHTML = `That puts it in <span class="tier-name">${displayName}</span> territory — questions will be calibrated to that.`;
    startBtn.disabled = false;
  });

  priceInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !startBtn.disabled) startTest();
  });

  startBtn.addEventListener('click', startTest);

  function startTest() {
    const val = parseFloat(priceInput.value);
    if (!val || val <= 0) return;
    state.price = val;
    state.baseline = getInterpolatedBaseline(val);
    state.activeQuestions = QUESTIONS.filter(q => !q.showIf || q.showIf(state.baseline));
    state.qIndex = 0;
    state.answers = {};
    showScreen('question');
    renderQuestion();
  }

  // ---------- QUESTIONS ----------
  function renderQuestion() {
    const q = state.activeQuestions[state.qIndex];
    const b = state.baseline;
    const progressPct = ((state.qIndex) / state.activeQuestions.length) * 90 + 5;
    setCharge(progressPct);

    let bodyHtml = '';

    if (q.type === 'choice') {
      bodyHtml = `
        <div class="options" id="optionsWrap">
          ${q.options.map((opt, i) => `
            <button class="opt" data-value="${opt.value}" data-index="${i}">
              <span>${opt.label}</span>
            </button>
          `).join('')}
        </div>
        <div class="nav-row">
          <button class="btn btn-ghost" id="backBtn" ${state.qIndex === 0 ? 'style="display:none"' : ''}>Back</button>
        </div>
      `;
    } else if (q.type === 'number') {
      const existing = state.answers[q.id];
      bodyHtml = `
        <div class="number-input-wrap">
          <input type="number" id="numberAnswer" placeholder="${q.placeholder || ''}" value="${existing !== undefined ? existing : ''}" inputmode="numeric">
          ${q.unit ? `<span class="number-unit">${q.unit}</span>` : ''}
        </div>
        <div class="nav-row">
          <button class="btn btn-ghost" id="backBtn" ${state.qIndex === 0 ? 'style="display:none"' : ''}>Back</button>
          <button class="btn" id="numberNextBtn" disabled>Continue</button>
        </div>
      `;
    } else if (q.type === 'select' || q.type === 'select-with-none') {
      const existing = state.answers[q.id];
      const noneSelected = existing === null;
      bodyHtml = `
        <div class="options long-list" id="optionsWrap">
          ${q.type === 'select-with-none' ? `
            <button class="opt ${noneSelected ? 'selected' : ''}" data-none="true">
              <span>${q.noneLabel}</span>
            </button>
          ` : ''}
          ${SENSOR_SIZES.map((s) => `
            <button class="opt ${existing === s.decimal ? 'selected' : ''}" data-value="${s.decimal}">
              <span>${s.label}</span>
            </button>
          `).join('')}
        </div>
        <div class="nav-row">
          <button class="btn btn-ghost" id="backBtn" ${state.qIndex === 0 ? 'style="display:none"' : ''}>Back</button>
        </div>
      `;
    }

    qScreenInner.innerHTML = `
      <div class="q-meta"><span class="cat">${q.category}</span> &middot; Question ${state.qIndex + 1} of ${state.activeQuestions.length}</div>
      <div class="q-text">${q.text(b)}</div>
      <div class="q-help">${q.help(b)}</div>
      ${bodyHtml}
    `;

    qScreenInner.classList.remove('fade-in');
    requestAnimationFrame(() => qScreenInner.classList.add('fade-in'));

    if (q.type === 'choice') {
      document.querySelectorAll('#optionsWrap .opt').forEach(btn => {
        btn.addEventListener('click', () => {
          const value = parseFloat(btn.dataset.value);
          state.answers[q.id] = value;
          advance();
        });
      });
    } else if (q.type === 'number') {
      const input = document.getElementById('numberAnswer');
      const nextBtn = document.getElementById('numberNextBtn');
      const updateBtn = () => {
        const v = parseFloat(input.value);
        nextBtn.disabled = !(v >= 0);
      };
      input.addEventListener('input', updateBtn);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !nextBtn.disabled) {
          state.answers[q.id] = parseFloat(input.value);
          advance();
        }
      });
      updateBtn();
      nextBtn.addEventListener('click', () => {
        state.answers[q.id] = parseFloat(input.value);
        advance();
      });
      input.focus();
    } else if (q.type === 'select' || q.type === 'select-with-none') {
      document.querySelectorAll('#optionsWrap .opt').forEach(btn => {
        btn.addEventListener('click', () => {
          if (btn.dataset.none === 'true') {
            state.answers[q.id] = null;
          } else {
            state.answers[q.id] = parseFloat(btn.dataset.value);
          }
          advance();
        });
      });
    }

    const backBtn = document.getElementById('backBtn');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        if (state.qIndex > 0) {
          state.qIndex--;
          renderQuestion();
        }
      });
    }
  }

  function advance() {
    if (state.qIndex < state.activeQuestions.length - 1) {
      state.qIndex++;
      renderQuestion();
    } else {
      finishTest();
    }
  }

  // ---------- RESULT ----------
  function finishTest() {
    setCharge(100);
    const result = scoreTest(state.price, state.answers);
    renderResult(result);
    showScreen('result');
  }

  function toneColor(tone) {
    if (tone === 'good') return 'var(--green-deep)';
    if (tone === 'bad') return 'var(--coral-deep)';
    return 'var(--amber)';
  }

  function renderResult(result) {
    const { score10, verdict, categoryResults, notes, baseline, price } = result;
    const toneVar = toneColor(verdict.tone);

    const orbHtml = buildScoreOrb(score10, verdict.tone);

    const breakdownRows = categoryResults.map(r => {
      const pct = Math.round(r.value * 100);
      const color = r.value >= 0.7 ? 'var(--green)' : r.value >= 0.4 ? 'var(--amber)' : 'var(--coral)';
      return `
        <div class="b-row">
          <div class="b-label">${r.category}</div>
          <div class="b-track">
            <div class="b-mark" style="left:50%"></div>
            <div class="b-fill" style="width:${pct}%; background:${color};"></div>
          </div>
          <div class="b-pct">${pct}%</div>
        </div>
      `;
    }).join('');

    const notesHtml = notes.map(n => `<div class="note flag-${n.tone}">${n.text}</div>`).join('');

    resultInner.innerHTML = `
      <div class="verdict-eyebrow" style="color:${toneVar}">£${price} &middot; ${getDisplayTierName(price)}</div>
      <div class="verdict-title">${verdict.label}</div>
      <div class="gauge-wrap">${orbHtml}</div>
      <p class="verdict-sub">${verdict.summary}</p>

      <div class="breakdown">
        <div class="breakdown-title">Where the score came from</div>
        ${breakdownRows}
      </div>

      <div class="notes-list">${notesHtml}</div>

      <div class="result-actions">
        <button class="btn" id="retryBtn">Check another phone</button>
        <button class="btn btn-ghost" id="recheckBtn">Re-check this one at a different price</button>
      </div>
    `;

    document.getElementById('retryBtn').addEventListener('click', () => {
      priceInput.value = '';
      tierReadout.innerHTML = '&nbsp;';
      startBtn.disabled = true;
      setCharge(0);
      showScreen('intro');
    });
    document.getElementById('recheckBtn').addEventListener('click', () => {
      showScreen('intro');
      priceInput.focus();
    });
  }

  // Glass bubble orb: the result screen's signature element, echoing
  // the droplet progress bead from the header. A radial gradient gives
  // it glassy depth, with a soft highlight near the top-left like
  // light catching a water droplet, and the tone color washing through
  // the glass rather than painting it flat.
  function buildScoreOrb(score10, tone) {
    const palette = {
      good: { core: '#3FCB8C', deep: '#1FA873', glow: 'rgba(63,203,140,0.35)' },
      mixed: { core: '#FFC274', deep: '#E89A3C', glow: 'rgba(255,180,84,0.35)' },
      bad: { core: '#FF9B7E', deep: '#F2603A', glow: 'rgba(255,137,102,0.35)' }
    };
    const c = palette[tone] || palette.mixed;
    return `
      <div class="score-orb" style="
        background: radial-gradient(circle at 32% 26%, #ffffff 0%, ${c.core} 32%, ${c.deep} 100%);
        box-shadow: 0 1px 0 rgba(255,255,255,0.9) inset, 0 -10px 18px -8px rgba(255,255,255,0.5) inset, 0 16px 34px -14px ${c.glow};
      ">
        <div class="score-big" style="color:#fff;">${score10.toFixed(1)}<span>/10</span></div>
      </div>
    `;
  }
})();
