/**
 * API Client — Communicates with the Match-3 backend
 */
const API = (() => {
  const BASE = '/api';

  async function request(method, path, body = null) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) opts.body = JSON.stringify(body);

    try {
      const res = await fetch(`${BASE}${path}`, opts);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    } catch (err) {
      console.error(`API ${method} ${path} failed:`, err);
      throw err;
    }
  }

  return {
    // Players
    createPlayer: (name) => request('POST', '/players', { name }),
    getPlayer: (id) => request('GET', `/players/${id}`),
    getPlayerStats: (id) => request('GET', `/players/${id}/stats`),

    // Sessions
    createSession: (player_id, level) => request('POST', '/sessions', { player_id, level }),
    getSession: (id) => request('GET', `/sessions/${id}`),
    updateSession: (id, data) => request('PUT', `/sessions/${id}`, data),
    completeSession: (id, data) => request('POST', `/sessions/${id}/complete`, data),

    // Leaderboard
    getLeaderboard: (limit = 20) => request('GET', `/leaderboard?limit=${limit}`),

    // Levels
    getLevels: () => request('GET', '/levels'),
    getLevel: (level) => request('GET', `/levels/${level}`),

    // Health
    health: () => request('GET', '/health'),
  };
})();
