# 💎 Gem Cascade — Match-3 Puzzle Game

A stunning, fully-featured Match-3 puzzle game built with **AI-assisted development**.

![Game Preview](https://img.shields.io/badge/Game-Match--3-blueviolet?style=for-the-badge)
![Tech](https://img.shields.io/badge/Stack-HTML5%20Canvas%20%2B%20Node.js-green?style=for-the-badge)

## 🎮 Features

### Core Gameplay
- **8×8 grid** with colorful gem types (expanding to 9×9 at higher levels)
- **Drag or click-to-swap** matching mechanics
- **Cascading combos** — chain reactions that multiply your score
- **Special gems**: Bomb (match-4), Lightning (match-5), Star (L/T shapes)
- **15 progressive levels** with increasing difficulty
- **Hint system** to help find valid moves
- **Auto-shuffle** when no valid moves remain

### Backend & Persistence
- **Player profiles** with persistent stats
- **Session management** — track every game session
- **Leaderboard** — compete for the highest total score
- **Level configs** served from the database (API-driven difficulty)
- **Game state saving** — board state synced to backend after every move
- **Star rating system** (1-3 stars per level based on score ratio)

### Visual Design
- **Cosmic dark theme** with glassmorphism UI
- **Animated particle background** on the welcome screen
- **Gradient gems** with glow effects and shine highlights
- **Score ring** showing progress toward target
- **Combo popups** for cascade chains
- **Particle burst effects** on gem destruction
- **Micro-animations** throughout (hover, transitions, bounce)
- **Synthesized sound effects** using Web Audio API (no external files)

## 🧱 Tech Stack

| Layer     | Technology              |
|-----------|------------------------|
| Frontend  | HTML5 Canvas, Vanilla JS, CSS3 |
| Backend   | Node.js, Express.js    |
| Database  | SQLite (via sql.js)    |
| Fonts     | Google Fonts (Outfit, JetBrains Mono) |
| Audio     | Web Audio API (programmatic synthesis) |

## 📁 Project Structure

```
match3-game/
├── backend/
│   ├── db/
│   │   └── database.js        # SQLite database layer (sql.js)
│   ├── server.js              # Express API server
│   └── package.json
├── frontend/
│   ├── js/
│   │   ├── api.js             # Backend API client
│   │   ├── audio.js           # Web Audio sound synthesizer
│   │   ├── board.js           # Core game logic engine
│   │   ├── renderer.js        # Canvas rendering engine
│   │   ├── game.js            # Game controller
│   │   └── app.js             # Application entry point
│   ├── index.html             # Main HTML page
│   └── styles.css             # Complete design system
└── .gitignore
```

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+ recommended)

### Installation

```bash
# Clone the repo
git clone https://github.com/Mr-Nick-704/-Gem-Cascade.git
cd -Gem-Cascade

# Install backend dependencies
cd backend
npm install

# Start the server
npm start
```

### Play
Open your browser to **http://localhost:3001**

## 🎯 API Endpoints

| Method | Endpoint                       | Description              |
|--------|--------------------------------|--------------------------|
| POST   | `/api/players`                 | Create a new player      |
| GET    | `/api/players/:id`             | Get player info          |
| GET    | `/api/players/:id/stats`       | Get player stats         |
| POST   | `/api/sessions`                | Start a new game session |
| GET    | `/api/sessions/:id`            | Get session details      |
| PUT    | `/api/sessions/:id`            | Save game state          |
| POST   | `/api/sessions/:id/complete`   | Complete a session       |
| GET    | `/api/leaderboard`             | Get top players          |
| GET    | `/api/levels`                  | Get all level configs    |
| GET    | `/api/levels/:level`           | Get specific level config|
| GET    | `/api/health`                  | Health check             |

## 🧠 AI-Assisted Development

This project was built entirely using AI-assisted development as part of a coding challenge. All game logic, rendering, API design, database schema, and visual design were generated through AI prompting and iteration.

## ⏱ Timeline

Built in **2-3 days** as a learning exercise in AI-driven development.

## 📦 Deliverables

- ✅ Fully playable Match-3 game
- ✅ Backend with persistent scoring & sessions
- ✅ 15 progressive levels with API-driven configs
- ✅ Leaderboard system
- ✅ Premium visual design with animations
- ✅ Source code repository
