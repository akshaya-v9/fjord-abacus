/**
 * Pointer and keyboard input handler for Glacier-Floe Abacus.
 */

import { CANVAS_HEIGHT, CANVAS_WIDTH } from "./config.js";

export function bindInput({ canvas, renderer, getState, onToggleBead, onUndo, onReset }) {
  function toCanvasCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  }

  function handlePointerMove(event) {
    const state = getState();
    if (state.phase !== "playing") {
      state.hover = null;
      return;
    }
    const pos = toCanvasCoords(event);
    state.hover = renderer.hitTestBead(state, pos.x, pos.y);
  }

  function handlePointerDown(event) {
    const state = getState();
    if (state.phase !== "playing") return;
    const pos = toCanvasCoords(event);
    const hit = renderer.hitTestBead(state, pos.x, pos.y);
    if (!hit) return;
    state.selected = { row: hit.row, col: hit.col };
    onToggleBead(hit.row, hit.col);
  }

  function handleKeyDown(event) {
    const state = getState();
    if (state.phase !== "playing") return;

    const rowCount = state.rows.length;
    if (rowCount === 0) return;

    if (event.key === "ArrowUp") {
      event.preventDefault();
      state.selected.row = (state.selected.row - 1 + rowCount) % rowCount;
      const maxCol = state.rows[state.selected.row].beads.length - 1;
      state.selected.col = Math.min(state.selected.col, maxCol);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      state.selected.row = (state.selected.row + 1) % rowCount;
      const maxCol = state.rows[state.selected.row].beads.length - 1;
      state.selected.col = Math.min(state.selected.col, maxCol);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const maxCol = state.rows[state.selected.row].beads.length;
      state.selected.col = (state.selected.col - 1 + maxCol) % maxCol;
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      const maxCol = state.rows[state.selected.row].beads.length;
      state.selected.col = (state.selected.col + 1) % maxCol;
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      onToggleBead(state.selected.row, state.selected.col);
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      onUndo();
    } else if (event.key.toLowerCase() === "r") {
      onReset();
    }
  }

  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("keydown", handleKeyDown);

  return () => {
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointerdown", handlePointerDown);
    window.removeEventListener("keydown", handleKeyDown);
  };
}
