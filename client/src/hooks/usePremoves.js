import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  applyPremove,
  getPremoveMovesForPiece,
  getPremovePosition,
  validatePremoveSequence,
} from '../boardRules';

export function usePremoves({
  // refs (live game state, not React state)
  socketRef,
  gameIdRef,
  playerColorRef,
  fenRef,

  // read-only state from the latest render
  premovesEnabled,
  capabilities,

  // actions from App.jsx
  sendOnlineMove,       // (from, to, promotion) => boolean  — trySendOnlineMove
  clearSelection,       // () => void
}) {
  // The ref is the source of truth. The state value exists only to
  // force a re-render when the queue changes.
  const premoveQueueRef = useRef([]);
  const premoveSendingRef = useRef(false);
  const [, forceRender] = useState(0);

  // Derived view for rendering:
  const premoveSquares = new Set();
  for (const move of premoveQueueRef.current) {
    premoveSquares.add(move.from);
    premoveSquares.add(move.to);
  }

  const rerender = useCallback(() => {
    forceRender((n) => n + 1);
  }, []);

  const setQueue = useCallback((next) => {
    premoveQueueRef.current = next;
    rerender();
  }, [rerender]);

  function clearPremoves() {
    premoveQueueRef.current = [];
    premoveSendingRef.current = false;
    rerender();
  }

  // Disabling premoves must flush the queue.
  useEffect(() => {
    if (!premovesEnabled) {
      clearPremoves();
    }
  }, [premovesEnabled]);

  function getAvailablePremoveMoves(square) {
    const color = playerColorRef.current;
    if (!capabilities.premoves || !color) return [];

    const simulatedFen = getPremovePosition(
      fenRef.current,
      premoveQueueRef.current,
      color,
    );
    if (!simulatedFen) return [];

    return getPremoveMovesForPiece(simulatedFen, square, color);
  }

  function queuePremove(from, to, promotion = '') {
    const color = playerColorRef.current;
    if (!gameIdRef.current || !color) return false;

    // Validate against the position that includes already-queued premoves.
    const baseFen = premoveQueueRef.current.length
      ? getPremovePosition(fenRef.current, premoveQueueRef.current, color)
          ?? fenRef.current
      : fenRef.current;

    if (!validatePremoveSequence(baseFen, [{ from, to, promotion }], color, true)) {
      return false;
    }

    const nextQueue = [...premoveQueueRef.current, { from, to, promotion }];
    setQueue(nextQueue);

    if (
      new Chess(fenRef.current).turn() === color &&
      !premoveSendingRef.current
    ) {
      window.setTimeout(() => tryExecuteNextPremove(), 0);
    }
    return true;
  }

  function queueOrPromptPremove(from, to, promotion = '') {
    if (!premovesEnabled) return;
    if (queuePremove(from, to, promotion)) clearSelection();
  }

  function tryExecuteNextPremove() {
    if (!gameIdRef.current || premoveSendingRef.current) return;

    const queue = premoveQueueRef.current;
    if (!queue.length) return;

    const color = playerColorRef.current;
    if (!color) { clearPremoves(); return; }

    const currentFen = fenRef.current;
    const currentGame = new Chess(currentFen);
    if (currentGame.turn() !== color) return;

    const move = queue[0];

    // A premove onto our own piece means the expected capture never
    // happened -> drop the whole queue.
    const destination = currentGame.get(move.to);
    if (destination && destination.color === color) {
      clearPremoves();
      return;
    }

    const simulated = applyPremove(currentFen, move, color, false);
    if (!simulated) { clearPremoves(); return; }

    const sent = sendOnlineMove(move.from, move.to, move.promotion ?? '');
    if (!sent) return;
    premoveSendingRef.current = true;
  }

  function reconcilePremoves(nextFen, newMoves) {
    let queue = premoveQueueRef.current;
    if (!queue.length) return;

    // Only drop the first premove once the server has confirmed that
    // exact UCI move.
    if (premoveSendingRef.current) {
      const sentMove = queue[0];
      const sentUci =
        `${sentMove.from}${sentMove.to}${sentMove.promotion ?? ''}`;
      if (newMoves.includes(sentUci)) {
        queue = queue.slice(1);
        setQueue(queue);
        premoveSendingRef.current = false;
      }
    }

    queue = premoveQueueRef.current;
    if (!queue.length) return;

    const color = playerColorRef.current;
    if (!color) { clearPremoves(); return; }

    // Drop leading premoves that are now impossible. A recapture
    // premove is only valid if the destination no longer holds our
    // own piece.
    while (queue.length) {
      const head = queue[0];
      const headGame = new Chess(nextFen);
      const dest = headGame.get(head.to);
      const ownDestination = dest && dest.color === color;

      const valid =
        !ownDestination &&
        validatePremoveSequence(nextFen, queue, color, false);

      if (valid) break;

      if (ownDestination) { queue = []; break; }
      queue = queue.slice(0, -1);
    }

    if (queue.length !== premoveQueueRef.current.length) {
      setQueue(queue);
    }

    if (!queue.length) return;

    const currentGame = new Chess(nextFen);
    if (
      currentGame.turn() === color &&
      !premoveSendingRef.current
    ) {
      window.setTimeout(() => tryExecuteNextPremove(), 0);
    }
  }

  return {
    // read-only view for rendering
    premoveSquares,

    // imperative API
    clearPremoves,
    getAvailablePremoveMoves,
    queuePremove,
    queueOrPromptPremove,
    tryExecuteNextPremove,
    reconcilePremoves,

    // escape hatch if you ever need to inspect the queue
    premoveQueueRef,
  };
}