/**
 * Renderer — Canvas rendering engine for the Match-3 board
 * Handles drawing gems, animations, effects, and interactions
 */
const Renderer = (() => {
  let canvas, ctx;
  let cellSize = 60;
  let padding = 4;
  let boardOffsetX = 0;
  let boardOffsetY = 0;
  let boardCols = 8;
  let boardRows = 8;

  // Visual gem definitions
  const GEM_VISUALS = {
    red:    { color: '#ff4466', glow: '#ff446688', icon: '♦', gradient: ['#ff6688', '#cc2244'] },
    blue:   { color: '#4488ff', glow: '#4488ff88', icon: '◆', gradient: ['#66aaff', '#2266dd'] },
    green:  { color: '#44dd88', glow: '#44dd8888', icon: '●', gradient: ['#66ffaa', '#22bb66'] },
    yellow: { color: '#ffcc33', glow: '#ffcc3388', icon: '★', gradient: ['#ffdd66', '#ddaa11'] },
    purple: { color: '#aa55ff', glow: '#aa55ff88', icon: '▲', gradient: ['#cc77ff', '#8833dd'] },
    orange: { color: '#ff8833', glow: '#ff883388', icon: '■', gradient: ['#ffaa55', '#dd6611'] },
    cyan:   { color: '#33ddee', glow: '#33ddee88', icon: '⬟', gradient: ['#55ffff', '#11bbcc'] },
  };

  // Animation state
  let animations = [];
  let selectedCell = null;
  let hintCells = null;
  let hintTimer = 0;
  let destroyEffects = [];
  let scorePopups = [];

  // SVG gradient for score ring
  let scoreGradientInjected = false;

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    injectScoreGradient();
  }

  function injectScoreGradient() {
    if (scoreGradientInjected) return;
    const svg = document.querySelector('.score-ring-svg');
    if (!svg) return;
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const grad = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
    grad.setAttribute('id', 'score-gradient');
    grad.setAttribute('x1', '0%'); grad.setAttribute('y1', '0%');
    grad.setAttribute('x2', '100%'); grad.setAttribute('y2', '100%');
    const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop1.setAttribute('offset', '0%'); stop1.setAttribute('stop-color', '#7c5cff');
    const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop2.setAttribute('offset', '100%'); stop2.setAttribute('stop-color', '#ff5ca0');
    grad.appendChild(stop1); grad.appendChild(stop2);
    defs.appendChild(grad);
    svg.prepend(defs);
    scoreGradientInjected = true;
  }

  function resize(cols, rows) {
    boardCols = cols;
    boardRows = rows;

    const container = canvas.parentElement;
    const maxW = container.clientWidth - 16;
    const maxH = container.clientHeight - 16;

    cellSize = Math.floor(Math.min(maxW / cols, maxH / rows));
    cellSize = Math.min(cellSize, 72); // cap size

    const totalW = cols * cellSize;
    const totalH = rows * cellSize;

    canvas.width = totalW;
    canvas.height = totalH;
    canvas.style.width = totalW + 'px';
    canvas.style.height = totalH + 'px';

    boardOffsetX = 0;
    boardOffsetY = 0;
  }

  function getCellFromPixel(x, y) {
    const rect = canvas.getBoundingClientRect();
    const px = x - rect.left;
    const py = y - rect.top;
    const c = Math.floor((px - boardOffsetX) / cellSize);
    const r = Math.floor((py - boardOffsetY) / cellSize);
    if (r < 0 || r >= boardRows || c < 0 || c >= boardCols) return null;
    return { r, c };
  }

  function setSelected(cell) {
    selectedCell = cell;
  }

  function setHint(cells) {
    hintCells = cells;
    hintTimer = 0;
  }

  function clearHint() {
    hintCells = null;
  }

  function addDestroyEffect(r, c, type) {
    const visual = GEM_VISUALS[type] || GEM_VISUALS.red;
    const cx = boardOffsetX + c * cellSize + cellSize / 2;
    const cy = boardOffsetY + r * cellSize + cellSize / 2;

    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 / 8) * i + Math.random() * 0.5;
      const speed = 2 + Math.random() * 4;
      destroyEffects.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 4,
        color: visual.color,
        alpha: 1,
        life: 30 + Math.random() * 20,
      });
    }
  }

  function addScorePopup(r, c, score, combo) {
    const cx = boardOffsetX + c * cellSize + cellSize / 2;
    const cy = boardOffsetY + r * cellSize + cellSize / 2;
    scorePopups.push({
      x: cx, y: cy,
      text: `+${score}`,
      combo,
      alpha: 1,
      life: 50,
      vy: -1.5,
    });
  }

  // ========== Drawing Functions ==========

  function drawBoard(boardGrid, swapAnim = null) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw background tiles
    for (let r = 0; r < boardRows; r++) {
      for (let c = 0; c < boardCols; c++) {
        const x = boardOffsetX + c * cellSize;
        const y = boardOffsetY + r * cellSize;
        const isLight = (r + c) % 2 === 0;
        ctx.fillStyle = isLight ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(x, y, cellSize, cellSize);
      }
    }

    // Draw gems
    for (let r = 0; r < boardRows; r++) {
      for (let c = 0; c < boardCols; c++) {
        const gem = boardGrid[r] && boardGrid[r][c];
        if (!gem) continue;

        let drawX = boardOffsetX + c * cellSize;
        let drawY = boardOffsetY + r * cellSize;
        let scale = 1;
        let alpha = 1;

        // Check if this gem is part of a swap animation
        if (swapAnim) {
          const { from, to, progress } = swapAnim;
          if (r === from.r && c === from.c) {
            drawX = boardOffsetX + (from.c + (to.c - from.c) * progress) * cellSize;
            drawY = boardOffsetY + (from.r + (to.r - from.r) * progress) * cellSize;
          } else if (r === to.r && c === to.c) {
            drawX = boardOffsetX + (to.c + (from.c - to.c) * progress) * cellSize;
            drawY = boardOffsetY + (to.r + (from.r - to.r) * progress) * cellSize;
          }
        }

        // Selected highlight
        if (selectedCell && selectedCell.r === r && selectedCell.c === c) {
          scale = 1.1;
          const visual = GEM_VISUALS[gem.type];
          if (visual) {
            ctx.save();
            ctx.strokeStyle = visual.color;
            ctx.lineWidth = 3;
            ctx.shadowColor = visual.glow;
            ctx.shadowBlur = 15;
            const inset = padding - 1;
            ctx.strokeRect(drawX + inset, drawY + inset, cellSize - inset * 2, cellSize - inset * 2);
            ctx.restore();
          }
        }

        // Hint glow
        if (hintCells) {
          hintTimer += 0.01;
          const glowAlpha = 0.3 + Math.sin(hintTimer * 5) * 0.2;
          if ((hintCells.r1 === r && hintCells.c1 === c) || (hintCells.r2 === r && hintCells.c2 === c)) {
            ctx.save();
            ctx.fillStyle = `rgba(255, 255, 255, ${glowAlpha})`;
            ctx.fillRect(drawX + padding, drawY + padding, cellSize - padding * 2, cellSize - padding * 2);
            ctx.restore();
          }
        }

        drawGem(ctx, gem, drawX, drawY, cellSize, padding, scale, alpha);
      }
    }

    // Draw destroy effects
    updateAndDrawEffects();

    // Draw score popups
    updateAndDrawPopups();
  }

  function drawGem(ctx, gem, x, y, size, pad, scale = 1, alpha = 1) {
    const visual = GEM_VISUALS[gem.type];
    if (!visual) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    const cx = x + size / 2;
    const cy = y + size / 2;
    const gemSize = (size - pad * 2) * scale;
    const half = gemSize / 2;

    // Gem background with gradient
    const grad = ctx.createLinearGradient(cx - half, cy - half, cx + half, cy + half);
    grad.addColorStop(0, visual.gradient[0]);
    grad.addColorStop(1, visual.gradient[1]);

    ctx.fillStyle = grad;
    ctx.shadowColor = visual.glow;
    ctx.shadowBlur = 8;

    // Draw rounded rectangle
    const r = half * 0.3;
    ctx.beginPath();
    ctx.moveTo(cx - half + r, cy - half);
    ctx.lineTo(cx + half - r, cy - half);
    ctx.arcTo(cx + half, cy - half, cx + half, cy - half + r, r);
    ctx.lineTo(cx + half, cy + half - r);
    ctx.arcTo(cx + half, cy + half, cx + half - r, cy + half, r);
    ctx.lineTo(cx - half + r, cy + half);
    ctx.arcTo(cx - half, cy + half, cx - half, cy + half - r, r);
    ctx.lineTo(cx - half, cy - half + r);
    ctx.arcTo(cx - half, cy - half, cx - half + r, cy - half, r);
    ctx.closePath();
    ctx.fill();

    // Highlight shine
    ctx.shadowBlur = 0;
    const shineGrad = ctx.createLinearGradient(cx - half, cy - half, cx, cy);
    shineGrad.addColorStop(0, 'rgba(255,255,255,0.35)');
    shineGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shineGrad;
    ctx.fill();

    // Draw icon
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `${Math.floor(gemSize * 0.45)}px "Outfit", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(visual.icon, cx, cy + 1);

    // Special gem indicators
    if (gem.special === Board.SPECIAL.BOMB) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, half * 0.8, 0, Math.PI * 2);
      ctx.stroke();
      // Inner ring
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, half * 0.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (gem.special === Board.SPECIAL.LIGHTNING) {
      ctx.strokeStyle = '#ffee00';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ffee00';
      ctx.shadowBlur = 10;
      // Draw lightning bolt
      ctx.beginPath();
      ctx.moveTo(cx - 3, cy - half * 0.6);
      ctx.lineTo(cx + 2, cy - 2);
      ctx.lineTo(cx - 2, cy + 2);
      ctx.lineTo(cx + 3, cy + half * 0.6);
      ctx.stroke();
    } else if (gem.special === Board.SPECIAL.STAR) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 15;
      ctx.font = `${Math.floor(gemSize * 0.35)}px "Outfit", sans-serif`;
      ctx.fillText('✦', cx, cy - half * 0.35);
    }

    ctx.restore();
  }

  function updateAndDrawEffects() {
    for (let i = destroyEffects.length - 1; i >= 0; i--) {
      const e = destroyEffects[i];
      e.x += e.vx;
      e.y += e.vy;
      e.vy += 0.15; // gravity
      e.alpha -= 1 / e.life;
      e.size *= 0.97;

      if (e.alpha <= 0) {
        destroyEffects.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = e.alpha;
      ctx.fillStyle = e.color;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function updateAndDrawPopups() {
    for (let i = scorePopups.length - 1; i >= 0; i--) {
      const p = scorePopups[i];
      p.y += p.vy;
      p.alpha -= 1 / p.life;

      if (p.alpha <= 0) {
        scorePopups.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.combo > 1 ? '#ffc940' : '#ffffff';
      ctx.font = `bold ${14 + p.combo * 2}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 4;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  function hasActiveEffects() {
    return destroyEffects.length > 0 || scorePopups.length > 0;
  }

  return {
    init,
    resize,
    getCellFromPixel,
    setSelected,
    setHint,
    clearHint,
    addDestroyEffect,
    addScorePopup,
    drawBoard,
    hasActiveEffects,
    get cellSize() { return cellSize; },
  };
})();
