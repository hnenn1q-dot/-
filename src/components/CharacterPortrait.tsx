import React from 'react';
import { CharacterGender } from '../game/types';

interface CharacterPortraitProps {
  gender: CharacterGender;
  className?: string;
}

/**
 * Displays the EXACT lossless transparent Boy or Girl PNG extracted directly
 * from the user's attached artwork (zero modification, zero re-drawing).
 */
export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  gender,
  className = '',
}) => {
  const src =
    gender === 'boy'
      ? '/assets/mushar/boy_with_3hand_logo.png'
      : '/assets/mushar/girl_with_3hand_logo.png';

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <img
        src={src}
        alt={gender === 'boy' ? 'شخصية الولد من مُشار' : 'شخصية البنت من مُشار'}
        referrerPolicy="no-referrer"
        draggable={false}
        className="h-full w-full object-contain select-none"
      />
    </div>
  );
};
