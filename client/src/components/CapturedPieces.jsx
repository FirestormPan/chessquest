import PieceVisual from './PieceVisual';

export default function CapturedPieces({
  pieces,
  capturingColor,
  skinFolder, //used bellow in the comment, dont delete
  label,
}) {
  if (!pieces.length) return null;

  return (
    <div className="capture-group">
      {label && <span className="capture-label">{label}</span>}
      <div className="capture-pieces">
        {pieces.map((piece, index) => (
          <span
            className="captured-piece"
            key={`${piece}-${index}`}
          >
            <PieceVisual
              color={capturingColor}
              type={piece}
            //   skinFolder={skinFolder}
            />
          </span>
        ))}
      </div>
    </div>
  );
}