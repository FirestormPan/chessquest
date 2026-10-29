import PieceVisual from './PieceVisual';
import ChessSquare from './ChessSquare';
import { useEffect, useRef, useState } from 'react';

const PROMOTION_OPTIONS = ['q', 'r', 'b', 'n'];

const PROMOTION_NAMES = {
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
};

function getPromotionLabel(pieceType) {
  return PROMOTION_NAMES[pieceType] ?? pieceType;
}

function getSquareIndices(square, boardFiles, boardRanks) {
  const fileIndex = boardFiles.indexOf(square[0]);
  const rankIndex = boardRanks.indexOf(Number(square[1]));
  return { fileIndex, rankIndex };
}

function getSquarePosition(square, boardFiles, boardRanks) {
  const { fileIndex, rankIndex } = getSquareIndices(
    square,
    boardFiles,
    boardRanks,
  );
  return {
    left: `${fileIndex * 12.5}%`,
    top: `${rankIndex * 12.5}%`,
  };
}

function squareToArrowPoint(square, boardFiles, boardRanks) {
  const { fileIndex, rankIndex } = getSquareIndices(
    square,
    boardFiles,
    boardRanks,
  );
  return { x: fileIndex + 0.5, y: rankIndex + 0.5 };
}

function trimArrowEnd(from, to, trim) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return to;
  return {
    x: to.x - (dx / len) * trim,
    y: to.y - (dy / len) * trim,
  };
}

function PromotionPicker({
  targetSquare,
  color,
  skinFolder,
  boardRef,
  onSelect,
}) {
  const [popupStyle, setPopupStyle] = useState({ left: 0, top: 0 });

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;

    const squareElement = board.querySelector(
      `[data-square="${targetSquare}"]`,
    );
    if (!squareElement) return;

    const rect = squareElement.getBoundingClientRect();
    setPopupStyle({
      left: rect.left + rect.width / 2,
      top: rect.top + rect.height / 2,
    });
  }, [targetSquare, boardRef]);

  return (
    <div
      className="promotion-popup"
      role="dialog"
      aria-label="Choose a promotion piece"
      style={{
        left: `${popupStyle.left}px`,
        top: `${popupStyle.top}px`,
      }}
      onClick={(event) => event.stopPropagation()}
    >
      {PROMOTION_OPTIONS.map((pieceType) => (
        <button
          key={pieceType}
          type="button"
          className="promotion-option"
          onClick={(event) => {
            event.stopPropagation();
            onSelect(pieceType);
          }}
          aria-label={`Promote pawn to ${getPromotionLabel(pieceType)}`}
        >
          <PieceVisual
            color={color}
            type={pieceType}
            skinFolder={skinFolder}
            className="promotion-piece"
          />
        </button>
      ))}
    </div>
  );
}

export default function ChessBoard({
  game,
  boardFiles,
  boardRanks,
  selectedSquare,
  lastMove,
  legalMoves,
  draggedPiece,
  draggingSquare,
  onSquareClick,
  onPieceClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onBoardClick,
  moveAnimation,
  onMoveAnimationEnd,
  skinFolder,
  playerColor,
  opponentSkinFolder,
  checkedSquare,
  premoveSquares,
  arrows,
  setArrows,
  arrowDrag,
  setArrowDrag,
  promotionChoice,
  onPromotionSelect,
  gameEndMessage
}) {
  const skinColor = playerColor ?? 'w';
  const boardRef = useRef(null);

  function handleArrowPointerDown(event) {
    if (event.button !== 2) return;

    const square = event.target.closest('[data-square]')?.dataset.square;
    if (!square) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    setArrowDrag({
      pointerId: event.pointerId,
      from: square,
      to: square,
    });
  }

  function handleArrowPointerMove(event) {
    if (!arrowDrag || arrowDrag.pointerId !== event.pointerId) return;

    const square = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest('[data-square]')
      ?.dataset.square;

    if (square && square !== arrowDrag.to) {
      setArrowDrag((current) =>
        current ? { ...current, to: square } : null,
      );
    }
  }

  function handleArrowPointerUp(event) {
    if (!arrowDrag || arrowDrag.pointerId !== event.pointerId) return;

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Pointer capture may already have been released.
    }

    const { from, to } = arrowDrag;
    setArrowDrag(null);

    if (from === to) {
      setArrows([]);
      return;
    }

    setArrows((current) => {
      const existing = current.findIndex(
        (arrow) => arrow.from === from && arrow.to === to,
      );

      if (existing !== -1) {
        return current.filter((_, index) => index !== existing);
      }

      return [...current, { from, to }];
    });
  }

  function handleArrowPointerCancel(event) {
    if (arrowDrag?.pointerId === event.pointerId) {
      setArrowDrag(null);
    }
  }

  function renderArrow(arrow, key, opacity = 1) {
    const start = squareToArrowPoint(arrow.from, boardFiles, boardRanks);
    const end = squareToArrowPoint(arrow.to, boardFiles, boardRanks);
    const trimmedEnd = trimArrowEnd(start, end, 0.15);

    return (
      <line
        key={key}
        x1={start.x}
        y1={start.y}
        x2={trimmedEnd.x}
        y2={trimmedEnd.y}
        stroke="rgba(255, 170, 0, 0.9)"
        strokeWidth="0.14"
        strokeLinecap="round"
        markerEnd="url(#arrowhead)"
        opacity={opacity}
      />
    );
  }

  return (
    <div className="board-frame">
      <div className="board-layout">
        <div className="rank-labels" aria-hidden="true">
          {boardRanks.map((rank) => (
            <span key={rank}>{rank}</span>
          ))}
        </div>

        <div className="board-column">
          <div
            ref={boardRef}
            className="board"
            role="grid"
            aria-label="Interactive chessboard"
            onClick={onBoardClick}
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={handleArrowPointerDown}
            onPointerMove={handleArrowPointerMove}
            onPointerUp={handleArrowPointerUp}
            onPointerCancel={handleArrowPointerCancel}
          >
            {boardRanks.flatMap((rank, rankIndex) =>
              boardFiles.map((file, fileIndex) => {
                const square = `${file}${rank}`;
                const piece = game.get(square);
                const displayedPiece = moveAnimation?.to === square ? null : piece;

                const isDark = (rankIndex + fileIndex) % 2 === 1;

                const isLastMove = lastMove?.from === square || lastMove?.to === square;

                const isChecked = checkedSquare === square;

                return (
                  <ChessSquare
                    key={square}
                    square={square}
                    piece={displayedPiece}
                    isDark={isDark}
                    isSelected={selectedSquare === square}
                    isLegalMove={legalMoves.includes(square)}
                    draggingSquare={draggingSquare}
                    onSquareClick={onSquareClick}
                    onPieceClick={onPieceClick}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerCancel}
                    isLastMove={isLastMove}
                    isChecked={isChecked}
                    isPremove={premoveSquares.has(square)}
                    skinFolder={
                      piece?.color === skinColor ? skinFolder : opponentSkinFolder
                    }
                  />
                );
              }),
            )}

            {moveAnimation && (
              <div
                className="move-animation"
                style={getSquarePosition(
                  moveAnimation.phase === 'destination' ? moveAnimation.to : moveAnimation.from,
                  boardFiles,
                  boardRanks,
                )}
                onTransitionEnd={onMoveAnimationEnd}
                aria-hidden="true"
              >
                <PieceVisual
                  color={moveAnimation.piece.color}
                  type={moveAnimation.piece.type}
                  skinFolder={
                    moveAnimation.piece.color === skinColor ? skinFolder : opponentSkinFolder
                  }
                />
              </div>
            )}

            <svg
              className="arrow-layer"
              viewBox="0 0 8 8"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="arrowhead"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="4"
                  markerHeight="4"
                  orient="auto"
                  markerUnits="strokeWidth"
                >
                  <path
                    d="M0,0 L10,5 L0,10 z"
                    fill="rgba(255, 170, 0, 0.9)"
                  />
                </marker>
              </defs>

              {arrows.map((arrow, index) =>
                renderArrow(arrow, `${arrow.from}-${arrow.to}-${index}`),
              )}

              {arrowDrag &&
                arrowDrag.from !== arrowDrag.to &&
                renderArrow(arrowDrag, 'drag-preview', 0.6)}
            </svg>

            {promotionChoice && (
              <PromotionPicker
                targetSquare={promotionChoice.to}
                color={promotionChoice.color}
                skinFolder={
                  promotionChoice.color === skinColor
                    ? skinFolder
                    : opponentSkinFolder
                }
                boardRef={boardRef}
                onSelect={onPromotionSelect}
              />
            )}
          </div>

          <div className="file-labels" aria-hidden="true">
            {boardFiles.map((file) => (
              <span key={file}>{file}</span>
            ))}
          </div>

          {draggedPiece && draggedPiece.piece && (
            <div
              className="piece dragged-piece"
              style={{
                left: draggedPiece.clientX,
                top: draggedPiece.clientY,
              }}
            >
              <PieceVisual
                color={draggedPiece.piece.color}
                type={draggedPiece.piece.type}
                skinFolder={
                  draggedPiece.piece.color === skinColor
                    ? skinFolder
                    : opponentSkinFolder
                }
              />
            </div>
          )}

           {gameEndMessage && (
          <div className="game-end-overlay">
            <span>{gameEndMessage}</span>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}