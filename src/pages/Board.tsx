import { Link, useParams, useSearchParams } from 'react-router-dom';
import { isBeforeAfter } from '../../shared/prompts.ts';
import { BoardView } from '../components/BoardView.tsx';
import { CompareView } from '../components/CompareView.tsx';
import { PageCard, SiteFooter, TopBar } from '../components/Chrome.tsx';
import { useBoard } from '../lib/useBoard.ts';

function BoardSkeleton() {
  return (
    <div className="board-skeleton" aria-live="polite">
      <div className="board-skeleton-head">
        <div className="shimmer skeleton-line skeleton-line-short" />
        <div className="shimmer skeleton-line skeleton-line-title" />
        <div className="shimmer skeleton-line skeleton-line-short" />
      </div>
      <div className="board-skeleton-grid">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="shimmer skeleton-card" />
        ))}
      </div>
      <p className="field-hint center">Waking up the wall…</p>
    </div>
  );
}

export default function Board() {
  const params = useParams();
  const code = (params.code ?? '').trim().toUpperCase();
  const { board, loading, notFound, error, live, refresh } = useBoard(code);
  const [searchParams, setSearchParams] = useSearchParams();

  // The comparison is a read-only view of the same board, so the wall and the
  // Before → After view share one link. `?view=compare` makes it shareable.
  const canCompare = Boolean(board && board.round >= 2);
  const view = searchParams.get('view') === 'compare' && canCompare ? 'compare' : 'wall';
  const beforeAfter = Boolean(board && isBeforeAfter(board.template));

  function setView(next: 'wall' | 'compare'): void {
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'compare') nextParams.set('view', 'compare');
    else nextParams.delete('view');
    setSearchParams(nextParams, { replace: true });
  }

  return (
    <div className="site board-page">
      <TopBar>
        <Link className="topbar-link topbar-link-hide-sm" to="/board/DEMO">
          Demo wall
        </Link>
        <Link className="btn btn-coral btn-small" to="/new">
          Start a board
        </Link>
      </TopBar>

      <main className="board-main">
        {loading && !board ? (
          <BoardSkeleton />
        ) : notFound ? (
          <PageCard emoji="🙀" title="We can’t find that board">
            <p className="message-body">
              The code <code>{code || '…'}</code> doesn’t match a live board. Boards expire 24 hours
              after they open.
            </p>
            <Link to="/" className="btn btn-ink">
              Go home
            </Link>
          </PageCard>
        ) : board ? (
          <>
            {board.round >= 2 && (
              <nav className="board-view-bar" aria-label="Board view">
                <div className="view-switch" role="group" aria-label="Choose board view">
                  <button
                    type="button"
                    className={`view-switch-btn${view === 'wall' ? ' is-active' : ''}`}
                    aria-pressed={view === 'wall'}
                    onClick={() => setView('wall')}
                  >
                    {beforeAfter ? 'After wall' : 'Wall'}
                  </button>
                  <button
                    type="button"
                    className={`view-switch-btn${view === 'compare' ? ' is-active' : ''}`}
                    aria-pressed={view === 'compare'}
                    onClick={() => setView('compare')}
                  >
                    {beforeAfter ? 'Before → After' : 'Compare rounds'}
                  </button>
                </div>
              </nav>
            )}
            {view === 'compare' ? (
              <CompareView board={board} live={live} />
            ) : (
              <BoardView key={board.code} board={board} live={live} />
            )}
          </>
        ) : (
          <PageCard emoji="😿" title="Couldn’t load this board">
            <p className="message-body">{error ?? 'Something went wrong on the way to the cats.'}</p>
            <button type="button" className="btn btn-ink" onClick={() => void refresh()}>
              Try again
            </button>
          </PageCard>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
