(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./maze.js'));
  } else {
    root.MazeRenderer = factory(root.MazeCore);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (MazeCore) {
  'use strict';

  const THEMES = {
    dark: {
      canvasBg: '#0c1420',
      floorA: '#101a28',
      floorB: '#0e1724',
      gridLine: 'rgba(148, 163, 184, 0.055)',
      wallFill: '#243449',
      wallTop: '#2e415a',
      wallShadow: '#080d16',
      wallBorder: 'rgba(148, 163, 184, 0.14)',
      startFill: '#10b981',
      startText: '#042218',
      startGlow: 'rgba(16, 185, 129, 0.36)',
      endFill: '#f59e0b',
      endText: '#2c1600',
      endGlow: 'rgba(245, 158, 11, 0.4)',
      playerFill: '#f8fafc',
      playerCore: '#0f172a',
      playerRing: '#10b981',
      playerGlow: 'rgba(248, 250, 252, 0.35)',
      trailLine: 'rgba(16, 185, 129, 0.48)',
      hoverFill: 'rgba(248, 250, 252, 0.09)',
      hoverStroke: 'rgba(56, 189, 248, 0.65)',
      bfsVisited: [14, 165, 233],
      bfsFrontier: 'rgba(125, 211, 252, 0.85)',
      bfsPath: '#38bdf8',
      bfsPathCore: '#e0f2fe',
      dfsVisited: [139, 92, 246],
      dfsBacktrack: [251, 113, 133],
      dfsHead: '#e9d5ff',
      dfsPath: '#a78bfa',
      dfsPathCore: '#f5f3ff'
    },
    light: {
      canvasBg: '#ebe5d8',
      floorA: '#f5f1e8',
      floorB: '#f0ebe0',
      gridLine: 'rgba(30, 41, 59, 0.07)',
      wallFill: '#1e293b',
      wallTop: '#2a384e',
      wallShadow: 'rgba(15, 23, 42, 0.24)',
      wallBorder: 'rgba(255, 255, 255, 0.08)',
      startFill: '#059669',
      startText: '#ffffff',
      startGlow: 'rgba(5, 150, 105, 0.28)',
      endFill: '#d97706',
      endText: '#ffffff',
      endGlow: 'rgba(217, 119, 6, 0.3)',
      playerFill: '#0f172a',
      playerCore: '#ffffff',
      playerRing: '#059669',
      playerGlow: 'rgba(15, 23, 42, 0.22)',
      trailLine: 'rgba(5, 150, 105, 0.42)',
      hoverFill: 'rgba(2, 132, 199, 0.12)',
      hoverStroke: 'rgba(2, 132, 199, 0.65)',
      bfsVisited: [2, 132, 199],
      bfsFrontier: 'rgba(2, 132, 199, 0.72)',
      bfsPath: '#0284c7',
      bfsPathCore: '#ffffff',
      dfsVisited: [124, 58, 237],
      dfsBacktrack: [225, 29, 72],
      dfsHead: '#7c3aed',
      dfsPath: '#7c3aed',
      dfsPathCore: '#ffffff'
    }
  };

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  class MazeCanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.baseCanvas = document.createElement('canvas');
      this.baseCtx = this.baseCanvas.getContext('2d');
      this.baseDirty = true;

      this.themeName = 'dark';
      this.maze = null;
      this.cssSize = 0;
      this.dpr = 1;
      this.cellSize = 32;
      this.offsetX = 0;
      this.offsetY = 0;

      // Smooth player animation state
      this.visualPlayer = { x: 1, y: 1 };
      this.targetPlayer = { row: 1, col: 1 };
      this.lastDir = { dr: 0, dc: 1 };
      this.bumpOffset = { x: 0, y: 0 };

      // Trail & overlay state
      this.trail = [];
      this.hoverCell = null;
      this.overlay = null; // { algorithm: 'BFS'|'DFS', cells: Map<idx, {state, bornAt, depth}>, activeCell, path, pathProgress, maxDist }
      this.particles = [];
      this.reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    setTheme(themeName) {
      if (this.themeName !== themeName) {
        this.themeName = themeName === 'light' ? 'light' : 'dark';
        this.baseDirty = true;
      }
    }

    setMaze(maze) {
      this.maze = maze;
      this.targetPlayer = { row: maze.start.row, col: maze.start.col };
      this.visualPlayer = { x: maze.start.col, y: maze.start.row };
      this.lastDir = { dr: 0, dc: 1 };
      this.bumpOffset = { x: 0, y: 0 };
      this.trail = [{ row: maze.start.row, col: maze.start.col }];
      this.hoverCell = null;
      this.overlay = null;
      this.particles = [];
      this.baseDirty = true;
    }

    setPlayer(pos, trail, direction, instant) {
      this.targetPlayer = { row: pos.row, col: pos.col };
      this.trail = trail || [];
      if (direction) {
        this.lastDir = direction;
      }
      if (instant || this.reducedMotion) {
        this.visualPlayer = { x: pos.col, y: pos.row };
      }
    }

    triggerWallBump(dr, dc) {
      if (this.reducedMotion) {
        return;
      }
      this.bumpOffset.x = dc * 0.24;
      this.bumpOffset.y = dr * 0.24;
      this.lastDir = { dr: dr, dc: dc };
    }

    setHoverCell(cell) {
      this.hoverCell = cell;
    }

    setOverlay(overlay) {
      this.overlay = overlay;
    }

    clearOverlay() {
      this.overlay = null;
    }

    spawnVictoryConfetti() {
      if (!this.maze || this.reducedMotion) {
        return;
      }
      const colors = ['#10b981', '#38bdf8', '#f59e0b', '#a78bfa', '#fb7185', '#f8fafc'];
      const originX = this.offsetX + (this.maze.end.col + 0.5) * this.cellSize;
      const originY = this.offsetY + (this.maze.end.row + 0.5) * this.cellSize;
      this.particles = [];

      for (let i = 0; i < 42; i += 1) {
        const angle = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.35;
        const speed = 1.6 + Math.random() * 4.2;
        this.particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 3 + Math.random() * 4,
          color: colors[i % colors.length],
          alpha: 1,
          life: 0,
          maxLife: 45 + Math.random() * 35
        });
      }
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const size = Math.floor(Math.min(rect.width, rect.height));
      if (size <= 0) {
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (size === this.cssSize && dpr === this.dpr && this.canvas.width > 0) {
        return;
      }
      this.cssSize = size;
      this.dpr = dpr;
      this.canvas.width = Math.round(size * dpr);
      this.canvas.height = Math.round(size * dpr);
      this.baseCanvas.width = this.canvas.width;
      this.baseCanvas.height = this.canvas.height;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.baseDirty = true;
      this._updateLayoutMetrics();
    }

    _updateLayoutMetrics() {
      if (!this.maze) {
        return;
      }
      const padding = Math.max(4, Math.floor(this.cssSize * 0.015));
      const usable = this.cssSize - padding * 2;
      this.cellSize = usable / this.maze.cols;
      this.offsetX = padding;
      this.offsetY = padding;
    }

    clientToCell(clientX, clientY) {
      if (!this.maze) {
        return null;
      }
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left - this.offsetX;
      const y = clientY - rect.top - this.offsetY;
      const col = Math.floor(x / this.cellSize);
      const row = Math.floor(y / this.cellSize);
      if (!MazeCore.isInside(this.maze.grid, row, col)) {
        return null;
      }
      return { row: row, col: col };
    }

    _rebuildBaseLayer() {
      if (!this.maze) {
        return;
      }
      this._updateLayoutMetrics();
      const theme = THEMES[this.themeName];
      const ctx = this.baseCtx;
      const size = this.cssSize;
      const cs = this.cellSize;
      const ox = this.offsetX;
      const oy = this.offsetY;
      const grid = this.maze.grid;
      const rows = this.maze.rows;
      const cols = this.maze.cols;

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = theme.canvasBg;
      ctx.fillRect(0, 0, size, size);

      // Floor checkerboard & subtle architectural grid
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (grid[r][c] === MazeCore.CELL_PATH) {
            ctx.fillStyle = (r + c) % 2 === 0 ? theme.floorA : theme.floorB;
            ctx.fillRect(ox + c * cs, oy + r * cs, cs + 0.4, cs + 0.4);
          }
        }
      }

      // Faint grid hairlines
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let r = 0; r <= rows; r += 1) {
        const y = Math.round(oy + r * cs) + 0.5;
        ctx.moveTo(ox, y);
        ctx.lineTo(ox + cols * cs, y);
      }
      for (let c = 0; c <= cols; c += 1) {
        const x = Math.round(ox + c * cs) + 0.5;
        ctx.moveTo(x, oy);
        ctx.lineTo(x, oy + rows * cs);
      }
      ctx.stroke();

      // Wall drop shadows for tactile depth
      const shadowDepth = Math.max(1.5, cs * 0.14);
      ctx.fillStyle = theme.wallShadow;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (grid[r][c] === MazeCore.CELL_WALL && r + 1 < rows && grid[r + 1][c] === MazeCore.CELL_PATH) {
            ctx.fillRect(ox + c * cs, oy + (r + 1) * cs, cs + 0.4, shadowDepth);
          }
        }
      }

      // Solid connected maze walls
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (grid[r][c] !== MazeCore.CELL_WALL) {
            continue;
          }
          const x = ox + c * cs;
          const y = oy + r * cs;
          ctx.fillStyle = theme.wallFill;
          ctx.fillRect(x - 0.25, y - 0.25, cs + 0.5, cs + 0.5);

          // Crisp subtle top bevel on exposed north edges
          if (r === 0 || grid[r - 1][c] === MazeCore.CELL_PATH) {
            ctx.fillStyle = theme.wallTop;
            ctx.fillRect(x, y, cs + 0.3, Math.max(1.5, cs * 0.18));
          }
        }
      }

      // Subtle outer wall highlight stroke
      ctx.strokeStyle = theme.wallBorder;
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + 0.5, oy + 0.5, cols * cs - 1, rows * cs - 1);

      this.baseDirty = false;
    }

    render(now) {
      if (!this.maze || !this.ctx || this.cssSize <= 0) {
        return;
      }
      if (this.baseDirty) {
        this._rebuildBaseLayer();
      }

      const theme = THEMES[this.themeName];
      const ctx = this.ctx;
      const cs = this.cellSize;
      const ox = this.offsetX;
      const oy = this.offsetY;

      // Update smooth player interpolation and wall bump spring
      if (this.reducedMotion) {
        this.visualPlayer.x = this.targetPlayer.col;
        this.visualPlayer.y = this.targetPlayer.row;
        this.bumpOffset.x = 0;
        this.bumpOffset.y = 0;
      } else {
        this.visualPlayer.x += (this.targetPlayer.col - this.visualPlayer.x) * 0.34;
        this.visualPlayer.y += (this.targetPlayer.row - this.visualPlayer.y) * 0.34;
        if (Math.abs(this.targetPlayer.col - this.visualPlayer.x) < 0.002) {
          this.visualPlayer.x = this.targetPlayer.col;
        }
        if (Math.abs(this.targetPlayer.row - this.visualPlayer.y) < 0.002) {
          this.visualPlayer.y = this.targetPlayer.row;
        }
        this.bumpOffset.x *= 0.72;
        this.bumpOffset.y *= 0.72;
        if (Math.abs(this.bumpOffset.x) < 0.003) this.bumpOffset.x = 0;
        if (Math.abs(this.bumpOffset.y) < 0.003) this.bumpOffset.y = 0;
      }

      // Draw cached maze base
      ctx.drawImage(this.baseCanvas, 0, 0, this.cssSize, this.cssSize);

      // Draw algorithm overlay (visited/backtracked cells)
      if (this.overlay) {
        this._drawOverlayCells(ctx, theme, now, ox, oy, cs);
      }

      // Draw player breadcrumb trail from MoveStack
      this._drawTrail(ctx, theme, ox, oy, cs);

      // Draw algorithm solution path ribbon on top of trail
      if (this.overlay && this.overlay.path && this.overlay.path.length > 1) {
        this._drawPathRibbon(ctx, theme, ox, oy, cs);
      }

      // Draw adjacent hover hint
      if (this.hoverCell) {
        const hx = ox + this.hoverCell.col * cs;
        const hy = oy + this.hoverCell.row * cs;
        const pad = Math.max(2, cs * 0.12);
        drawRoundedRect(ctx, hx + pad, hy + pad, cs - pad * 2, cs - pad * 2, cs * 0.22);
        ctx.fillStyle = theme.hoverFill;
        ctx.fill();
        ctx.strokeStyle = theme.hoverStroke;
        ctx.lineWidth = Math.max(1.2, cs * 0.06);
        ctx.stroke();
      }

      // Draw Start (S) and End (E) markers
      this._drawEndpoint(ctx, this.maze.start, 'S', theme.startFill, theme.startText, theme.startGlow, now, false, ox, oy, cs);
      this._drawEndpoint(ctx, this.maze.end, 'E', theme.endFill, theme.endText, theme.endGlow, now, true, ox, oy, cs);

      // Draw active solver head beacon while animating
      if (this.overlay && this.overlay.activeCell) {
        const ac = this.overlay.activeCell;
        const ax = ox + (ac.col + 0.5) * cs;
        const ay = oy + (ac.row + 0.5) * cs;
        ctx.beginPath();
        ctx.arc(ax, ay, cs * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = this.overlay.algorithm === 'BFS' ? theme.bfsFrontier : theme.dfsHead;
        ctx.fill();
      }

      // Draw player token
      this._drawPlayer(ctx, theme, ox, oy, cs);

      // Draw victory particles
      if (this.particles.length > 0) {
        this._drawParticles(ctx);
      }
    }

    _drawOverlayCells(ctx, theme, now, ox, oy, cs) {
      const ov = this.overlay;
      const isBfs = ov.algorithm === 'BFS';
      const pad = Math.max(1, cs * 0.08);
      const radius = Math.max(2, cs * 0.18);

      ov.cells.forEach(function (info) {
        const age = Math.min(1, (now - info.bornAt) / 220);
        const scale = 0.55 + 0.45 * age;
        const w = (cs - pad * 2) * scale;
        const h = (cs - pad * 2) * scale;
        const cx = ox + (info.col + 0.5) * cs;
        const cy = oy + (info.row + 0.5) * cs;

        drawRoundedRect(ctx, cx - w / 2, cy - h / 2, w, h, radius);

        if (isBfs) {
          const distRatio = ov.maxDist > 0 ? Math.min(1, info.dist / ov.maxDist) : 0;
          const alpha = (0.18 + 0.22 * (1 - distRatio * 0.55)) * age;
          const rgb = theme.bfsVisited;
          ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(3) + ')';
          ctx.fill();
        } else if (info.state === 'backtrack') {
          const rgb = theme.dfsBacktrack;
          ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.22 * age).toFixed(3) + ')';
          ctx.fill();
          if (cs >= 16) {
            ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.48 * age).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1, cs * 0.05);
            const arm = cs * 0.14;
            ctx.beginPath();
            ctx.moveTo(cx - arm, cy - arm);
            ctx.lineTo(cx + arm, cy + arm);
            ctx.moveTo(cx + arm, cy - arm);
            ctx.lineTo(cx - arm, cy + arm);
            ctx.stroke();
          }
        } else {
          const rgb = theme.dfsVisited;
          const alpha = 0.34 * age;
          ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(3) + ')';
          ctx.fill();
        }
      });
    }

    _drawTrail(ctx, theme, ox, oy, cs) {
      if (!this.trail || this.trail.length === 0) {
        return;
      }
      ctx.save();
      ctx.beginPath();
      const first = this.trail[0];
      ctx.moveTo(ox + (first.col + 0.5) * cs, oy + (first.row + 0.5) * cs);
      for (let i = 1; i < this.trail.length - 1; i += 1) {
        const p = this.trail[i];
        ctx.lineTo(ox + (p.col + 0.5) * cs, oy + (p.row + 0.5) * cs);
      }
      ctx.lineTo(
        ox + (this.visualPlayer.x + 0.5) * cs,
        oy + (this.visualPlayer.y + 0.5) * cs
      );
      ctx.strokeStyle = theme.trailLine;
      ctx.lineWidth = Math.max(2.5, cs * 0.2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    _drawPathRibbon(ctx, theme, ox, oy, cs) {
      const ov = this.overlay;
      const path = ov.path;
      const progress = Math.max(0, Math.min(1, ov.pathProgress));
      if (progress <= 0) {
        return;
      }

      const maxSeg = (path.length - 1) * progress;
      const whole = Math.floor(maxSeg);
      const frac = maxSeg - whole;
      const isBfs = ov.algorithm === 'BFS';

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ox + (path[0].col + 0.5) * cs, oy + (path[0].row + 0.5) * cs);
      for (let i = 1; i <= whole && i < path.length; i += 1) {
        ctx.lineTo(ox + (path[i].col + 0.5) * cs, oy + (path[i].row + 0.5) * cs);
      }
      if (whole + 1 < path.length && frac > 0) {
        const a = path[whole];
        const b = path[whole + 1];
        const lx = a.col + (b.col - a.col) * frac;
        const ly = a.row + (b.row - a.row) * frac;
        ctx.lineTo(ox + (lx + 0.5) * cs, oy + (ly + 0.5) * cs);
      }

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = isBfs ? theme.bfsPath : theme.dfsPath;
      ctx.lineWidth = Math.max(4, cs * 0.34);
      ctx.shadowColor = isBfs ? theme.bfsPath : theme.dfsPath;
      ctx.shadowBlur = Math.max(6, cs * 0.32);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = isBfs ? theme.bfsPathCore : theme.dfsPathCore;
      ctx.lineWidth = Math.max(1.5, cs * 0.11);
      ctx.stroke();
      ctx.restore();
    }

    _drawEndpoint(ctx, cell, label, fill, textColor, glow, now, pulse, ox, oy, cs) {
      const cx = ox + (cell.col + 0.5) * cs;
      const cy = oy + (cell.row + 0.5) * cs;
      const pad = Math.max(1.5, cs * 0.11);
      const box = cs - pad * 2;

      if (pulse && !this.reducedMotion) {
        const wave = (Math.sin(now / 420) + 1) / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, box * (0.48 + wave * 0.2), 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.globalAlpha = 0.25 + (1 - wave) * 0.35;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.save();
      drawRoundedRect(ctx, cx - box / 2, cy - box / 2, box, box, Math.max(3, cs * 0.22));
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.fillStyle = textColor;
      ctx.font = '800 ' + Math.max(9, Math.floor(cs * 0.5)) + 'px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + Math.max(0.5, cs * 0.03));
      ctx.restore();
    }

    _drawPlayer(ctx, theme, ox, oy, cs) {
      const px = ox + (this.visualPlayer.x + 0.5 + this.bumpOffset.x) * cs;
      const py = oy + (this.visualPlayer.y + 0.5 + this.bumpOffset.y) * cs;
      const r = Math.max(4.5, cs * 0.31);

      ctx.save();
      // Soft halo
      ctx.beginPath();
      ctx.arc(px, py, r * 1.42, 0, Math.PI * 2);
      ctx.fillStyle = theme.playerGlow;
      ctx.fill();

      // Main token body
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = theme.playerFill;
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, cs * 0.085);
      ctx.strokeStyle = theme.playerRing;
      ctx.stroke();

      // Directional dot/chevron showing facing direction
      const dx = this.lastDir.dc * r * 0.32;
      const dy = this.lastDir.dr * r * 0.32;
      ctx.beginPath();
      ctx.arc(px + dx, py + dy, Math.max(1.8, r * 0.28), 0, Math.PI * 2);
      ctx.fillStyle = theme.playerCore;
      ctx.fill();
      ctx.restore();
    }

    _drawParticles(ctx) {
      const next = [];
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        p.life += 1;
        if (p.life >= p.maxLife) {
          continue;
        }
        p.vy += 0.14;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985;
        p.alpha = 1 - p.life / p.maxLife;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.restore();
        next.push(p);
      }
      this.particles = next;
    }
  }

  return {
    MazeCanvasRenderer: MazeCanvasRenderer
  };
});
