/* FitTrack — Fitness tracking app
 * Runs entirely in the browser. All data is stored in localStorage.
 * Weights are stored in kilograms internally.
 */

(function () {
  'use strict';

  // ------------------------------------------------------------
  // Default programs (3 available fitness programs)
  // ------------------------------------------------------------
  const DEFAULT_PROGRAMS = [
    {
      id: 'push',
      name: 'Push',
      description: 'Big tits.',
      exercises: [
        { name: 'Bench Press' },
        { name: 'Military Press' },
        { name: 'Tricep Extention' },
      ]
    },
    {
      id: 'pull',
      name: 'Pull',
      description: 'Gorilla back. AAAHOOGA.',
      exercises: [
        { name: 'Deadlift' },
        { name: 'Pull Up' },
        { name: 'Bicep Curl' },
        { name: 'Barbell Row' },
      ]
    },
    {
      id: 'legs',
      name: 'Legs',
      description: 'Annoying and tiresome',
      exercises: [
        { name: 'Squat' },
        { name: 'Romanian Deadlift' },
        { name: 'Lounges' },
      ]
    }
  ];

  // ------------------------------------------------------------
  // State
  // ------------------------------------------------------------
  let state = {
    programs: [],           // array of program objects
    workouts: [],           // array of completed workout sessions
    activeProgramId: null,  // currently viewed program
    activeWorkout: null,    // in-progress workout { programId, programName, startedAt, exercises: [] }
    settings: {
      unitKg: true          // default unit is kilograms
    }
  };

  // ------------------------------------------------------------
  // DOM elements
  // ------------------------------------------------------------
  const els = {
    viewHome: document.getElementById('view-home'),
    viewWorkout: document.getElementById('view-workout'),
    viewHistory: document.getElementById('view-history'),
    viewSettings: document.getElementById('view-settings'),

    tabHome: document.querySelector('.tab[data-tab="home"]'),
    tabHistory: document.querySelector('.tab[data-tab="history"]'),

    programListHome: document.getElementById('programListHome'),
    quickStatsCard: document.getElementById('quickStatsCard'),
    statTotalWorkouts: document.getElementById('statTotalWorkouts'),
    statTotalSets: document.getElementById('statTotalSets'),
    statLastWorkout: document.getElementById('statLastWorkout'),

    workoutTitle: document.getElementById('workoutTitle'),
    exerciseList: document.getElementById('exerciseList'),
    btnBackToPrograms: document.getElementById('btnBackToPrograms'),
    btnCompleteWorkout: document.getElementById('btnCompleteWorkout'),
    btnCancelWorkout: document.getElementById('btnCancelWorkout'),

    historyList: document.getElementById('historyList'),
    btnClearHistory: document.getElementById('btnClearHistory'),

    // Confirm modal
    confirmOverlay: document.getElementById('confirmOverlay'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmMessage: document.getElementById('confirmMessage'),
    btnCloseConfirm: document.getElementById('btnCloseConfirm'),
    btnConfirmCancel: document.getElementById('btnConfirmCancel'),
    btnConfirmOk: document.getElementById('btnConfirmOk'),

    // Settings
    unitKg: document.getElementById('unitKg'),
    btnBackSettings: document.getElementById('btnBackSettings'),
    btnClearAllData: document.getElementById('btnClearAllData'),
    btnExportData: document.getElementById('btnExportData'),
    btnImportData: document.getElementById('btnImportData'),

    // Toasts / misc
    toast: document.getElementById('toast'),
    btnSettings: document.getElementById('btnSettings'),
    btnHistory: document.getElementById('btnHistory')
  };

  // ------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------
  function showView(id) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const view = document.getElementById(id);
    if (view) view.classList.add('active');

    // Update tab bar
    [els.tabHome, els.tabHistory].forEach(t => t.setAttribute('aria-pressed', 'false'));
    const tabMap = {
      'view-home': els.tabHome,
      'view-history': els.tabHistory
    };
    if (tabMap[id]) tabMap[id].setAttribute('aria-pressed', 'true');
  }

  function toStorageKg(value, unitKg) {
    return unitKg ? value : value * 0.453592;
  }

  function fromStorageKg(kg, unitKg) {
    return unitKg ? kg : kg / 0.453592;
  }

  function formatWeight(kg, unitKg) {
    return unitKg
      ? kg.toFixed(1) + ' kg'
      : (kg / 0.453592).toFixed(1) + ' lbs';
  }

  function formatDate(ts) {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    setTimeout(() => els.toast.classList.remove('show'), 2000);
  }

  function confirmDialog(title, message, onOk) {
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    els.confirmOverlay.classList.remove('hidden');

    const cleanup = () => {
      els.confirmOverlay.classList.add('hidden');
      els.btnConfirmOk.onclick = null;
      els.btnConfirmCancel.onclick = null;
      els.btnCloseConfirm.onclick = null;
    };

    els.btnConfirmOk.onclick = () => { cleanup(); if (onOk) onOk(); };
    els.btnConfirmCancel.onclick = cleanup;
    els.btnCloseConfirm.onclick = cleanup;
  }

  // ------------------------------------------------------------
  // Persistence
  // ------------------------------------------------------------
  function save() {
    try {
      localStorage.setItem('fittrack_state', JSON.stringify(state));
    } catch (e) {
      console.warn('localStorage save failed', e);
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem('fittrack_state');
      if (raw) {
        const parsed = JSON.parse(raw);
        state = { ...state, ...parsed };
        // ensure nested defaults
        state.settings = { unitKg: true, ...(state.settings || {}) };
      } else {
        state.programs = DEFAULT_PROGRAMS.map(p => ({ ...p, exercises: [...p.exercises] }));
      }
    } catch (e) {
      console.warn('localStorage load failed', e);
      state.programs = DEFAULT_PROGRAMS.map(p => ({ ...p, exercises: [...p.exercises] }));
    }
    // Make sure default programs exist if missing ids
    if (!state.programs || state.programs.length === 0) {
      state.programs = DEFAULT_PROGRAMS.map(p => ({ ...p, exercises: [...p.exercises] }));
    }
    els.unitKg.checked = !!state.settings.unitKg;
  }

  // ------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------
  function renderPrograms() {
    const container = els.programListHome;
    container.innerHTML = '';

    state.programs.forEach(program => {
      const card = document.createElement('div');
      card.className = 'program-card';
      card.innerHTML = `
        <div class="program-header">
          <div>
            <h3>${escapeHtml(program.name)}</h3>
            <p class="program-meta">${escapeHtml(program.description)}</p>
          </div>
        </div>
        <div class="program-exercises">
          ${program.exercises.map(e => `<span class="exercise-chip">${escapeHtml(e.name)}</span>`).join('')}
        </div>
      `;

      card.onclick = () => startWorkout(program);
      container.appendChild(card);
    });
  }

  function renderHome() {
    renderPrograms();

    // Quick stats
    const totalWorkouts = state.workouts.length;
    const totalSets = state.workouts.reduce((sum, w) => sum + w.exercises.reduce((s, ex) => s + ex.sets.length, 0), 0);
    const last = state.workouts.length > 0 ? state.workouts[state.workouts.length - 1] : null;

    els.statTotalWorkouts.textContent = totalWorkouts;
    els.statTotalSets.textContent = totalSets;
    els.statLastWorkout.textContent = last ? formatDate(last.startedAt) : '—';
    els.quickStatsCard.style.display = state.workouts.length > 0 ? 'block' : 'none';
  }

  function renderWorkout() {
    const workout = state.activeWorkout;
    if (!workout) return;

    els.workoutTitle.textContent = workout.programName;
    els.exerciseList.innerHTML = '';

    const unitKg = state.settings.unitKg;

    workout.exercises.forEach((ex, exIndex) => {
      const card = document.createElement('div');
      card.className = 'exercise-card';

      const setRows = ex.sets.map((set, setIndex) => {
        const doneCls = set.completed ? 'done' : '';
        const weightDisp = fromStorageKg(set.weight, unitKg);
        return `
          <div class="set-row ${doneCls}">
            <span class="set-number">Set ${setIndex + 1}</span>
            <input type="number" data-action="edit-weight" data-ex="${exIndex}" data-set="${setIndex}"
                   value="${weightDisp.toFixed(1)}" step="2.5" min="0">
            <span class="set-unit">${unitKg ? 'kg' : 'lbs'}</span>
            <input type="number" data-action="edit-reps" data-ex="${exIndex}" data-set="${setIndex}"
                   value="${set.reps}" step="1" min="0">
            <label class="set-done-label">
              <input type="checkbox" data-action="toggle-done" data-ex="${exIndex}" data-set="${setIndex}" ${set.completed ? 'checked' : ''}>
              Done
            </label>
            <button class="btn-delete-set" data-action="delete-set" data-ex="${exIndex}" data-set="${setIndex}" title="Delete set">&#10006;</button>
          </div>
        `;
      }).join('');

      const prevBest = getPreviousBest(ex.name);
      card.innerHTML = `
        <div class="exercise-header">
          <div>
            <h3>${escapeHtml(ex.name)}</h3>
            <p class="exercise-meta">${ex.sets.length} set${ex.sets.length !== 1 ? 's' : ''} logged</p>
          </div>
        </div>
        <div class="sets-list">
          ${setRows}
        </div>
        <button class="btn-log-set" data-action="add-set" data-ex="${exIndex}">Add Set</button>
        ${prevBest ? `<div class="hint" style="margin-top:8px;">Previous best: ${formatWeight(prevBest.weight, unitKg)} × ${prevBest.reps}</div>` : ''}
      `;

      els.exerciseList.appendChild(card);
    });
  }

  function renderHistory() {
    els.historyList.innerHTML = '';

    if (state.workouts.length === 0) {
      els.historyList.innerHTML = '<p class="empty">No workouts yet. Complete your first session to see history here.</p>';
      return;
    }

    const unitKg = state.settings.unitKg;
    const reversed = [...state.workouts].reverse();

    reversed.forEach((workout, i) => {
      const widx = state.workouts.length - 1 - i;
      const totalSets = workout.exercises.reduce((sum, ex) => sum + ex.sets.filter(s => s.completed).length, 0);

      const setsHtml = workout.exercises.map(ex => {
        const completedSets = ex.sets.filter(s => s.completed);
        if (completedSets.length === 0) return '';
        return `
          <div class="history-exercise">
            <div class="history-exercise-name">${escapeHtml(ex.name)}</div>
            ${completedSets.map((s, si) => `
              <div class="history-set">
                <span class="history-set-label">Set ${si + 1}</span>
                <span class="history-set-weight">${formatWeight(s.weight, unitKg)}</span>
                <span class="history-set-reps">× ${s.reps}</span>
              </div>
            `).join('')}
          </div>
        `;
      }).join('');

      const exerciseSummary = workout.exercises.map(ex => `${escapeHtml(ex.name)} (${ex.sets.filter(s => s.completed).length} set${ex.sets.filter(s => s.completed).length !== 1 ? 's' : ''})`).join(' • ');

      const item = document.createElement('div');
      item.className = 'history-item';
      item.dataset.widx = widx;
      item.innerHTML = `
        <div class="history-header">
          <h3>${escapeHtml(workout.programName)}</h3>
          <span class="history-arrow">▸</span>
          <span class="history-date">${formatDate(workout.startedAt)}</span>
        </div>
        <div class="history-exercises">${exerciseSummary}</div>
        <div class="history-detail hidden">${setsHtml}</div>
        <div class="hint" style="margin-top:6px; font-size:0.8rem; color:#6b7280;">${totalSets} total set${totalSets !== 1 ? 's' : ''} logged</div>
      `;
      els.historyList.appendChild(item);
    });
  }

  // ------------------------------------------------------------
  // Workout logic
  // ------------------------------------------------------------
  function startWorkout(program) {
    state.activeWorkout = {
      programId: program.id,
      programName: program.name,
      startedAt: Date.now(),
      exercises: program.exercises.map(e => ({ name: e.name, sets: [] }))
    };
    save();
    showView('view-workout');
    renderWorkout();
  }

  function getPreviousBest(exerciseName) {
    // Look through completed workouts for the heaviest completed set of this exercise
    let best = null;
    for (const w of state.workouts) {
      for (const ex of w.exercises) {
        if (ex.name !== exerciseName) continue;
        for (const s of ex.sets) {
          if (!s.completed) continue;
          if (!best || s.weight > best.weight) {
            best = { weight: s.weight, reps: s.reps };
          }
        }
      }
    }
    return best;
  }

  function addSet(exIndex) {
    const workout = state.activeWorkout;
    const ex = workout.exercises[exIndex];

    // Pre-fill with the last set's values, or the previous best from history
    let weight = 0, reps = 0;
    const lastSet = ex.sets[ex.sets.length - 1];
    if (lastSet) {
      weight = lastSet.weight;
      reps = lastSet.reps;
    } else {
      const prev = getPreviousBest(ex.name);
      if (prev) {
        weight = prev.weight;
        reps = prev.reps;
      }
    }

    ex.sets.push({ weight, reps, completed: true, loggedAt: Date.now() });
    save();
    renderWorkout();

    // Focus the new weight input so it can be adjusted immediately
    const cards = els.exerciseList.querySelectorAll('.exercise-card');
    const inputs = cards[exIndex] ? cards[exIndex].querySelectorAll('input[data-action="edit-weight"]') : null;
    const last = inputs && inputs[inputs.length - 1];
    if (last) {
      last.focus();
      last.select();
    }
  }

  function deleteSet(exIndex, setIndex) {
    const ex = state.activeWorkout.exercises[exIndex];
    ex.sets.splice(setIndex, 1);
    save();
    renderWorkout();
  }

  function completeWorkout() {
    const workout = state.activeWorkout;
    const totalSets = workout.exercises.reduce((sum, ex) => sum + ex.sets.filter(s => s.completed).length, 0);
    if (totalSets === 0) {
      confirmDialog('Empty workout', 'No sets logged. Save anyway?', () => {
        finalizeWorkout();
      });
      return;
    }
    finalizeWorkout();
  }

  function finalizeWorkout() {
    const workout = state.activeWorkout;
    workout.completedAt = Date.now();
    state.workouts.push(workout);
    state.activeWorkout = null;
    save();
    showView('view-home');
    renderHome();
    renderHistory();
    toast('Workout saved');
  }

  function cancelWorkout() {
    const hasSets = state.activeWorkout.exercises.some(ex => ex.sets.length > 0);
    if (!hasSets) {
      state.activeWorkout = null;
      save();
      showView('view-home');
      renderHome();
      return;
    }
    confirmDialog('Cancel workout', 'Unsaved sets will be lost. Continue?', () => {
      state.activeWorkout = null;
      save();
      showView('view-home');
      renderHome();
    });
  }

  // ------------------------------------------------------------
  // Settings / Data
  // ------------------------------------------------------------
  function toggleUnit(checked) {
    state.settings.unitKg = checked;
    save();
    renderWorkout();
    renderHistory();
  }

  function clearAllData() {
    confirmDialog('Clear all data', 'This will delete all programs, workouts, and settings. This cannot be undone.', () => {
      state.programs = DEFAULT_PROGRAMS.map(p => ({ ...p, exercises: [...p.exercises] }));
      state.workouts = [];
      state.activeWorkout = null;
      state.settings = { unitKg: true };
      els.unitKg.checked = true;
      save();
      showView('view-home');
      renderHome();
      renderHistory();
      toast('All data cleared');
    });
  }

  function clearHistory() {
    confirmDialog('Clear history', 'Delete all completed workouts?', () => {
      state.workouts = [];
      save();
      renderHome();
      renderHistory();
      toast('History cleared');
    });
  }

  function exportData() {
    const dataStr = JSON.stringify(state, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fittrack-export-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Data exported');
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        if (!imported.programs || !Array.isArray(imported.workouts)) throw new Error('Invalid format');
        state = imported;
        state.settings = { unitKg: true, ...(imported.settings || {}) };
        els.unitKg.checked = !!state.settings.unitKg;
        save();
        showView('view-home');
        renderHome();
        renderHistory();
        toast('Data imported');
      } catch (err) {
        confirmDialog('Import failed', 'Could not read the file. Please export from FitTrack first.');
      }
    };
    reader.readAsText(file);
  }

  // ------------------------------------------------------------
  // Event listeners
  // ------------------------------------------------------------
  function initEvents() {
    // Tab navigation
    els.tabHome.onclick = () => { showView('view-home'); renderHome(); };
    els.tabHistory.onclick = () => { showView('view-history'); renderHistory(); };

    // Header shortcuts
    els.btnHistory.onclick = () => { showView('view-history'); renderHistory(); };
    els.btnSettings.onclick = () => { showView('view-settings'); };

    // Back buttons
    els.btnBackToPrograms.onclick = () => { showView('view-home'); renderHome(); };
    els.btnBackSettings.onclick = () => { showView('view-home'); renderHome(); };

    // Program cards (home)
    els.programListHome.onclick = (e) => {
      const card = e.target.closest('.program-card');
      if (!card) return;
      const name = card.querySelector('h3').textContent;
      const program = state.programs.find(p => p.name === name);
      if (program) startWorkout(program);
    };

    // Workout actions
    els.btnCompleteWorkout.onclick = completeWorkout;
    els.btnCancelWorkout.onclick = cancelWorkout;

    // Inline set editing: weight / reps / done (saved on change, no popup)
    els.exerciseList.addEventListener('change', (e) => {
      const input = e.target.closest('input[data-action]');
      if (!input) return;
      const workout = state.activeWorkout;
      if (!workout) return;
      const exIndex = parseInt(input.getAttribute('data-ex'), 10);
      const setIndex = parseInt(input.getAttribute('data-set'), 10);
      const setData = workout.exercises[exIndex].sets[setIndex];
      const action = input.getAttribute('data-action');

      if (action === 'edit-weight') {
        setData.weight = toStorageKg(parseFloat(input.value) || 0, state.settings.unitKg);
      } else if (action === 'edit-reps') {
        setData.reps = parseInt(input.value, 10) || 0;
      } else if (action === 'toggle-done') {
        setData.completed = input.checked;
      }
      save();
    });

    els.exerciseList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="add-set"], [data-action="delete-set"]');
      if (!btn) return;
      const exIndex = parseInt(btn.getAttribute('data-ex'), 10);
      if (btn.dataset.action === 'add-set') {
        addSet(exIndex);
      } else {
        const setIndex = parseInt(btn.getAttribute('data-set'), 10);
        deleteSet(exIndex, setIndex);
      }
    });

    // History: tap a workout to expand/collapse its set details
    els.historyList.addEventListener('click', (e) => {
      const item = e.target.closest('.history-item');
      if (!item) return;
      const detail = item.querySelector('.history-detail');
      const isOpen = !detail.classList.contains('hidden');
      detail.classList.toggle('hidden');
      const arrow = item.querySelector('.history-arrow');
      if (arrow) arrow.textContent = isOpen ? '▸' : '▾';
    });

    // Confirm modal
    els.btnCloseConfirm.onclick = () => {
      els.confirmOverlay.classList.add('hidden');
    };

    // Settings
    els.unitKg.addEventListener('change', (e) => toggleUnit(e.target.checked));
    els.btnClearAllData.onclick = clearAllData;
    els.btnClearHistory.onclick = clearHistory;
    els.btnExportData.onclick = exportData;
    els.btnImportData.onchange = (e) => {
      if (e.target.files && e.target.files[0]) importData(e.target.files[0]);
      e.target.value = '';
    };

    // Close modals when pressing Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        els.confirmOverlay.classList.add('hidden');
      }
    });
  }

  // ------------------------------------------------------------
  // Escape HTML
  // ------------------------------------------------------------
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------
  function boot() {
    load();
    initEvents();
    showView('view-home');
    renderHome();
  }

  boot();

})();
