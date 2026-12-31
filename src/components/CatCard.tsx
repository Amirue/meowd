import type { CSSProperties } from 'react';
import { getMood } from '../../shared/moods.ts';
import type { PublicParticipant } from '../../shared/types.ts';

export function CatCard({
  participant,
  index = 0,
  animate = true,
  onOpen,
  dimmed = false,
  fresh = false,
}: {
  participant: PublicParticipant;
  index?: number;
  animate?: boolean;
  onOpen?: (participant: PublicParticipant, trigger: HTMLButtonElement) => void;
  dimmed?: boolean;
  fresh?: boolean;
}) {
  const mood = getMood(participant.moodId);
  const label = mood?.label ?? 'Mood';
  const tint = mood?.tint ?? '#FFD66B';
  const alt = `${participant.name} is feeling ${label.toLowerCase()}${participant.caption ? `: ${participant.caption}` : ''}`;
  const className = [
    'cat-card',
    animate ? 'cat-card-enter' : '',
    onOpen ? 'is-clickable' : '',
    dimmed ? 'is-dimmed' : '',
    fresh ? 'is-new' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const style = {
    '--card-tint': tint,
    animationDelay: `${Math.min(index, 14) * 55}ms`,
  } as CSSProperties;

  const content = (
    <>
      <div className="cat-media">
        <img
          src={participant.imageUrl}
          alt={onOpen ? '' : alt}
          width={640}
          height={640}
          loading="lazy"
        />
        {fresh && <span className="new-badge">Just in</span>}
      </div>
      <div className="cat-meta">
        <span className="cat-avatar" aria-hidden="true">
          {mood?.emoji ?? '🐱'}
        </span>
        <span className="cat-name">{participant.name}</span>
        <span className="cat-mood">{label}</span>
      </div>
    </>
  );

  if (onOpen) {
    return (
      <button
        type="button"
        className={className}
        style={style}
        onClick={(event) => onOpen(participant, event.currentTarget)}
        aria-label={`Open ${participant.name}’s cat. Mood: ${label}${participant.caption ? `. Caption: ${participant.caption}` : ''}`}
      >
        {content}
      </button>
    );
  }

  return (
    <article className={className} style={style}>
      {content}
    </article>
  );
}
