// hooks/useMatchmaking.js
import {  useRef, useState } from 'react';
import { GAME_PHASE } from '../gameMode';
import { isRatedAllowed } from '../timeControls';

const ATTEMPT_TIMEOUT_MS = 60_000;

export function useMatchmaking({
  socketRef,
  gameIdRef,
  selectedTimeControl,
  onPhaseChange,     // setPhase
  onStatusChange,    // setGameStatus
  onSandboxClear,    // setSandboxFen(null)
  onEndMessageClear, // setGameEndMessage(null)
}) {
  const [cancelling, setCancelling] = useState(false);

  const attemptRef = useRef(null);
  // { id, promise, abortController, timeoutId }

  function clearAttempt(attemptId = null) {
    const attempt = attemptRef.current;
    if (!attempt) return;
    if (attemptId != null && attempt.id !== attemptId) return;

    if (attempt.timeoutId) clearTimeout(attempt.timeoutId);
    if (attempt.abortController) attempt.abortController.abort();
    attemptRef.current = null;
  }

  function endSearch({ phase = GAME_PHASE.IDLE } = {}) {
    onPhaseChange(phase);
  }

  async function start() {
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      onStatusChange('Game server is not connected');
      return;
    }
    if ( attemptRef.current) {
      onStatusChange('Already searching for an opponent');
      return;
    }

    setCancelling(false);

    const { time, increment, rated } = selectedTimeControl;
    if (rated && !isRatedAllowed(time)) {
      onStatusChange('Rated games require Rapid or slower.');
      return;
    }

    const attemptId = crypto.randomUUID();
    const abortController = new AbortController();
    const placeholder = { id: attemptId, promise: null, abortController, timeoutId: null };

    // Reserve the slot synchronously BEFORE any side effect, so a
    // double-click can't slip a second attempt through.
    attemptRef.current = placeholder;

    socketRef.current.send(JSON.stringify({ type: 'matchmaking.start', attemptId }));
    
    onPhaseChange(GAME_PHASE.SEARCHING);
    onSandboxClear();
    onStatusChange('Searching for an opponent...');
    onEndMessageClear();

    // Timeout: if the server never responds with game.found / gameFull /
    // error, un-wedge the UI.
    placeholder.timeoutId = setTimeout(() => {
      if (attemptRef.current?.id !== attemptId) return;
      socketRef.current?.send(
        JSON.stringify({ type: 'matchmaking.cancel', attemptId }),
      );
      clearAttempt(attemptId);
      endSearch();
      onStatusChange('Matchmaking timed out. Please try again.');
    }, ATTEMPT_TIMEOUT_MS);

    const startPromise = fetch('/api/game/start', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ time, increment, rated, attemptId }),
      signal: abortController.signal,
    }).then(async (response) => ({ response, data: await response.json() }));

    placeholder.promise = startPromise;

    try {
      const { response, data } = await startPromise;
      if (!response.ok) throw new Error(data.error ?? 'Unable to start game search');
    } catch (error) {
      socketRef.current?.send(
        JSON.stringify({ type: 'matchmaking.cancel', attemptId }),
      );
      if (attemptRef.current) {
        clearAttempt(attemptId);
        endSearch();
        if (error.name !== 'AbortError') onStatusChange(error.message);
      }
    }
  }

  async function cancel() {
    const attempt = attemptRef.current;
    if (!attempt) return;
    const attemptId = attempt.id;

    socketRef.current?.send(
      JSON.stringify({ type: 'matchmaking.cancel', attemptId }),
    );
    setCancelling(true);

    try {
      if (attempt.promise) {
        try { await attempt.promise; } catch { /* reported by start() */ }
      }

      // The attempt may have been replaced while we awaited.
      if (attemptRef.current?.id !== attemptId) return;

      // A game was found while cancellation was pending.
      if (gameIdRef.current) {
        endSearch({ phase: GAME_PHASE.SEARCHING }); // gameFull will move to PLAYING
        clearAttempt(attemptId);
        onStatusChange('Game found');
        return;
      }

      const response = await fetch('/api/game/cancel', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 404) {
        onStatusChange(
          gameIdRef.current
            ? 'Game found'
            : 'Game search is no longer active',
        );
        clearAttempt(attemptId);
        endSearch();
        return;
      }

      if (!response.ok) {
        throw new Error(data.error ?? 'Unable to cancel game search');
      }

      clearAttempt(attemptId);
      endSearch();
      onStatusChange('Game search cancelled');
    } catch (error) {
      if (attemptRef.current?.id === attemptId) {
        clearAttempt(attemptId);
        endSearch();
        onStatusChange(error.message);
      }
    } finally {
      setCancelling(false);
    }
  }

  // Called from the socket handler when the server sends game.found.
  // At this point the server has a real game; the attempt must not be
  // cancelled further. gameFull will arrive shortly.
  function handleGameFound() {
    const attempt = attemptRef.current;
    if (attempt?.timeoutId) clearTimeout(attempt.timeoutId);
    attemptRef.current = null;
    onPhaseChange(GAME_PHASE.SEARCHING); // still waiting for gameFull
  }

  // Called from the socket handler when an error arrives with
  // scope === 'matchmaking'.
  function handleMatchmakingError(message) {
    clearAttempt();
    endSearch();
    if (message) onStatusChange(message);
  }

  // Called by resetSessionState().
  function reset() {
    clearAttempt();
    setCancelling(false);
  }

  return {
    cancelling,
    start,
    cancel,
    handleGameFound,
    handleMatchmakingError,
    reset,
    attemptRef,
  };
}