(function () {
  'use strict';

  const MazeCore = globalThis.MazeCore;
  const MazeStack = globalThis.MazeStack;
  const MazeSolver = globalThis.MazeSolver;
  const MazeStorage = globalThis.MazeStorage;
  const MazeAudio = globalThis.MazeAudio;
  const MazeRenderer = globalThis.MazeRenderer;

  const SPEED_LABELS = {
    1: 'Rất chậm',
    2: 'Chậm',
    3: 'Vừa',
    4: 'Nhanh',
    5: 'Rất nhanh'
  };

  // Approximate total duration (ms) target for full traversal animation.
  const SPEED_TOTAL_MS = {
    1: 6800,
    2: 4000,
    3: 2300,
    4: 1200,
    5: 550
  };

  const BRAID_RATIO = 0.14;

  function formatClock(ms, showTenths) {
    const safe = Math.max(0, Math.floor(ms));
    const totalSeconds = Math.floor(safe / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const base =
      String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
    if (showTenths) {
      const tenths = Math.floor((safe % 1000) / 100);
      return base + '.' + tenths;
    }
    return base;
  }

  const prefs = MazeStorage.loadState();
  const audio = MazeAudio.createAudioController(prefs.sound);
  const history = new MazeStack.MoveHistory();

  // DOM Elements
  const dom = {
    html: document.documentElement,
    canvas: document.getElementById('mazeCanvas'),
    boardFrame: document.getElementById('boardFrame'),
    diffButtons: Array.from(document.querySelectorAll('.diff-btn')),
    btnNewMaze: document.getElementById('btnNewMaze'),
    btnSound: document.getElementById('btnSound'),
    btnTheme: document.getElementById('btnTheme'),
    btnUndo: document.getElementById('btnUndo'),
    btnRedo: document.getElementById('btnRedo'),
    btnRestart: document.getElementById('btnRestart'),
    btnSolveBFS: document.getElementById('btnSolveBFS'),
    btnSolveDFS: document.getElementById('btnSolveDFS'),
    btnClearOverlay: document.getElementById('btnClearOverlay'),
    btnCancelAnim: document.getElementById('btnCancelAnim'),
    btnResetRecord: document.getElementById('btnResetRecord'),
    dpadButtons: Array.from(document.querySelectorAll('.dpad-btn[data-dir]')),
    dpadUndo: document.getElementById('dpadUndo'),
    toggleAnimate: document.getElementById('toggleAnimate'),
    toggleLoops: document.getElementById('toggleLoops'),
    speedGroup: document.getElementById('speedGroup'),
    speedSlider: document.getElementById('speedSlider'),
    speedLabel: document.getElementById('speedLabel'),
    statusPill: document.getElementById('statusPill'),
    statusText: document.getElementById('statusText'),
    animProgress: document.getElementById('animProgress'),
    sizeBadge: document.getElementById('sizeBadge'),
    recordSizeLabel: document.getElementById('recordSizeLabel'),
    statSteps: document.getElementById('statSteps'),
    statTime: document.getElementById('statTime'),
    statUndos: document.getElementById('statUndos'),
    statVisited: document.getElementById('statVisited'),
    statOptimal: document.getElementById('statOptimal'),
    statBest: document.getElementById('statBest'),
    undoDepth: document.getElementById('undoDepth'),
    redoDepth: document.getElementById('redoDepth'),
    insightTitle: document.getElementById('insightTitle'),
    insightBody: document.getElementById('insightBody'),
    victoryModal: document.getElementById('victoryModal'),
    btnCloseModal: document.getElementById('btnCloseModal'),
    modalEfficiency: document.getElementById('modalEfficiency'),
    modalNewRecord: document.getElementById('modalNewRecord'),
    modalSubtitle: document.getElementById('modalSubtitle'),
    modalPlayerSteps: document.getElementById('modalPlayerSteps'),
    modalBfsSteps: document.getElementById('modalBfsSteps'),
    modalPlayerBar: document.getElementById('modalPlayerBar'),
    modalBfsBar: document.getElementById('modalBfsBar'),
    modalCompareNote: document.getElementById('modalCompareNote'),
    modalTime: document.getElementById('modalTime'),
    modalUndos: document.getElementById('modalUndos'),
    modalSize: document.getElementById('modalSize'),
    btnCompareBFS: document.getElementById('btnCompareBFS'),
    btnModalReplay: document.getElementById('btnModalReplay'),
    btnModalNewMaze: document.getElementById('btnModalNewMaze'),
    toast: document.getElementById('toast')
  };

  const renderer = new MazeRenderer.MazeCanvasRenderer(dom.canvas);

  // Game State
  const state = {
    size: 15,
    loops: prefs.loops,
    animate: prefs.animate,
    speed: prefs.speed,
    theme: prefs.theme,
    maze: null,
    player: { row: 1, col: 1 },
    mode: 'playing', // 'playing' | 'animating' | 'won'
    visitedCount: 0,
    optimalResult: null, // cached BFS solution for current maze
    optimalRevealed: false,
    hasOverlay: false,
    animToken: 0,
    animTimerId: null,
    elapsedMs: 0,
    timerStartedAt: null,
    toastTimerId: null,
    rafId: null,
    pointerStart: null
  };

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.remove('is-hidden');
    if (state.toastTimerId) {
      clearTimeout(state.toastTimerId);
    }
    state.toastTimerId = setTimeout(function () {
      dom.toast.classList.add('is-hidden');
      state.toastTimerId = null;
    }, 2200);
  }

  function applyTheme(themeName) {
    state.theme = themeName === 'light' ? 'light' : 'dark';
    dom.html.setAttribute('data-theme', state.theme);
    renderer.setTheme(state.theme);
    MazeStorage.savePreferences({ theme: state.theme });
  }

  function applySoundUI() {
    dom.btnSound.setAttribute('aria-pressed', String(audio.isEnabled()));
    dom.btnSound.title = audio.isEnabled() ? 'Tắt âm thanh' : 'Bật âm thanh';
  }

  function applyOptionsUI() {
    dom.toggleAnimate.checked = state.animate;
    dom.toggleLoops.checked = state.loops;
    dom.speedSlider.value = String(state.speed);
    dom.speedLabel.textContent = SPEED_LABELS[state.speed] || 'Vừa';
    dom.speedGroup.classList.toggle('is-disabled', !state.animate);
  }

  function setStatus(pillState, text) {
    dom.statusPill.setAttribute('data-state', pillState);
    dom.statusText.textContent = text;
  }

  function setInsight(title, htmlContent) {
    dom.insightTitle.textContent = title;
    dom.insightBody.innerHTML = htmlContent;
  }

  function setProgress(ratio) {
    const pct = Math.max(0, Math.min(100, ratio * 100));
    dom.animProgress.style.width = pct.toFixed(1) + '%';
  }

  function getElapsedMs() {
    if (state.timerStartedAt !== null) {
      return state.elapsedMs + (performance.now() - state.timerStartedAt);
    }
    return state.elapsedMs;
  }

  function startTimerIfNeeded() {
    if (state.mode === 'playing' && state.timerStartedAt === null) {
      state.timerStartedAt = performance.now();
    }
  }

  function pauseTimer() {
    if (state.timerStartedAt !== null) {
      state.elapsedMs += performance.now() - state.timerStartedAt;
      state.timerStartedAt = null;
    }
  }

  function resetTimer() {
    state.elapsedMs = 0;
    state.timerStartedAt = null;
    dom.statTime.textContent = '00:00';
  }

  function updateRecordUI() {
    const label = state.size + '×' + state.size + (state.loops ? ' · vòng' : '');
    dom.sizeBadge.textContent = state.size + '×' + state.size;
    dom.recordSizeLabel.textContent = label;
    const record = MazeStorage.getRecord(state.size, state.loops);
    if (record) {
      dom.statBest.textContent = record.steps + ' b · ' + formatClock(record.timeMs, false);
      dom.btnResetRecord.classList.remove('is-hidden');
    } else {
      dom.statBest.textContent = 'Chưa có';
      dom.btnResetRecord.classList.add('is-hidden');
    }
  }

  function syncControlsLocked() {
    const animating = state.mode === 'animating';
    const won = state.mode === 'won';

    dom.diffButtons.forEach(function (btn) {
      btn.disabled = animating;
      const isActive = Number(btn.dataset.size) === state.size;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-checked', String(isActive));
    });

    dom.btnNewMaze.disabled = animating;
    dom.btnRestart.disabled = animating;
    dom.btnSolveBFS.disabled = animating;
    dom.btnSolveDFS.disabled = animating;
    dom.toggleLoops.disabled = animating;
    dom.toggleAnimate.disabled = animating;

    const disableUndo = animating || won || !history.canUndo();
    const disableRedo = animating || won || !history.canRedo();
    dom.btnUndo.disabled = disableUndo;
    dom.btnRedo.disabled = disableRedo;
    dom.dpadUndo.disabled = disableUndo;

    dom.dpadButtons.forEach(function (btn) {
      btn.disabled = animating || won;
    });

    dom.btnCancelAnim.classList.toggle('is-hidden', !animating);
    dom.btnClearOverlay.classList.toggle('is-hidden', animating || !state.hasOverlay);
  }

  function updateStatsUI() {
    dom.statSteps.textContent = String(history.steps);
    dom.statUndos.textContent = String(history.undoCount);
    dom.statVisited.textContent = String(state.visitedCount);
    dom.undoDepth.textContent = String(history.undoStack.size);
    dom.redoDepth.textContent = String(history.redoStack.size);
    dom.statOptimal.textContent =
      state.optimalRevealed && state.optimalResult && state.optimalResult.found
        ? state.optimalResult.steps + ' bước'
        : '—';
    syncControlsLocked();
  }

  function closeModal() {
    dom.victoryModal.classList.add('is-hidden');
  }

  function cancelAnimation(silent) {
    state.animToken += 1;
    if (state.animTimerId !== null) {
      clearTimeout(state.animTimerId);
      state.animTimerId = null;
    }
    if (state.mode === 'animating') {
      state.mode = MazeCore.sameCell(state.player, state.maze.end) ? 'won' : 'playing';
      if (renderer.overlay) {
        renderer.overlay.activeCell = null;
      }
      setProgress(0);
      setStatus(
        state.mode === 'won' ? 'won' : 'ready',
        state.mode === 'won' ? 'Đã về đích!' : 'Đã hủy hiệu ứng — tiếp tục chơi'
      );
      syncControlsLocked();
      if (!silent) {
        showToast('Đã hủy hiệu ứng');
      }
    }
  }

  function clearOverlay() {
    renderer.clearOverlay();
    state.hasOverlay = false;
    state.visitedCount = 0;
    setProgress(0);
    if (state.mode === 'playing') {
      setStatus(
        history.steps > 0 ? 'ready' : 'ready',
        history.steps > 0 ? 'Đang chơi — tiếp tục tới E' : 'Sẵn sàng — di chuyển từ S đến E'
      );
    }
    updateStatsUI();
  }

  function generateNewMaze(playSound) {
    cancelAnimation(true);
    closeModal();
    const braidRatio = state.loops ? BRAID_RATIO : 0;
    state.maze = MazeCore.generateMaze(state.size, { braidRatio: braidRatio });
    state.optimalResult = MazeSolver.solveBFS(state.maze.grid, state.maze.start, state.maze.end);
    state.optimalRevealed = false;
    state.hasOverlay = false;
    state.visitedCount = 0;
    state.mode = 'playing';
    history.reset();
    state.player = MazeCore.cloneCell(state.maze.start);
    resetTimer();

    renderer.setMaze(state.maze);
    renderer.setPlayer(state.player, history.getTrail(state.player), { dr: 0, dc: 1 }, true);
    setProgress(0);
    setStatus('ready', 'Sẵn sàng — di chuyển từ S đến E');
    setInsight(
      'Hướng dẫn nhanh',
      'Dùng <strong>phím mũi tên / WASD</strong> hoặc bấm trực tiếp vào <strong>ô kề</strong> để đi từ <strong>S</strong> đến <strong>E</strong>. Phím <strong>Z</strong> để Undo bằng Stack.'
    );
    updateRecordUI();
    updateStatsUI();

    if (playSound) {
      audio.playNewMaze();
    }
  }

  function restartCurrentMaze() {
    if (state.mode === 'animating' || !state.maze) {
      return;
    }
    closeModal();
    history.reset();
    state.player = MazeCore.cloneCell(state.maze.start);
    state.mode = 'playing';
    state.hasOverlay = false;
    state.visitedCount = 0;
    renderer.clearOverlay();
    renderer.setPlayer(state.player, history.getTrail(state.player), { dr: 0, dc: 1 }, true);
    resetTimer();
    setProgress(0);
    setStatus('ready', 'Đã chơi lại — bắt đầu từ S');
    setInsight(
      'Hướng dẫn nhanh',
      'Mê cung được giữ nguyên để bạn thử tối ưu lại đường đi. Dùng <strong>Z</strong> / <strong>Y</strong> để Undo / Redo bằng Stack.'
    );
    updateStatsUI();
  }

  function handleVictory() {
    pauseTimer();
    state.mode = 'won';
    state.optimalRevealed = true;
    const elapsedMs = getElapsedMs();
    const playerSteps = history.steps;
    const bfsSteps = state.optimalResult ? state.optimalResult.steps : playerSteps;
    const efficiency =
      playerSteps > 0 ? Math.min(100, Math.round((bfsSteps / playerSteps) * 100)) : 100;
    const diff = Math.max(0, playerSteps - bfsSteps);

    const recordOutcome = MazeStorage.saveRecordIfBest(
      state.size,
      state.loops,
      playerSteps,
      elapsedMs
    );

    renderer.spawnVictoryConfetti();
    audio.playVictory();
    setStatus('won', 'Hoàn thành! ' + playerSteps + ' bước (BFS: ' + bfsSteps + ')');
    updateRecordUI();
    updateStatsUI();

    // Populate victory modal
    dom.modalEfficiency.textContent =
      diff === 0 ? 'Tối ưu 100%' : 'Hiệu suất ' + efficiency + '%';
    dom.modalNewRecord.classList.toggle('is-hidden', !recordOutcome.isNewRecord);
    dom.modalSubtitle.textContent =
      diff === 0
        ? 'Xuất sắc! Bạn đã khớp chính xác đường ngắn nhất của BFS.'
        : 'Bạn đã tìm ra đích E — xem thử mình lệch đường BFS ở đâu nhé!';

    dom.modalPlayerSteps.textContent = playerSteps + ' bước';
    dom.modalBfsSteps.textContent = bfsSteps + ' bước';
    dom.modalTime.textContent = formatClock(elapsedMs, true);
    dom.modalUndos.textContent = String(history.undoCount);
    dom.modalSize.textContent = state.size + '×' + state.size;

    const maxSteps = Math.max(playerSteps, bfsSteps, 1);
    dom.modalPlayerBar.style.width = '0%';
    dom.modalBfsBar.style.width = '0%';
    dom.modalCompareNote.textContent =
      diff === 0
        ? 'Độ dài đường đi của bạn bằng đúng đường ngắn nhất do Queue (BFS) tìm được.'
        : 'Dài hơn đường ngắn nhất của BFS ' + diff + ' bước.';

    dom.victoryModal.classList.remove('is-hidden');
    requestAnimationFrame(function () {
      dom.modalPlayerBar.style.width = Math.round((playerSteps / maxSteps) * 100) + '%';
      dom.modalBfsBar.style.width = Math.round((bfsSteps / maxSteps) * 100) + '%';
    });
    dom.btnModalNewMaze.focus();
  }

  function tryMoveDelta(dr, dc) {
    if (state.mode !== 'playing' || !state.maze) {
      return false;
    }
    const nextRow = state.player.row + dr;
    const nextCol = state.player.col + dc;

    if (!MazeCore.isPassable(state.maze.grid, nextRow, nextCol)) {
      renderer.triggerWallBump(dr, dc);
      audio.playBump();
      return false;
    }

    startTimerIfNeeded();

    history.recordMove(state.player);
    state.player = { row: nextRow, col: nextCol };
    renderer.setPlayer(state.player, history.getTrail(state.player), { dr: dr, dc: dc }, false);
    audio.playStep(history.steps);
    updateStatsUI();

    if (MazeCore.sameCell(state.player, state.maze.end)) {
      handleVictory();
    } else {
      setStatus('ready', 'Đang chơi — ' + history.steps + ' bước');
    }
    return true;
  }

  function performUndo() {
    if (state.mode !== 'playing') {
      return;
    }
    const prev = history.undo(state.player);
    if (!prev) {
      return;
    }
    const dr = prev.row - state.player.row;
    const dc = prev.col - state.player.col;
    state.player = prev;
    renderer.setPlayer(state.player, history.getTrail(state.player), { dr: dr, dc: dc }, false);
    audio.playUndo();
    setStatus('ready', 'Undo (Stack.pop) — còn ' + history.steps + ' bước');
    updateStatsUI();
  }

  function performRedo() {
    if (state.mode !== 'playing') {
      return;
    }
    const next = history.redo(state.player);
    if (!next) {
      return;
    }
    const dr = next.row - state.player.row;
    const dc = next.col - state.player.col;
    state.player = next;
    renderer.setPlayer(state.player, history.getTrail(state.player), { dr: dr, dc: dc }, false);
    audio.playRedo();
    updateStatsUI();
    if (MazeCore.sameCell(state.player, state.maze.end)) {
      handleVictory();
    } else {
      setStatus('ready', 'Redo (Stack.push) — ' + history.steps + ' bước');
    }
  }

  function runSolverVisualization(algorithm) {
    if (state.mode === 'animating' || !state.maze) {
      return;
    }
    closeModal();
    pauseTimer();

    const isBfs = algorithm === 'BFS';
    const result = isBfs
      ? MazeSolver.solveBFS(state.maze.grid, state.maze.start, state.maze.end)
      : MazeSolver.solveDFS(state.maze.grid, state.maze.start, state.maze.end);

    if (isBfs) {
      state.optimalResult = result;
      state.optimalRevealed = true;
    }

    const cellsMap = new Map();
    const cols = state.maze.cols;
    let maxDist = 0;

    if (isBfs) {
      for (let i = 0; i < result.visitedOrder.length; i += 1) {
        if (result.visitedOrder[i].dist > maxDist) {
          maxDist = result.visitedOrder[i].dist;
        }
      }
    }

    const overlay = {
      algorithm: algorithm,
      cells: cellsMap,
      activeCell: null,
      path: result.path,
      pathProgress: 0,
      maxDist: maxDist
    };

    renderer.setOverlay(overlay);
    state.hasOverlay = true;

    const events = isBfs ? result.visitedOrder : result.trace;
    const totalEvents = events.length;

    const finishVisualization = function () {
      overlay.activeCell = null;
      overlay.pathProgress = 1;
      state.visitedCount = result.visitedCount;
      state.mode = MazeCore.sameCell(state.player, state.maze.end) ? 'won' : 'playing';
      setProgress(1);
      audio.playSolved(isBfs);

      if (isBfs) {
        setStatus('bfs', 'BFS hoàn tất — ngắn nhất: ' + result.steps + ' bước');
        setInsight(
          'Phân tích BFS (Queue)',
          'Đã duyệt <strong>' + result.visitedCount + '</strong> ô · Đường ngắn nhất: <strong>' +
            result.steps + ' bước</strong> · Kích thước Queue tối đa: <strong>' +
            result.maxQueueSize + '</strong>. BFS lan tỏa theo lớp nên luôn đảm bảo tối ưu.'
        );
      } else {
        state.optimalRevealed = true;
        const bfsSteps = state.optimalResult ? state.optimalResult.steps : result.steps;
        const deltaNote =
          result.steps > bfsSteps
            ? ' (dài hơn BFS <strong>' + (result.steps - bfsSteps) + ' bước</strong>)'
            : ' (bằng đường BFS)';
        setStatus('dfs', 'DFS hoàn tất — tìm được: ' + result.steps + ' bước');
        setInsight(
          'Phân tích DFS (Đệ quy)',
          'Đã duyệt <strong>' + result.visitedCount + '</strong> ô · Quay lui: <strong>' +
            result.backtrackCount + ' lần</strong> · Độ sâu đệ quy tối đa: <strong>' +
            result.maxStackDepth + '</strong> · Độ dài: <strong>' + result.steps +
            ' bước</strong>' + deltaNote + '.'
        );
      }

      updateStatsUI();
    };

    // Instant mode only when user turns off the animation toggle (or no events exist)
    if (!state.animate || totalEvents === 0) {
      const stamp = performance.now() - 500;
      for (let i = 0; i < events.length; i += 1) {
        const ev = events[i];
        const idx = ev.row * cols + ev.col;
        cellsMap.set(idx, {
          row: ev.row,
          col: ev.col,
          dist: ev.dist || 0,
          depth: ev.depth || 0,
          state: isBfs ? 'visited' : ev.type,
          bornAt: stamp
        });
      }
      finishVisualization();
      return;
    }

    // Animated step-by-step mode with strict cancellation token & control locking
    state.mode = 'animating';
    state.visitedCount = 0;
    const token = ++state.animToken;
    let index = 0;
    let visitedSoFar = 0;
    setProgress(0);
    setStatus(
      isBfs ? 'bfs' : 'dfs',
      isBfs
        ? 'Đang chạy BFS (Queue) tìm đường ngắn nhất...'
        : 'Đang chạy DFS (Đệ quy) đi sâu & quay lui...'
    );
    syncControlsLocked();

    const stepLoop = function () {
      if (token !== state.animToken) {
        return;
      }

      const targetDuration = SPEED_TOTAL_MS[state.speed] || 2300;
      const tickMs = 20;
      const batch = Math.max(1, Math.ceil((totalEvents * tickMs) / targetDuration));
      const now = performance.now();

      for (let b = 0; b < batch && index < totalEvents; b += 1) {
        const ev = events[index];
        index += 1;
        const idx = ev.row * cols + ev.col;
        if (isBfs) {
          cellsMap.set(idx, {
            row: ev.row,
            col: ev.col,
            dist: ev.dist,
            state: 'visited',
            bornAt: now
          });
          visitedSoFar += 1;
        } else {
          if (ev.type === 'visit') {
            visitedSoFar += 1;
          }
          cellsMap.set(idx, {
            row: ev.row,
            col: ev.col,
            depth: ev.depth,
            state: ev.type,
            bornAt: now
          });
        }
        overlay.activeCell = { row: ev.row, col: ev.col };
      }

      state.visitedCount = visitedSoFar;
      dom.statVisited.textContent = String(visitedSoFar);
      setProgress((index / totalEvents) * 0.8);

      if (index < totalEvents) {
        state.animTimerId = setTimeout(stepLoop, tickMs);
      } else {
        overlay.activeCell = null;
        animatePathRibbon(token, overlay, finishVisualization);
      }
    };

    stepLoop();
  }

  function animatePathRibbon(token, overlay, onDone) {
    const startTime = performance.now();
    const duration = Math.max(220, Math.min(750, (SPEED_TOTAL_MS[state.speed] || 2000) * 0.25));

    const drawStep = function () {
      if (token !== state.animToken) {
        return;
      }
      const ratio = Math.min(1, (performance.now() - startTime) / duration);
      overlay.pathProgress = ratio;
      setProgress(0.8 + ratio * 0.2);

      if (ratio < 1) {
        state.animTimerId = setTimeout(drawStep, 16);
      } else {
        state.animTimerId = null;
        onDone();
      }
    };

    drawStep();
  }

  function showBfsComparisonFromModal() {
    closeModal();
    if (!state.optimalResult || !state.maze) {
      return;
    }
    const cols = state.maze.cols;
    const cellsMap = new Map();
    const stamp = performance.now() - 500;
    let maxDist = 0;
    for (let i = 0; i < state.optimalResult.visitedOrder.length; i += 1) {
      const cell = state.optimalResult.visitedOrder[i];
      if (cell.dist > maxDist) maxDist = cell.dist;
      cellsMap.set(cell.row * cols + cell.col, {
        row: cell.row,
        col: cell.col,
        dist: cell.dist,
        state: 'visited',
        bornAt: stamp
      });
    }
    renderer.setOverlay({
      algorithm: 'BFS',
      cells: cellsMap,
      activeCell: null,
      path: state.optimalResult.path,
      pathProgress: 1,
      maxDist: maxDist
    });
    state.hasOverlay = true;
    state.visitedCount = state.optimalResult.visitedCount;
    state.optimalRevealed = true;
    setInsight(
      'So sánh với BFS (Queue)',
      'Đường xanh lá là hành trình của bạn (<strong>' + history.steps +
        ' bước</strong>). Dải xanh dương là đường ngắn nhất BFS (<strong>' +
        state.optimalResult.steps + ' bước</strong>).'
    );
    updateStatsUI();
  }

  // Event Binding
  dom.diffButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (state.mode === 'animating') {
        return;
      }
      const nextSize = Number(btn.dataset.size);
      if (nextSize === state.size) {
        return;
      }
      state.size = nextSize;
      generateNewMaze(true);
    });
  });

  dom.btnNewMaze.addEventListener('click', function () {
    generateNewMaze(true);
  });

  dom.btnRestart.addEventListener('click', restartCurrentMaze);
  dom.btnUndo.addEventListener('click', performUndo);
  dom.btnRedo.addEventListener('click', performRedo);
  dom.dpadUndo.addEventListener('click', performUndo);

  dom.btnSolveBFS.addEventListener('click', function () {
    runSolverVisualization('BFS');
  });

  dom.btnSolveDFS.addEventListener('click', function () {
    runSolverVisualization('DFS');
  });

  dom.btnClearOverlay.addEventListener('click', clearOverlay);

  dom.btnCancelAnim.addEventListener('click', function () {
    cancelAnimation(false);
  });

  dom.btnSound.addEventListener('click', function () {
    const next = !audio.isEnabled();
    audio.setEnabled(next);
    MazeStorage.savePreferences({ sound: next });
    applySoundUI();
    showToast(next ? 'Đã bật âm thanh' : 'Đã tắt âm thanh');
  });

  dom.btnTheme.addEventListener('click', function () {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });

  dom.toggleAnimate.addEventListener('change', function () {
    state.animate = dom.toggleAnimate.checked;
    MazeStorage.savePreferences({ animate: state.animate });
    applyOptionsUI();
  });

  dom.speedSlider.addEventListener('input', function () {
    state.speed = Number(dom.speedSlider.value);
    MazeStorage.savePreferences({ speed: state.speed });
    applyOptionsUI();
  });

  dom.toggleLoops.addEventListener('change', function () {
    if (state.mode === 'animating') {
      dom.toggleLoops.checked = state.loops;
      return;
    }
    state.loops = dom.toggleLoops.checked;
    MazeStorage.savePreferences({ loops: state.loops });
    generateNewMaze(true);
    showToast(state.loops ? 'Mê cung có vòng lặp (nhiều lối đi)' : 'Mê cung hoàn hảo (1 lối duy nhất)');
  });

  dom.btnResetRecord.addEventListener('click', function () {
    MazeStorage.clearRecord(state.size, state.loops);
    updateRecordUI();
    showToast('Đã xóa kỷ lục mức ' + state.size + '×' + state.size);
  });

  // D-Pad controls
  const DIR_MAP = {
    up: { dr: -1, dc: 0 },
    down: { dr: 1, dc: 0 },
    left: { dr: 0, dc: -1 },
    right: { dr: 0, dc: 1 }
  };

  dom.dpadButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const delta = DIR_MAP[btn.dataset.dir];
      if (delta) {
        tryMoveDelta(delta.dr, delta.dc);
      }
    });
  });

  // Victory Modal controls
  dom.btnCloseModal.addEventListener('click', closeModal);
  dom.victoryModal.addEventListener('click', function (e) {
    if (e.target === dom.victoryModal) {
      closeModal();
    }
  });
  dom.btnCompareBFS.addEventListener('click', showBfsComparisonFromModal);
  dom.btnModalReplay.addEventListener('click', restartCurrentMaze);
  dom.btnModalNewMaze.addEventListener('click', function () {
    generateNewMaze(true);
  });

  // Keyboard Navigation & Shortcuts
  window.addEventListener('keydown', function (e) {
    const target = e.target;
    const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

    if (e.key === 'Escape') {
      if (!dom.victoryModal.classList.contains('is-hidden')) {
        closeModal();
      } else if (state.mode === 'animating') {
        cancelAnimation(false);
      }
      return;
    }

    if (isInput || e.altKey) {
      return;
    }

    const key = e.key.toLowerCase();

    // Prevent browser page scroll for arrow keys while playing
    if (
      key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright'
    ) {
      e.preventDefault();
    }

    // Undo / Redo shortcuts (with or without Ctrl/Meta)
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        performRedo();
      } else {
        performUndo();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 'y') {
      e.preventDefault();
      performRedo();
      return;
    }

    // Avoid hijacking Ctrl+R, Ctrl+N, etc.
    if (e.ctrlKey || e.metaKey) {
      return;
    }

    if (key === 'arrowup' || key === 'w') {
      tryMoveDelta(-1, 0);
    } else if (key === 'arrowdown' || key === 's') {
      tryMoveDelta(1, 0);
    } else if (key === 'arrowleft' || key === 'a') {
      tryMoveDelta(0, -1);
    } else if (key === 'arrowright' || key === 'd') {
      if (state.mode === 'playing' && dom.victoryModal.classList.contains('is-hidden')) {
        tryMoveDelta(0, 1);
      }
    } else if (key === 'z') {
      performUndo();
    } else if (key === 'y') {
      performRedo();
    } else if (key === 'r') {
      restartCurrentMaze();
    } else if (key === 'n') {
      generateNewMaze(true);
    } else if (key === 'b') {
      runSolverVisualization('BFS');
    } else if (key === 'g') {
      // Optional quick alias for DFS without conflicting with WASD 'D'
      runSolverVisualization('DFS');
    }
  });

  // Canvas pointer hover, click-to-adjacent-move, and swipe gesture
  dom.canvas.addEventListener('pointermove', function (e) {
    if (state.mode !== 'playing' || !state.maze) {
      renderer.setHoverCell(null);
      return;
    }
    const cell = renderer.clientToCell(e.clientX, e.clientY);
    if (
      cell &&
      MazeCore.areAdjacent(state.player, cell) &&
      MazeCore.isPassable(state.maze.grid, cell.row, cell.col)
    ) {
      renderer.setHoverCell(cell);
    } else {
      renderer.setHoverCell(null);
    }
  });

  dom.canvas.addEventListener('pointerleave', function () {
    renderer.setHoverCell(null);
  });

  dom.canvas.addEventListener('pointerdown', function (e) {
    state.pointerStart = { x: e.clientX, y: e.clientY };
  });

  dom.canvas.addEventListener('pointerup', function (e) {
    if (state.mode !== 'playing' || !state.maze) {
      state.pointerStart = null;
      return;
    }

    const start = state.pointerStart;
    state.pointerStart = null;

    if (start) {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= 22) {
        if (Math.abs(dx) > Math.abs(dy)) {
          tryMoveDelta(0, dx > 0 ? 1 : -1);
        } else {
          tryMoveDelta(dy > 0 ? 1 : -1, 0);
        }
        return;
      }
    }

    const cell = renderer.clientToCell(e.clientX, e.clientY);
    if (cell && MazeCore.areAdjacent(state.player, cell)) {
      tryMoveDelta(cell.row - state.player.row, cell.col - state.player.col);
    }
  });

  // Responsive HiDPI Resize handling
  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(function () {
          renderer.resize();
        })
      : null;

  if (resizeObserver) {
    resizeObserver.observe(dom.boardFrame);
  }
  window.addEventListener('resize', function () {
    renderer.resize();
  });

  // Main render & clock loop
  function frameLoop(now) {
    if (state.timerStartedAt !== null && state.mode === 'playing') {
      dom.statTime.textContent = formatClock(getElapsedMs(), false);
    }
    renderer.render(now);
    state.rafId = requestAnimationFrame(frameLoop);
  }

  // Initialization
  applyTheme(state.theme);
  applySoundUI();
  applyOptionsUI();
  renderer.resize();
  generateNewMaze(false);
  state.rafId = requestAnimationFrame(frameLoop);
})();
