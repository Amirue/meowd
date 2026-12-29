import type { CSSProperties } from 'react';
import { getMood } from '../../shared/moods.ts';
import type { PublicParticipant } from '../../shared/types.ts';

export function CatCard({
  participant,
  index = 0,
  animate = true,
}: {
  participant: PublicParticipant;
  index?: number;
  animate?: boolean;
}) {
  const mood = getMood(participant.moodId);
  const label = mood?.label ?? 'Mood';
  const tint = mood?.tint ?? '#FFD66B';

  return (
    <article
      className={`cat-card${animate ? ' cat-card-enter' : ''}`}
      style={
        {
          '--card-tint': tint,
          animationDelay: `${Math.min(index, 14) * 55}ms`,
        } as CSSProperties
      }
    >
      <div className="cat-media">
        <img
          src={participant.imageUrl}
          alt={`${participant.name} is feeling ${label.toLowerCase()}${participant.caption ? `: ${participant.caption}` : ''}`}
          width={640}
          height={640}
          loading="lazy"
        />
      </div>
      <div className="cat-meta">
        <span className="cat-avatar" aria-hidden="true">
          {mood?.emoji ?? '🐱'}
        </span>
        <span className="cat-name">{participant.name}</span>
        <span className="cat-mood">{label}</span>
      </div>
    </article>
  );
}
