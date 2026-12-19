/* FitTrack — Fitness tracking app
 * Runs entirely in the browser. All data is stored in localStorage.
 * Weights are stored in kilograms internally.
 */

(function () {
  'use strict';

  // ------------------------------------------------------------
  // Preset weight / rep options (kg)
  // ------------------------------------------------------------
  const DEFAULT_WEIGHTS_KG = [60, 70, 75];
  const DEFAULT_REPS = [5, 8, 10];

  // ------------------------------------------------------------
  // Default programs (3 available fitness programs)
  // ------------------------------------------------------------
  const DEFAULT_PROGRAMS = [
    {
      id: 'push',
      name: 'Push',
      description: 'Big tits.',
      exercises: [
        { name: 'Bench Press', weights: [60, 70, 75], reps: [5, 8, 10] },
        { name: 'Military Press', weights: [60, 70, 75], reps: [5, 8, 10] },
        { name: 'Tricep Extention', weights: [60, 70, 75], reps: [5, 8, 10] },
      ]
    },
    {
      id: 'pull',
      name: 'Pull',
      description: 'Gorilla back. AAAHOOGA.',
      exercises: [
        { name: 'Deadlift', weights: [60, 70, 75], reps: [5, 8, 10] },
        { name: 'Pull Up', weights: [60, 70, 75], reps: [5, 8, 10] },
        { name: 'Bicep Curl', weights: [60, 70, 75], reps: [5, 8, 10] },
        { name: 'Barbell Row', weights: [60, 70, 75], reps: [5, 8, 10] },
      ]
    },
    {
      id: 'legs',
      name: 'Legs',
      description: 'Annoying and tiresome',
      exercises: [
        { name: 'Squat', weights: [60, 70, 75], reps: [5, 8, 10] },
        { name: 'Romanian Deadlift', weights: [60, 70, 75], reps: [5, 8, 10] },
        { name: 'Lounges', weights: [60, 70, 75], reps: [5, 8, 10] },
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
  };

  // ------------------------------------------------------------
  // DOM elements
  // ------------------------------------------------------------
  const els = {
    viewHome: document.getElementById('view-home'),
    viewWorkout: document.getElementById('view-workout'),
    viewHistory: document.getElementById('view-history'),

    tabHome: document.querySelector('.tab[data-tab="home"]'),
    tabHistory: document.querySelector('.tab[data-tab="history"]'),

    programListHome: document.getElementById('programListHome'),
    quickStatsCard: document.getElementById('quickStatsCard'),
    statTotalWorkouts: document.getElementById('statTotalWorkouts'),
    statTotalSets: document.getElementById('statTotalSets'),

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

    // Toasts / misc
    toast: document.getElementById('toast'),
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

  function formatWeight(kg) {
    // Always kg now
    return kg.toFixed(1) + ' kg';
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

    els.statTotalWorkouts.textContent = totalWorkouts;
    els.statTotalSets.textContent = totalSets;
    els.quickStatsCard.style.display = state.workouts.length > 0 ? 'block' : 'none';
  }

  function weightOptionsHtml(ex, unitKg) {
    const weights = ex.weights || DEFAULT_WEIGHTS_KG;
    return weights.map(w => {
      const disp = fromStorageKg(w, unitKg);
      return `<option value="${w}">${disp.toFixed(1)} ${unitKg ? 'kg' : 'lbs'}</option>`;
    }).join('');
  }

  function repsOptionsHtml(ex) {
    const reps = ex.reps || DEFAULT_REPS;
    return reps.map(r => `<option value="${r}">${r}</option>`).join('');
  }

  function renderWorkout() {
    const workout = state.activeWorkout;
    if (!workout) return;

    els.workoutTitle.textContent = workout.programName;
    els.exerciseList.innerHTML = '';

    const unitKg = true; // always kilograms

    workout.exercises.forEach((ex, exIndex) => {
      const card = document.createElement('div');
      card.className = 'exercise-card';

      const setRows = ex.sets.map((set, setIndex) => {
        const doneCls = set.completed ? 'done' : '';
        const weightDisp = fromStorageKg(set.weight, unitKg);
        return `
          <div class="set-row ${doneCls}">
            <span class="set-number">Set ${setIndex + 1}</span>
            <select data-action="edit-weight" data-ex="${exIndex}" data-set="${setIndex}">
              ${weightOptionsHtml(ex, unitKg)}
            </select>
            <span class="set-unit">${unitKg ? 'kg' : 'lbs'}</span>
            <select data-action="edit-reps" data-ex="${exIndex}" data-set="${setIndex}">
              ${repsOptionsHtml(ex)}
            </select>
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
        ${prevBest ? `<div class="hint" style="margin-top:8px;">Previous best: ${formatWeight(prevBest.weight)} × ${prevBest.reps}</div>` : ''}
      `;

      // Pre-fill new selects with stored values
      els.exerciseList.appendChild(card);
    });
  }

  function renderHistory() {
    els.historyList.innerHTML = '';

    if (state.workouts.length === 0) {
      els.historyList.innerHTML = '<p class="empty">No workouts yet. Complete your first session to see history here.</p>';
      return;
    }

    const unitKg = true;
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
                <span class="history-set-weight">${formatWeight(s.weight)}</span>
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
      exercises: program.exercises.map(e => ({ name: e.name, sets: [], weights: e.weights, reps: e.reps }))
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

    // Pre-fill with the last set's values, or the first preset
    let weight = DEFAULT_WEIGHTS_KG[0];
    let reps = DEFAULT_REPS[0];
    const lastSet = ex.sets[ex.sets.length - 1];
    if (lastSet) {
      weight = lastSet.weight;
      reps = lastSet.reps;
    } else {
      if (ex.weights && ex.weights.length) weight = ex.weights[0];
      if (ex.reps && ex.reps.length) reps = ex.reps[0];
    }

    ex.sets.push({ weight, reps, completed: true, loggedAt: Date.now() });
    save();
    renderWorkout();

    // Focus the new weight select so it can be adjusted immediately
    const cards = els.exerciseList.querySelectorAll('.exercise-card');
    const inputs = cards[exIndex] ? cards[exIndex].querySelectorAll('select[data-action="edit-weight"]') : null;
    const last = inputs && inputs[inputs.length - 1];
    if (last) last.focus();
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
  // Settings / Data (settings removed; kept minimal data actions)
  // ------------------------------------------------------------
  function clearAllData() {
    confirmDialog('Clear all data', 'This will delete all programs, workouts. This cannot be undone.', () => {
      state.programs = DEFAULT_PROGRAMS.map(p => ({ ...p, exercises: [...p.exercises] }));
      state.workouts = [];
      state.activeWorkout = null;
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

    // Back buttons
    els.btnBackToPrograms.onclick = () => { showView('view-home'); renderHome(); };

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
      const input = e.target.closest('select[data-action], input[data-action]');
      if (!input) return;
      const workout = state.activeWorkout;
      if (!workout) return;
      const exIndex = parseInt(input.getAttribute('data-ex'), 10);
      const setIndex = parseInt(input.getAttribute('data-set'), 10);
      const setData = workout.exercises[exIndex].sets[setIndex];
      const action = input.getAttribute('data-action');

      if (action === 'edit-weight') {
        setData.weight = parseFloat(input.value) || 0;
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

    // Clear all data (moved here since settings view is gone)
    // Exposed via a small hidden trigger: keep in home quick stats? No.
    // We'll wire it to the history clear / a hidden button. For now keep functions.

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
