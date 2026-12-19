/* FitTrack — Fitness tracking app
 * Runs entirely in the browser. All data is stored in localStorage.
 */

(function () {
  'use strict';

  // ------------------------------------------------------------
  // Default programs (3 available fitness programs)
  // ------------------------------------------------------------
  const DEFAULT_PROGRAMS = [
    {
      id: 'strength',
      name: 'Strength Training',
      description: 'Heavy compound lifts for maximal strength.',
      exercises: [
        { name: 'Squat' },
        { name: 'Bench Press' },
        { name: 'Deadlift' },
        { name: 'Overhead Press' }
      ]
    },
    {
      id: 'hypertrophy',
      name: 'Hypertrophy',
      description: 'Moderate weight, higher reps for muscle growth.',
      exercises: [
        { name: 'Incline Dumbbell Press' },
        { name: 'Lat Pulldown' },
        { name: 'Leg Press' },
        { name: 'Bicep Curl' },
        { name: 'Tricep Extension' }
      ]
    },
    {
      id: 'circuit',
      name: 'Circuit / Conditioning',
      description: 'Lighter weight, high reps, minimal rest.',
      exercises: [
        { name: 'Kettlebell Swing' },
        { name: 'Goblet Squat' },
        { name: 'Push-up' },
        { name: 'Plank' },
        { name: 'Jump Rope' }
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
      unitKg: false
    }
  };

  // ------------------------------------------------------------
  // DOM elements
  // ------------------------------------------------------------
  const els = {
    viewHome: document.getElementById('view-home'),
    viewPrograms: document.getElementById('view-programs'),
    viewWorkout: document.getElementById('view-workout'),
    viewHistory: document.getElementById('view-history'),
    viewSettings: document.getElementById('view-settings'),

    tabHome: document.querySelector('.tab[data-tab="home"]'),
    tabPrograms: document.querySelector('.tab[data-tab="programs"]'),
    tabHistory: document.querySelector('.tab[data-tab="history"]'),

    programListHome: document.getElementById('programListHome'),
    programList: document.getElementById('programList'),
    quickStatsCard: document.getElementById('quickStatsCard'),
    statTotalWorkouts: document.getElementById('statTotalWorkouts'),
    statTotalSets: document.getElementById('statTotalSets'),
    statLastWorkout: document.getElementById('statLastWorkout'),

    workoutTitle: document.getElementById('workoutTitle'),
    exerciseList: document.getElementById('exerciseList'),
    btnBackToPrograms: document.getElementById('btnBackToPrograms'),
    btnCompleteWorkout: document.getElementById('btnCompleteWorkout'),
    btnCancelWorkout: document.getElementById('btnCancelWorkout'),
    newExerciseName: document.getElementById('newExerciseName'),
    btnAddExercise: document.getElementById('btnAddExercise'),

    historyList: document.getElementById('historyList'),
    btnClearHistory: document.getElementById('btnClearHistory'),

    // Modals
    modalOverlay: document.getElementById('modalOverlay'),
    setModal: document.getElementById('setModal'),
    modalExerciseTitle: document.getElementById('modalExerciseTitle'),
    setWeight: document.getElementById('setWeight'),
    setReps: document.getElementById('setReps'),
    setCompleted: document.getElementById('setCompleted'),
    setPrevHint: document.getElementById('setPrevHint'),
    setWeightUnit: document.getElementById('setWeightUnit'),
    btnCloseSetModal: document.getElementById('btnCloseSetModal'),
    btnCancelSet: document.getElementById('btnCancelSet'),
    btnSaveSet: document.getElementById('btnSaveSet'),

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
    btnNewProgram: document.getElementById('btnNewProgram'),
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
    [els.tabHome, els.tabPrograms, els.tabHistory].forEach(t => t.setAttribute('aria-pressed', 'false'));
    const tabMap = {
      'view-home': els.tabHome,
      'view-programs': els.tabPrograms,
      'view-history': els.tabHistory
    };
    if (tabMap[id]) tabMap[id].setAttribute('aria-pressed', 'true');
  }

  function formatWeight(value, unitKg) {
    const kg = unitKg ? value : value * 0.453592;
    const lbs = unitKg ? value / 0.453592 : value;
    return unitKg
      ? kg.toFixed(1) + ' kg'
      : lbs.toFixed(1) + ' lbs';
  }

  function parseWeight(displayValue, unitKg) {
    const num = parseFloat(displayValue);
    if (isNaN(num)) return 0;
    return unitKg ? num : num / 0.453592; // store internally in kg? No—store as entered unit.
  }

  // We store weight exactly as entered and track the unit used at entry time.
  function displayWeight(storedKg, unitKg) {
    if (unitKg) return storedKg.toFixed(1) + ' kg';
    return (storedKg / 0.453592).toFixed(1) + ' lbs';
  }

  function formatDate(ts) {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function formatDateShort(ts) {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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
        state.settings = state.settings || { unitKg: false };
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
    els.setWeightUnit.textContent = state.settings.unitKg ? 'kg' : 'lbs';
  }

  // ------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------
  function renderPrograms(containerId, clickable) {
    const container = document.getElementById(containerId);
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

      if (clickable) {
        card.onclick = () => startWorkout(program);
      }

      container.appendChild(card);
    });
  }

  function renderHome() {
    renderPrograms('programListHome', true);

    // Quick stats
    const totalWorkouts = state.workouts.length;
    const totalSets = state.workouts.reduce((sum, w) => sum + w.exercises.reduce((s, ex) => s + ex.sets.length, 0), 0);
    const last = state.workouts.length > 0 ? state.workouts[state.workouts.length - 1] : null;

    els.statTotalWorkouts.textContent = totalWorkouts;
    els.statTotalSets.textContent = totalSets;
    els.statLastWorkout.textContent = last ? formatDate(last.startedAt) : '—';
    els.quickStatsCard.style.display = state.workouts.length > 0 ? 'block' : 'block';
  }

  function renderProgramList() {
    renderPrograms('programList', true);
  }

  function renderWorkout() {
    const workout = state.activeWorkout;
    if (!workout) return;

    els.workoutTitle.textContent = workout.programName;
    els.exerciseList.innerHTML = '';

    workout.exercises.forEach((ex, exIndex) => {
      const card = document.createElement('div');
      card.className = 'exercise-card';

      const setRows = ex.sets.map((set, setIndex) => {
        const doneCls = set.completed ? 'done' : '';
        return `
          <div class="set-row ${doneCls}">
            <span class="set-number">Set ${setIndex + 1}</span>
            <div class="set-values">
              <span>${displayWeight(set.weight, state.settings.unitKg)}</span>
              <span>× ${set.reps}</span>
            </div>
            <div class="set-actions">
              <button class="icon-btn-small" data-action="edit-set" data-ex="${exIndex}" data-set="${setIndex}" title="Edit">&#9998;</button>
              <button class="icon-btn-small" data-action="delete-set" data-ex="${exIndex}" data-set="${setIndex}" title="Delete">&#10006;</button>
            </div>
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
          <button class="icon-btn-small" data-action="add-set" data-ex="${exIndex}" title="Add set">+</button>
        </div>
        <div class="sets-list">
          ${setRows}
        </div>
        <button class="btn-log-set" data-action="add-set" data-ex="${exIndex}">Log Set</button>
        ${prevBest ? `<div class="hint" style="margin-top:8px;">Previous best: ${displayWeight(prevBest.weight, state.settings.unitKg)} × ${prevBest.reps}</div>` : ''}
      `;

      els.exerciseList.appendChild(card);
    });

    // Delegated click handlers for workout view
    els.exerciseList.onclick = (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const exIndex = parseInt(btn.getAttribute('data-ex'), 10);
      const setIndex = btn.getAttribute('data-set') !== null ? parseInt(btn.getAttribute('data-set'), 10) : null;

      if (action === 'add-set') openSetModal(exIndex);
      if (action === 'edit-set') openSetModal(exIndex, setIndex);
      if (action === 'delete-set') deleteSet(exIndex, setIndex);
    };
  }

  function renderHistory() {
    els.historyList.innerHTML = '';

    if (state.workouts.length === 0) {
      els.historyList.innerHTML = '<p class="empty">No workouts yet. Complete your first session to see history here.</p>';
      return;
    }

    // Newest first
    [...state.workouts].reverse().forEach(workout => {
      const totalSets = workout.exercises.reduce((sum, ex) => sum + ex.sets.filter(s => s.completed).length, 0);
      const item = document.createElement('div');
      item.className = 'history-item';
      item.innerHTML = `
        <div class="history-header">
          <h3>${escapeHtml(workout.programName)}</h3>
          <span class="history-date">${formatDate(workout.startedAt)}</span>
        </div>
        <div class="history-exercises">
          ${workout.exercises.map(ex => `${escapeHtml(ex.name)} (${ex.sets.filter(s => s.completed).length} set${ex.sets.filter(s => s.completed).length !== 1 ? 's' : ''})`).join(' • ')}
        </div>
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

  function openSetModal(exIndex, setIndex) {
    const workout = state.activeWorkout;
    const ex = workout.exercises[exIndex];
    const existing = setIndex !== null ? ex.sets[setIndex] : null;

    // Pre-fill with previous entry or previous best
    let weight = 0, reps = 0;
    if (existing) {
      weight = existing.weight;
      reps = existing.reps;
      els.setCompleted.checked = existing.completed !== false;
    } else {
      const prev = getPreviousBest(ex.name);
      if (prev) {
        weight = prev.weight;
        reps = prev.reps;
      }
      els.setCompleted.checked = true;
    }

    els.modalExerciseTitle.textContent = setIndex !== null ? `Edit Set ${setIndex + 1}` : `Log Set — ${escapeHtml(ex.name)}`;
    els.setWeight.value = weight;
    els.setReps.value = reps;
    els.setWeightUnit.textContent = state.settings.unitKg ? 'kg' : 'lbs';

    // Store context on the modal for save
    els.setModal.dataset.exIndex = exIndex;
    els.setModal.dataset.setIndex = setIndex !== null ? setIndex : '';

    els.modalOverlay.classList.remove('hidden');
    els.setWeight.focus();
  }

  function closeSetModal() {
    els.modalOverlay.classList.add('hidden');
    els.setModal.dataset.exIndex = '';
    els.setModal.dataset.setIndex = '';
  }

  function saveSet() {
    const workout = state.activeWorkout;
    const exIndex = parseInt(els.setModal.dataset.exIndex, 10);
    const setIndexStr = els.setModal.dataset.setIndex;
    const setIndex = setIndexStr === '' ? null : parseInt(setIndexStr, 10);

    const weight = parseFloat(els.setWeight.value) || 0;
    const reps = parseInt(els.setReps.value, 10) || 0;
    const completed = els.setCompleted.checked;

    const ex = workout.exercises[exIndex];
    const setData = { weight, reps, completed, loggedAt: Date.now() };

    if (setIndex !== null) {
      ex.sets[setIndex] = setData;
    } else {
      ex.sets.push(setData);
    }

    save();
    closeSetModal();
    renderWorkout();
    toast('Set saved');
  }

  function deleteSet(exIndex, setIndex) {
    const ex = state.activeWorkout.exercises[exIndex];
    ex.sets.splice(setIndex, 1);
    save();
    renderWorkout();
  }

  function addCustomExercise() {
    const name = els.newExerciseName.value.trim();
    if (!name) return;
    if (state.activeWorkout.exercises.some(e => e.name.toLowerCase() === name.toLowerCase())) {
      toast('Exercise already added');
      return;
    }
    state.activeWorkout.exercises.push({ name, sets: [] });
    els.newExerciseName.value = '';
    save();
    renderWorkout();
    toast('Exercise added');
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
    els.setWeightUnit.textContent = checked ? 'kg' : 'lbs';
    save();
    renderWorkout();
  }

  function clearAllData() {
    confirmDialog('Clear all data', 'This will delete all programs, workouts, and settings. This cannot be undone.', () => {
      state.programs = DEFAULT_PROGRAMS.map(p => ({ ...p, exercises: [...p.exercises] }));
      state.workouts = [];
      state.activeWorkout = null;
      state.settings = { unitKg: false };
      els.unitKg.checked = false;
      els.setWeightUnit.textContent = 'lbs';
      save();
      showView('view-home');
      renderHome();
      renderProgramList();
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
        state.settings = state.settings || { unitKg: false };
        els.unitKg.checked = !!state.settings.unitKg;
        els.setWeightUnit.textContent = state.settings.unitKg ? 'kg' : 'lbs';
        save();
        showView('view-home');
        renderHome();
        renderProgramList();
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
    els.tabPrograms.onclick = () => { showView('view-programs'); renderProgramList(); };
    els.tabHistory.onclick = () => { showView('view-history'); renderHistory(); };

    // Header shortcuts
    els.btnHistory.onclick = () => { showView('view-history'); renderHistory(); };
    els.btnSettings.onclick = () => { showView('view-settings'); };

    // Back buttons
    els.btnBackToPrograms.onclick = () => { showView('view-programs'); renderProgramList(); };
    els.btnBackSettings.onclick = () => { showView('view-home'); renderHome(); };

    // Program cards (home)
    els.programListHome.onclick = (e) => {
      const card = e.target.closest('.program-card');
      if (!card) return;
      const name = card.querySelector('h3').textContent;
      const program = state.programs.find(p => p.name === name);
      if (program) startWorkout(program);
    };

    // Program list
    els.programList.onclick = (e) => {
      const card = e.target.closest('.program-card');
      if (!card) return;
      const name = card.querySelector('h3').textContent;
      const program = state.programs.find(p => p.name === name);
      if (program) startWorkout(program);
    };

    // New program (custom blank program)
    els.btnNewProgram.onclick = () => {
      const name = prompt('Program name:');
      if (!name) return;
      state.programs.push({
        id: 'custom-' + Date.now(),
        name: name,
        description: 'Custom program',
        exercises: []
      });
      save();
      renderProgramList();
      renderHome();
      toast('Program created');
    };

    // Workout actions
    els.btnCompleteWorkout.onclick = completeWorkout;
    els.btnCancelWorkout.onclick = cancelWorkout;
    els.btnAddExercise.onclick = addCustomExercise;
    els.newExerciseName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addCustomExercise();
    });

    // Set modal
    els.btnSaveSet.onclick = saveSet;
    els.btnCancelSet.onclick = closeSetModal;
    els.btnCloseSetModal.onclick = closeSetModal;
    els.modalOverlay.onclick = (e) => {
      if (e.target === els.modalOverlay) closeSetModal();
    };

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
        closeSetModal();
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
