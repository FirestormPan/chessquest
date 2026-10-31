import { Chess } from 'chess.js';
import { GAME_MODE, GAME_PHASE } from './gameMode';
import {
  parseUciMoves,
  applyMoves,
  getCapturedPieces,
  getLegalMovesForPiece,
} from './boardRules';

const ACTIVE_GAME_KEY = 'chessquest:active-game';

function clockValue(value) {
  const ms = Number(value);
  return Number.isFinite(ms) ? ms : null;
}

function describeGameResult(event, { playerColor }) {
  const winner = event.winner;
  if (winner === 'white' || winner === 'black') {
    const winnerColor = winner === 'white' ? 'w' : 'b';
    return winnerColor === playerColor ? 'You won' : 'Opponent won';
  }
  switch (event.status) {
    case 'draw':
    case 'stalemate':
      return 'Draw';
    case 'aborted':
      return 'Game aborted';
    case 'noStart':
      return 'Game did not start';
    default:
      return `Game ended (${event.status})`;
  }
}

function appendChatMessageIfMissing(messages, newMessage) {
  const alreadyShown = messages.some(
    (m) =>
      m.room === newMessage.room &&
      m.username === newMessage.username &&
      m.text === newMessage.text,
  );
  return alreadyShown ? messages : [...messages, newMessage];
}

export function createGameSocketHandlers({
  // refs
  gameStartFenRef,
  uciHistoryRef,
  playerColorRef,
  gameIdRef,
  matchmakingAttemptRef,
  drawPendingRef,
  takebackPendingRef,
  selectedSquareRef,

  // read-only state (from the latest render)
  account,

  // setters
  setGameStatus,
  setGameMode,
  setMatchmaking,
  setPhase,
  setSandboxFen,
  setGameId,
  setGameRated,
  setPlayerColor,
  setOpponentGone,
  setClaimWinInSeconds,
  setClaimPending,
  setDrawOffer,
  setDrawPending,
  setTakebackOffer,
  setTakebackPending,
  setChatMessages,
  setChatError,
  setClockSnapshot,
  setGameEndMessage,
  setArrows,
  setLegalMoves,

  // actions
  startSession,
  commitPosition,
  clearSelection,
  clearPremoves,
  reconcilePremoves,
}) {
  // --- shared: called by both gameFull and gameState when the game ends ---
  function applyGameEnd({ result }) {
    setChatMessages((current) => [
      ...current,
      { room: 'system', username: '', text: result },
    ]);
    setGameStatus(result);
    setGameEndMessage(result);

    localStorage.removeItem(ACTIVE_GAME_KEY);

    setOpponentGone(false);
    setClaimWinInSeconds(null);
    setClaimPending(false);

    gameIdRef.current = null;
    setGameId(null);
    setGameMode(GAME_MODE.LOCAL);
    setPhase(GAME_PHASE.ENDED);

    setArrows([]);
    clearSelection();
    clearPremoves();
  }

  // --- non-event payload handlers ---
  function handleGameFound(payload) {
    matchmakingAttemptRef.current = null;
    gameIdRef.current = payload.gameId;
    setGameMode(GAME_MODE.LICHESS);
    setMatchmaking(false);
    setGameStatus('Opponent found, waiting for game details...');
  }

  function handleErrorPayload(payload) {
    if (payload.scope === 'chat') setChatError(payload.message);
    if (payload.scope === 'game.move') clearPremoves();
    if (payload.message === 'Draw request was rejected') {
      drawPendingRef.current = false;
      setDrawPending(false);
    }
    if (payload.scope === 'matchmaking') {
      matchmakingAttemptRef.current = null;
      setMatchmaking(false);
      setPhase(GAME_PHASE.IDLE);
    }
    setGameStatus(payload.message);
  }

  function handleDrawResult(payload) {
    if (!payload.ok) {
      drawPendingRef.current = false;
      setDrawPending(false);
      setGameStatus(payload.message ?? 'Draw request was rejected');
    }
  }

  function handleTakebackResult(payload) {
    if (!payload.ok) {
      takebackPendingRef.current = false;
      setTakebackPending(false);
      setGameStatus(payload.message ?? 'Takeback request was rejected');
    }
  }

  function handleClaimVictoryResult(payload) {
    if (!payload.ok) {
      setClaimPending(false);
      setGameStatus(payload.message ?? 'Claim was rejected by Lichess');
    }
  }

  function handleChatError(payload) {
    setChatError(payload.message);
  }

  function handleChatSent(payload) {
    setChatMessages((current) =>
      appendChatMessageIfMissing(current, {
        room: payload.room,
        username: account.username,
        text: payload.text,
      }),
    );
  }

  // --- game.event handlers ---
  function handleOpponentGone(event) {
    setOpponentGone(Boolean(event.gone));
    setClaimWinInSeconds(
      typeof event.claimWinInSeconds === 'number'
        ? event.claimWinInSeconds
        : null,
    );
  }

  function handleChatLine(event) {
    setChatMessages((current) => appendChatMessageIfMissing(current, event));
  }

  function handleGameFull(event) {
    const color =
      event.white?.id?.toLowerCase() === account.username?.toLowerCase()
        ? 'w'
        : 'b';

    localStorage.setItem(ACTIVE_GAME_KEY, event.id);

    const moves = parseUciMoves(event.state.moves);

    playerColorRef.current = color;
    setPlayerColor(color);

    gameIdRef.current = event.id;
    setGameId(event.id);
    setGameRated(Boolean(event.rated));

    setGameMode(GAME_MODE.LICHESS);
    setSandboxFen(null);
    setPhase(
      event.state.status === 'started'
        ? GAME_PHASE.PLAYING
        : GAME_PHASE.ENDED,
    );
    setMatchmaking(false);
    setGameStatus('Game in progress');

    setOpponentGone(false);
    setClaimWinInSeconds(null);
    setClaimPending(false);

    setDrawOffer(false);
    drawPendingRef.current = false;
    setDrawPending(false);

    setChatMessages(Array.isArray(event.chat) ? event.chat : []);
    setChatError('');

    matchmakingAttemptRef.current = null;
    setMatchmaking(false);

    let nextFen;
    try {
      nextFen = startSession(event.initialFen, moves);
    } catch (err) {
      console.error('startSession failed', {
        initialFen: event.initialFen,
        moves,
        err,
      });
      try {
        const startpos = new Chess().fen();
        nextFen = applyMoves(startpos, moves);
        gameStartFenRef.current = startpos;
        commitPosition(nextFen, { uciMoves: moves, clearArrows: true });
      } catch (err2) {
        console.error('startSession fallback also failed', err2);
        const startpos = new Chess().fen();
        gameStartFenRef.current = startpos;
        nextFen = startpos;
        commitPosition(nextFen, { uciMoves: [], clearArrows: true });
        setGameStatus(
          'Could not replay the game moves — showing the starting position',
        );
      }
    }

    setClockSnapshot({
      wtime: clockValue(event.state.wtime),
      btime: clockValue(event.state.btime),
      winc: clockValue(event.clock?.increment) ?? 0,
      binc: clockValue(event.clock?.increment) ?? 0,
      turn: new Chess(nextFen).turn(),
      status: event.state.status,
      updatedAt: Date.now(),
    });

    if (event.state.status !== 'started') {
      const result = describeGameResult(
        { winner: undefined, status: event.state.status },
        { playerColor: color },
      );
      applyGameEnd({ result });
    }
  }

  function handleGameState(event) {
    if (!gameStartFenRef.current) return;

    const nextFen = applyMoves(gameStartFenRef.current, event.moves);
    const moves = parseUciMoves(event.moves);
    const newMoves = moves.slice(uciHistoryRef.current.length);

    if (newMoves.length > 0) setSandboxFen(null);

    setPhase(
      event.status === 'started'
        ? GAME_PHASE.PLAYING
        : GAME_PHASE.ENDED,
    );

    const moveWasMade = newMoves.length > 0;
    const isCapture = moveWasMade
      ? (() => {
          const before = getCapturedPieces(
            gameStartFenRef.current,
            moves.slice(0, uciHistoryRef.current.length),
          );
          const after = getCapturedPieces(gameStartFenRef.current, moves);
          return (
            after.w.length + after.b.length >
            before.w.length + before.b.length
          );
        })()
      : false;

    const ownDrawOffer =
      playerColorRef.current === 'w' ? event.wdraw : event.bdraw;
    const opponentDrawOffer =
      playerColorRef.current === 'w' ? event.bdraw : event.wdraw;
    const ownTakebackOffer =
      playerColorRef.current === 'w' ? event.wtakeback : event.btakeback;
    const opponentTakebackOffer =
      playerColorRef.current === 'w' ? event.btakeback : event.wtakeback;

    if (moveWasMade) {
      takebackPendingRef.current = false;
      setTakebackPending(false);
      setTakebackOffer(false);
      drawPendingRef.current = false;
      setDrawPending(false);
      setDrawOffer(false);
    } else {
      setDrawOffer(Boolean(opponentDrawOffer));
      drawPendingRef.current = Boolean(ownDrawOffer);
      setDrawPending(Boolean(ownDrawOffer));
      setTakebackOffer(Boolean(opponentTakebackOffer));
      takebackPendingRef.current = Boolean(ownTakebackOffer);
      setTakebackPending(Boolean(ownTakebackOffer));
    }

    commitPosition(nextFen, {
      uciMoves: moves,
      clearArrows: newMoves.length > 0,
      isCapture,
    });

    const gameEnded = event.status !== 'started';

    if (gameEnded) {
      clearSelection();
      clearPremoves();
    } else {
      reconcilePremoves(nextFen, newMoves);
    }

    if (!gameEnded && selectedSquareRef.current) {
      const updatedMoves = getLegalMovesForPiece(
        nextFen,
        selectedSquareRef.current,
      );
      if (updatedMoves.length > 0) {
        setLegalMoves(updatedMoves.map((m) => m.to));
      } else {
        clearSelection();
      }
    }

    setClockSnapshot((current) => ({
      ...current,
      wtime: clockValue(event.wtime),
      btime: clockValue(event.btime),
      turn: new Chess(nextFen).turn(),
      status: event.status,
      updatedAt: Date.now(),
    }));

    if (gameEnded) {
      const result = describeGameResult(event, {
        playerColor: playerColorRef.current,
      });
      applyGameEnd({ result });
    }
  }

  // --- dispatchers ---
  function dispatchGameEvent(event) {
    switch (event.type) {
      case 'opponentGone':
        return handleOpponentGone(event);
      case 'chatLine':
        return handleChatLine(event);
      case 'gameFull':
        return handleGameFull(event);
      case 'gameState':
        return handleGameState(event);
      default:
        return;
    }
  }

  function dispatch(message) {
    let payload;
    try {
      payload = JSON.parse(message.data);
    } catch {
      console.error('Failed to parse WS message:', message.data);
      setGameStatus('Received an invalid message from the game server');
      return;
    }

    switch (payload.type) {
      case 'game.found':
        return handleGameFound(payload);
      case 'error':
        return handleErrorPayload(payload);
      case 'game.draw.result':
        return handleDrawResult(payload);
      case 'game.takeback.result':
        return handleTakebackResult(payload);
      case 'game.claimVictory.result':
        return handleClaimVictoryResult(payload);
      case 'game.chat.error':
        return handleChatError(payload);
      case 'game.chat.sent':
        return handleChatSent(payload);
      case 'game.event':
        return dispatchGameEvent(payload.event);
      default:
        return;
    }
  }

  return { dispatch };
}