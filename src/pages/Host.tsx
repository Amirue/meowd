import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import type { FormEvent } from 'react';
import { AFTER_PROMPT_IDEA, isBeforeAfter, roundLabel } from '../../shared/prompts.ts';
import { PROMPT_MAX, promptSchema } from '../../shared/schemas.ts';
import { api, ApiError } from '../lib/api.ts';
import { getHostKey } from '../lib/storage.ts';
import { useBoard } from '../lib/useBoard.ts';
import { BoardView } from '../components/BoardView.tsx';
import { CompareView } from '../components/CompareView.tsx';
import { PageCard, SiteFooter, TopBar } from '../components/Chrome.tsx';

type HostAuth = 'checking' | 'ok' | 'invalid';
type HostView = 'wall' | 'compare';

const PROMPT_IDEAS = [
  'How are you arriving today?',
  AFTER_PROMPT_IDEA,
  'How was today’s session?',
  'How confident do you feel now?',
  'What should we keep doing?',
  'One word for this sprint',
];

export default function Host() {
  const params = useParams();
  const location = useLocation();
  const code = (params.code ?? '').trim().toUpperCase();
  const navState = location.state as { hostKey?: string } | null;

  const [hostKey] = useState(() => navState?.hostKey ?? getHostKey(code) ?? '');
  const [hostAuth, setHostAuth] = useState<HostAuth>(hostKey ? 'checking' : 'invalid');
  const [view, setView] = useState<HostView>('wall');
  const [panelOpen, setPanelOpen] = useState(false);
  const [newPrompt, setNewPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  const noticeTimer = useRef<number | null>(null);

  const { board, setBoard, loading, notFound, error, live, refresh } = useBoard(code);

  useEffect(
    () => () => {
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  // Presenter shortcuts: F toggles a clean projector screen, Esc leaves it.
  // The spotlight handles its own Esc and marks the event as handled first.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        setPresenting((current) => !current);
      } else if (event.key === 'Escape' && presenting && !document.querySelector('.spotlight')) {
        setPresenting(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presenting]);

  useEffect(() => {
    if (!hostKey) {
      setHostAuth('invalid');
      return;
    }
    let active = true;
    setHostAuth('checking');
    api
      .getHostBoard(code, hostKey)
      .then(() => {
        if (active) setHostAuth('ok');
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
          setHostAuth('invalid');
        } else {
          // Network wobble — let the host try actions; the error will surface there.
          setHostAuth('ok');
        }
      });
    return () => {
      active = false;
    };
  }, [code, hostKey]);

  function showNotice(message: string): void {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 5500);
  }

  function suggestedPrompt(): string {
    if (!board) return 'How was today’s session?';
    if (isBeforeAfter(board.template)) {
      return board.round === 1 ? AFTER_PROMPT_IDEA : 'How was today’s session?';
    }
    return board.template === 'pulse' ? 'How are you arriving today?' : 'How was today’s session?';
  }

  function openRoundPanel(): void {
    setNewPrompt(suggestedPrompt());
    setActionError(null);
    setPanelOpen(true);
  }

  async function handleNewRound(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;
    const parsed = promptSchema.safeParse(newPrompt);
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Please write a prompt first.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const wasAfterStart = Boolean(
        board && isBeforeAfter(board.template) && board.round === 1,
      );
      const updated = await api.startRound(code, hostKey, parsed.data);
      setBoard(updated);
      setPanelOpen(false);
      setView('wall');
      showNotice(
        wasAfterStart
          ? 'After check-in is live. Same QR and link. Open “Compare before → after” once cats start landing.'
          : `Round ${updated.round} is live. The wall starts fresh, and the same link and QR still work.`,
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setHostAuth('invalid');
      } else {
        setActionError(err instanceof ApiError ? err.message : 'Could not start a new round. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(): Promise<void> {
    if (!board || busy) return;
    const nextStatus = board.status === 'open' ? 'closed' : 'open';
    setBusy(true);
    setActionError(null);
    try {
      const updated = await api.setStatus(code, hostKey, nextStatus);
      setBoard(updated);
      showNotice(
        updated.status === 'closed'
          ? 'Board closed. The wall is frozen and new check-ins are paused.'
          : 'Board reopened. People can check in again with the same link.',
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setHostAuth('invalid');
      } else {
        setActionError(err instanceof ApiError ? err.message : 'Could not update the board. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  const topBar = (
    <TopBar>
      <a className="topbar-link" href={`/board/${code}`} target="_blank" rel="noreferrer">
        Public wall ↗
      </a>
      <Link className="topbar-link topbar-link-hide-sm" to="/">
        Home
      </Link>
    </TopBar>
  );

  if (!hostKey || hostAuth === 'invalid') {
    return (
      <div className="site host-page">
        {topBar}
        <PageCard emoji="🔐" title="Host controls only open in the browser you made this board in">
          <p className="message-body">
            You can still watch the public wall from here, or start a new board in this browser.
          </p>
          <div className="message-actions">
            <Link to={`/board/${code}`} className="btn btn-ink">
              Open the public wall
            </Link>
            <Link to="/new" className="btn btn-outline">
              Start a new board
            </Link>
          </div>
        </PageCard>
      </div>
    );
  }

  if (hostAuth === 'checking' || (loading && !board)) {
    return (
      <div className="site host-page">
        {topBar}
        <div className="page-center" aria-live="polite">
          <p className="field-hint">Unlocking host controls…</p>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="site host-page">
        {topBar}
        <PageCard emoji="🙀" title="We can’t find that board">
          <p className="message-body">
            The code <code>{code || '—'}</code> doesn’t match a live board. Boards expire 24 hours
            after they open.
          </p>
          <Link to="/new" className="btn btn-ink">
            Start a new board
          </Link>
        </PageCard>
      </div>
    );
  }

  if (!board) {
    return (
      <div className="site host-page">
        {topBar}
        <PageCard emoji="😿" title="Couldn’t load this board">
          <p className="message-body">{error ?? 'Something went wrong on the way to the cats.'}</p>
          <button type="button" className="btn btn-ink" onClick={() => void refresh()}>
            Try again
          </button>
        </PageCard>
      </div>
    );
  }

  const beforeAfter = isBeforeAfter(board.template);
  const isAfterStart = beforeAfter && board.round === 1;
  const compareReady = board.round >= 2;
  const compareActive = view === 'compare' && compareReady;
  const primaryIsCompare = beforeAfter && compareReady;
  const statusLine = beforeAfter
    ? `${roundLabel(board.template, board.round)} · Round ${board.round} · ${
        board.status === 'open' ? 'Open for check-ins' : 'Closed'
      }`
    : `Round ${board.round} · ${board.status === 'open' ? 'Open for check-ins' : 'Closed'}`;

  const roundHint = isAfterStart
    ? 'People use the same QR and link. Round 2 opens a fresh wall, and each person’s before and after cats are paired when they check in again.'
    : beforeAfter
      ? `Round ${board.round + 1} starts with an empty wall. Compare shows Before against the newest round, and the same QR and link keep working.`
      : `Round ${board.round + 1} starts with an empty wall. Earlier rounds stay saved and the same QR code and link keep working.`;

  const hostSlot = (
    <section className="host-bar" aria-label="Host controls">
      <div className="host-bar-row">
        <div>
          <p className="host-bar-label">
            Hosting <code className="host-code">{board.code}</code>
          </p>
          <p className="host-bar-status">{statusLine}</p>
        </div>
        <div className="host-bar-actions">
          {isAfterStart ? (
            <button type="button" className="btn btn-butter" onClick={openRoundPanel} disabled={busy}>
              <span aria-hidden="true">＋</span> Start after check-in
            </button>
          ) : compareActive ? (
            <button type="button" className="btn btn-butter" onClick={() => setView('wall')}>
              ← Back to wall
            </button>
          ) : primaryIsCompare ? (
            <button type="button" className="btn btn-butter" onClick={() => setView('compare')}>
              Compare before → after
            </button>
          ) : null}

          {!isAfterStart && (
            <button
              type="button"
              className={compareActive || primaryIsCompare ? 'btn btn-ghost-light' : 'btn btn-butter'}
              onClick={openRoundPanel}
              disabled={busy}
            >
              <span aria-hidden="true">＋</span> New prompt
            </button>
          )}

          {!beforeAfter && compareReady && !compareActive && (
            <button type="button" className="btn btn-ghost-light" onClick={() => setView('compare')}>
              Compare rounds
            </button>
          )}

          <button
            type="button"
            className="btn btn-ghost-light"
            onClick={() => setPresenting(true)}
            title="Clean screen for a projector (F)"
          >
            <span aria-hidden="true">▶</span> Present
          </button>
          <button
            type="button"
            className="btn btn-ghost-light"
            onClick={() => void toggleStatus()}
            disabled={busy}
          >
            {board.status === 'open' ? 'Close board' : 'Reopen board'}
          </button>
        </div>
      </div>

      {notice && (
        <p className="host-notice" role="status">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="host-error" role="alert">
          {actionError}
        </p>
      )}

      {panelOpen && (
        <form className="host-round-form" onSubmit={(event) => void handleNewRound(event)} noValidate>
          <label htmlFor="new-prompt" className="field-label">
            {isAfterStart ? 'After check-in prompt' : `New prompt for round ${board.round + 1}`}
          </label>
          <div className="host-round-row">
            <input
              id="new-prompt"
              className="input"
              value={newPrompt}
              onChange={(event) => setNewPrompt(event.target.value)}
              maxLength={PROMPT_MAX}
              autoFocus
              autoComplete="off"
            />
            <button type="submit" className="btn btn-butter" disabled={busy}>
              {busy
                ? 'Starting…'
                : isAfterStart
                  ? 'Start after check-in'
                  : `Start round ${board.round + 1}`}
            </button>
            <button
              type="button"
              className="btn btn-ghost-light"
              onClick={() => setPanelOpen(false)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
          <div className="prompt-ideas" role="group" aria-label="Prompt ideas">
            {PROMPT_IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                className={`prompt-idea${newPrompt === idea ? ' is-active' : ''}`}
                onClick={() => setNewPrompt(idea)}
              >
                {idea}
              </button>
            ))}
          </div>
          <p className="host-round-hint">{roundHint}</p>
        </form>
      )}
    </section>
  );

  return (
    <div className={`site host-page${presenting ? ' is-presenting' : ''}`}>
      {topBar}
      <main className="board-main">
        {hostSlot}
        {compareActive ? (
          <CompareView board={board} hostKey={hostKey} live={live} />
        ) : (
          <BoardView key={board.code} board={board} live={live} hostMode />
        )}
      </main>
      {presenting && (
        <button
          type="button"
          className="present-exit btn btn-butter"
          onClick={() => setPresenting(false)}
        >
          Exit present mode <span className="kbd" aria-hidden="true">Esc</span>
        </button>
      )}
      <SiteFooter />
    </div>
  );
}
