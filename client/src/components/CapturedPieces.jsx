import PieceVisual from './PieceVisual';

const PIECE_VALUE = { q: 9, r: 5, b: 3, n: 3, p: 1 };

export function materialValue(pieces) {
  return pieces.reduce((sum, p) => sum + (PIECE_VALUE[p] ?? 0), 0);
}

export default function CapturedPieces({
  pieces,
  capturingColor,
  skinFolder, // kept for callers; not used yet
  label,
  advantage = 0,
}) {
  if (!pieces.length) return null;

  const counts = pieces.reduce((acc, p) => {
    acc[p] = (acc[p] ?? 0) + 1;
    return acc;
  }, {});

  const orderedTypes = Object.keys(counts).sort(
    (a, b) => (PIECE_VALUE[b] ?? 0) - (PIECE_VALUE[a] ?? 0),
  );

  return (
    <div className="capture-group">
      {label && <span className="capture-label">{label}</span>}
      <div className="capture-pieces">
        {orderedTypes.map((type) => (
          <span className="captured-piece" key={type}>
            <PieceVisual color={capturingColor} type={type} />
            {counts[type] > 1 && (
              <span className="captured-count">×{counts[type]}</span>
            )}
          </span>
        ))}
        {advantage > 0 && (
          <span className="capture-advantage">+{advantage}</span>
        )}
      </div>
    </div>
  );
}