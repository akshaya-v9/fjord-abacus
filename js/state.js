/**
 * Centralized game state factory and helpers.
 */

export function createInitialState(levelIndex = 0) {
  return {
    phase: "start", // "start" | "playing" | "help" | "won" | "lost"
    levelIndex,
    levelName: "",
    frictionMode: "normal", // "normal" | "high" | "zero"
    rows: [], // Populated by board.js
    score: 0,
    movesUsed: 0,
    moveLimit: 0,
    timeRemaining: 0,
    ledgerLocked: false,
    history: [], // Undo snapshots
    selected: { row: 0, col: 0 },
    hover: null, // { row, col } | null
    drag: null, // { row, col, startX, moved } | null
    audioEnabled: true,
    particles: [],
    icebergs: [],
    time: 0,
  };
}

export function cloneRows(rows) {
  return rows.map((row) => ({
    target: row.target,
    beads: row.beads.map((bead) => ({ ...bead })),
  }));
}

export function pushHistory(state) {
  state.history.push({
    rows: cloneRows(state.rows),
    movesUsed: state.movesUsed,
  });
  // Keep undo stack bounded
  if (state.history.length > 50) {
    state.history.shift();
  }
}

export function popHistory(state) {
  const snapshot = state.history.pop();
  if (!snapshot) return false;
  state.rows = snapshot.rows;
  state.movesUsed = snapshot.movesUsed;
  return true;
}
