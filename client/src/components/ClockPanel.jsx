import CapturedPieces, { materialValue } from './CapturedPieces';

function formatClock(milliseconds) {
  const seconds = Math.max(0, milliseconds) / 1000;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds - minutes * 60;

  return minutes > 0
    ? `${minutes}:${Math.floor(remainingSeconds).toString().padStart(2, '0')}`
    : remainingSeconds.toFixed(1).padStart(4, '0');
}

export default function ClockPanel({
  whiteTime,
  blackTime,
  turn,
  capturedPieces,
  getSkinFolderForColor, //commented out section bellow (dont delete)
  playerColor,
}) {

  const whiteAdv =  materialValue(capturedPieces.b) - materialValue(capturedPieces.w);
  return (
    <div className="clock-panel" aria-label="Time remaining">
      <div
        className={`clock-card ${turn === 'w' ? 'active' : ''} ${
          whiteTime < 30000 ? 'low-time' : ''
        }`}
      >
        <span className="clock-player">
          White {playerColor === 'w' && <span className="you-tag">(You)</span>}
        </span>

        <strong>{formatClock(whiteTime)}</strong>

       <CapturedPieces
        pieces={capturedPieces.b}
        capturingColor="b"
        skinFolder={getSkinFolderForColor('b')}
        advantage={whiteAdv}
      />
      </div>

      <div
        className={`clock-card ${turn === 'b' ? 'active' : ''} ${
          blackTime < 30000 ? 'low-time' : ''
        }`}
      >
        <span className="clock-player">
          Black {playerColor === 'b' && <span className="you-tag">(You)</span>}
        </span>

        <strong>{formatClock(blackTime)}</strong>

        <CapturedPieces
          pieces={capturedPieces.w}
          capturingColor="w"
          skinFolder={getSkinFolderForColor('w')}
          advantage={-whiteAdv}
        />
      </div>
    </div>
  );
}