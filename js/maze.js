(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MazeCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CELL_PATH = 0;
  const CELL_WALL = 1;

  // Carving steps of distance 2 keep a wall divider between room cells.
  const CARVE_DIRS = [
    { dr: -2, dc: 0 },
    { dr: 0, dc: 2 },
    { dr: 2, dc: 0 },
    { dr: 0, dc: -2 }
  ];

  // Traversal order for BFS/DFS neighbor expansion.
  const MOVE_DIRS = [
    { dr: 0, dc: 1, name: 'right' },
    { dr: 1, dc: 0, name: 'down' },
    { dr: 0, dc: -1, name: 'left' },
    { dr: -1, dc: 0, name: 'up' }
  ];

  function createSeededRng(seed) {
    let state = (seed >>> 0) || 1;
    return function nextRandom() {
      state += 0x6d2b79f5;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalizeSize(size) {
    if (!Number.isInteger(size) || size < 5 || size % 2 === 0) {
      throw new RangeError(
        'Maze size must be an odd integer greater than or equal to 5.'
      );
    }
    return size;
  }

  function createGrid(rows, cols, fillValue) {
    const fill = fillValue === undefined ? CELL_WALL : fillValue;
    const grid = new Array(rows);
    for (let r = 0; r < rows; r += 1) {
      grid[r] = new Array(cols).fill(fill);
    }
    return grid;
  }

  function cloneGrid(grid) {
    return grid.map(function (row) {
      return row.slice();
    });
  }

  function shuffleInPlace(items, rng) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  function isInside(grid, row, col) {
    return (
      Array.isArray(grid) &&
      row >= 0 &&
      col >= 0 &&
      row < grid.length &&
      Array.isArray(grid[row]) &&
      col < grid[row].length
    );
  }

  function isPassable(grid, row, col) {
    return isInside(grid, row, col) && grid[row][col] === CELL_PATH;
  }

  function sameCell(a, b) {
    return Boolean(a && b && a.row === b.row && a.col === b.col);
  }

  function areAdjacent(a, b) {
    if (!a || !b) {
      return false;
    }
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
  }

  function cloneCell(cell) {
    return { row: cell.row, col: cell.col };
  }

  function cellKey(row, col) {
    return row + ',' + col;
  }

  /**
   * Opens a limited number of thin interior walls between opposite corridors
   * to introduce cycles without creating wide open 2x2 rooms.
   */
  function addLoops(grid, ratio, rng) {
    if (!ratio || ratio <= 0) {
      return 0;
    }
    const rows = grid.length;
    const cols = grid[0].length;
    const candidates = [];

    for (let r = 1; r < rows - 1; r += 1) {
      for (let c = 1; c < cols - 1; c += 1) {
        if (grid[r][c] !== CELL_WALL) {
          continue;
        }
        const horizontalBridge =
          grid[r][c - 1] === CELL_PATH &&
          grid[r][c + 1] === CELL_PATH &&
          grid[r - 1][c] === CELL_WALL &&
          grid[r + 1][c] === CELL_WALL;
        const verticalBridge =
          grid[r - 1][c] === CELL_PATH &&
          grid[r + 1][c] === CELL_PATH &&
          grid[r][c - 1] === CELL_WALL &&
          grid[r][c + 1] === CELL_WALL;

        if (horizontalBridge || verticalBridge) {
          candidates.push({ row: r, col: c });
        }
      }
    }

    if (candidates.length === 0) {
      return 0;
    }

    shuffleInPlace(candidates, rng);
    const clampedRatio = Math.min(0.45, Math.max(0, ratio));
    const targetOpenings = Math.max(1, Math.round(candidates.length * clampedRatio));
    let opened = 0;

    for (let i = 0; i < candidates.length && opened < targetOpenings; i += 1) {
      const cell = candidates[i];
      const r = cell.row;
      const c = cell.col;
      const horizontalBridge =
        grid[r][c - 1] === CELL_PATH &&
        grid[r][c + 1] === CELL_PATH &&
        grid[r - 1][c] === CELL_WALL &&
        grid[r + 1][c] === CELL_WALL;
      const verticalBridge =
        grid[r - 1][c] === CELL_PATH &&
        grid[r + 1][c] === CELL_PATH &&
        grid[r][c - 1] === CELL_WALL &&
        grid[r][c + 1] === CELL_WALL;

      if (horizontalBridge || verticalBridge) {
        grid[r][c] = CELL_PATH;
        opened += 1;
      }
    }

    return opened;
  }

  /**
   * Generates a maze using Recursive Backtracking.
   * By default produces a perfect maze (unique simple path between any two cells).
   */
  function generateMaze(size, options) {
    const dim = normalizeSize(size);
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const braidRatio = typeof opts.braidRatio === 'number' ? opts.braidRatio : 0;

    const grid = createGrid(dim, dim, CELL_WALL);
    const start = { row: 1, col: 1 };
    const end = { row: dim - 2, col: dim - 2 };

    function carveFrom(row, col) {
      grid[row][col] = CELL_PATH;
      const dirs = shuffleInPlace(CARVE_DIRS.slice(), rng);

      for (let i = 0; i < dirs.length; i += 1) {
        const nextRow = row + dirs[i].dr;
        const nextCol = col + dirs[i].dc;

        if (
          nextRow > 0 &&
          nextRow < dim - 1 &&
          nextCol > 0 &&
          nextCol < dim - 1 &&
          grid[nextRow][nextCol] === CELL_WALL
        ) {
          // Knock down the dividing wall between current and next room cell.
          const wallRow = row + dirs[i].dr / 2;
          const wallCol = col + dirs[i].dc / 2;
          grid[wallRow][wallCol] = CELL_PATH;
          carveFrom(nextRow, nextCol);
        }
      }
    }

    carveFrom(start.row, start.col);

    // Ensure start and end are explicitly open.
    grid[start.row][start.col] = CELL_PATH;
    grid[end.row][end.col] = CELL_PATH;

    const loopsAdded = addLoops(grid, braidRatio, rng);

    return {
      size: dim,
      rows: dim,
      cols: dim,
      grid: grid,
      start: start,
      end: end,
      loopsAdded: loopsAdded
    };
  }

  function countPassableCells(grid) {
    let count = 0;
    for (let r = 0; r < grid.length; r += 1) {
      for (let c = 0; c < grid[r].length; c += 1) {
        if (grid[r][c] === CELL_PATH) {
          count += 1;
        }
      }
    }
    return count;
  }

  return {
    CELL_PATH: CELL_PATH,
    CELL_WALL: CELL_WALL,
    MOVE_DIRS: MOVE_DIRS,
    createSeededRng: createSeededRng,
    normalizeSize: normalizeSize,
    createGrid: createGrid,
    cloneGrid: cloneGrid,
    isInside: isInside,
    isPassable: isPassable,
    sameCell: sameCell,
    areAdjacent: areAdjacent,
    cloneCell: cloneCell,
    cellKey: cellKey,
    addLoops: addLoops,
    generateMaze: generateMaze,
    countPassableCells: countPassableCells
  };
});
