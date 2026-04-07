/**
 * Board — Core Match-3 game logic engine
 * Handles grid state, matching, cascading, special gems, scoring
 */
const Board = (() => {
  // Gem types
  const GEM_TYPES = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'cyan'];

  // Special gem types
  const SPECIAL = {
    NONE: 0,
    BOMB: 1,       // Destroys 3x3 area (match 4)
    LIGHTNING: 2,  // Destroys entire row or column (match 5 in line)
    STAR: 3,       // Destroys all of one color (L/T shape)
  };

  let grid = [];      // 2D array of { type, special, id }
  let cols = 8;
  let rows = 8;
  let numTypes = 5;
  let specialChance = 0;
  let nextId = 1;
  let rng = Math.random;

  function createGem(type, special = SPECIAL.NONE) {
    return { type, special, id: nextId++, falling: false, newGem: false };
  }

  function randomType() {
    return GEM_TYPES[Math.floor(rng() * numTypes)];
  }

  /**
   * Initialize a new board with no initial matches
   */
  function init(config = {}) {
    cols = config.width || 8;
    rows = config.height || 8;
    numTypes = config.gemTypes || 5;
    specialChance = config.specialChance || 0;
    nextId = 1;

    grid = [];
    for (let r = 0; r < rows; r++) {
      grid[r] = [];
      for (let c = 0; c < cols; c++) {
        let type;
        // Avoid creating initial matches
        do {
          type = randomType();
        } while (
          (c >= 2 && grid[r][c - 1].type === type && grid[r][c - 2].type === type) ||
          (r >= 2 && grid[r - 1][c].type === type && grid[r - 2][c].type === type)
        );
        grid[r][c] = createGem(type);
      }
    }

    return getState();
  }

  /**
   * Load board from saved state
   */
  function loadState(state) {
    cols = state.cols;
    rows = state.rows;
    numTypes = state.numTypes || 5;
    specialChance = state.specialChance || 0;
    grid = state.grid.map(row => row.map(cell => ({
      ...cell,
      falling: false,
      newGem: false,
    })));
    nextId = state.nextId || 1000;
    return getState();
  }

  function getState() {
    return {
      grid: grid.map(row => row.map(cell => ({ ...cell }))),
      cols,
      rows,
      numTypes,
      specialChance,
      nextId,
    };
  }

  function getCell(r, c) {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return null;
    return grid[r][c];
  }

  function isAdjacent(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }

  /**
   * Swap two gems. Returns swap info.
   */
  function swap(r1, c1, r2, c2) {
    if (!isAdjacent(r1, c1, r2, c2)) return null;
    if (!grid[r1] || !grid[r1][c1] || !grid[r2] || !grid[r2][c2]) return null;

    const temp = grid[r1][c1];
    grid[r1][c1] = grid[r2][c2];
    grid[r2][c2] = temp;

    return { from: { r: r1, c: c1 }, to: { r: r2, c: c2 } };
  }

  /**
   * Undo a swap
   */
  function undoSwap(r1, c1, r2, c2) {
    swap(r1, c1, r2, c2);
  }

  /**
   * Find all matches on the board
   * Returns array of match objects: { cells: [{r,c}], type, special }
   */
  function findMatches() {
    const matches = [];
    const visited = Array.from({ length: rows }, () => Array(cols).fill(false));

    // Check horizontal matches
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        const type = grid[r][c].type;
        let end = c + 1;
        while (end < cols && grid[r][end].type === type) end++;
        const len = end - c;
        if (len >= 3) {
          const cells = [];
          for (let i = c; i < end; i++) cells.push({ r, c: i });
          
          let special = SPECIAL.NONE;
          if (len === 4) special = SPECIAL.BOMB;
          if (len >= 5) special = SPECIAL.LIGHTNING;

          matches.push({ cells, type, special, direction: 'horizontal' });
        }
        c = end;
      }
    }

    // Check vertical matches
    for (let c = 0; c < cols; c++) {
      let r = 0;
      while (r < rows) {
        const type = grid[r][c].type;
        let end = r + 1;
        while (end < rows && grid[end][c].type === type) end++;
        const len = end - r;
        if (len >= 3) {
          const cells = [];
          for (let i = r; i < end; i++) cells.push({ r: i, c });

          let special = SPECIAL.NONE;
          if (len === 4) special = SPECIAL.BOMB;
          if (len >= 5) special = SPECIAL.LIGHTNING;

          matches.push({ cells, type, special, direction: 'vertical' });
        }
        r = end;
      }
    }

    // Detect L/T shapes (intersecting horizontal + vertical = STAR)
    for (let i = 0; i < matches.length; i++) {
      for (let j = i + 1; j < matches.length; j++) {
        if (matches[i].type !== matches[j].type) continue;
        const hasOverlap = matches[i].cells.some(a =>
          matches[j].cells.some(b => a.r === b.r && a.c === b.c)
        );
        if (hasOverlap && matches[i].direction !== matches[j].direction) {
          matches[i].special = SPECIAL.STAR;
          matches[j].special = SPECIAL.STAR;
        }
      }
    }

    return matches;
  }

  /**
   * Process matches: remove gems, apply special effects
   * Returns { destroyed: [{r, c, type, special}], specialCreated: [{r, c, gem}], score }
   */
  function processMatches(matches) {
    const destroyed = new Map(); // key: "r,c" => { r, c, type, special }
    let score = 0;
    const specialsToCreate = [];

    for (const match of matches) {
      // Determine where to place special gem (middle of match)
      const midIdx = Math.floor(match.cells.length / 2);
      const specialPos = match.cells[midIdx];

      for (const cell of match.cells) {
        const key = `${cell.r},${cell.c}`;
        if (!destroyed.has(key)) {
          const gem = grid[cell.r][cell.c];
          destroyed.set(key, { r: cell.r, c: cell.c, type: gem.type, special: gem.special });

          // If the destroyed gem itself is special, trigger its effect
          if (gem.special === SPECIAL.BOMB) {
            // Destroy 3x3 area
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                const nr = cell.r + dr;
                const nc = cell.c + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                  const k = `${nr},${nc}`;
                  if (!destroyed.has(k)) {
                    destroyed.set(k, { r: nr, c: nc, type: grid[nr][nc].type, special: grid[nr][nc].special });
                  }
                }
              }
            }
            score += 50;
          } else if (gem.special === SPECIAL.LIGHTNING) {
            // Destroy entire row and column
            for (let i = 0; i < cols; i++) {
              const k = `${cell.r},${i}`;
              if (!destroyed.has(k)) {
                destroyed.set(k, { r: cell.r, c: i, type: grid[cell.r][i].type, special: grid[cell.r][i].special });
              }
            }
            for (let i = 0; i < rows; i++) {
              const k = `${i},${cell.c}`;
              if (!destroyed.has(k)) {
                destroyed.set(k, { r: i, c: cell.c, type: grid[i][cell.c].type, special: grid[i][cell.c].special });
              }
            }
            score += 100;
          } else if (gem.special === SPECIAL.STAR) {
            // Destroy all gems of this type
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                if (grid[r][c].type === gem.type) {
                  const k = `${r},${c}`;
                  if (!destroyed.has(k)) {
                    destroyed.set(k, { r, c, type: grid[r][c].type, special: grid[r][c].special });
                  }
                }
              }
            }
            score += 200;
          }
        }
      }

      // Create special gem from the match
      if (match.special !== SPECIAL.NONE) {
        specialsToCreate.push({ r: specialPos.r, c: specialPos.c, special: match.special, type: match.type });
      }

      // Base score for match
      score += match.cells.length * 10;
      if (match.cells.length === 4) score += 20;
      if (match.cells.length >= 5) score += 50;
    }

    // Remove destroyed gems
    const destroyedArr = Array.from(destroyed.values());
    for (const d of destroyedArr) {
      grid[d.r][d.c] = null;
    }

    // Place special gems
    const specialCreated = [];
    for (const sp of specialsToCreate) {
      if (grid[sp.r][sp.c] === null) {
        const gem = createGem(sp.type, sp.special);
        grid[sp.r][sp.c] = gem;
        specialCreated.push({ r: sp.r, c: sp.c, gem: { ...gem } });
      }
    }

    return { destroyed: destroyedArr, specialCreated, score };
  }

  /**
   * Apply gravity — make gems fall down to fill gaps
   * Returns array of { from: {r,c}, to: {r,c}, gem }
   */
  function applyGravity() {
    const moves = [];

    for (let c = 0; c < cols; c++) {
      let writeRow = rows - 1;
      for (let r = rows - 1; r >= 0; r--) {
        if (grid[r][c] !== null) {
          if (r !== writeRow) {
            moves.push({
              from: { r, c },
              to: { r: writeRow, c },
              gem: { ...grid[r][c] },
            });
            grid[writeRow][c] = grid[r][c];
            grid[writeRow][c].falling = true;
            grid[r][c] = null;
          }
          writeRow--;
        }
      }

      // Fill empty spaces at top with new gems
      for (let r = writeRow; r >= 0; r--) {
        const gem = createGem(randomType());
        gem.newGem = true;
        gem.falling = true;
        grid[r][c] = gem;
        moves.push({
          from: { r: r - (writeRow - r + 1), c }, // virtual position above board
          to: { r, c },
          gem: { ...gem },
          isNew: true,
        });
      }
    }

    return moves;
  }

  /**
   * Check if any valid moves exist
   */
  function hasValidMoves() {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Try swap right
        if (c < cols - 1) {
          swap(r, c, r, c + 1);
          if (findMatches().length > 0) {
            undoSwap(r, c, r, c + 1);
            return true;
          }
          undoSwap(r, c, r, c + 1);
        }
        // Try swap down
        if (r < rows - 1) {
          swap(r, c, r + 1, c);
          if (findMatches().length > 0) {
            undoSwap(r, c, r + 1, c);
            return true;
          }
          undoSwap(r, c, r + 1, c);
        }
      }
    }
    return false;
  }

  /**
   * Find a hint — returns a valid swap {r1,c1,r2,c2} or null
   */
  function findHint() {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (c < cols - 1) {
          swap(r, c, r, c + 1);
          if (findMatches().length > 0) {
            undoSwap(r, c, r, c + 1);
            return { r1: r, c1: c, r2: r, c2: c + 1 };
          }
          undoSwap(r, c, r, c + 1);
        }
        if (r < rows - 1) {
          swap(r, c, r + 1, c);
          if (findMatches().length > 0) {
            undoSwap(r, c, r + 1, c);
            return { r1: r, c1: c, r2: r + 1, c2: c };
          }
          undoSwap(r, c, r + 1, c);
        }
      }
    }
    return null;
  }

  /**
   * Shuffle board if no valid moves
   */
  function shuffle() {
    const allGems = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        allGems.push(grid[r][c]);
      }
    }
    // Fisher-Yates shuffle
    for (let i = allGems.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [allGems[i], allGems[j]] = [allGems[j], allGems[i]];
    }
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        grid[r][c] = allGems[idx++];
      }
    }
  }

  return {
    SPECIAL,
    GEM_TYPES,
    init,
    loadState,
    getState,
    getCell,
    isAdjacent,
    swap,
    undoSwap,
    findMatches,
    processMatches,
    applyGravity,
    hasValidMoves,
    findHint,
    shuffle,
    get cols() { return cols; },
    get rows() { return rows; },
    get grid() { return grid; },
  };
})();
