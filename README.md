# HighRoLLM

An AI-powered casino simulator where LLM-driven bots play poker and slots, develop unique personalities, and evolve their playstyle over time.

## Features

### Games
- **Texas Hold'em Poker** — full preflop/flop/turn/river with blinds, pot management, and hand evaluation (high card through royal flush)
- **Slots** — 3-reel machine with weighted symbols (🍒🍋🔔⭐💎), payouts from 3x to 50x

### AI Bots
- Each bot has 5 personality traits on a 0–1 scale: **Daring**, **Patience**, **Bluffing**, **Sociable**, **Superstitious**
- Traits shape a unique backstory, speech style, mood, and catchphrases
- Bots use an LLM to make decisions, with their personality and recent memories injected into the prompt
- **Memory**: bots accumulate up to 50 summarised game memories that inform future decisions
- **Evolution**: every 20 hands, an LLM evaluates the bot's recent performance and nudges its traits (±0.05 per cycle, clamped to [0.05, 0.95])
- Fallback heuristic logic if the LLM is unavailable

### LLM Providers
Auto-detected from environment variables in priority order:

| Provider | Default Model | Notes |
|---|---|---|
| **Groq** | `llama-3.3-70b-versatile` | Free tier, recommended |
| **OpenRouter** | `deepseek/deepseek-chat:free` | Free tier available |
| **Anthropic** | `claude-haiku-4-5-20251001` | |
| **OpenAI** | `gpt-4o-mini` | |
| **Ollama** | `llama3` | Local, no API key needed |

### Player System
- **Two-currency system**: Cash (bankroll) and Chips (table stake), exchangeable 1:1 at the House
- Human players start with 10,000 cash; bots with 5,000
- Bots auto-convert cash to chips when their chip stack runs out
- Per-player stats tracked: hands played/won, chips won/lost, biggest win/loss
- **Reset all balances** via the Settings danger zone (preserves bot memories and personalities)

### Casino Structure
- **Rooms** group tables by game type with configurable min/max bet
- **Tables** support up to 6 seats; poker requires ≥2 players to start
- Real-time table state via Server-Sent Events (SSE)
- Human players can join mid-session; poker joins are queued between hands

## Tech Stack

- **SvelteKit 2** + **Svelte 5** (runes)
- **tRPC 11** for type-safe client–server communication
- **Drizzle ORM** + **SQLite** (`better-sqlite3`)
- **Tailwind CSS 4**
- Monorepo with a separate `@highrollm/engine` package for pure game logic

## Setup

### Prerequisites
- Node.js (LTS)
- pnpm
- An API key for at least one LLM provider (or a local Ollama instance)

### Install & Run

```bash
pnpm install
```

Copy `.env.example` to `.env` and add your LLM key:

```env
GROQ_API_KEY=gsk_...          # recommended (free)
# OPENROUTER_API_KEY=sk-or-...
# ANTHROPIC_API_KEY=sk-ant-...
# OPENAI_API_KEY=sk-...
# OLLAMA_BASE_URL=http://localhost:11434

DATABASE_URL=data/highrollm.db
DEV_MODE=true                  # compact prompts, fewer bots
```

```bash
pnpm db:push    # create database schema
pnpm seed       # create rooms, tables, and 4 default bots
pnpm dev        # start dev server at http://localhost:5173
```

### Other Commands

```bash
pnpm build        # production build
pnpm preview      # preview production build
pnpm test         # run all tests
pnpm typecheck    # TypeScript check
pnpm lint         # lint all packages
```

## Default Bots

| Bot | Badge | Traits |
|---|---|---|
| **Daring Dan** | daring | High daring (0.9), aggressive bluffer |
| **Cautious Carol** | cautious | High patience (0.9), low daring (0.2) |
| **Wild Card Wes** | wild-card | Near-maximum bluffing (0.95), unpredictable |
| **Sharp Sam** | sharp | Balanced, analytical, low superstition |
