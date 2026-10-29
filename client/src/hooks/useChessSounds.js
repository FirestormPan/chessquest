import { useEffect, useRef } from 'react';

export function useChessSounds(moveAnimation, checkedSquare, gameEndMessage) {
  const sounds = useRef({});
  const previousCheckRef = useRef(null);
  const lastPlayedMoveRef = useRef(null); // Prevents double sounds on re-renders

  useEffect(() => {
    sounds.current = {
      move: new Audio('/sounds/move.mp3'),
      capture: new Audio('/sounds/capture.mp3'),
      check: new Audio('/sounds/check.mp3'),
      end: new Audio('/sounds/game-end.mp3'),
    };
    
    Object.values(sounds.current).forEach(audio => {
      audio.load();
      audio.volume = 0.4;
    });
  }, []);

  // Play move/capture sound
  useEffect(() => {
    if (!moveAnimation || moveAnimation.phase !== 'source') return;
    
    // Create a unique key for this move so it only plays once
    const moveKey = `${moveAnimation.from}-${moveAnimation.to}`;
    if (lastPlayedMoveRef.current === moveKey) return;
    lastPlayedMoveRef.current = moveKey;

    const soundKey = moveAnimation.isCapture ? 'capture' : 'move';
    sounds.current[soundKey]?.play().catch(() => {});
  }, [moveAnimation]);

  // Play check sound
  useEffect(() => {
    // Only play if the check square changed AND it's not null
    if (checkedSquare && checkedSquare !== previousCheckRef.current) {
      // Don't play check sound if the game just ended (checkmate)
      if (!gameEndMessage) {
        sounds.current.check?.play().catch(() => {});
      }
    }
    previousCheckRef.current = checkedSquare;
  }, [checkedSquare, gameEndMessage]);

  // Play game end sound
  useEffect(() => {
    if (gameEndMessage) {
      sounds.current.end?.play().catch(() => {});
    }
  }, [gameEndMessage]);
}