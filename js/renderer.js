/**
 * High-DPI 2D HTML5 Canvas renderer for Glacier-Floe Abacus.
 * Renders the fjord water backdrop, drifting snow, abacus frame,
 * glacial rods, carved weighted beads, target runes, and particles.
 */

import { BOARD_LAYOUT, CANVAS_HEIGHT, CANVAS_WIDTH, COLORS } from "./config.js";
import { getRowSum, isRowMatched } from "./board.js";

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.snowflakes = this.createSnowflakes(34);
    this.configureScale();
  }

  configureScale() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = CANVAS_WIDTH * dpr;
    this.canvas.height = CANVAS_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  createSnowflakes(count) {
    return Array.from({ length: count }, (_, i) => ({
      x: ((i * 97) % CANVAS_WIDTH),
      y: ((i * 61) % CANVAS_HEIGHT),
      r: 1 + (i % 3) * 0.7,
      speedY: 12 + (i % 5) * 6,
      drift: 6 + (i % 4) * 3,
      phase: i * 0.9,
    }));
  }

  getBoardRect() {
    const x = BOARD_LAYOUT.marginX;
    const y = BOARD_LAYOUT.marginY;
    const width = CANVAS_WIDTH - BOARD_LAYOUT.marginX * 2;
    const height = CANVAS_HEIGHT - BOARD_LAYOUT.marginY * 2;
    return { x, y, width, height };
  }

  getRowGeometry(rowIndex, rowCount) {
    const board = this.getBoardRect();
    const innerLeft = board.x + BOARD_LAYOUT.framePadding;
    const innerRight = board.x + board.width - BOARD_LAYOUT.framePadding - BOARD_LAYOUT.targetColumnWidth;
    const rodWidth = innerRight - innerLeft;
    const dividerX = innerLeft + rodWidth * BOARD_LAYOUT.dividerRatio;

    const innerTop = board.y + BOARD_LAYOUT.framePadding + 14;
    const innerBottom = board.y + board.height - BOARD_LAYOUT.framePadding - 14;
    const stepY = rowCount > 1 ? (innerBottom - innerTop) / (rowCount - 1) : 0;
    const y = rowCount > 1 ? innerTop + rowIndex * stepY : (innerTop + innerBottom) / 2;

    return {
      innerLeft,
      innerRight,
      rodWidth,
      dividerX,
      y,
      targetX: board.x + board.width - BOARD_LAYOUT.framePadding - BOARD_LAYOUT.targetColumnWidth / 2 + 6,
    };
  }

  syncBeadTargets(state) {
    const r = BOARD_LAYOUT.beadRadius;
    const gap = r * 2 + 8;
    const rowCount = state.rows.length;

    state.rows.forEach((row, rowIndex) => {
      const geo = this.getRowGeometry(rowIndex, rowCount);
      const leftBeads = row.beads.filter((b) => b.side === "left");
      const rightBeads = row.beads.filter((b) => b.side === "right");

      leftBeads.forEach((bead, idx) => {
        bead.targetX = geo.innerLeft + r + 10 + idx * gap;
        bead.y = geo.y;
        if (bead.x === 0) bead.x = bead.targetX;
      });

      rightBeads.forEach((bead, idx) => {
        bead.targetX = geo.innerRight - r - 10 - idx * gap;
        bead.y = geo.y;
        if (bead.x === 0) bead.x = bead.targetX;
      });
    });
  }

  hitTestBead(state, canvasX, canvasY) {
    const hitRadius = BOARD_LAYOUT.beadRadius + 6;
    for (let r = 0; r < state.rows.length; r++) {
      const beads = state.rows[r].beads;
      for (let c = 0; c < beads.length; c++) {
        const b = beads[c];
        const dx = canvasX - b.x;
        const dy = canvasY - b.y;
        if (dx * dx + dy * dy <= hitRadius * hitRadius) {
          return { row: r, col: c };
        }
      }
    }
    return null;
  }

  spawnBurst(state, x, y, color = COLORS.dividerGlow, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const speed = 40 + Math.random() * 85;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        size: 2.5 + Math.random() * 2.5,
        color,
      });
    }
  }

  update(state, dt) {
    this.syncBeadTargets(state);

    // Smooth bead sliding interpolation
    const ease = 1 - Math.exp(-14 * dt);
    state.rows.forEach((row) => {
      row.beads.forEach((bead) => {
        bead.x += (bead.targetX - bead.x) * ease;
      });
    });

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    // Update gentle snow
    this.snowflakes.forEach((s) => {
      s.y += s.speedY * dt;
      s.x += Math.sin(state.time * 0.6 + s.phase) * s.drift * dt;
      if (s.y > CANVAS_HEIGHT + 8) {
        s.y = -8;
        s.x = (s.x + CANVAS_WIDTH) % CANVAS_WIDTH;
      }
    });
  }

  render(state) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    this.drawBackdrop(ctx, state.time);
    this.drawFrame(ctx, state);
    this.drawRodsAndTargets(ctx, state);
    this.drawBeads(ctx, state);
    this.drawParticles(ctx, state);
    this.drawSnow(ctx);
  }

  drawBackdrop(ctx, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, COLORS.waterTop);
    grad.addColorStop(0.55, COLORS.waterMid);
    grad.addColorStop(1, COLORS.waterBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle drifting fjord current lines
    ctx.strokeStyle = COLORS.currentLine;
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const baseY = 54 + i * 68;
      ctx.beginPath();
      for (let x = 0; x <= CANVAS_WIDTH; x += 28) {
        const wave = Math.sin(x * 0.012 + time * 0.55 + i * 1.1) * 6;
        if (x === 0) ctx.moveTo(x, baseY + wave);
        else ctx.lineTo(x, baseY + wave);
      }
      ctx.stroke();
    }
  }

  drawFrame(ctx, state) {
    const board = this.getBoardRect();

    // Header label above board
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`FJORD SECTOR ${state.levelIndex + 1}: ${state.levelName.toUpperCase()}`, board.x + 4, board.y - 16);

    const remaining = Math.max(0, state.moveLimit - state.movesUsed);
    ctx.fillStyle = remaining <= 3 ? COLORS.warnCoral : COLORS.textLight;
    ctx.textAlign = "right";
    ctx.fillText(`MOVES LEFT: ${remaining}`, board.x + board.width - 4, board.y - 16);

    // Rounded abacus frame
    ctx.fillStyle = COLORS.frameFill;
    ctx.strokeStyle = COLORS.frameStroke;
    ctx.lineWidth = 1.5;
    roundRect(ctx, board.x, board.y, board.width, board.height, 18);
    ctx.fill();
    ctx.stroke();

    // Divider line across all rows
    if (state.rows.length > 0) {
      const geo = this.getRowGeometry(0, state.rows.length);
      ctx.save();
      ctx.strokeStyle = COLORS.dividerGlow;
      ctx.lineWidth = 3;
      ctx.shadowColor = COLORS.dividerGlow;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(geo.dividerX, board.y + 18);
      ctx.lineTo(geo.dividerX, board.y + board.height - 18);
      ctx.stroke();
      ctx.restore();

      // Side labels
      ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = COLORS.textMuted;
      ctx.textAlign = "left";
      ctx.fillText("RESERVE", geo.innerLeft + 4, board.y + 20);
      ctx.textAlign = "right";
      ctx.fillText("ACTIVE SUM", geo.innerRight - 4, board.y + 20);
      ctx.textAlign = "center";
      ctx.fillText("TARGET", geo.targetX, board.y + 20);
    }
  }

  drawRodsAndTargets(ctx, state) {
    const rowCount = state.rows.length;
    state.rows.forEach((row, rowIndex) => {
      const geo = this.getRowGeometry(rowIndex, rowCount);
      const rodY = geo.y - BOARD_LAYOUT.rodHeight / 2;

      // Abacus rod
      const rodGrad = ctx.createLinearGradient(0, rodY, 0, rodY + BOARD_LAYOUT.rodHeight);
      rodGrad.addColorStop(0, COLORS.rodHighlight);
      rodGrad.addColorStop(1, COLORS.rodFill);
      ctx.fillStyle = rodGrad;
      roundRect(ctx, geo.innerLeft, rodY, geo.rodWidth, BOARD_LAYOUT.rodHeight, 6);
      ctx.fill();

      // Target rune badge
      const matched = isRowMatched(row);
      const sum = getRowSum(row);
      const badgeW = 78;
      const badgeH = 44;
      const bx = geo.targetX - badgeW / 2;
      const by = geo.y - badgeH / 2;

      ctx.fillStyle = matched ? COLORS.targetMatched : COLORS.targetIdle;
      ctx.strokeStyle = matched ? COLORS.targetMatchedStroke : COLORS.targetIdleStroke;
      ctx.lineWidth = matched ? 2 : 1.25;
      roundRect(ctx, bx, by, badgeW, badgeH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = matched ? COLORS.dividerGlow : COLORS.textLight;
      ctx.fillText(`${sum} / ${row.target}`, geo.targetX, geo.y + 1);
    });
  }

  drawBeads(ctx, state) {
    const r = BOARD_LAYOUT.beadRadius;
    state.rows.forEach((row, rowIndex) => {
      row.beads.forEach((bead, colIndex) => {
        const isSelected = state.selected.row === rowIndex && state.selected.col === colIndex;
        const isHover = state.hover && state.hover.row === rowIndex && state.hover.col === colIndex;
        const palette = COLORS.beadWeights[bead.weight] || COLORS.beadWeights[1];

        ctx.save();
        if (isSelected || isHover) {
          ctx.beginPath();
          ctx.arc(bead.x, bead.y, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? COLORS.selectionRing : "rgba(237, 247, 251, 0.55)";
          ctx.lineWidth = isSelected ? 2.5 : 1.5;
          ctx.stroke();
        }

        // Bead drop shadow
        ctx.beginPath();
        ctx.arc(bead.x, bead.y + 4, r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(4, 12, 18, 0.45)";
        ctx.fill();

        // Carved ice bead body
        const grad = ctx.createRadialGradient(
          bead.x - r * 0.3,
          bead.y - r * 0.35,
          r * 0.12,
          bead.x,
          bead.y,
          r
        );
        grad.addColorStop(0, palette.top);
        grad.addColorStop(1, palette.bottom);
        ctx.beginPath();
        ctx.arc(bead.x, bead.y, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle rim highlight
        ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Weight numeral
        ctx.fillStyle = palette.text;
        ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(bead.weight), bead.x, bead.y + 1);
        ctx.restore();
      });
    });
  }

  drawParticles(ctx, state) {
    state.particles.forEach((p) => {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  drawSnow(ctx) {
    ctx.fillStyle = COLORS.snowParticle;
    this.snowflakes.forEach((s) => {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
