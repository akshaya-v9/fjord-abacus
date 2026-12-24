/**
 * Pointer and keyboard input handler for Glacier-Floe Abacus.
 */

import { BOARD_LAYOUT, CANVAS_HEIGHT, CANVAS_WIDTH } from "./config.js";

export function bindInput({ canvas, renderer, getState, onToggleBead, onUndo, onReset, onToggleHelp, onToggleAudio }) {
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
      canvas.style.cursor = "default";
      return;
    }

    const pos = toCanvasCoords(event);

    // If dragging a bead, slide it smoothly along its rod within bounds
    if (state.drag) {
      const { row, col, startX } = state.drag;
      const bead = state.rows[row]?.beads[col];
      if (bead) {
        const geo = renderer.getRowGeometry(row, state.rows.length);
        const minX = geo.innerLeft + BOARD_LAYOUT.beadRadius + 10;
        const maxX = geo.innerRight - BOARD_LAYOUT.beadRadius - 10;
        bead.x = Math.max(minX, Math.min(maxX, pos.x));
        if (Math.abs(pos.x - startX) > 6) {
          state.drag.moved = true;
        }
      }
      canvas.style.cursor = "grabbing";
      return;
    }

    const hit = renderer.hitTestBead(state, pos.x, pos.y);
    state.hover = hit;
    canvas.style.cursor = hit ? "grab" : "default";
  }

  function handlePointerDown(event) {
    const state = getState();
    if (state.phase !== "playing") return;
    const pos = toCanvasCoords(event);
    const hit = renderer.hitTestBead(state, pos.x, pos.y);
    if (!hit) return;

    state.selected = { row: hit.row, col: hit.col };
    state.drag = {
      row: hit.row,
      col: hit.col,
      startX: pos.x,
      moved: false,
    };
    canvas.style.cursor = "grabbing";
    if (canvas.setPointerCapture) {
      canvas.setPointerCapture(event.pointerId);
    }
  }

  function handlePointerUp(event) {
    const state = getState();
    if (!state.drag) return;

    const { row, col, moved } = state.drag;
    const bead = state.rows[row]?.beads[col];
    state.drag = null;
    canvas.style.cursor = state.hover ? "grab" : "default";

    if (canvas.releasePointerCapture && canvas.hasPointerCapture?.(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    if (!bead) return;

    // Click (minimal movement) always toggles the bead
    if (!moved) {
      onToggleBead(row, col);
      return;
    }

    // Dragged: commit toggle only if released on the opposite side of the divider
    const geo = renderer.getRowGeometry(row, state.rows.length);
    const dropSide = bead.x >= geo.dividerX ? "right" : "left";
    if (dropSide !== bead.side) {
      onToggleBead(row, col);
    }
    // Otherwise renderer.update() smoothly eases bead.x back to bead.targetX
  }

  function handleKeyDown(event) {
    const state = getState();
    const key = event.key.toLowerCase();

    // Global shortcuts available during gameplay or help overlay
    if (key === "escape" && state.phase === "help") {
      event.preventDefault();
      onToggleHelp?.();
      return;
    }
    if (key === "m") {
      event.preventDefault();
      onToggleAudio?.();
      return;
    }
    if (key === "h" || event.key === "?") {
      if (state.phase === "playing" || state.phase === "help") {
        event.preventDefault();
        onToggleHelp?.();
      }
      return;
    }

    if (state.phase !== "playing") return;

    const rowCount = state.rows.length;
    if (rowCount === 0) return;

    if (event.key === "ArrowUp" || key === "w") {
      event.preventDefault();
      state.selected.row = (state.selected.row - 1 + rowCount) % rowCount;
      const maxCol = state.rows[state.selected.row].beads.length - 1;
      state.selected.col = Math.min(state.selected.col, maxCol);
    } else if (event.key === "ArrowDown" || key === "s") {
      event.preventDefault();
      state.selected.row = (state.selected.row + 1) % rowCount;
      const maxCol = state.rows[state.selected.row].beads.length - 1;
      state.selected.col = Math.min(state.selected.col, maxCol);
    } else if (event.key === "ArrowLeft" || key === "a") {
      event.preventDefault();
      const maxCol = state.rows[state.selected.row].beads.length;
      state.selected.col = (state.selected.col - 1 + maxCol) % maxCol;
    } else if (event.key === "ArrowRight" || key === "d") {
      event.preventDefault();
      const maxCol = state.rows[state.selected.row].beads.length;
      state.selected.col = (state.selected.col + 1) % maxCol;
    } else if (event.key === "Home") {
      event.preventDefault();
      state.selected.col = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      state.selected.col = state.rows[state.selected.row].beads.length - 1;
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      onToggleBead(state.selected.row, state.selected.col);
    } else if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      onUndo();
    } else if (key === "r") {
      onReset();
    }
  }

  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);
  window.addEventListener("keydown", handleKeyDown);

  return () => {
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointerdown", handlePointerDown);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerUp);
    window.removeEventListener("keydown", handleKeyDown);
  };
}
