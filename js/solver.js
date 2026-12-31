(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./maze.js'));
  } else {
    root.MazeSolver = factory(root.MazeCore);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (MazeCore) {
  'use strict';

  /**
   * FIFO Queue with head index for amortized O(1) enqueue/dequeue.
   */
  class Queue {
    constructor() {
      this._items = [];
      this._head = 0;
    }

    enqueue(item) {
      this._items.push(item);
      return this.size;
    }

    dequeue() {
      if (this.isEmpty()) {
        return null;
      }
      const value = this._items[this._head];
      this._items[this._head] = undefined;
      this._head += 1;

      if (this._head === this._items.length) {
        this._items.length = 0;
        this._head = 0;
      } else if (this._head >= 64 && this._head * 2 >= this._items.length) {
        this._items = this._items.slice(this._head);
        this._head = 0;
      }

      return value;
    }

    peek() {
      if (this.isEmpty()) {
        return null;
      }
      return this._items[this._head];
    }

    isEmpty() {
      return this._head >= this._items.length;
    }

    get size() {
      return this._items.length - this._head;
    }

    clear() {
      this._items.length = 0;
      this._head = 0;
    }
  }

  function hasValidEndpoints(grid, start, end) {
    return (
      Array.isArray(grid) &&
      grid.length > 0 &&
      Array.isArray(grid[0]) &&
      start &&
      end &&
      MazeCore.isPassable(grid, start.row, start.col) &&
      MazeCore.isPassable(grid, end.row, end.col)
    );
  }

  function reconstructPath(parentIndices, cols, startIdx, endIdx) {
    const path = [];
    let current = endIdx;
    while (current !== -1) {
      const row = Math.floor(current / cols);
      const col = current % cols;
      path.push({ row: row, col: col });
      if (current === startIdx) {
        break;
      }
      current = parentIndices[current];
    }
    path.reverse();
    if (path.length === 0 || path[0].row !== Math.floor(startIdx / cols) || path[0].col !== startIdx % cols) {
      return [];
    }
    return path;
  }

  /**
   * Finds the shortest path from start to end using Breadth-First Search (Queue).
   */
  function solveBFS(grid, start, end, options) {
    const opts = options || {};
    const dirs = Array.isArray(opts.dirs) ? opts.dirs : MazeCore.MOVE_DIRS;

    if (!hasValidEndpoints(grid, start, end)) {
      return {
        algorithm: 'BFS',
        found: false,
        visitedOrder: [],
        path: [],
        steps: 0,
        visitedCount: 0,
        maxQueueSize: 0
      };
    }

    const rows = grid.length;
    const cols = grid[0].length;
    const total = rows * cols;
    const visited = new Uint8Array(total);
    const parent = new Int32Array(total);
    parent.fill(-1);

    const startIdx = start.row * cols + start.col;
    const endIdx = end.row * cols + end.col;

    const queue = new Queue();
    const visitedOrder = [];

    visited[startIdx] = 1;
    queue.enqueue({ row: start.row, col: start.col, dist: 0 });
    let maxQueueSize = queue.size;
    let found = false;

    while (!queue.isEmpty()) {
      const current = queue.dequeue();
      const curIdx = current.row * cols + current.col;
      visitedOrder.push({ row: current.row, col: current.col, dist: current.dist });

      if (curIdx === endIdx) {
        found = true;
        break;
      }

      for (let i = 0; i < dirs.length; i += 1) {
        const nextRow = current.row + dirs[i].dr;
        const nextCol = current.col + dirs[i].dc;
        if (!MazeCore.isPassable(grid, nextRow, nextCol)) {
          continue;
        }
        const nextIdx = nextRow * cols + nextCol;
        if (visited[nextIdx]) {
          continue;
        }
        visited[nextIdx] = 1;
        parent[nextIdx] = curIdx;
        queue.enqueue({ row: nextRow, col: nextCol, dist: current.dist + 1 });
        if (queue.size > maxQueueSize) {
          maxQueueSize = queue.size;
        }
      }
    }

    const path = found ? reconstructPath(parent, cols, startIdx, endIdx) : [];

    return {
      algorithm: 'BFS',
      found: found,
      visitedOrder: visitedOrder,
      path: path,
      steps: path.length > 0 ? path.length - 1 : 0,
      visitedCount: visitedOrder.length,
      maxQueueSize: maxQueueSize
    };
  }

  /**
   * Finds a path from start to end using recursive Depth-First Search (Backtracking).
   * Returns an interleaved visit/backtrack trace for step-by-step visualization.
   */
  function solveDFS(grid, start, end, options) {
    const opts = options || {};
    const dirs = Array.isArray(opts.dirs) ? opts.dirs : MazeCore.MOVE_DIRS;

    if (!hasValidEndpoints(grid, start, end)) {
      return {
        algorithm: 'DFS',
        found: false,
        visitedOrder: [],
        backtrackOrder: [],
        trace: [],
        path: [],
        steps: 0,
        visitedCount: 0,
        backtrackCount: 0,
        maxStackDepth: 0
      };
    }

    const rows = grid.length;
    const cols = grid[0].length;
    const visited = new Uint8Array(rows * cols);
    const visitedOrder = [];
    const backtrackOrder = [];
    const trace = [];
    const activePath = [];
    let maxStackDepth = 0;
    let found = false;

    function dfs(row, col, depth) {
      const idx = row * cols + col;
      visited[idx] = 1;
      activePath.push({ row: row, col: col });
      if (depth > maxStackDepth) {
        maxStackDepth = depth;
      }

      visitedOrder.push({ row: row, col: col, depth: depth });
      trace.push({ type: 'visit', row: row, col: col, depth: depth });

      if (row === end.row && col === end.col) {
        found = true;
        return true;
      }

      for (let i = 0; i < dirs.length; i += 1) {
        const nextRow = row + dirs[i].dr;
        const nextCol = col + dirs[i].dc;
        if (!MazeCore.isPassable(grid, nextRow, nextCol)) {
          continue;
        }
        const nextIdx = nextRow * cols + nextCol;
        if (visited[nextIdx]) {
          continue;
        }
        if (dfs(nextRow, nextCol, depth + 1)) {
          return true;
        }
      }

      // Dead end: record backtracking and pop from the current recursion path.
      activePath.pop();
      backtrackOrder.push({ row: row, col: col, depth: depth });
      trace.push({ type: 'backtrack', row: row, col: col, depth: depth });
      return false;
    }

    dfs(start.row, start.col, 1);

    const path = found ? activePath.slice() : [];

    return {
      algorithm: 'DFS',
      found: found,
      visitedOrder: visitedOrder,
      backtrackOrder: backtrackOrder,
      trace: trace,
      path: path,
      steps: path.length > 0 ? path.length - 1 : 0,
      visitedCount: visitedOrder.length,
      backtrackCount: backtrackOrder.length,
      maxStackDepth: maxStackDepth
    };
  }

  function validatePath(grid, start, end, path) {
    if (!Array.isArray(path) || path.length === 0) {
      return { valid: false, reason: 'Path is empty.' };
    }
    if (!MazeCore.sameCell(path[0], start)) {
      return { valid: false, reason: 'Path does not start at Start.' };
    }
    if (!MazeCore.sameCell(path[path.length - 1], end)) {
      return { valid: false, reason: 'Path does not end at End.' };
    }

    const seen = new Set();
    for (let i = 0; i < path.length; i += 1) {
      const cell = path[i];
      if (!MazeCore.isPassable(grid, cell.row, cell.col)) {
        return { valid: false, reason: 'Path crosses a wall or out-of-bounds cell.' };
      }
      const key = MazeCore.cellKey(cell.row, cell.col);
      if (seen.has(key)) {
        return { valid: false, reason: 'Path contains duplicate cells.' };
      }
      seen.add(key);

      if (i > 0 && !MazeCore.areAdjacent(path[i - 1], cell)) {
        return { valid: false, reason: 'Path contains non-adjacent jump.' };
      }
    }

    return { valid: true, reason: null };
  }

  return {
    Queue: Queue,
    reconstructPath: reconstructPath,
    solveBFS: solveBFS,
    solveDFS: solveDFS,
    validatePath: validatePath
  };
});
