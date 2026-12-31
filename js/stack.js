(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MazeStack = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function cloneValue(value) {
    if (
      value &&
      typeof value === 'object' &&
      typeof value.row === 'number' &&
      typeof value.col === 'number'
    ) {
      return { row: value.row, col: value.col };
    }
    return value;
  }

  /**
   * LIFO Stack structure used to record player movement history for Undo/Redo.
   */
  class MoveStack {
    constructor() {
      this._items = [];
    }

    push(item) {
      if (item === undefined || item === null) {
        return this.size;
      }
      this._items.push(cloneValue(item));
      return this._items.length;
    }

    pop() {
      if (this._items.length === 0) {
        return null;
      }
      return this._items.pop();
    }

    peek() {
      if (this._items.length === 0) {
        return null;
      }
      return cloneValue(this._items[this._items.length - 1]);
    }

    isEmpty() {
      return this._items.length === 0;
    }

    get size() {
      return this._items.length;
    }

    clear() {
      this._items.length = 0;
    }

    toArray() {
      return this._items.map(cloneValue);
    }
  }

  /**
   * Manages Undo and Redo using two MoveStack instances.
   * undoStack.size always equals the player's current step count from Start.
   */
  class MoveHistory {
    constructor() {
      this.undoStack = new MoveStack();
      this.redoStack = new MoveStack();
      this.undoCount = 0;
      this.redoCount = 0;
    }

    recordMove(fromPos) {
      this.undoStack.push(fromPos);
      this.redoStack.clear();
    }

    undo(currentPos) {
      if (this.undoStack.isEmpty()) {
        return null;
      }
      const previous = this.undoStack.pop();
      this.redoStack.push(currentPos);
      this.undoCount += 1;
      return previous;
    }

    redo(currentPos) {
      if (this.redoStack.isEmpty()) {
        return null;
      }
      const next = this.redoStack.pop();
      this.undoStack.push(currentPos);
      this.redoCount += 1;
      return next;
    }

    canUndo() {
      return !this.undoStack.isEmpty();
    }

    canRedo() {
      return !this.redoStack.isEmpty();
    }

    get steps() {
      return this.undoStack.size;
    }

    getTrail(currentPos) {
      const trail = this.undoStack.toArray();
      if (currentPos) {
        trail.push(cloneValue(currentPos));
      }
      return trail;
    }

    reset() {
      this.undoStack.clear();
      this.redoStack.clear();
      this.undoCount = 0;
      this.redoCount = 0;
    }
  }

  return {
    MoveStack: MoveStack,
    MoveHistory: MoveHistory
  };
});
