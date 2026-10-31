// moveIntent.js
import { Chess } from 'chess.js';
import {
  isPawnPromotionMove,
  validatePremoveSequence,
  getPremovePosition,
} from './boardRules';
import {
  GAME_MODE,
  GAME_PHASE,
  getEffectiveCapabilities,
  canPlayerMove,
} from './gameMode';

function classifyIntent(model, intent) {
  const { fen, playerColor, mode, phase, premoveQueue = [] } = model;
  const { from, to, promotion = '' } = intent;

  const caps = getEffectiveCapabilities(mode, phase);   
  const game = new Chess(fen);
  const piece = game.get(from);

  const isSandboxLike =
    (mode === GAME_MODE.LOCAL && phase === GAME_PHASE.SANDBOX) ||
    phase === GAME_PHASE.ENDED;

  if (!piece) {
    return { kind: 'no-piece' };
  }

  const color = isSandboxLike
    ? game.turn()
    : caps.assignedColor
      ? playerColor
      : game.turn();

  if (!color || piece.color !== color) {
    return { kind: 'wrong-color', color };
  }

  const isOurTurn = game.turn() === color;
  const needsPromotion = isPawnPromotionMove(piece, to) && !promotion;

  if (isOurTurn) {
    if (needsPromotion) {
      return { kind: 'promotion', from, to, color, piece, premove: false };
    }

    if (caps.remoteMoves) {
      if (!canPlayerMove(mode, { piece, playerColor, turn: game.turn() })) {
        return { kind: 'wrong-color', color };
      }
      return { kind: 'remote', from, to, promotion, color, piece };
    }

    if (caps.localMoves || isSandboxLike) {
      return {
        kind: 'local',
        from,
        to,
        promotion,
        color,
        piece,
        sandboxLike: isSandboxLike,
      };
    }

    return { kind: 'rejected', reason: 'no-move-capability' };
  }

  if (!caps.premoves) {
    return { kind: 'wrong-color', color };
  }

  if (needsPromotion) {
    return { kind: 'promotion', from, to, color, piece, premove: true };
  }

  const baseFen = premoveQueue.length
    ? getPremovePosition(fen, premoveQueue, color) ?? fen
    : fen;

  if (!validatePremoveSequence(baseFen, [{ from, to, promotion }], color, true)) {
    return { kind: 'illegal-premove', from, to, color, piece };
  }

  return { kind: 'premove', from, to, promotion, color, piece };
}

function classifySelection(model, square) {
  const { fen, playerColor, mode, phase } = model;
  const caps = getEffectiveCapabilities(mode, phase);
  const game = new Chess(fen);
  const piece = game.get(square);

  if (!piece) return { kind: 'no-piece' };

  const isSandboxLike =
    (mode === GAME_MODE.LOCAL && phase === GAME_PHASE.SANDBOX) ||
    phase === GAME_PHASE.ENDED;

  const color = isSandboxLike
    ? game.turn()
    : caps.assignedColor
      ? playerColor
      : game.turn();

  if (!color || piece.color !== color) return { kind: 'wrong-color', color };

  const isOurTurn = game.turn() === color;
  if (isOurTurn) return { kind: 'select-own', color, piece };
  if (!caps.premoves) return { kind: 'wrong-color', color };
  return { kind: 'select-premove', color, piece };
}

export { classifyIntent, classifySelection };