/**
 * Glacier-Floe Abacus board logic:
 * - Loading level layouts into runtime rows & beads
 * - Toggling beads across the fjord divider
 * - Calculating row sums and win/loss conditions
 */

import { LEVELS, SCORE_RULES } from "./config.js";

export function loadLevel(state, levelIndex) {
  const safeIndex = ((levelIndex % LEVELS.length) + LEVELS.length) % LEVELS.length;
  const level = LEVELS[safeIndex];

  state.levelIndex = safeIndex;
  state.levelName = level.name;
  state.frictionMode = level.frictionMode || "normal";
  state.moveLimit = level.moveLimit;
  state.timeRemaining = level.timeLimit || 60;
  state.ledgerLocked = false;
  state.movesUsed = 0;
  state.history = [];
  state.selected = { row: 0, col: 0 };
  state.hover = null;
  state.particles = [];
  state.icebergs = (level.icebergs || []).map((b) => ({
    row: b.row,
    speed: b.speed || 1,
    width: b.width || 44,
    phase: b.phase || 0,
    x: 0,
    y: 0,
  }));

  state.rows = level.rows.map((rowDef) => ({
    target: rowDef.target,
    beads: rowDef.weights.map((weight, col) => ({
      weight,
      side: "left", // "left" (inactive) | "right" (active / counted toward target)
      x: 0,
      targetX: 0,
      y: 0,
      id: `${safeIndex}-${rowDef.target}-${col}`,
    })),
  }));
}

export function getRowSum(row) {
  return row.beads.reduce((sum, bead) => sum + (bead.side === "right" ? bead.weight : 0), 0);
}

export function isRowMatched(row) {
  return getRowSum(row) === row.target;
}

export function countMatchedRows(rows) {
  return rows.reduce((count, row) => count + (isRowMatched(row) ? 1 : 0), 0);
}

/**
 * Calculates active bead value totals for each column index across all rows.
 */
export function getColumnSums(rows) {
  const maxCols = rows.reduce((max, row) => Math.max(max, row.beads.length), 0);
  const totals = Array(maxCols).fill(0);
  rows.forEach((row) => {
    row.beads.forEach((bead, colIndex) => {
      if (bead.side === "right") {
        totals[colIndex] += bead.weight;
      }
    });
  });
  return totals;
}

/**
 * Computes the overall numerical balance across the abacus board.
 */
export function getBoardBalance(rows) {
  const activeTotal = rows.reduce((sum, row) => sum + getRowSum(row), 0);
  const targetTotal = rows.reduce((sum, row) => sum + row.target, 0);
  const delta = activeTotal - targetTotal;
  return {
    activeTotal,
    targetTotal,
    delta,
    balanced: delta === 0,
    rowDeltas: rows.map((row) => getRowSum(row) - row.target),
  };
}

/**
 * Validates the player's current bead arrangement against target values.
 * Returns per-row status ("correct" | "over" | "under"), deltas, and overall validity.
 */
export function validateLedger(rows) {
  const entries = rows.map((row, rowIndex) => {
    const sum = getRowSum(row);
    const delta = sum - row.target;
    const status = delta === 0 ? "correct" : delta > 0 ? "over" : "under";
    return {
      rowIndex,
      sum,
      target: row.target,
      delta,
      status,
    };
  });

  const correctCount = entries.filter((e) => e.status === "correct").length;
  const overCount = entries.filter((e) => e.status === "over").length;
  const underCount = entries.filter((e) => e.status === "under").length;

  return {
    entries,
    correctCount,
    overCount,
    underCount,
    allValid: entries.length > 0 && correctCount === entries.length,
  };
}

export function toggleBead(state, rowIndex, colIndex) {
  const row = state.rows[rowIndex];
  if (!row) return { changed: false };
  const bead = row.beads[colIndex];
  if (!bead) return { changed: false };

  const wasMatched = isRowMatched(row);
  bead.side = bead.side === "left" ? "right" : "left";
  state.movesUsed += 1;

  const nowMatched = isRowMatched(row);
  if (!wasMatched && nowMatched) {
    state.score += SCORE_RULES.matchRowBonus;
  }

  return {
    changed: true,
    matchedNow: !wasMatched && nowMatched,
    sum: getRowSum(row),
  };
}

/**
 * Alternates room friction between high-friction (rime ice) and zero-friction
 * (glazed ice) every `interval` moves to keep puzzles dynamic.
 */
export function maybeAlternateFriction(state, interval = 3) {
  if (state.movesUsed > 0 && state.movesUsed % interval === 0) {
    const nextMode = state.frictionMode === "high" ? "zero" : "high";
    state.frictionMode = nextMode;
    return { shifted: true, mode: nextMode };
  }
  return { shifted: false, mode: state.frictionMode };
}

export function evaluateBoardOutcome(state) {
  const matched = countMatchedRows(state.rows);
  if (matched === state.rows.length && state.rows.length > 0) {
    const remaining = Math.max(0, state.moveLimit - state.movesUsed);
    state.score += SCORE_RULES.levelClearBonus + remaining * SCORE_RULES.unusedMoveBonus;
    return "won";
  }
  if (state.movesUsed >= state.moveLimit) {
    return "lost";
  }
  return "playing";
}
