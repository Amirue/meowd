import { useEffect, useState } from 'react';
import { getMood } from '../../shared/moods.ts';
import { isBeforeAfter } from '../../shared/prompts.ts';
import type {
  BoardComparison,
  CompareEntry,
  MoodShift,
  PublicBoard,
  PublicParticipant,
} from '../../shared/types.ts';
import { api, ApiError } from '../lib/api.ts';
import type { LiveStatus } from '../lib/useBoard.ts';
import { CatCard } from './CatCard.tsx';
import { LivePill } from './Chrome.tsx';

type MatchedEntry = CompareEntry & { before: PublicParticipant; after: PublicParticipant };
type BeforeOnlyEntry = CompareEntry & { before: PublicParticipant };
type AfterOnlyEntry = CompareEntry & { after: PublicParticipant };

function catCount(count: number): string {
  return `${count} ${count === 1 ? 'cat' : 'cats'}`;
}

function pulseChips(pulse: MoodShift[], side: 'before' | 'after'): { mood: NonNullable<ReturnType<typeof getMood>>; count: number }[] {
  return pulse.flatMap((entry) => {
    const mood = getMood(entry.id);
    const count = entry[side];
    return mood && count > 0 ? [{ mood, count }] : [];
  });
}

function CompareSide({
  side,
  participant,
  name,
}: {
  side: 'before' | 'after';
  participant: PublicParticipant;
  name: string;
}) {
  const mood = getMood(participant.moodId);
  const label = mood?.label ?? 'Mood';
  const tag = side === 'before' ? 'Before' : 'After';
  return (
    <figure className="compare-side">
      <div className="compare-media" style={{ background: mood?.tint ?? 'var(--paper-deep)' }}>
        <img
          src={participant.imageUrl}
          alt={`${name} ${side === 'before' ? 'before' : 'after'}: feeling ${label}${participant.caption ? `, ${participant.caption}` : ''}`}
          width={640}
          height={640}
          loading="lazy"
        />
      </div>
      <figcaption className="compare-side-caption">
        <span className="compare-side-tag">{tag}</span>
        {participant.caption && <span className="compare-side-text">{participant.caption}</span>}
      </figcaption>
    </figure>
  );
}

function ComparePair({ entry, index }: { entry: MatchedEntry; index: number }) {
  const { before, after } = entry;
  const beforeMood = getMood(before.moodId);
  const afterMood = getMood(after.moodId);
  const beforeLabel = beforeMood?.label ?? 'Mood';
  const afterLabel = afterMood?.label ?? 'Mood';
  const changed = before.moodId !== after.moodId;

  return (
    <article
      className="compare-pair"
      style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}
      aria-label={`${entry.name}: ${beforeLabel} before, ${afterLabel} after`}
    >
      <header className="compare-pair-head">
        <h3 className="compare-pair-name">{entry.name}</h3>
        <p className={`compare-shift${changed ? ' is-changed' : ''}`}>
          {changed ? (
            <>
              <span aria-hidden="true">
                {beforeMood?.emoji} → {afterMood?.emoji}
              </span>{' '}
              {beforeLabel} → {afterLabel}
            </>
          ) : (
            <>
              <span aria-hidden="true">{afterMood?.emoji}</span> Stayed {afterLabel}
            </>
          )}
        </p>
      </header>
      <div className="compare-pair-body">
        <CompareSide side="before" participant={before} name={entry.name} />
        <span className="compare-body-arrow" aria-hidden="true">
          →
        </span>
        <CompareSide side="after" participant={after} name={entry.name} />
      </div>
      {entry.nameChanged && (
        <p className="compare-pair-note">
          Checked in as {before.name} before and {after.name} after.
        </p>
      )}
    </article>
  );
}

function CompareSkeleton() {
  return (
    <div className="compare compare-skeleton" aria-live="polite" aria-busy="true">
      <div className="shimmer skeleton-line skeleton-line-title" />
      <div className="compare-skeleton-prompts">
        <div className="shimmer compare-skeleton-prompt" />
        <div className="shimmer compare-skeleton-prompt" />
      </div>
      <div className="compare-skeleton-grid">
        {[0, 1, 2].map((index) => (
          <div key={index} className="shimmer compare-skeleton-card" />
        ))}
      </div>
      <p className="field-hint">Lining up the before and after cats…</p>
    </div>
  );
}

export function CompareView({
  board,
  hostKey,
  live,
}: {
  board: PublicBoard;
  hostKey: string;
  live: LiveStatus;
}) {
  const [comparison, setComparison] = useState<BoardComparison | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const beforeRound = 1;
  const afterRound = board.round;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getComparison(board.code, hostKey, { before: beforeRound, after: afterRound })
      .then((data) => {
        if (!cancelled) setComparison(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError
            ? err.message
            : 'We could not load the comparison. Please try again.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [board.code, hostKey, beforeRound, afterRound, board.version, attempt]);

  if (error) {
    return (
      <div className="compare-error" role="alert">
        <p className="compare-empty-title">Couldn’t load the comparison</p>
        <p className="compare-empty-text">{error}</p>
        <button type="button" className="btn btn-ink" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      </div>
    );
  }

  if (loading && !comparison) return <CompareSkeleton />;
  if (!comparison) return null;

  const beforeTag = isBeforeAfter(comparison.template)
    ? 'Before'
    : `Round ${comparison.before.round}`;
  const afterTag = isBeforeAfter(comparison.template) ? 'After' : `Round ${comparison.after.round}`;
  const { summary, pulse } = comparison;

  const matched = comparison.entries.filter((entry): entry is MatchedEntry =>
    Boolean(entry.before && entry.after),
  );
  const onlyBefore = comparison.entries.filter(
    (entry): entry is BeforeOnlyEntry => Boolean(entry.before) && !entry.after,
  );
  const onlyAfter = comparison.entries.filter(
    (entry): entry is AfterOnlyEntry => !entry.before && Boolean(entry.after),
  );

  return (
    <div className="compare" aria-busy={loading}>
      <header className="compare-head">
        <p className="compare-meta">
          <span>
            Board <code className="host-code">{comparison.code}</code>
          </span>
          <LivePill live={live} />
        </p>
        <h1 className="compare-title">
          <span>{beforeTag}</span>{' '}
          <span className="compare-title-arrow" aria-hidden="true">
            →
          </span>
          <span className="sr-only"> to </span>{' '}
          <span>{afterTag}</span>
        </h1>

        <div className="compare-prompts">
          <div className="compare-prompt">
            <span className="compare-prompt-tag">{beforeTag}</span>
            <p className="compare-prompt-text">{comparison.before.prompt}</p>
            <span className="compare-prompt-count">{catCount(comparison.before.count)}</span>
          </div>
          <span className="compare-prompts-arrow" aria-hidden="true">
            →
          </span>
          <div className="compare-prompt compare-prompt-after">
            <span className="compare-prompt-tag">{afterTag}</span>
            <p className="compare-prompt-text">{comparison.after.prompt}</p>
            <span className="compare-prompt-count">{catCount(comparison.after.count)}</span>
          </div>
        </div>
      </header>

      <div className="compare-stats" role="group" aria-label="Before and after at a glance">
        <p className="compare-stat compare-stat-matched">
          <span className="compare-stat-num">{summary.matched}</span>
          <span className="compare-stat-label">answered both times</span>
        </p>
        <p className="compare-stat compare-stat-shift">
          <span className="compare-stat-num">{summary.shifted}</span>
          <span className="compare-stat-label">changed mood</span>
        </p>
        <p className="compare-stat">
          <span className="compare-stat-num">{summary.stayed}</span>
          <span className="compare-stat-label">stayed the same</span>
        </p>
        {summary.onlyBefore > 0 && (
          <p className="compare-stat compare-stat-quiet">
            <span className="compare-stat-num">{summary.onlyBefore}</span>
            <span className="compare-stat-label">only before</span>
          </p>
        )}
        {summary.onlyAfter > 0 && (
          <p className="compare-stat compare-stat-quiet">
            <span className="compare-stat-num">{summary.onlyAfter}</span>
            <span className="compare-stat-label">only after</span>
          </p>
        )}
      </div>

      <div className="compare-pulse">
        <h2 className="compare-pulse-title">Room pulse</h2>
        <div className="compare-pulse-row">
          <span className="compare-pulse-tag">{beforeTag}</span>
          <div className="compare-pulse-chips">
            {pulseChips(pulse, 'before').length === 0 ? (
              <span className="compare-pulse-empty">No cats yet</span>
            ) : (
              pulseChips(pulse, 'before').map(({ mood, count }) => (
                <span
                  key={mood.id}
                  className="compare-chip"
                  style={{ background: mood.tint }}
                >
                  <span aria-hidden="true">{mood.emoji}</span> {mood.label}
                  <strong>{count}</strong>
                </span>
              ))
            )}
          </div>
        </div>
        <div className="compare-pulse-row">
          <span className="compare-pulse-tag">{afterTag}</span>
          <div className="compare-pulse-chips">
            {pulseChips(pulse, 'after').length === 0 ? (
              <span className="compare-pulse-empty">No cats yet</span>
            ) : (
              pulseChips(pulse, 'after').map(({ mood, count }) => (
                <span
                  key={mood.id}
                  className="compare-chip"
                  style={{ background: mood.tint }}
                >
                  <span aria-hidden="true">{mood.emoji}</span> {mood.label}
                  <strong>{count}</strong>
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {matched.length > 0 ? (
        <section className="compare-section" aria-label="The same people, before and after">
          <h2 className="compare-section-title">
            The same people, both times
            <span className="compare-section-count">{matched.length}</span>
          </h2>
          <div className="compare-pairs">
            {matched.map((entry, index) => (
              <ComparePair key={entry.key} entry={entry} index={index} />
            ))}
          </div>
        </section>
      ) : (
        <div className="compare-empty">
          <p className="compare-empty-title">
            {comparison.after.count === 0
              ? 'Waiting for the first after check-in.'
              : 'No one has answered both rounds yet.'}
          </p>
          <p className="compare-empty-text">
            {comparison.after.count === 0
              ? `The ${afterTag.toLowerCase()} wall is open. When people check in to “${comparison.after.prompt}”, their before and after cats will line up here. Same QR, same link.`
              : 'A pair appears when the same phone or browser checks in to both rounds. Share the same link or QR for the after round, then check again.'}
          </p>
        </div>
      )}

      {onlyBefore.length > 0 && (
        <section className="compare-section" aria-label="Answered before only">
          <h2 className="compare-section-title">
            Answered before only
            <span className="compare-section-count">{onlyBefore.length}</span>
          </h2>
          <p className="compare-section-note">
            They haven’t checked in for the {afterTag.toLowerCase()} round yet. The same link still
            works if they want to join in.
          </p>
          <div className="compare-only-grid">
            {onlyBefore.map((entry, index) => (
              <CatCard key={entry.key} participant={entry.before} index={index} />
            ))}
          </div>
        </section>
      )}

      {onlyAfter.length > 0 && (
        <section className="compare-section" aria-label="Joined for the after round">
          <h2 className="compare-section-title">
            Joined for the {afterTag.toLowerCase()} round only
            <span className="compare-section-count">{onlyAfter.length}</span>
          </h2>
          <p className="compare-section-note">
            No before check-in came from the same phone or browser, so there is nothing to pair yet.
          </p>
          <div className="compare-only-grid">
            {onlyAfter.map((entry, index) => (
              <CatCard key={entry.key} participant={entry.after} index={index} />
            ))}
          </div>
        </section>
      )}

      <p className="compare-footnote">
        Pairs are matched by the phone or browser each person checked in from, not by name. If
        someone switches device, their two cats appear in the single-round lists.
      </p>
    </div>
  );
}
