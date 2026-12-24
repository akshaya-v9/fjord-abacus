/**
 * Central configuration for Glacier-Floe Abacus.
 * Adjust palette, layout geometry, and level presets here.
 */

export const CANVAS_WIDTH = 900;
export const CANVAS_HEIGHT = 640;

export const BOARD_LAYOUT = {
  marginX: 84,
  marginY: 96,
  framePadding: 28,
  dividerRatio: 0.56, // Position of the fjord divider across each rod
  targetColumnWidth: 108,
  beadRadius: 24,
  rodHeight: 12,
};

export const COLORS = {
  waterTop: "#0e2b3e",
  waterMid: "#0a2030",
  waterBottom: "#061520",
  currentLine: "rgba(128, 206, 224, 0.08)",
  snowParticle: "rgba(235, 248, 255, 0.48)",

  frameFill: "rgba(19, 46, 63, 0.9)",
  frameStroke: "rgba(185, 220, 232, 0.28)",
  rodFill: "#3d5e72",
  rodHighlight: "#7da8be",
  dividerGlow: "#58e1c1",

  beadWeights: {
    1: { top: "#eaf7fc", bottom: "#9bc9db", text: "#09212e" },
    2: { top: "#9cf2dd", bottom: "#3ea898", text: "#052622" },
    3: { top: "#ffe1a3", bottom: "#d9933c", text: "#2e1a04" },
  },

  targetIdle: "rgba(12, 31, 44, 0.85)",
  targetMatched: "rgba(88, 225, 193, 0.24)",
  targetMatchedStroke: "#58e1c1",
  targetIdleStroke: "rgba(185, 220, 232, 0.35)",

  selectionRing: "#f5b95c",
  textLight: "#edf7fb",
  textMuted: "#8cb7ca",
  warnCoral: "#f07b6f",
};

/**
 * Handcrafted starter levels introducing bead weights and move budgets.
 * Each row contains an array of bead weights (1, 2, or 3) and a target sum
 * for beads placed on the RIGHT (active) side of the fjord divider.
 */
export const FRICTION_MODES = {
  normal: {
    id: "normal",
    label: "Balanced Fjord",
    shortLabel: "STANDARD",
    easeRate: 14,
    color: "#58e1c1",
    desc: "Smooth, steady bead sliding.",
  },
  high: {
    id: "high",
    label: "High Friction · Rime Ice",
    shortLabel: "HIGH FRICTION",
    easeRate: 5.5,
    color: "#f5b95c",
    desc: "Heavy frost slows bead movement.",
  },
  zero: {
    id: "zero",
    label: "Zero Friction · Glazed Ice",
    shortLabel: "ZERO FRICTION",
    easeRate: 28,
    color: "#46b5e5",
    desc: "Slick ice glides beads with snap.",
  },
};

export const LEVELS = [
  {
    id: 1,
    name: "Still Inlet",
    frictionMode: "normal",
    moveLimit: 12,
    timeLimit: 60,
    rows: [
      { target: 3, weights: [1, 1, 2, 1] },
      { target: 4, weights: [1, 2, 2, 1] },
      { target: 2, weights: [2, 1, 1, 2] },
      { target: 5, weights: [2, 1, 3, 1] },
    ],
  },
  {
    id: 2,
    name: "Driftwood Reach",
    frictionMode: "high",
    moveLimit: 18,
    timeLimit: 85,
    dualTarget: 22,
    icebergs: [
      { row: 1, speed: 0.95, width: 46, phase: 0.4 },
      { row: 2, speed: 0.75, width: 42, phase: 2.0 },
    ],
    rows: [
      { target: 6, weights: [1, 2, 3, 2, 1] },
      { target: 5, weights: [2, 1, 2, 3, 1] },
      { target: 7, weights: [3, 2, 1, 3, 2] },
      { target: 4, weights: [1, 3, 2, 1, 2] },
    ],
  },
  {
    id: 3,
    name: "Aurora Narrows",
    frictionMode: "zero",
    splitLane: true,
    shiftInterval: 2,
    moveLimit: 20,
    timeLimit: 70,
    icebergs: [
      { row: 1, speed: 1.25, width: 48, phase: 0.2 },
      { row: 3, speed: 1.45, width: 44, phase: 2.1 },
    ],
    rows: [
      { target: 6, weights: [2, 3, 1, 2, 3] },
      { target: 7, weights: [3, 2, 2, 3, 1] },
      { target: 4, weights: [1, 2, 3, 1, 1] },
      { target: 5, weights: [3, 1, 2, 2, 1] },
      { target: 6, weights: [2, 2, 3, 1, 2] },
    ],
  },
];

export const SCORE_RULES = {
  matchRowBonus: 100,
  levelClearBonus: 250,
  unusedMoveBonus: 35,
};
