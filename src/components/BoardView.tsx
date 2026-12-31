import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { PublicBoard } from '../../shared/types.ts';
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

export function BoardView({
  board,
  live,
  hostSlot,
}: {
  board: PublicBoard;
  live: LiveStatus;
  hostSlot?: ReactNode;
}) {
  const joinUrl = `${window.location.origin}/j/${board.code}`;
  const countLabel =
    board.participantCount === 0
      ? 'No cats yet'
      : `${board.participantCount} ${board.participantCount === 1 ? 'cat' : 'cats'} checked in`;

  return (
    <>
      {hostSlot}
      {board.status === 'closed' && (
        <div className="banner banner-closed" role="status">
          <span aria-hidden="true">🌙</span>
          <span>
            This board is closed. The wall is frozen until the host reopens it or starts a new round.
          </span>
        </div>
      )}

      <section className="board-head">
        <div className="board-headline">
          <p className="board-meta">
            <span>Round {board.round}</span>
            <span className="meta-dot" aria-hidden="true" />
            <span>{countLabel}</span>
            <span className="meta-dot" aria-hidden="true" />
            <LivePill live={live} />
          </p>
          <h1 className="board-prompt">{board.prompt}</h1>
          <Pulse board={board} />
        </div>

        <aside className="join-card" aria-label="Join this board">
          <div className="join-qr">
            <QrCode text={joinUrl} size={176} />
          </div>
          <div className="join-meta">
            <p className="join-title">Join from a phone</p>
            <p className="join-url">{joinUrl.replace(/^https?:\/\//, '')}</p>
            <div className="join-actions">
              <CopyButton text={joinUrl} label="Copy link" copylessLabel="Copied" />
              <Link className="btn btn-small btn-outline" to={`/j/${board.code}`}>
                Open join page
              </Link>
            </div>
            <p className="join-code-line">
              or enter code <code>{board.code}</code>
            </p>
          </div>
        </aside>
      </section>

      <section className="wall" aria-live="polite" aria-label="Check-in wall">
        {board.participants.length === 0 ? (
          <EmptyWall />
        ) : (
          board.participants.map((participant, index) => (
            <CatCard key={participant.id} participant={participant} index={index} />
          ))
        )}
      </section>
    </>
  );
}
