import React, { useState } from 'react';
import { Play, Bookmark, Check, Star } from 'lucide-react';
import type { Batch } from '../types.ts';
import { APP_ICON } from '../utils/helpers.ts';

interface BatchCardProps {
  batch: Batch;
  isEnrolled: boolean;
  isFavorite?: boolean;
  isUnlocked?: boolean;
  onToggleEnroll: (batchId: string | number) => void;
  onToggleFavorite?: (batchId: string | number) => void;
  onOpenBatch: (batch: Batch) => void;
  index: number;
}

export const BatchCard: React.FC<BatchCardProps> = ({
  batch,
  isEnrolled,
  isFavorite = false,
  isUnlocked = false,
  onToggleEnroll,
  onToggleFavorite,
  onOpenBatch,
  index
}) => {
  const [imgError, setImgError] = useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [batch.thumbnail]);

  const hasRealThumb = Boolean(batch.thumbnail && batch.thumbnail.trim() !== '' && !imgError);
  const isWarmAccent = index % 2 === 0;

  const handleEnrollClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleEnroll(batch.id);
  };

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleFavorite?.(batch.id);
  };

  const handleStudyClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onOpenBatch(batch);
  };

  const cardVariantClass = isUnlocked
    ? 'front-card-unlocked'
    : isWarmAccent
    ? 'front-card-warm'
    : 'front-card-cool';

  const ctaVariantClass = isUnlocked
    ? 'btn-3d-emerald'
    : isWarmAccent
    ? 'btn-3d-rose'
    : 'btn-3d-blue';

  return (
    <article
      onClick={() => onOpenBatch(batch)}
      className={`front-card ${cardVariantClass} w-full min-w-0 rounded-2xl p-4 flex flex-col cursor-pointer`}
    >
      {/* Top row: Star Favourite button + label + Save/Unlocked 3D button */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={handleFavoriteClick}
              className={`btn-3d !p-1.5 rounded-lg shrink-0 ${
                isFavorite ? 'btn-3d-amber' : 'btn-3d-slate'
              }`}
              title={isFavorite ? 'Remove from Favourites' : 'Add to Favourites'}
              aria-label={isFavorite ? 'Remove from Favourites' : 'Add to Favourites'}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}
          <span className="text-[11px] font-semibold tracking-wider text-slate-300 truncate">
            {batch.tag ? batch.tag : isUnlocked ? 'Unlocked Batch' : 'Rojgar With Ankit'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleEnrollClick}
          className={`btn-3d px-2.5 py-1.5 rounded-lg text-[11px] whitespace-nowrap shrink-0 ${
            isUnlocked
              ? 'btn-3d-emerald'
              : isEnrolled
              ? 'btn-3d-blue'
              : 'btn-3d-slate'
          }`}
          title={
            isUnlocked
              ? 'Unlocked for everyone (Tap to unpin)'
              : isEnrolled
              ? 'Remove from My Batches'
              : 'Save Batch'
          }
        >
          {isUnlocked || isEnrolled ? (
            <Check className="w-3 h-3 shrink-0" />
          ) : (
            <Bookmark className="w-3 h-3 shrink-0" />
          )}
          <span>{isUnlocked ? 'Unlocked' : isEnrolled ? 'Saved' : 'Save'}</span>
        </button>
      </div>

      {/* 16:9 Thumbnail Frame with inner depth border */}
      <div className="relative w-full aspect-[16/9] rounded-xl overflow-hidden bg-slate-900/80 border border-white/10 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)]">
        {hasRealThumb ? (
          <img
            src={batch.thumbnail}
            alt={batch.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-white flex items-center justify-center p-4">
            <img
              src={APP_ICON}
              alt={batch.title}
              referrerPolicy="no-referrer"
              className="h-full max-h-32 w-auto object-contain"
            />
          </div>
        )}
      </div>

      {/* Centered Clean Batch Title */}
      <h3 className="w-full text-white font-semibold text-sm sm:text-[15px] leading-snug text-center break-words line-clamp-3 mt-4 mb-4 px-1 flex-1 flex items-center justify-center">
        {batch.title}
      </h3>

      {/* Full-color 3D "Enter Batch" Push Button */}
      <button
        type="button"
        onClick={handleStudyClick}
        className={`btn-3d ${ctaVariantClass} w-full py-3 px-4 rounded-xl text-sm mt-auto whitespace-nowrap`}
      >
        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
        <span>Enter Batch</span>
      </button>
    </article>
  );
};
