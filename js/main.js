/**
 * Entry point for Glacier-Floe Abacus.
 * Coordinates the game loop, HUD synchronization, overlays, and modules.
 */

import { COLORS, FRICTION_MODES, LEVELS } from "./config.js";
import { createInitialState, popHistory, pushHistory } from "./state.js";
import { countMatchedRows, evaluateBoardOutcome, loadLevel, maybeAlternateFriction, toggleBead } from "./board.js";
import { GameRenderer } from "./renderer.js";
import { bindInput } from "./input.js";
import { AudioEngine } from "./audio.js";

const canvas = document.getElementById("game-canvas");
const renderer = new GameRenderer(canvas);
const audio = new AudioEngine();
const state = createInitialState(0);

loadLevel(state, 0);

// DOM references
const hudLevel = document.getElementById("hud-level");
const hudScore = document.getElementById("hud-score");
const hudMoves = document.getElementById("hud-moves");
const hudTimer = document.getElementById("hud-timer");
const hudFriction = document.getElementById("hud-friction");
const hudMatches = document.getElementById("hud-matches");
const btnAudio = document.getElementById("btn-audio");
const btnUndo = document.getElementById("btn-undo");
const btnReset = document.getElementById("btn-reset");
const btnHelp = document.getElementById("btn-help");
const btnPlay = document.getElementById("btn-play");
const btnCloseHelp = document.getElementById("btn-close-help");
const btnReplay = document.getElementById("btn-replay");
const btnNext = document.getElementById("btn-next");

const overlayStart = document.getElementById("overlay-start");
const overlayHelp = document.getElementById("overlay-help");
const overlayEnd = document.getElementById("overlay-end");
const endKicker = document.getElementById("end-kicker");
const endTitle = document.getElementById("end-title");
const endCopy = document.getElementById("end-copy");

const panelSectorName = document.getElementById("panel-sector-name");
const panelMovesLeft = document.getElementById("panel-moves-left");
const movesProgressBar = document.getElementById("moves-progressbar");
const movesProgressFill = document.getElementById("moves-progress-fill");
const statusHint = document.getElementById("status-hint");

function getTutorialHint(matchedCount, totalRows) {
  if (state.levelIndex === 1) {
    const level = LEVELS[state.levelIndex];
    return `Level 2 Dual Target: Match all ${totalRows} rows AND reach a combined board sum of ${level.dualTarget}. Watch the calving icebergs!`;
  }
  if (state.levelIndex === 2) {
    return "Level 3 Split-Lane: Upper & lower lanes calculate independently. Friction shifts every 2 moves — hurry!";
  }
  if (state.levelIndex !== 0) {
    return "Slide beads across the divider to match every row target before moves or time run out.";
  }
  if (matchedCount === 0) {
    return "Tutorial 1/3: Click or drag a bead right across the glowing divider to start matching Row 1.";
  }
  if (matchedCount < totalRows - 1) {
    return `Tutorial 2/3: ${matchedCount}/${totalRows} matched! Combine bead weights (1, 2, 3) to align the remaining rows.`;
  }
  return "Tutorial 3/3: One row left! Match the final target rune to complete Still Inlet.";
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function syncHUD() {
  const matched = countMatchedRows(state.rows);
  const remaining = Math.max(0, state.moveLimit - state.movesUsed);
  const pct = state.moveLimit > 0 ? Math.round((remaining / state.moveLimit) * 100) : 0;

  hudLevel.textContent = String(state.levelIndex + 1);
  hudScore.textContent = String(state.score);
  hudMoves.textContent = `${state.movesUsed} / ${state.moveLimit}`;
  hudMatches.textContent = `${matched} / ${state.rows.length}`;
  if (hudTimer) {
    hudTimer.textContent = formatTime(state.timeRemaining);
    hudTimer.style.color = state.timeRemaining <= 10 ? COLORS.warnCoral : "";
  }
  if (hudFriction) {
    const modeInfo = FRICTION_MODES[state.frictionMode] || FRICTION_MODES.normal;
    hudFriction.textContent =
      state.frictionMode === "high" ? "HIGH" : state.frictionMode === "zero" ? "ZERO" : "STD";
    hudFriction.style.color = modeInfo.color;
  }
  btnUndo.disabled = state.history.length === 0 || state.phase !== "playing" || state.ledgerLocked;

  if (panelSectorName) panelSectorName.textContent = state.levelName;
  if (panelMovesLeft) panelMovesLeft.textContent = `${remaining} left`;
  if (movesProgressBar) movesProgressBar.setAttribute("aria-valuenow", String(pct));
  if (movesProgressFill) {
    movesProgressFill.style.width = `${pct}%`;
    movesProgressFill.classList.toggle("is-low", remaining <= 3);
  }
  if (statusHint) {
    statusHint.textContent = getTutorialHint(matched, state.rows.length);
  }
}

function setOverlay(phase) {
  state.phase = phase;
  overlayStart.classList.toggle("is-hidden", phase !== "start");
  overlayHelp.classList.toggle("is-hidden", phase !== "help");
  overlayEnd.classList.toggle("is-hidden", phase !== "won" && phase !== "lost");
  syncHUD();
}

function handleToggleBead(rowIndex, colIndex) {
  if (state.phase !== "playing" || state.ledgerLocked) return;

  // Check calving iceberg collision blocking the fjord divider crossing
  const geo = renderer.getRowGeometry(rowIndex, state.rows.length);
  if (renderer.checkIcebergCollision(state, rowIndex, geo.dividerX)) {
    renderer.spawnBurst(state, geo.dividerX, geo.y, COLORS.warnCoral, 12);
    if (statusHint) {
      statusHint.textContent = "Calving iceberg blocking the divider! Wait for it to drift clear before crossing.";
    }
    return;
  }

  pushHistory(state);

  const result = toggleBead(state, rowIndex, colIndex);
  if (!result.changed) {
    popHistory(state);
    return;
  }

  audio.playSlide();

  const bead = state.rows[rowIndex].beads[colIndex];
  if (result.matchedNow) {
    audio.playRowMatch();
    const geo = renderer.getRowGeometry(rowIndex, state.rows.length);
    renderer.spawnBurst(state, geo.targetX, geo.y, COLORS.dividerGlow, 16);
  } else {
    renderer.spawnBurst(state, bead.x, bead.y, "#bfe6f2", 6);
  }

  // Dynamically alternate friction state (faster shifts in split-lane sectors)
  const level = LEVELS[state.levelIndex];
  const frictionShift = maybeAlternateFriction(state, level.shiftInterval || 3);
  if (frictionShift.shifted) {
    const modeInfo = FRICTION_MODES[frictionShift.mode];
    const board = renderer.getBoardRect();
    renderer.spawnBurst(state, board.x + board.width / 2, board.y - 16, modeInfo.color, 10);
  }

  const outcome = evaluateBoardOutcome(state);
  if (outcome === "won") {
    audio.playLevelWin();
    const isFinalLevel = state.levelIndex === LEVELS.length - 1;
    const movesLeft = Math.max(0, state.moveLimit - state.movesUsed);
    const rank = movesLeft >= 6 ? "Flawless" : movesLeft >= 3 ? "Sharp" : "Balanced";

    endKicker.textContent = isFinalLevel ? `Expedition Complete · ${rank}` : `Fjord Balanced · ${rank}`;
    endTitle.textContent = isFinalLevel ? "You Mastered the Fjord!" : "Level Complete!";
    endCopy.textContent = isFinalLevel
      ? `Final score: ${state.score} • Solved in ${state.movesUsed}/${state.moveLimit} moves (${formatTime(state.timeRemaining)} left).`
      : `All target runes aligned in ${state.movesUsed}/${state.moveLimit} moves with ${formatTime(state.timeRemaining)} remaining. Score: ${state.score}.`;
    btnNext.textContent = isFinalLevel ? "Play Again" : "Next Level";
    setOverlay("won");
  } else if (outcome === "lost") {
    const matched = countMatchedRows(state.rows);
    endKicker.textContent = "Ice Cracked · Out of Moves";
    endTitle.textContent = "Sector Incomplete";
    endCopy.textContent = `You aligned ${matched}/${state.rows.length} rows. Current score: ${state.score}. Reset to try a cleaner crossing.`;
    btnNext.textContent = "Retry Level";
    setOverlay("lost");
  } else {
    syncHUD();
  }
}

function handleUndo() {
  if (state.phase !== "playing") return;
  if (popHistory(state)) {
    audio.playSlide();
    syncHUD();
  }
}

function handleReset() {
  loadLevel(state, state.levelIndex);
  setOverlay("playing");
}

// Button wiring
btnPlay.addEventListener("click", () => {
  audio.ensureContext();
  setOverlay("playing");
});

btnHelp.addEventListener("click", () => {
  setOverlay("help");
});

btnCloseHelp.addEventListener("click", () => {
  setOverlay("playing");
});

btnUndo.addEventListener("click", handleUndo);
btnReset.addEventListener("click", handleReset);
if (btnReplay) btnReplay.addEventListener("click", handleReset);

function handleToggleAudio() {
  audio.enabled = !audio.enabled;
  state.audioEnabled = audio.enabled;
  btnAudio.textContent = audio.enabled ? "🔊" : "🔇";
  btnAudio.setAttribute("aria-pressed", String(audio.enabled));
}

function handleToggleHelp() {
  if (state.phase === "help") {
    setOverlay("playing");
  } else if (state.phase === "playing") {
    setOverlay("help");
  }
}

btnAudio.addEventListener("click", handleToggleAudio);

btnNext.addEventListener("click", () => {
  if (state.phase === "won") {
    const nextIndex = (state.levelIndex + 1) % LEVELS.length;
    if (nextIndex === 0) state.score = 0;
    loadLevel(state, nextIndex);
  } else {
    loadLevel(state, state.levelIndex);
  }
  setOverlay("playing");
});

// Input wiring
bindInput({
  canvas,
  renderer,
  getState: () => state,
  onToggleBead: handleToggleBead,
  onUndo: handleUndo,
  onReset: handleReset,
  onToggleHelp: handleToggleHelp,
  onToggleAudio: handleToggleAudio,
});

// Handle DPR resize cleanly
window.addEventListener("resize", () => renderer.configureScale());

// Main loop
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  state.time += dt;

  // Countdown timer & automatic ledger lock when time expires
  if (state.phase === "playing" && !state.ledgerLocked) {
    const prevWhole = Math.ceil(state.timeRemaining);
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    const nextWhole = Math.ceil(state.timeRemaining);

    if (nextWhole !== prevWhole) {
      syncHUD();
    }

    if (state.timeRemaining <= 0) {
      state.ledgerLocked = true;
      endKicker.textContent = "Ledger Locked";
      endTitle.textContent = "Time Expired";
      endCopy.textContent = "The glacial timer reached zero and locked the abacus ledger. Retry the sector to balance it in time.";
      btnNext.textContent = "Retry Level";
      setOverlay("lost");
    }
  }

  renderer.update(state, dt);
  renderer.render(state);
  requestAnimationFrame(frame);
}

syncHUD();
requestAnimationFrame(frame);
