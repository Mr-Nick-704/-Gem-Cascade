/**
 * App — Main application controller
 * Handles screen navigation, player management, and UI binding
 */
(function () {
  'use strict';

  // State
  let player = null;
  let levels = [];
  let currentLevel = 1;

  // DOM refs
  const screens = {
    welcome: document.getElementById('screen-welcome'),
    levels: document.getElementById('screen-levels'),
    game: document.getElementById('screen-game'),
  };

  const modals = {
    result: document.getElementById('modal-result'),
    leaderboard: document.getElementById('modal-leaderboard'),
  };

  // ========== Screen Management ==========

  function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    if (screens[name]) screens[name].classList.add('active');
  }

  function showModal(name) {
    if (modals[name]) modals[name].classList.remove('hidden');
  }

  function hideModal(name) {
    if (modals[name]) modals[name].classList.add('hidden');
  }

  // ========== Welcome Screen ==========

  function initWelcome() {
    // Init particles
    const bgCanvas = document.getElementById('bg-particles');
    if (bgCanvas) {
      Particles.init(bgCanvas);
      Particles.start();
    }

    // Check for saved player
    const savedId = localStorage.getItem('match3_player_id');
    const savedName = localStorage.getItem('match3_player_name');
    if (savedName) {
      document.getElementById('player-name-input').value = savedName;
    }

    // Start button
    document.getElementById('btn-start-game').addEventListener('click', async () => {
      const nameInput = document.getElementById('player-name-input');
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.focus();
        nameInput.style.borderColor = '#ff4466';
        setTimeout(() => nameInput.style.borderColor = '', 1500);
        return;
      }

      Audio.click();

      try {
        // Try to use existing player or create new
        if (savedId) {
          try {
            player = await API.getPlayer(savedId);
          } catch {
            player = await API.createPlayer(name);
          }
        } else {
          player = await API.createPlayer(name);
        }

        localStorage.setItem('match3_player_id', player.id);
        localStorage.setItem('match3_player_name', player.name);

        await loadLevels();
        showLevelSelect();
      } catch (err) {
        console.error('Failed to create/get player:', err);
        // Offline mode
        player = { id: 'offline', name, total_score: 0, highest_level: 1 };
        await loadLevels();
        showLevelSelect();
      }
    });

    // Resume button
    document.getElementById('btn-resume-game').addEventListener('click', () => {
      Audio.click();
      // TODO: implement session resume
    });

    // Enter key on name input
    document.getElementById('player-name-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        document.getElementById('btn-start-game').click();
      }
    });

    // Leaderboard button
    document.getElementById('btn-show-leaderboard').addEventListener('click', () => {
      Audio.click();
      showLeaderboard();
    });
  }

  // ========== Level Select ==========

  async function loadLevels() {
    try {
      levels = await API.getLevels();
    } catch {
      // Fallback levels
      levels = [];
      for (let i = 1; i <= 15; i++) {
        levels.push({
          level: i,
          target_score: 500 + (i - 1) * 400,
          max_moves: Math.max(16, 30 - i),
          grid_width: i >= 13 ? 9 : 8,
          grid_height: i >= 13 ? 9 : 8,
          gem_types: Math.min(7, 5 + Math.floor((i - 1) / 4)),
          special_gem_chance: Math.min(0.18, (i - 1) * 0.02),
          description: `Level ${i}`,
        });
      }
    }
  }

  function showLevelSelect() {
    Particles.stop();
    showScreen('levels');

    document.getElementById('level-player-name').textContent = player.name;
    document.getElementById('level-player-score').textContent = (player.total_score || 0).toLocaleString();

    const grid = document.getElementById('level-grid');
    grid.innerHTML = '';

    const highestUnlocked = player.highest_level || 1;

    for (const lvl of levels) {
      const card = document.createElement('div');
      card.className = 'level-card';
      if (lvl.level > highestUnlocked) card.classList.add('locked');

      card.innerHTML = `
        <div class="level-num">${lvl.level}</div>
        <div class="level-stars">${lvl.level <= highestUnlocked ? getStarsDisplay(lvl.level) : '🔒'}</div>
        <div class="level-target">${lvl.target_score.toLocaleString()}</div>
      `;

      if (lvl.level <= highestUnlocked) {
        card.addEventListener('click', () => {
          Audio.click();
          startGame(lvl.level);
        });
      }

      grid.appendChild(card);
    }
  }

  function getStarsDisplay(level) {
    // Could be enhanced with actual earned stars from backend
    return '⭐'.repeat(0) || '○ ○ ○';
  }

  // ========== Game ==========

  function startGame(level) {
    currentLevel = level;
    showScreen('game');

    const levelConfig = levels.find(l => l.level === level) || {};

    Game.init(document.getElementById('game-canvas'), {
      onGameOver: handleGameOver,
    });

    Game.startLevel(level, player.id, {
      grid_width: levelConfig.grid_width || 8,
      grid_height: levelConfig.grid_height || 8,
      gem_types: levelConfig.gem_types || 5,
      special_gem_chance: levelConfig.special_gem_chance || 0,
      target_score: levelConfig.target_score || 500,
      maxMoves: levelConfig.max_moves || 30,
    });
  }

  function handleGameOver(result) {
    const { won, score, targetScore, maxCombo, gemsDestroyed } = result;

    // Update result modal
    document.getElementById('result-title').textContent = won ? '🎉 Level Complete!' : '💔 Out of Moves!';
    document.getElementById('result-score').textContent = score.toLocaleString();
    document.getElementById('result-combo').textContent = maxCombo;
    document.getElementById('result-gems').textContent = gemsDestroyed;

    // Stars
    const starsEl = document.getElementById('result-stars');
    let stars = 0;
    if (won) {
      const ratio = score / targetScore;
      if (ratio >= 2.0) stars = 3;
      else if (ratio >= 1.5) stars = 2;
      else stars = 1;
    }

    starsEl.innerHTML = '';
    for (let i = 1; i <= 3; i++) {
      const star = document.createElement('span');
      star.className = 'star' + (i <= stars ? ' earned' : '');
      star.textContent = '⭐';
      star.style.animationDelay = `${i * 0.2}s`;
      starsEl.appendChild(star);
    }

    // Show/hide next level button
    const nextBtn = document.getElementById('btn-next-level');
    if (won) {
      nextBtn.style.display = '';
      nextBtn.textContent = `Level ${currentLevel + 1} →`;
    } else {
      nextBtn.style.display = 'none';
    }

    // Refresh player data
    if (player.id !== 'offline') {
      API.getPlayer(player.id).then(p => {
        player = p;
      }).catch(() => {});
    } else if (won) {
      player.highest_level = Math.max(player.highest_level || 1, currentLevel + 1);
    }

    showModal('result');
  }

  // ========== Leaderboard ==========

  async function showLeaderboard() {
    showModal('leaderboard');
    const list = document.getElementById('leaderboard-list');
    list.innerHTML = '<p class="leaderboard-empty">Loading...</p>';

    try {
      const data = await API.getLeaderboard(20);
      if (!data || data.length === 0) {
        list.innerHTML = '<p class="leaderboard-empty">No scores yet. Be the first!</p>';
        return;
      }

      list.innerHTML = data.map((entry, i) => `
        <div class="leaderboard-entry">
          <span class="lb-rank lb-rank-${i + 1}">#${i + 1}</span>
          <div class="lb-info">
            <div class="lb-name">${escapeHtml(entry.name)}</div>
            <div class="lb-details">Level ${entry.highest_level || 1} • ${entry.games_played || 0} games</div>
          </div>
          <span class="lb-score">${(entry.total_score || 0).toLocaleString()}</span>
        </div>
      `).join('');
    } catch {
      list.innerHTML = '<p class="leaderboard-empty">Could not load leaderboard.</p>';
    }
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ========== Navigation Buttons ==========

  function initNavigation() {
    // Back to welcome from levels
    document.getElementById('btn-back-welcome').addEventListener('click', () => {
      Audio.click();
      showScreen('welcome');
      Particles.start();
    });

    // Back to levels from game
    document.getElementById('btn-back-levels').addEventListener('click', () => {
      Audio.click();
      Game.stopLoop();
      showLevelSelect();
    });

    // Hint button
    document.getElementById('btn-hint').addEventListener('click', () => {
      Game.showHint();
    });

    // Result modal buttons
    document.getElementById('btn-next-level').addEventListener('click', () => {
      Audio.click();
      hideModal('result');
      startGame(currentLevel + 1);
    });

    document.getElementById('btn-retry').addEventListener('click', () => {
      Audio.click();
      hideModal('result');
      startGame(currentLevel);
    });

    document.getElementById('btn-result-menu').addEventListener('click', () => {
      Audio.click();
      hideModal('result');
      Game.stopLoop();
      showLevelSelect();
    });

    // Leaderboard close
    document.getElementById('btn-close-leaderboard').addEventListener('click', () => {
      Audio.click();
      hideModal('leaderboard');
    });

    // Close modals by clicking overlay
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', () => {
        overlay.parentElement.classList.add('hidden');
      });
    });
  }

  // ========== Resize Handler ==========

  function initResize() {
    let resizeTimeout;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        if (screens.game.classList.contains('active')) {
          Renderer.resize(Board.cols, Board.rows);
        }
      }, 200);
    });
  }

  // ========== Init ==========

  function boot() {
    initWelcome();
    initNavigation();
    initResize();
  }

  // Start when DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
