/**
 * Game — Main game controller
 * Orchestrates board logic, rendering, animations, and state management
 */
const Game = (() => {
  let canvas;
  let animFrameId = null;
  let state = 'idle'; // idle, selected, swapping, matching, falling, gameover
  let selectedCell = null;
  let currentLevel = 1;
  let score = 0;
  let movesLeft = 30;
  let targetScore = 500;
  let comboCount = 0;
  let maxCombo = 0;
  let gemsDestroyed = 0;
  let sessionId = null;
  let playerId = null;
  let boardConfig = {};

  // Animation queues
  let swapAnim = null;
  let swapAnimProgress = 0;
  let cascadeQueue = [];
  let isProcessing = false;

  // Timing
  let lastTime = 0;
  const SWAP_DURATION = 180; // ms
  const FALL_DELAY = 60;
  const MATCH_DELAY = 200;

  let onGameOver = null;

  function init(canvasEl, callbacks = {}) {
    canvas = canvasEl;
    Renderer.init(canvas);
    onGameOver = callbacks.onGameOver || null;

    // Input handling
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);

    // Prevent context menu on canvas
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  let pointerDown = false;
  let pointerStartCell = null;

  function handlePointerDown(e) {
    if (isProcessing || state === 'gameover') return;
    e.preventDefault();

    const cell = Renderer.getCellFromPixel(e.clientX, e.clientY);
    if (!cell) return;

    pointerDown = true;
    pointerStartCell = cell;

    if (state === 'idle') {
      selectCell(cell);
    } else if (state === 'selected') {
      if (selectedCell && Board.isAdjacent(selectedCell.r, selectedCell.c, cell.r, cell.c)) {
        trySwap(selectedCell, cell);
      } else {
        selectCell(cell);
      }
    }
  }

  function handlePointerMove(e) {
    if (!pointerDown || !pointerStartCell || isProcessing) return;
    e.preventDefault();

    const cell = Renderer.getCellFromPixel(e.clientX, e.clientY);
    if (!cell) return;

    if (cell.r !== pointerStartCell.r || cell.c !== pointerStartCell.c) {
      if (Board.isAdjacent(pointerStartCell.r, pointerStartCell.c, cell.r, cell.c)) {
        selectCell(pointerStartCell);
        trySwap(pointerStartCell, cell);
        pointerDown = false;
        pointerStartCell = null;
      }
    }
  }

  function handlePointerUp(e) {
    pointerDown = false;
    pointerStartCell = null;
  }

  function selectCell(cell) {
    selectedCell = cell;
    state = 'selected';
    Renderer.setSelected(cell);
    Renderer.clearHint();
    Audio.select();
  }

  function deselectCell() {
    selectedCell = null;
    state = 'idle';
    Renderer.setSelected(null);
  }

  async function trySwap(from, to) {
    if (isProcessing) return;
    isProcessing = true;
    state = 'swapping';
    Renderer.setSelected(null);
    Renderer.clearHint();

    Audio.swap();

    // Animate swap
    Board.swap(from.r, from.c, to.r, to.c);
    await animateSwap(from, to);

    // Check for matches
    const matches = Board.findMatches();
    if (matches.length > 0) {
      movesLeft--;
      updateHUD();
      comboCount = 0;
      await processCascade();

      // Save state to backend
      saveState();

      // Check game over conditions
      if (movesLeft <= 0 || score >= targetScore) {
        endGame();
      } else if (!Board.hasValidMoves()) {
        // Shuffle if no valid moves
        Board.shuffle();
        while (Board.findMatches().length > 0) {
          Board.shuffle();
        }
      }
    } else {
      // Invalid swap — reverse
      Audio.invalid();
      Board.undoSwap(from.r, from.c, to.r, to.c);
      await animateSwap(to, from);
      canvas.classList.add('shake');
      setTimeout(() => canvas.classList.remove('shake'), 400);
    }

    deselectCell();
    isProcessing = false;
  }

  function animateSwap(from, to) {
    return new Promise(resolve => {
      swapAnim = { from, to, progress: 0 };
      const startTime = performance.now();

      function step(now) {
        const elapsed = now - startTime;
        swapAnim.progress = Math.min(elapsed / SWAP_DURATION, 1);
        // Ease out
        swapAnim.progress = 1 - Math.pow(1 - swapAnim.progress, 3);

        if (elapsed >= SWAP_DURATION) {
          swapAnim = null;
          resolve();
          return;
        }
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  async function processCascade() {
    let iterations = 0;
    const maxIterations = 50; // safety net

    while (iterations < maxIterations) {
      const matches = Board.findMatches();
      if (matches.length === 0) break;

      comboCount++;
      if (comboCount > maxCombo) maxCombo = comboCount;

      // Process and destroy
      const result = Board.processMatches(matches);
      const comboMultiplier = 1 + (comboCount - 1) * 0.5;
      const roundScore = Math.floor(result.score * comboMultiplier);
      score += roundScore;
      gemsDestroyed += result.destroyed.length;

      // Visual effects
      for (const d of result.destroyed) {
        Renderer.addDestroyEffect(d.r, d.c, d.type);
      }

      // Score popup at center of destroyed gems
      if (result.destroyed.length > 0) {
        const avgR = result.destroyed.reduce((s, d) => s + d.r, 0) / result.destroyed.length;
        const avgC = result.destroyed.reduce((s, d) => s + d.c, 0) / result.destroyed.length;
        Renderer.addScorePopup(avgR, avgC, roundScore, comboCount);
      }

      // Audio
      if (comboCount <= 1) {
        Audio.match(0);
      } else {
        Audio.cascade(comboCount);
      }

      // Show combo popup
      if (comboCount >= 2) {
        showComboPopup(comboCount);
      }

      if (result.specialCreated.length > 0) {
        Audio.special();
      }

      updateHUD();

      // Wait for destroy effect
      await delay(MATCH_DELAY);

      // Apply gravity
      Board.applyGravity();

      // Wait for fall animation
      await delay(FALL_DELAY * Board.rows);

      iterations++;
    }
  }

  function showComboPopup(combo) {
    const popup = document.getElementById('combo-popup');
    const labels = ['', '', 'Double!', 'Triple!', 'QUAD!', 'PENTA!', 'MEGA!', 'ULTRA!', 'INSANE!'];
    popup.textContent = `${combo}x ${labels[Math.min(combo, labels.length - 1)] || 'GODLIKE!'}`;
    popup.classList.remove('hidden', 'show');
    // Force reflow
    void popup.offsetWidth;
    popup.classList.add('show');
    setTimeout(() => {
      popup.classList.remove('show');
      popup.classList.add('hidden');
    }, 800);
  }

  function updateHUD() {
    document.getElementById('hud-score').textContent = score.toLocaleString();
    document.getElementById('hud-target').textContent = `/ ${targetScore.toLocaleString()}`;
    document.getElementById('hud-moves').textContent = movesLeft;
    document.getElementById('hud-combo').textContent = comboCount;
    document.getElementById('hud-level').textContent = currentLevel;
    document.getElementById('hud-gems').textContent = gemsDestroyed;
    document.getElementById('hud-best-combo').textContent = maxCombo;

    // Update score ring
    const progress = Math.min(score / targetScore, 1);
    const circumference = 2 * Math.PI * 54;
    const offset = circumference * (1 - progress);
    const ring = document.getElementById('score-ring-fill');
    if (ring) {
      ring.style.strokeDashoffset = offset;
    }

    // Color moves if low
    const movesEl = document.getElementById('hud-moves');
    if (movesLeft <= 5) {
      movesEl.style.color = '#ff4466';
    } else if (movesLeft <= 10) {
      movesEl.style.color = '#ffcc33';
    } else {
      movesEl.style.color = '#4ca8ff';
    }
  }

  function endGame() {
    state = 'gameover';
    const won = score >= targetScore;

    if (won) {
      Audio.levelWin();
    } else {
      Audio.levelFail();
    }

    // Complete session on backend
    if (sessionId) {
      API.completeSession(sessionId, {
        score,
        moves_used: boardConfig.maxMoves - movesLeft,
        max_combo: maxCombo,
        gems_destroyed: gemsDestroyed,
      }).catch(err => console.error('Failed to complete session:', err));
    }

    if (onGameOver) {
      setTimeout(() => {
        onGameOver({
          won,
          score,
          targetScore,
          level: currentLevel,
          maxCombo,
          gemsDestroyed,
          movesUsed: boardConfig.maxMoves - movesLeft,
        });
      }, 600);
    }
  }

  async function saveState() {
    if (!sessionId) return;
    try {
      await API.updateSession(sessionId, {
        score,
        moves_left: movesLeft,
        board_state: Board.getState(),
        combo_max: maxCombo,
        gems_destroyed: gemsDestroyed,
      });
    } catch (err) {
      console.error('Failed to save state:', err);
    }
  }

  function showHint() {
    if (isProcessing || state === 'gameover') return;
    const hint = Board.findHint();
    if (hint) {
      Renderer.setHint(hint);
      Audio.click();
    }
  }

  // ========== Game Loop ==========

  function startLoop() {
    if (animFrameId) cancelAnimationFrame(animFrameId);

    function loop(now) {
      const dt = now - lastTime;
      lastTime = now;

      Renderer.drawBoard(Board.grid, swapAnim);
      animFrameId = requestAnimationFrame(loop);
    }

    lastTime = performance.now();
    animFrameId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  // ========== Public API ==========

  async function startLevel(level, pId, config = {}) {
    playerId = pId;
    currentLevel = level;
    score = 0;
    comboCount = 0;
    maxCombo = 0;
    gemsDestroyed = 0;
    isProcessing = false;

    boardConfig = {
      width: config.grid_width || 8,
      height: config.grid_height || 8,
      gemTypes: config.gem_types || Math.min(7, 5 + Math.floor((level - 1) / 4)),
      specialChance: config.special_gem_chance || 0,
      maxMoves: config.maxMoves || 30,
    };

    targetScore = config.target_score || 500 + (level - 1) * 400;
    movesLeft = boardConfig.maxMoves;

    // Create session on backend
    try {
      const session = await API.createSession(playerId, level);
      sessionId = session.id;
      if (session.config) {
        boardConfig.width = session.config.grid_width || boardConfig.width;
        boardConfig.height = session.config.grid_height || boardConfig.height;
        boardConfig.gemTypes = session.config.gem_types || boardConfig.gemTypes;
        boardConfig.specialChance = session.config.special_gem_chance || boardConfig.specialChance;
      }
      targetScore = session.target_score || targetScore;
      movesLeft = session.moves_left || movesLeft;
      boardConfig.maxMoves = movesLeft;
    } catch (err) {
      console.error('Failed to create session, playing offline:', err);
      sessionId = null;
    }

    Board.init(boardConfig);

    // Ensure no initial matches (clean start)
    while (Board.findMatches().length > 0) {
      Board.init(boardConfig);
    }

    Renderer.resize(boardConfig.width, boardConfig.height);
    state = 'idle';
    updateHUD();
    startLoop();
  }

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function destroy() {
    stopLoop();
    if (canvas) {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
    }
  }

  return {
    init,
    startLevel,
    showHint,
    stopLoop,
    destroy,
    get state() { return state; },
    get score() { return score; },
    get level() { return currentLevel; },
  };
})();
