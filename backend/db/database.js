const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'match3.db');

let db = null;

async function initDatabase() {
  const SQL = await initSqlJs();

  // Load existing DB file if it exists
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      total_score INTEGER DEFAULT 0,
      games_played INTEGER DEFAULT 0,
      highest_level INTEGER DEFAULT 1,
      highest_combo INTEGER DEFAULT 0
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      level INTEGER DEFAULT 1,
      score INTEGER DEFAULT 0,
      moves_left INTEGER DEFAULT 30,
      board_state TEXT,
      target_score INTEGER DEFAULT 100,
      status TEXT DEFAULT 'active',
      combo_max INTEGER DEFAULT 0,
      gems_destroyed INTEGER DEFAULT 0,
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      ended_at DATETIME,
      FOREIGN KEY (player_id) REFERENCES players(id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      level INTEGER NOT NULL,
      score INTEGER NOT NULL,
      moves_used INTEGER DEFAULT 0,
      max_combo INTEGER DEFAULT 0,
      gems_destroyed INTEGER DEFAULT 0,
      stars INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (player_id) REFERENCES players(id),
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS level_configs (
      level INTEGER PRIMARY KEY,
      target_score INTEGER NOT NULL,
      max_moves INTEGER NOT NULL,
      grid_width INTEGER DEFAULT 8,
      grid_height INTEGER DEFAULT 8,
      gem_types INTEGER DEFAULT 6,
      special_gem_chance REAL DEFAULT 0.0,
      description TEXT
    );
  `);

  // Seed default level configs
  const existing = db.exec('SELECT COUNT(*) as count FROM level_configs');
  const count = existing.length > 0 ? existing[0].values[0][0] : 0;

  if (count === 0) {
    const levels = [
      [1, 500, 30, 8, 8, 5, 0.0, 'Welcome! Match 3 gems to score!'],
      [2, 800, 28, 8, 8, 5, 0.02, 'Getting warmer! Score more to advance.'],
      [3, 1200, 26, 8, 8, 5, 0.04, 'Combos are your friend!'],
      [4, 1800, 25, 8, 8, 6, 0.05, 'A new gem type appears!'],
      [5, 2500, 24, 8, 8, 6, 0.06, 'Plan your moves carefully.'],
      [6, 3200, 23, 8, 8, 6, 0.07, 'Special gems give big bonuses!'],
      [7, 4000, 22, 8, 8, 6, 0.08, 'Chain reactions are key.'],
      [8, 5000, 22, 8, 8, 7, 0.09, 'Another gem enters the fray!'],
      [9, 6200, 21, 8, 8, 7, 0.10, 'Master cascading combos.'],
      [10, 8000, 20, 8, 8, 7, 0.12, 'The ultimate challenge!'],
      [11, 10000, 20, 8, 8, 7, 0.14, 'Beyond mastery.'],
      [12, 12500, 18, 8, 8, 7, 0.15, 'Legendary status.'],
      [13, 15000, 18, 9, 9, 7, 0.16, 'Expanded grid!'],
      [14, 18000, 17, 9, 9, 7, 0.17, 'Expert territory.'],
      [15, 22000, 16, 9, 9, 7, 0.18, 'Grand Master!'],
    ];

    const stmt = db.prepare(`
      INSERT INTO level_configs (level, target_score, max_moves, grid_width, grid_height, gem_types, special_gem_chance, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const level of levels) {
      stmt.run(level);
    }
    stmt.free();
  }

  saveDatabase();
  console.log('✅ Database initialized');
  return db;
}

function saveDatabase() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

// Helper functions to match better-sqlite3 style API
function getDb() {
  return db;
}

function prepare(sql) {
  return {
    run(...params) {
      db.run(sql, params);
      saveDatabase();
    },
    get(...params) {
      const stmt = db.prepare(sql);
      if (params.length > 0) stmt.bind(params);
      const result = stmt.step() ? stmt.getAsObject() : null;
      stmt.free();
      return result;
    },
    all(...params) {
      const results = [];
      const stmt = db.prepare(sql);
      if (params.length > 0) stmt.bind(params);
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
      stmt.free();
      return results;
    },
  };
}

function run(sql, ...params) {
  db.run(sql, params);
  saveDatabase();
}

function exec(sql) {
  db.exec(sql);
  saveDatabase();
}

module.exports = {
  initDatabase,
  getDb,
  prepare,
  run,
  exec,
  saveDatabase,
};
