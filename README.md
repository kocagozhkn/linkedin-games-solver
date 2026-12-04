# LinkedIn Games Solver

**English** | [Türkçe](README.tr.md)

An experimental Chrome extension that solves LinkedIn's daily puzzles. All of the code was written with AI (Claude).

> ⚠️ This is an educational project, built out of curiosity. The LinkedIn User Agreement restricts bots and automation; you use it at your own risk. Not affiliated with LinkedIn.

## Supported games

| Game | Method |
|---|---|
| Queens | Constraint-based backtracking search |
| Tango | Constraint-based backtracking search |
| Zip | Hamiltonian path search with pruning on a walled grid |
| Patches | Exact cover search |
| Mini Sudoku | Backtracking search |
| Sumbreak | Depth-first search with memoization |
| Wend | Word list + path search + exact cover |
| Pinpoint | LLM (OpenAI-compatible endpoint) |
| Crossclimb | The LLM proposes candidate words; the code checks the word ladder |

Some games ignore clicks generated from JavaScript, so the extension sends real mouse and keyboard events through the Chrome DevTools Protocol (`debugger` permission). While it does, Chrome shows a "debugging" banner at the top of the page.

## Installation

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick this folder.
4. Open one of the game pages (e.g. `https://www.linkedin.com/games/queens/`). The extension reads the board and solves it. The box in the bottom-left corner shows its status; click it to try again.

## Settings

Open **Details → Extension options** for the extension.

- **Delay before solving:** how long to wait after a game opens before solving it (varies ±15% per game). Click the status box to start right away.
- **LLM (optional, for Pinpoint and Crossclimb):** an OpenAI-compatible `/chat/completions` endpoint.
  - **Base URL:** e.g. `http://localhost:8000/v1` (vLLM, Ollama, LiteLLM, etc.)
  - **Model:** the model name on the server
  - **API key:** if required

Without an LLM these two games are skipped; the other seven work without one.

## Files

- `content.js` – board reading, solvers and game flow
- `background.js` – real input events (CDP) and LLM requests
- `options.html` / `options.js` – settings page
- `wend-words.js` – frequency-sorted English word list for Wend

## License

Code: MIT (see `LICENSE`).
The word list in `wend-words.js` is derived from [wordfreq](https://github.com/rspeer/wordfreq) data (Robyn Speer) and is licensed under **CC BY-SA 4.0**.
