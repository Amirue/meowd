import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, RefObject } from 'react';
import { Link } from 'react-router-dom';
import { getMood, moodLabel } from '../../shared/moods.ts';
import { roundLabel } from '../../shared/prompts.ts';
import type { PublicBoard, PublicParticipant } from '../../shared/types.ts';
import type { LiveStatus } from '../lib/useBoard.ts';
import { CatCard } from './CatCard.tsx';
import { CopyButton } from './CopyButton.tsx';
import { LivePill } from './Chrome.tsx';
import { Pulse } from './Pulse.tsx';
import { QrCode } from './QrCode.tsx';

function EmptyWall() {
  return (
    <div className="empty-wall">
      <div className="empty-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="30" height="30" fill="currentColor" focusable="false">
          <ellipse cx="16" cy="21.5" rx="7.5" ry="6" />
          <circle cx="7.5" cy="14" r="3.1" />
          <circle cx="12.6" cy="9" r="3.2" />
          <circle cx="19.4" cy="9" r="3.2" />
          <circle cx="24.5" cy="14" r="3.1" />
        </svg>
      </div>
      <p className="empty-title">No cats on the wall yet</p>
      <p className="empty-sub">
        Scan the QR code with your phone, or open the join link, to add the first one.
      </p>
    </div>
  );
}

function JoinCard({
  code,
  joinUrl,
  big = false,
}: {
  code: string;
  joinUrl: string;
  big?: boolean;
}) {
  return (
    <aside className={`join-card${big ? ' join-card-big' : ''}`} aria-label="Join this board">
      <div className="join-qr">
        <QrCode text={joinUrl} size={big ? 236 : 176} />
      </div>
      <div className="join-meta">
        <p className="join-title">Join from a phone</p>
        <p className="join-url">{joinUrl.replace(/^https?:\/\//, '')}</p>
        <div className="join-actions">
          <CopyButton text={joinUrl} label="Copy link" copylessLabel="Copied" />
          <Link className="btn btn-small btn-outline" to={`/j/${code}`}>
            Open join page
          </Link>
        </div>
        <p className="join-code-line">
          or enter code <code>{code}</code>
        </p>
      </div>
    </aside>
  );
}

function Spotlight({
  participant,
  position,
  total,
  onClose,
  onPrev,
  onNext,
  returnFocusTo,
}: {
  participant: PublicParticipant;
  position: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  returnFocusTo?: RefObject<HTMLButtonElement | null>;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const mood = getMood(participant.moodId);
  const label = mood?.label ?? 'Mood';
  const caption = participant.caption;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => {
      const target = returnFocusTo?.current ?? previous;
      if (target && document.contains(target)) target.focus();
    };
  }, [returnFocusTo]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onNext();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onPrev();
        return;
      }
      if (event.key === 'Tab') {
        const root = dialogRef.current;
        if (!root) return;
        const focusable = root.querySelectorAll<HTMLElement>('button:not([disabled])');
        if (focusable.length === 0) return;
        const first = focusable[0] as HTMLElement;
        const last = focusable[focusable.length - 1] as HTMLElement;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose, onNext, onPrev]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function stop(event: ReactMouseEvent<HTMLDivElement>) {
    event.stopPropagation();
  }

  return (
    <div className="spotlight-backdrop" onClick={onClose}>
      <div
        className="spotlight"
        role="dialog"
        aria-modal="true"
        aria-label={`${participant.name}’s check-in`}
        ref={dialogRef}
        onClick={stop}
      >
        <button
          type="button"
          className="spotlight-close"
          ref={closeRef}
          onClick={onClose}
          aria-label="Close spotlight"
        >
          ✕
        </button>
        <div className="spotlight-media" style={{ background: mood?.tint ?? '#FFD66B' }}>
          <img
            key={participant.id}
            src={participant.imageUrl}
            alt={`${participant.name} is feeling ${label.toLowerCase()}${caption ? `: ${caption}` : ''}`}
            width={640}
            height={640}
          />
        </div>
        <div className="spotlight-info">
          <p className="spotlight-mood">
            <span aria-hidden="true">{mood?.emoji ?? '🐱'}</span> {label}
          </p>
          <h2 className="spotlight-name">{participant.name}</h2>
          {caption ? (
            <p className="spotlight-caption">“{caption}”</p>
          ) : (
            <p className="spotlight-caption spotlight-caption-empty">
              No caption. The cat says it all.
            </p>
          )}
          <div className="spotlight-nav">
            <button type="button" className="btn btn-outline btn-small" onClick={onPrev}>
              ← Prev
            </button>
            <span className="spotlight-count">
              {position + 1} of {total}
            </span>
            <button type="button" className="btn btn-outline btn-small" onClick={onNext}>
              Next →
            </button>
          </div>
          <p className="spotlight-hint">Arrow keys browse · Esc closes</p>
        </div>
      </div>
    </div>
  );
}

interface Arrival {
  id: string;
  name: string;
  moodLabel: string;
  emoji: string;
}

export function BoardView({
  board,
  live,
  hostMode = false,
}: {
  board: PublicBoard;
  live: LiveStatus;
  hostMode?: boolean;
}) {
  const joinUrl = `${window.location.origin}/j/${board.code}`;
  const round = roundLabel(board.template, board.round);
  const participants = board.participants;
  const countLabel =
    participants.length === 0
      ? 'No cats yet'
      : `${participants.length} ${participants.length === 1 ? 'cat' : 'cats'} checked in`;

  const [filterMood, setFilterMood] = useState<string | null>(null);
  const [hoverMood, setHoverMood] = useState<string | null>(null);
  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const seenIds = useRef<Set<string> | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const newTimers = useRef<number[]>([]);
  const arrivalTimer = useRef<number | null>(null);

  // A new round is a new scene: drop filters and close any open spotlight.
  useEffect(() => {
    setFilterMood(null);
    setHoverMood(null);
    setSpotlightId(null);
  }, [board.round]);

  // If the filtered mood is no longer on the wall, clear the filter.
  useEffect(() => {
    if (filterMood && !participants.some((p) => p.moodId === filterMood)) {
      setFilterMood(null);
    }
  }, [filterMood, participants]);

  // Mark cats that arrive after this view opened, and toast the latest one.
  useEffect(() => {
    const ids = participants.map((p) => p.id);
    if (seenIds.current === null) {
      seenIds.current = new Set(ids);
      return;
    }
    const fresh = participants.filter((p) => !seenIds.current?.has(p.id));
    if (fresh.length === 0) return;
    for (const participant of fresh) seenIds.current.add(participant.id);

    setNewIds((prev) => {
      const next = new Set(prev);
      for (const participant of fresh) next.add(participant.id);
      return next;
    });

    const latest = fresh[fresh.length - 1] as PublicParticipant;
    const latestMood = getMood(latest.moodId);
    setArrival({
      id: latest.id,
      name: latest.name,
      moodLabel: latestMood?.label ?? 'Mood',
      emoji: latestMood?.emoji ?? '🐱',
    });
    if (arrivalTimer.current !== null) window.clearTimeout(arrivalTimer.current);
    arrivalTimer.current = window.setTimeout(() => setArrival(null), 4500);

    for (const participant of fresh) {
      const timer = window.setTimeout(() => {
        setNewIds((prev) => {
          if (!prev.has(participant.id)) return prev;
          const next = new Set(prev);
          next.delete(participant.id);
          return next;
        });
      }, 6500);
      newTimers.current.push(timer);
    }
  }, [participants]);

  useEffect(
    () => () => {
      newTimers.current.forEach((timer) => window.clearTimeout(timer));
      if (arrivalTimer.current !== null) window.clearTimeout(arrivalTimer.current);
    },
    [],
  );

  const emphasisMood = hoverMood ?? filterMood;
  const filterCount = filterMood
    ? participants.filter((p) => p.moodId === filterMood).length
    : 0;

  const spotlightList = useMemo(
    () => (filterMood ? participants.filter((p) => p.moodId === filterMood) : participants),
    [participants, filterMood],
  );
  const spotlightIndex = spotlightId
    ? spotlightList.findIndex((p) => p.id === spotlightId)
    : -1;
  const spotlightParticipant = spotlightIndex >= 0 ? spotlightList[spotlightIndex] : null;

  useEffect(() => {
    if (spotlightId && spotlightIndex < 0) setSpotlightId(null);
  }, [spotlightId, spotlightIndex]);

  function moveSpotlight(delta: number): void {
    if (spotlightList.length === 0 || spotlightIndex < 0) return;
    const next = (spotlightIndex + delta + spotlightList.length) % spotlightList.length;
    setSpotlightId(spotlightList[next]?.id ?? null);
  }

  const showSplash = board.status === 'open' && participants.length === 0;

  return (
    <>
      {board.status === 'closed' && (
        <div className="banner banner-closed" role="status">
          <span aria-hidden="true">🌙</span>
          <span>
            This board is closed. The wall is frozen until the host reopens it or starts a new round.
          </span>
        </div>
      )}

      {showSplash ? (
        <section className="empty-splash" aria-label="Waiting for check-ins">
          <div className="empty-splash-copy">
            <p className="board-meta">
              <span>{round}</span>
              <span className="meta-dot" aria-hidden="true" />
              <span>Waiting for the first cat</span>
              <span className="meta-dot" aria-hidden="true" />
              <LivePill live={live} />
            </p>
            <h1 className="board-prompt">{board.prompt}</h1>
            <p className="splash-lede">
              Scan the QR code with your phone to put the first cat on the wall.
            </p>
            <p className="splash-code">
              or enter code <code>{board.code}</code>
            </p>
            {hostMode && (
              <p className="splash-tip">
                Tip: press <kbd>F</kbd> for present mode once the cats start landing.
              </p>
            )}
          </div>
          <JoinCard code={board.code} joinUrl={joinUrl} big />
        </section>
      ) : (
        <>
          <section className="board-head">
            <div className="board-headline">
              <p className="board-meta">
                <span>{round}</span>
                <span className="meta-dot" aria-hidden="true" />
                <span>{countLabel}</span>
                <span className="meta-dot" aria-hidden="true" />
                <LivePill live={live} />
              </p>
              <h1 className="board-prompt">{board.prompt}</h1>
              <Pulse
                board={board}
                activeMood={filterMood}
                onSelectMood={(moodId) =>
                  setFilterMood((current) => (current === moodId ? null : moodId))
                }
                onHoverMood={setHoverMood}
              />
              {hostMode && participants.length > 0 && (
                <p className="pulse-hint">
                  Click a mood to filter · click a cat to enlarge · press <kbd>F</kbd> to present
                </p>
              )}
            </div>

            <JoinCard code={board.code} joinUrl={joinUrl} />
          </section>

          {filterMood && filterCount > 0 && (
            <div className="filter-bar" role="status">
              <span className="filter-bar-text">
                Showing <strong>{filterCount}</strong> {moodLabel(filterMood)}{' '}
                {filterCount === 1 ? 'cat' : 'cats'} of {participants.length}
              </span>
              <button type="button" className="filter-clear" onClick={() => setFilterMood(null)}>
                Show all
              </button>
            </div>
          )}

          <section className="wall" aria-live="polite" aria-label="Check-in wall">
            {participants.length === 0 ? (
              <EmptyWall />
            ) : (
              participants.map((participant, index) => (
                <CatCard
                  key={participant.id}
                  participant={participant}
                  index={index}
                  fresh={newIds.has(participant.id)}
                  dimmed={emphasisMood !== null && participant.moodId !== emphasisMood}
                  onOpen={(selected, trigger) => {
                    openerRef.current = trigger;
                    setSpotlightId(selected.id);
                  }}
                />
              ))
            )}
          </section>
        </>
      )}

      {arrival && (
        <div key={arrival.id} className="arrival-toast" role="status">
          <span className="arrival-emoji" aria-hidden="true">
            {arrival.emoji}
          </span>
          <span>
            <strong>{arrival.name}</strong> just checked in · {arrival.moodLabel}
          </span>
        </div>
      )}

      {spotlightParticipant && (
        <Spotlight
          participant={spotlightParticipant}
          position={spotlightIndex}
          total={spotlightList.length}
          onClose={() => setSpotlightId(null)}
          onPrev={() => moveSpotlight(-1)}
          onNext={() => moveSpotlight(1)}
          returnFocusTo={openerRef}
        />
      )}
    </>
  );
}
