'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const MazeCore = require('../js/maze.js');
const { MoveStack, MoveHistory } = require('../js/stack.js');
const { Queue, solveBFS, solveDFS, validatePath } = require('../js/solver.js');

describe('Maze Generator (Recursive Backtracking)', function () {
  it('validates odd maze sizes >= 5', function () {
    assert.throws(() => MazeCore.normalizeSize(4), RangeError);
    assert.throws(() => MazeCore.normalizeSize(16), RangeError);
    assert.throws(() => MazeCore.normalizeSize(3), RangeError);
    assert.throws(() => MazeCore.normalizeSize(15.5), RangeError);
    assert.equal(MazeCore.normalizeSize(15), 15);
    assert.equal(MazeCore.normalizeSize(21), 21);
    assert.equal(MazeCore.normalizeSize(31), 31);
  });

  it('produces valid deterministic mazes with seeded RNG', function () {
    const a = MazeCore.generateMaze(15, { rng: MazeCore.createSeededRng(42) });
    const b = MazeCore.generateMaze(15, { rng: MazeCore.createSeededRng(42) });
    assert.deepEqual(a.grid, b.grid);
    assert.deepEqual(a.start, { row: 1, col: 1 });
    assert.deepEqual(a.end, { row: 13, col: 13 });
  });

  it('keeps outer borders walled, contains only 0/1, and opens S and E', function () {
    [15, 21, 31].forEach((size) => {
      const maze = MazeCore.generateMaze(size, { rng: MazeCore.createSeededRng(size * 17) });
      assert.equal(maze.grid.length, size);
      assert.equal(maze.grid[0].length, size);

      for (let i = 0; i < size; i += 1) {
        assert.equal(maze.grid[0][i], MazeCore.CELL_WALL);
        assert.equal(maze.grid[size - 1][i], MazeCore.CELL_WALL);
        assert.equal(maze.grid[i][0], MazeCore.CELL_WALL);
        assert.equal(maze.grid[i][size - 1], MazeCore.CELL_WALL);
      }

      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          assert.ok(maze.grid[r][c] === 0 || maze.grid[r][c] === 1);
        }
      }

      assert.equal(maze.grid[maze.start.row][maze.start.col], MazeCore.CELL_PATH);
      assert.equal(maze.grid[maze.end.row][maze.end.col], MazeCore.CELL_PATH);
    });
  });

  it('always generates solvable perfect mazes across many seeds and difficulties', function () {
    const sizes = [15, 21, 31];
    for (const size of sizes) {
      for (let seed = 1; seed <= 25; seed += 1) {
        const maze = MazeCore.generateMaze(size, {
          rng: MazeCore.createSeededRng(size * 1000 + seed)
        });
        const bfs = solveBFS(maze.grid, maze.start, maze.end);
        const dfs = solveDFS(maze.grid, maze.start, maze.end);

        assert.equal(bfs.found, true, `BFS failed for ${size}x${size} seed ${seed}`);
        assert.equal(dfs.found, true, `DFS failed for ${size}x${size} seed ${seed}`);
        assert.equal(validatePath(maze.grid, maze.start, maze.end, bfs.path).valid, true);
        assert.equal(validatePath(maze.grid, maze.start, maze.end, dfs.path).valid, true);
        assert.equal(bfs.steps, bfs.path.length - 1);
        assert.equal(dfs.steps, dfs.path.length - 1);
        assert.ok(
          bfs.steps <= dfs.steps,
          `Expected BFS (${bfs.steps}) <= DFS (${dfs.steps}) on ${size}x${size} seed ${seed}`
        );

        // Perfect maze property: graph is connected with |E| = |V| - 1 (no cycles)
        const totalPassable = MazeCore.countPassableCells(maze.grid);
        let undirectedEdgeSum = 0;
        for (let r = 0; r < size; r += 1) {
          for (let c = 0; c < size; c += 1) {
            if (maze.grid[r][c] !== 0) continue;
            for (const dir of MazeCore.MOVE_DIRS) {
              if (MazeCore.isPassable(maze.grid, r + dir.dr, c + dir.dc)) {
                undirectedEdgeSum += 1;
              }
            }
          }
        }
        assert.equal(undirectedEdgeSum / 2, totalPassable - 1);
      }
    }
  });

  it('adds loops when braidRatio > 0 and keeps maze solvable with BFS <= DFS', function () {
    const maze = MazeCore.generateMaze(21, {
      rng: MazeCore.createSeededRng(999),
      braidRatio: 0.2
    });
    assert.ok(maze.loopsAdded > 0);
    const bfs = solveBFS(maze.grid, maze.start, maze.end);
    const dfs = solveDFS(maze.grid, maze.start, maze.end);
    assert.equal(bfs.found, true);
    assert.equal(dfs.found, true);
    assert.ok(bfs.steps <= dfs.steps);
  });
});

describe('MoveStack & MoveHistory (LIFO Undo / Redo)', function () {
  it('handles pop/peek safely on an empty stack without throwing', function () {
    const stack = new MoveStack();
    assert.equal(stack.isEmpty(), true);
    assert.equal(stack.size, 0);
    assert.equal(stack.pop(), null);
    assert.equal(stack.peek(), null);
  });

  it('supports LIFO push, peek, pop, clear, and defensive cloning', function () {
    const stack = new MoveStack();
    const pos = { row: 1, col: 1 };
    stack.push(pos);
    pos.row = 99; // external mutation must not affect stored stack item

    assert.equal(stack.size, 1);
    assert.deepEqual(stack.peek(), { row: 1, col: 1 });

    stack.push({ row: 1, col: 2 });
    stack.push({ row: 2, col: 2 });
    assert.equal(stack.size, 3);
    assert.deepEqual(stack.pop(), { row: 2, col: 2 });
    assert.deepEqual(stack.pop(), { row: 1, col: 2 });
    assert.deepEqual(stack.pop(), { row: 1, col: 1 });
    assert.equal(stack.pop(), null);
    assert.equal(stack.isEmpty(), true);

    stack.push({ row: 3, col: 3 });
    stack.clear();
    assert.equal(stack.size, 0);
  });

  it('handles Undo/Redo history and clears Redo stack on new branch move', function () {
    const history = new MoveHistory();
    let current = { row: 1, col: 1 };

    // Undo at Start (empty stack) must do nothing and not throw
    assert.equal(history.canUndo(), false);
    assert.equal(history.undo(current), null);
    assert.equal(history.undoCount, 0);
    assert.equal(history.steps, 0);

    // Walk S -> (1,2) -> (1,3) -> (2,3)
    history.recordMove(current);
    current = { row: 1, col: 2 };
    history.recordMove(current);
    current = { row: 1, col: 3 };
    history.recordMove(current);
    current = { row: 2, col: 3 };
    assert.equal(history.steps, 3);
    assert.equal(history.canRedo(), false);

    // Undo twice -> back to (1,2)
    current = history.undo(current);
    assert.deepEqual(current, { row: 1, col: 3 });
    current = history.undo(current);
    assert.deepEqual(current, { row: 1, col: 2 });
    assert.equal(history.steps, 1);
    assert.equal(history.undoCount, 2);
    assert.equal(history.canRedo(), true);

    // Redo once -> (1,3)
    current = history.redo(current);
    assert.deepEqual(current, { row: 1, col: 3 });
    assert.equal(history.steps, 2);
    assert.equal(history.redoCount, 1);

    // New branch move clears redo stack
    history.recordMove(current);
    current = { row: 1, col: 4 };
    assert.equal(history.canRedo(), false);
    assert.equal(history.redo(current), null);
    assert.deepEqual(history.getTrail(current), [
      { row: 1, col: 1 },
      { row: 1, col: 2 },
      { row: 1, col: 3 },
      { row: 1, col: 4 }
    ]);

    // Undo all the way past start stays safe
    assert.deepEqual(history.undo(current), { row: 1, col: 3 });
    assert.deepEqual(history.undo({ row: 1, col: 3 }), { row: 1, col: 2 });
    assert.deepEqual(history.undo({ row: 1, col: 2 }), { row: 1, col: 1 });
    assert.equal(history.undo({ row: 1, col: 1 }), null);
    assert.equal(history.steps, 0);
  });
});

describe('Queue (FIFO)', function () {
  it('enqueues and dequeues in strict FIFO order including compaction cycles', function () {
    const queue = new Queue();
    assert.equal(queue.dequeue(), null);
    assert.equal(queue.peek(), null);

    for (let i = 0; i < 150; i += 1) {
      queue.enqueue(i);
    }
    for (let i = 0; i < 100; i += 1) {
      assert.equal(queue.dequeue(), i);
    }
    assert.equal(queue.size, 50);
    assert.equal(queue.peek(), 100);

    for (let i = 150; i < 200; i += 1) {
      queue.enqueue(i);
    }
    for (let i = 100; i < 200; i += 1) {
      assert.equal(queue.dequeue(), i);
    }
    assert.equal(queue.isEmpty(), true);
    assert.equal(queue.dequeue(), null);
  });
});

describe('Solvers: BFS (Queue) & DFS (Recursion)', function () {
  it('proves BFS strictly finds shorter path than DFS in a cyclic maze', function () {
    // Custom open 7x7 maze with cycles where right-first DFS takes a long detour
    // while BFS immediately goes straight down.
    const grid = [
      [1, 1, 1, 1, 1, 1, 1],
      [1, 0, 0, 0, 0, 0, 1],
      [1, 0, 1, 1, 1, 0, 1],
      [1, 0, 1, 0, 0, 0, 1],
      [1, 0, 1, 0, 1, 1, 1],
      [1, 0, 0, 0, 0, 0, 1],
      [1, 1, 1, 1, 1, 1, 1]
    ];
    const start = { row: 1, col: 1 };
    const end = { row: 5, col: 1 };

    const bfs = solveBFS(grid, start, end);
    const dfs = solveDFS(grid, start, end);

    assert.equal(bfs.found, true);
    assert.equal(dfs.found, true);
    assert.equal(bfs.steps, 4); // straight down column 1
    assert.ok(dfs.steps > bfs.steps, `Expected DFS (${dfs.steps}) > BFS (${bfs.steps})`);
    assert.equal(validatePath(grid, start, end, bfs.path).valid, true);
    assert.equal(validatePath(grid, start, end, dfs.path).valid, true);
  });

  it('handles start === end edge case with 0 steps', function () {
    const grid = [
      [1, 1, 1],
      [1, 0, 1],
      [1, 1, 1]
    ];
    const p = { row: 1, col: 1 };
    const bfs = solveBFS(grid, p, p);
    const dfs = solveDFS(grid, p, p);
    assert.equal(bfs.found, true);
    assert.equal(bfs.steps, 0);
    assert.deepEqual(bfs.path, [p]);
    assert.equal(dfs.found, true);
    assert.equal(dfs.steps, 0);
    assert.deepEqual(dfs.path, [p]);
  });

  it('handles unsolvable mazes cleanly without throwing', function () {
    const grid = [
      [1, 1, 1, 1, 1],
      [1, 0, 1, 0, 1],
      [1, 1, 1, 1, 1],
      [1, 0, 0, 0, 1],
      [1, 1, 1, 1, 1]
    ];
    const bfs = solveBFS(grid, { row: 1, col: 1 }, { row: 1, col: 3 });
    const dfs = solveDFS(grid, { row: 1, col: 1 }, { row: 1, col: 3 });
    assert.equal(bfs.found, false);
    assert.deepEqual(bfs.path, []);
    assert.equal(bfs.steps, 0);
    assert.equal(dfs.found, false);
    assert.deepEqual(dfs.path, []);
    assert.equal(dfs.steps, 0);
    assert.ok(dfs.backtrackCount > 0);
  });

  it('produces duplicate-free visitedOrder and valid DFS visit/backtrack trace', function () {
    const maze = MazeCore.generateMaze(15, { rng: MazeCore.createSeededRng(2026) });
    const bfs = solveBFS(maze.grid, maze.start, maze.end);
    const dfs = solveDFS(maze.grid, maze.start, maze.end);

    const bfsSeen = new Set(bfs.visitedOrder.map((c) => MazeCore.cellKey(c.row, c.col)));
    assert.equal(bfsSeen.size, bfs.visitedOrder.length);

    const dfsSeen = new Set(dfs.visitedOrder.map((c) => MazeCore.cellKey(c.row, c.col)));
    assert.equal(dfsSeen.size, dfs.visitedOrder.length);

    const visitEvents = dfs.trace.filter((t) => t.type === 'visit');
    const backtrackEvents = dfs.trace.filter((t) => t.type === 'backtrack');
    assert.equal(visitEvents.length, dfs.visitedCount);
    assert.equal(backtrackEvents.length, dfs.backtrackCount);
    assert.ok(dfs.maxStackDepth >= dfs.path.length);
  });
});
