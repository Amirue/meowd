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
      <div className="empty-cards" aria-hidden="true">
        <div className="empty-card">🐱</div>
        <div className="empty-card">😺</div>
        <div className="empty-card">😸</div>
      </div>
      <p className="empty-title">Waiting for the first cat…</p>
      <p className="empty-sub">Scan the QR code or open the join link on your phone to add yours.</p>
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

  return (
    <>
      {hostSlot}
      {board.status === 'closed' && (
        <div className="banner banner-closed" role="status">
          <span aria-hidden="true">🌙</span> This board is closed. The wall is frozen — the host can
          reopen it or start a new round.
        </div>
      )}

      <section className="board-head">
        <div className="board-headline">
          <p className="eyebrow">
            Round {board.round} · {board.status === 'open' ? 'Open' : 'Closed'}
          </p>
          <h1 className="board-prompt">{board.prompt}</h1>
          <p className="board-sub">
            {board.participantCount === 0
              ? 'No cats yet — be the first!'
              : `${board.participantCount} ${board.participantCount === 1 ? 'cat' : 'cats'} checked in`}
            <span className="board-sub-dot" aria-hidden="true">
              ·
            </span>
            <LivePill live={live} />
          </p>
          <Pulse board={board} />
        </div>

        <aside className="join-card" aria-label="Join this board">
          <div className="join-qr">
            <QrCode text={joinUrl} size={172} />
          </div>
          <div className="join-meta">
            <p className="join-title">Join with your phone</p>
            <p className="join-url">{joinUrl.replace(/^https?:\/\//, '')}</p>
            <div className="join-actions">
              <CopyButton text={joinUrl} label="Copy link" />
              <Link className="btn btn-ghost btn-small" to={`/j/${board.code}`}>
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
