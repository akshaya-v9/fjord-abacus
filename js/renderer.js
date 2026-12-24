/**
 * High-DPI 2D HTML5 Canvas renderer for Glacier-Floe Abacus.
 * Renders the fjord water backdrop, drifting snow, abacus frame,
 * glacial rods, carved weighted beads, target runes, and particles.
 */

import { BOARD_LAYOUT, CANVAS_HEIGHT, CANVAS_WIDTH, COLORS, FRICTION_MODES } from "./config.js";
import { getBoardBalance, getColumnSums, getRowSum, isRowMatched, validateLedger } from "./board.js";

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.snowflakes = this.createSnowflakes(52);
    this.iceFloes = this.createIceFloes();
    this.configureScale();
  }

  configureScale() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = CANVAS_WIDTH * dpr;
    this.canvas.height = CANVAS_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  createSnowflakes(count) {
    return Array.from({ length: count }, (_, i) => {
      const depth = 0.5 + (i % 4) * 0.25;
      return {
        x: (i * 97) % CANVAS_WIDTH,
        y: (i * 61) % CANVAS_HEIGHT,
        r: (0.9 + (i % 3) * 0.65) * depth,
        speedY: (10 + (i % 5) * 6) * depth,
        drift: (6 + (i % 4) * 4) * depth,
        phase: i * 0.9,
        alpha: 0.22 + depth * 0.34,
      };
    });
  }

  createIceFloes() {
    return [
      { x: 42, y: 572, w: 96, h: 24, drift: 4, phase: 0.2 },
      { x: 220, y: 598, w: 120, h: 20, drift: 3, phase: 1.5 },
      { x: 540, y: 586, w: 112, h: 22, drift: 3.5, phase: 2.8 },
      { x: 758, y: 574, w: 108, h: 26, drift: 4.2, phase: 4.1 },
    ];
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

    // Smooth bead sliding interpolation scaled by current room friction mode
    const friction = FRICTION_MODES[state.frictionMode] || FRICTION_MODES.normal;
    const ease = 1 - Math.exp(-friction.easeRate * dt);
    state.rows.forEach((row, rIdx) => {
      row.beads.forEach((bead, cIdx) => {
        if (state.drag && state.drag.row === rIdx && state.drag.col === cIdx) {
          return;
        }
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

    // Update calving iceberg obstacles patrolling near the fjord divider
    state.icebergs.forEach((berg) => {
      if (berg.row >= state.rows.length) return;
      const geo = this.getRowGeometry(berg.row, state.rows.length);
      berg.x = geo.dividerX + Math.sin(state.time * berg.speed + berg.phase) * 52;
      berg.y = geo.y;
    });
  }

  checkIcebergCollision(state, rowIndex, x) {
    return state.icebergs.some(
      (berg) => berg.row === rowIndex && Math.abs(x - berg.x) < berg.width / 2 + BOARD_LAYOUT.beadRadius * 0.7
    );
  }

  render(state) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    this.drawBackdrop(ctx, state.time);
    this.drawFrame(ctx, state);
    this.drawRodsAndTargets(ctx, state);
    this.drawIcebergs(ctx, state);
    this.drawBeads(ctx, state);
    this.drawParticles(ctx, state);
    this.drawSnow(ctx);
  }

  drawBackdrop(ctx, time) {
    // 1. Polar sky to deep fjord water gradient
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, "#0b2233");
    grad.addColorStop(0.24, "#12344a");
    grad.addColorStop(0.45, COLORS.waterTop);
    grad.addColorStop(0.75, COLORS.waterMid);
    grad.addColorStop(1, COLORS.waterBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 2. Soft aurora ribbons in the upper fjord sky
    ctx.save();
    for (let band = 0; band < 2; band++) {
      ctx.beginPath();
      const baseY = 38 + band * 26;
      for (let x = 0; x <= CANVAS_WIDTH; x += 24) {
        const y = baseY + Math.sin(x * 0.008 + time * 0.35 + band * 1.9) * 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = band === 0 ? "rgba(88, 225, 193, 0.14)" : "rgba(70, 181, 229, 0.12)";
      ctx.lineWidth = band === 0 ? 22 : 16;
      ctx.lineCap = "round";
      ctx.filter = "blur(6px)";
      ctx.stroke();
    }
    ctx.restore();

    // 3. Distant glacier formations & ridge highlights
    ctx.save();
    ctx.fillStyle = "rgba(18, 52, 74, 0.78)";
    ctx.beginPath();
    ctx.moveTo(0, 118);
    ctx.lineTo(86, 48);
    ctx.lineTo(174, 88);
    ctx.lineTo(278, 36);
    ctx.lineTo(382, 82);
    ctx.lineTo(492, 42);
    ctx.lineTo(610, 86);
    ctx.lineTo(724, 34);
    ctx.lineTo(824, 78);
    ctx.lineTo(CANVAS_WIDTH, 50);
    ctx.lineTo(CANVAS_WIDTH, 130);
    ctx.lineTo(0, 130);
    ctx.closePath();
    ctx.fill();

    // Crisp snow-cap ridge highlights
    ctx.strokeStyle = "rgba(198, 234, 246, 0.24)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(86, 48);
    ctx.lineTo(116, 62);
    ctx.moveTo(278, 36);
    ctx.lineTo(314, 52);
    ctx.moveTo(492, 42);
    ctx.lineTo(526, 55);
    ctx.moveTo(724, 34);
    ctx.lineTo(758, 49);
    ctx.stroke();
    ctx.restore();

    // 4. Frozen water channels with gentle drifting currents
    ctx.strokeStyle = COLORS.currentLine;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const baseY = 128 + i * 56;
      ctx.beginPath();
      for (let x = 0; x <= CANVAS_WIDTH; x += 28) {
        const wave = Math.sin(x * 0.012 + time * 0.55 + i * 1.1) * 5;
        if (x === 0) ctx.moveTo(x, baseY + wave);
        else ctx.lineTo(x, baseY + wave);
      }
      ctx.stroke();
    }

    // 5. Drifting foreground ice floes below the abacus frame
    this.iceFloes.forEach((floe) => {
      const fx = floe.x + Math.sin(time * 0.4 + floe.phase) * floe.drift;
      const fy = floe.y + Math.cos(time * 0.55 + floe.phase) * 2;
      ctx.save();
      ctx.fillStyle = "rgba(176, 224, 238, 0.14)";
      ctx.strokeStyle = "rgba(210, 242, 252, 0.26)";
      ctx.lineWidth = 1.2;
      roundRect(ctx, fx, fy, floe.w, floe.h, 8);
      ctx.fill();
      ctx.stroke();

      // Top ice gleam
      ctx.fillStyle = "rgba(235, 250, 255, 0.16)";
      roundRect(ctx, fx + 8, fy + 3, floe.w - 16, 4, 2);
      ctx.fill();
      ctx.restore();
    });
  }

  drawFrame(ctx, state) {
    const board = this.getBoardRect();

    // Header label above board
    const friction = FRICTION_MODES[state.frictionMode] || FRICTION_MODES.normal;
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`FJORD SECTOR ${state.levelIndex + 1}: ${state.levelName.toUpperCase()}`, board.x + 4, board.y - 16);

    const movesUntilShift = 3 - (state.movesUsed % 3);
    ctx.fillStyle = friction.color;
    ctx.textAlign = "center";
    ctx.fillText(`ROOM: ${friction.shortLabel} (SHIFT IN ${movesUntilShift})`, board.x + board.width / 2, board.y - 16);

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
    // Abacus rod
    const rowCount = state.rows.length;
    state.rows.forEach((row, rowIndex) => {
      const geo = this.getRowGeometry(rowIndex, rowCount);
      const rodY = geo.y - BOARD_LAYOUT.rodHeight / 2;
      const isRowHovered = state.hover && state.hover.row === rowIndex;

      // Subtle row highlight strip when hovered
      if (isRowHovered) {
        ctx.save();
        ctx.fillStyle = "rgba(88, 225, 193, 0.06)";
        roundRect(ctx, geo.innerLeft - 6, geo.y - 30, geo.rodWidth + 12, 60, 12);
        ctx.fill();
        ctx.restore();
      }

      // Abacus rod
      const rodGrad = ctx.createLinearGradient(0, rodY, 0, rodY + BOARD_LAYOUT.rodHeight);
      rodGrad.addColorStop(0, isRowHovered ? "#9dd0e6" : COLORS.rodHighlight);
      rodGrad.addColorStop(1, COLORS.rodFill);
      ctx.fillStyle = rodGrad;
      roundRect(ctx, geo.innerLeft, rodY, geo.rodWidth, BOARD_LAYOUT.rodHeight, 6);
      ctx.fill();

      // Alignment position notches along the rod (left reserve & right active)
      const r = BOARD_LAYOUT.beadRadius;
      const gap = r * 2 + 8;
      const slotCount = row.beads.length;
      ctx.save();
      for (let i = 0; i < slotCount; i++) {
        // Left reserve slot marker
        const lx = geo.innerLeft + r + 10 + i * gap;
        if (lx < geo.dividerX - 18) {
          ctx.beginPath();
          ctx.arc(lx, geo.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(185, 220, 232, 0.28)";
          ctx.fill();
        }
        // Right active slot marker
        const rx = geo.innerRight - r - 10 - i * gap;
        if (rx > geo.dividerX + 18) {
          ctx.beginPath();
          ctx.arc(rx, geo.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(88, 225, 193, 0.35)";
          ctx.fill();
        }
      }
      ctx.restore();

      // Target rune badge with live ledger validation feedback
      const validation = validateLedger(state.rows).entries[rowIndex];
      const matched = validation.status === "correct";
      const isOver = validation.status === "over";
      const sum = validation.sum;
      const badgeW = 84;
      const badgeH = 44;
      const bx = geo.targetX - badgeW / 2;
      const by = geo.y - badgeH / 2;

      ctx.fillStyle = matched
        ? COLORS.targetMatched
        : isOver
          ? "rgba(240, 123, 111, 0.18)"
          : COLORS.targetIdle;
      ctx.strokeStyle = matched
        ? COLORS.targetMatchedStroke
        : isOver
          ? COLORS.warnCoral
          : COLORS.targetIdleStroke;
      ctx.lineWidth = matched || isOver ? 2 : 1.25;
      roundRect(ctx, bx, by, badgeW, badgeH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 17px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = matched ? COLORS.dividerGlow : isOver ? COLORS.warnCoral : COLORS.textLight;
      ctx.fillText(`${sum} / ${row.target}`, geo.targetX, geo.y - 5);

      // Compact delta / check indicator
      ctx.font = "600 10px 'Segoe UI', system-ui, sans-serif";
      const statusText = matched
        ? "✓ MATCH"
        : isOver
          ? `+${validation.delta} OVER`
          : `${validation.delta} SHORT`;
      ctx.fillStyle = matched ? COLORS.dividerGlow : isOver ? COLORS.warnCoral : COLORS.textMuted;
      ctx.fillText(statusText, geo.targetX, geo.y + 12);
    });

    // Bottom calculation summary strip inside the abacus frame
    if (rowCount > 0) {
      const board = this.getBoardRect();
      const balance = getBoardBalance(state.rows);
      const colSums = getColumnSums(state.rows);
      const activeBeads = state.rows.reduce(
        (acc, row) => acc + row.beads.filter((b) => b.side === "right").length,
        0
      );

      const balanceLabel =
        balance.delta === 0
          ? "BALANCE: EVEN"
          : balance.delta > 0
            ? `BALANCE: +${balance.delta} OVER`
            : `BALANCE: ${balance.delta} SHORT`;

      const footY = board.y + board.height - 14;
      ctx.save();
      ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = COLORS.textMuted;
      ctx.textAlign = "left";
      ctx.fillText(`COLS: [${colSums.join(" · ")}]`, board.x + BOARD_LAYOUT.framePadding + 4, footY);

      ctx.textAlign = "center";
      ctx.fillStyle = balance.balanced ? COLORS.dividerGlow : COLORS.warnCoral;
      ctx.fillText(balanceLabel, board.x + board.width / 2, footY);

      ctx.textAlign = "right";
      ctx.fillStyle = balance.balanced ? COLORS.dividerGlow : COLORS.textLight;
      ctx.fillText(
        `ACTIVE: ${activeBeads} | ${balance.activeTotal} / ${balance.targetTotal}`,
        board.x + board.width - BOARD_LAYOUT.framePadding - 4,
        footY
      );
      ctx.restore();
    }
  }

  drawIcebergs(ctx, state) {
    state.icebergs.forEach((berg) => {
      const hw = berg.width / 2;
      ctx.save();
      ctx.translate(berg.x, berg.y);
      ctx.fillStyle = "rgba(182, 232, 248, 0.85)";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw, 14);
      ctx.lineTo(-hw * 0.6, -16);
      ctx.lineTo(-hw * 0.1, -24);
      ctx.lineTo(hw * 0.45, -12);
      ctx.lineTo(hw, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle danger sheen
      ctx.fillStyle = "rgba(240, 123, 111, 0.25)";
      ctx.beginPath();
      ctx.arc(0, -4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  drawBeads(ctx, state) {
    const r = BOARD_LAYOUT.beadRadius;
    state.rows.forEach((row, rowIndex) => {
      row.beads.forEach((bead, colIndex) => {
        const isSelected = state.selected.row === rowIndex && state.selected.col === colIndex;
        const isHover = state.hover && state.hover.row === rowIndex && state.hover.col === colIndex;
        const isDragged = state.drag && state.drag.row === rowIndex && state.drag.col === colIndex;
        const palette = COLORS.beadWeights[bead.weight] || COLORS.beadWeights[1];

        ctx.save();
        if (isDragged) {
          ctx.shadowColor = COLORS.dividerGlow;
          ctx.shadowBlur = 16;
        }
        if (isSelected || isHover || isDragged) {
          ctx.beginPath();
          ctx.arc(bead.x, bead.y, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = isDragged
            ? COLORS.dividerGlow
            : isSelected
              ? COLORS.selectionRing
              : "rgba(237, 247, 251, 0.55)";
          ctx.lineWidth = isSelected || isDragged ? 2.5 : 1.5;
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

        // Active-side individual counter pip underneath counted beads
        if (bead.side === "right") {
          ctx.beginPath();
          ctx.arc(bead.x, bead.y + r + 8, 3, 0, Math.PI * 2);
          ctx.fillStyle = COLORS.dividerGlow;
          ctx.fill();
        }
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
    this.snowflakes.forEach((s) => {
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = COLORS.snowParticle;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
