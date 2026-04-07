const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const { initDatabase, prepare, run } = require('./db/database');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Serve static frontend files
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ============ PLAYER ENDPOINTS ============

app.post('/api/players', (req, res) => {
  try {
    const { name } = req.body;
    if (!name || name.trim().length === 0) {
      return res.status(400).json({ error: 'Player name is required' });
    }
    const id = uuidv4();
    prepare('INSERT INTO players (id, name) VALUES (?, ?)').run(id, name.trim());
    const player = prepare('SELECT * FROM players WHERE id = ?').get(id);
    res.status(201).json(player);
  } catch (err) {
    console.error('Error creating player:', err);
    res.status(500).json({ error: 'Failed to create player' });
  }
});

app.get('/api/players/:id', (req, res) => {
  try {
    const player = prepare('SELECT * FROM players WHERE id = ?').get(req.params.id);
    if (!player) return res.status(404).json({ error: 'Player not found' });
    res.json(player);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get player' });
  }
});

app.get('/api/players/:id/stats', (req, res) => {
  try {
    const player = prepare('SELECT * FROM players WHERE id = ?').get(req.params.id);
    if (!player) return res.status(404).json({ error: 'Player not found' });

    const recentScores = prepare(
      'SELECT * FROM scores WHERE player_id = ? ORDER BY created_at DESC LIMIT 10'
    ).all(req.params.id);

    const activeSessions = prepare(
      "SELECT * FROM sessions WHERE player_id = ? AND status = 'active' ORDER BY updated_at DESC"
    ).all(req.params.id);

    res.json({ player, recentScores, activeSessions });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get player stats' });
  }
});

// ============ SESSION ENDPOINTS ============

app.post('/api/sessions', (req, res) => {
  try {
    const { player_id, level } = req.body;
    if (!player_id) return res.status(400).json({ error: 'player_id is required' });

    const player = prepare('SELECT * FROM players WHERE id = ?').get(player_id);
    if (!player) return res.status(404).json({ error: 'Player not found' });

    const lvl = level || 1;
    const config = prepare('SELECT * FROM level_configs WHERE level = ?').get(lvl);

    const targetScore = config ? config.target_score : 500 + (lvl - 1) * 400;
    const maxMoves = config ? config.max_moves : Math.max(15, 30 - lvl);
    const gridWidth = config ? config.grid_width : 8;
    const gridHeight = config ? config.grid_height : 8;
    const gemTypes = config ? config.gem_types : Math.min(7, 5 + Math.floor(lvl / 4));

    const id = uuidv4();
    prepare(
      "INSERT INTO sessions (id, player_id, level, score, moves_left, target_score, status) VALUES (?, ?, ?, 0, ?, ?, 'active')"
    ).run(id, player_id, lvl, maxMoves, targetScore);

    const session = prepare('SELECT * FROM sessions WHERE id = ?').get(id);
    res.status(201).json({
      ...session,
      config: {
        grid_width: gridWidth,
        grid_height: gridHeight,
        gem_types: gemTypes,
        special_gem_chance: config ? config.special_gem_chance : 0.0,
        description: config ? config.description : `Level ${lvl}`,
      },
    });
  } catch (err) {
    console.error('Error creating session:', err);
    res.status(500).json({ error: 'Failed to create session' });
  }
});

app.get('/api/sessions/:id', (req, res) => {
  try {
    const session = prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    res.json(session);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get session' });
  }
});

app.put('/api/sessions/:id', (req, res) => {
  try {
    const { score, moves_left, board_state, combo_max, gems_destroyed, status } = req.body;
    const session = prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const updates = [];
    const values = [];

    if (score !== undefined) { updates.push('score = ?'); values.push(score); }
    if (moves_left !== undefined) { updates.push('moves_left = ?'); values.push(moves_left); }
    if (board_state !== undefined) {
      updates.push('board_state = ?');
      values.push(typeof board_state === 'string' ? board_state : JSON.stringify(board_state));
    }
    if (combo_max !== undefined) { updates.push('combo_max = ?'); values.push(combo_max); }
    if (gems_destroyed !== undefined) { updates.push('gems_destroyed = ?'); values.push(gems_destroyed); }
    if (status !== undefined) {
      updates.push('status = ?'); values.push(status);
      if (status === 'completed' || status === 'failed') {
        updates.push('ended_at = CURRENT_TIMESTAMP');
      }
    }
    updates.push('updated_at = CURRENT_TIMESTAMP');

    if (updates.length > 1) {
      values.push(req.params.id);
      run(`UPDATE sessions SET ${updates.join(', ')} WHERE id = ?`, ...values);
    }

    const updated = prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
    res.json(updated);
  } catch (err) {
    console.error('Error updating session:', err);
    res.status(500).json({ error: 'Failed to update session' });
  }
});

app.post('/api/sessions/:id/complete', (req, res) => {
  try {
    const { score, moves_used, max_combo, gems_destroyed } = req.body;
    const session = prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const won = score >= session.target_score;
    const status = won ? 'completed' : 'failed';

    let stars = 0;
    if (won) {
      const ratio = score / session.target_score;
      if (ratio >= 2.0) stars = 3;
      else if (ratio >= 1.5) stars = 2;
      else stars = 1;
    }

    run(
      'UPDATE sessions SET score = ?, status = ?, combo_max = ?, gems_destroyed = ?, ended_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      score, status, max_combo || 0, gems_destroyed || 0, req.params.id
    );

    run(
      'INSERT INTO scores (player_id, session_id, level, score, moves_used, max_combo, gems_destroyed, stars) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      session.player_id, session.id, session.level, score, moves_used || 0, max_combo || 0, gems_destroyed || 0, stars
    );

    run(
      'UPDATE players SET total_score = total_score + ?, games_played = games_played + 1, highest_level = MAX(highest_level, ?), highest_combo = MAX(highest_combo, ?) WHERE id = ?',
      score, won ? session.level + 1 : session.level, max_combo || 0, session.player_id
    );

    res.json({ status, won, stars, score, next_level: won ? session.level + 1 : session.level });
  } catch (err) {
    console.error('Error completing session:', err);
    res.status(500).json({ error: 'Failed to complete session' });
  }
});

// ============ SCORES / LEADERBOARD ============

app.get('/api/leaderboard', (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const leaderboard = prepare(
      `SELECT p.name, p.total_score, p.games_played, p.highest_level, p.highest_combo
       FROM players p
       ORDER BY p.total_score DESC
       LIMIT ?`
    ).all(limit);
    res.json(leaderboard);
  } catch (err) {
    console.error('Leaderboard error:', err);
    res.status(500).json({ error: 'Failed to get leaderboard' });
  }
});

// ============ LEVEL CONFIGS ============

app.get('/api/levels', (req, res) => {
  try {
    const levels = prepare('SELECT * FROM level_configs ORDER BY level ASC').all();
    res.json(levels);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get levels' });
  }
});

app.get('/api/levels/:level', (req, res) => {
  try {
    const level = prepare('SELECT * FROM level_configs WHERE level = ?').get(parseInt(req.params.level));
    if (!level) return res.status(404).json({ error: 'Level not found' });
    res.json(level);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get level config' });
  }
});

// ============ HEALTH CHECK ============

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Fallback to frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

// ============ START SERVER ============

async function start() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`🎮 Match-3 Backend running on http://localhost:${PORT}`);
    console.log(`📊 API available at http://localhost:${PORT}/api`);
  });
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
