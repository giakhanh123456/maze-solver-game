(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MazeStorage = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'maze_solver_game_v1';

  const DEFAULT_DATA = {
    theme: 'dark',
    sound: true,
    animate: true,
    speed: 3,
    loops: false,
    records: {}
  };

  function safeReadStorage() {
    try {
      if (typeof localStorage === 'undefined') {
        return null;
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_err) {
      return null;
    }
  }

  function safeWriteStorage(data) {
    try {
      if (typeof localStorage === 'undefined') {
        return false;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function cloneDefaults() {
    return {
      theme: DEFAULT_DATA.theme,
      sound: DEFAULT_DATA.sound,
      animate: DEFAULT_DATA.animate,
      speed: DEFAULT_DATA.speed,
      loops: DEFAULT_DATA.loops,
      records: {}
    };
  }

  function loadState() {
    const stored = safeReadStorage();
    const state = cloneDefaults();
    if (!stored) {
      return state;
    }
    if (stored.theme === 'dark' || stored.theme === 'light') {
      state.theme = stored.theme;
    }
    if (typeof stored.sound === 'boolean') {
      state.sound = stored.sound;
    }
    if (typeof stored.animate === 'boolean') {
      state.animate = stored.animate;
    }
    if (typeof stored.speed === 'number' && stored.speed >= 1 && stored.speed <= 5) {
      state.speed = Math.round(stored.speed);
    }
    if (typeof stored.loops === 'boolean') {
      state.loops = stored.loops;
    }
    if (stored.records && typeof stored.records === 'object') {
      state.records = stored.records;
    }
    return state;
  }

  function recordKey(size, withLoops) {
    return withLoops ? size + '_loops' : String(size);
  }

  function getRecord(size, withLoops) {
    const data = loadState();
    const rec = data.records[recordKey(size, withLoops)];
    if (
      rec &&
      typeof rec.steps === 'number' &&
      typeof rec.timeMs === 'number' &&
      rec.steps > 0 &&
      rec.timeMs >= 0
    ) {
      return rec;
    }
    return null;
  }

  function saveRecordIfBest(size, withLoops, steps, timeMs) {
    const data = loadState();
    const key = recordKey(size, withLoops);
    const current = data.records[key];
    const isBetter =
      !current ||
      typeof current.steps !== 'number' ||
      typeof current.timeMs !== 'number' ||
      steps < current.steps ||
      (steps === current.steps && timeMs < current.timeMs);

    if (isBetter) {
      const nextRecord = {
        steps: steps,
        timeMs: Math.round(timeMs),
        updatedAt: Date.now()
      };
      data.records[key] = nextRecord;
      safeWriteStorage(data);
      return { isNewRecord: true, record: nextRecord };
    }

    return { isNewRecord: false, record: current };
  }

  function clearRecord(size, withLoops) {
    const data = loadState();
    delete data.records[recordKey(size, withLoops)];
    safeWriteStorage(data);
  }

  function savePreferences(partial) {
    const data = loadState();
    const merged = Object.assign({}, data, partial);
    merged.records = data.records;
    safeWriteStorage(merged);
    return merged;
  }

  return {
    loadState: loadState,
    savePreferences: savePreferences,
    getRecord: getRecord,
    saveRecordIfBest: saveRecordIfBest,
    clearRecord: clearRecord
  };
});
