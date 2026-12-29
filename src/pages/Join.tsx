import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { CSSProperties, FormEvent } from 'react';
import { MOODS, getMood } from '../../shared/moods.ts';
import type { MoodId } from '../../shared/moods.ts';
import { CAPTION_MAX, NAME_MAX } from '../../shared/schemas.ts';
import type { PreviewResponse, PublicBoard } from '../../shared/types.ts';
import { api, ApiError } from '../lib/api.ts';
import {
  getOrCreateClientToken,
  getRememberedName,
  getStoredCheckin,
  rememberName,
  saveStoredCheckin,
} from '../lib/storage.ts';
import type { StoredCheckin } from '../lib/storage.ts';
import { PageCard, SiteFooter, TopBar } from '../components/Chrome.tsx';
import { CatCard } from '../components/CatCard.tsx';

function normalizeCaption(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export default function Join() {
  const params = useParams();
  const code = (params.code ?? '').trim().toUpperCase();

  const [board, setBoard] = useState<PublicBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [token] = useState(() => getOrCreateClientToken(code));
  const [stored, setStored] = useState<StoredCheckin | null>(() => getStoredCheckin(code));
  const [name, setName] = useState(() => getStoredCheckin(code)?.name ?? getRememberedName());
  const initialMood = getStoredCheckin(code)?.moodId;
  const [moodId, setMoodId] = useState<MoodId | null>(() => getMood(initialMood ?? '')?.id ?? null);
  const [caption, setCaption] = useState(() => getStoredCheckin(code)?.caption ?? '');

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);
  const previewSeq = useRef(0);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const next = await api.getBoard(code);
      setBoard(next);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Could not load this board.');
      }
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  useEffect(
    () => () => {
      previewSeq.current += 1;
    },
    [],
  );

  const requestPreview = useCallback(
    async (nextMoodId: MoodId, rawCaption: string): Promise<PreviewResponse | null> => {
      const seq = previewSeq.current + 1;
      previewSeq.current = seq;
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const result = await api.previewCat({
          moodId: nextMoodId,
          caption: normalizeCaption(rawCaption),
        });
        if (previewSeq.current === seq) {
          setPreview(result);
          setPreviewLoading(false);
          return result;
        }
        return null;
      } catch (err) {
        if (previewSeq.current === seq) {
          setPreviewError(
            err instanceof ApiError ? err.message : 'We could not fetch a cat. Please try again.',
          );
          setPreviewLoading(false);
        }
        return null;
      }
    },
    [],
  );

  const currentSaved =
    stored &&
    board &&
    stored.round === board.round &&
    board.participants.some((participant) => participant.id === stored.participantId)
      ? stored
      : null;

  // If a previous round pre-filled a mood, fetch a cat for it as soon as the board arrives.
  useEffect(() => {
    if (!board || currentSaved || editing || !moodId || preview || previewLoading || previewError) {
      return;
    }
    void requestPreview(moodId, caption);
  }, [board, currentSaved, editing, moodId, preview, previewLoading, previewError, caption, requestPreview]);

  function handleMoodSelect(nextMoodId: MoodId): void {
    setMoodId(nextMoodId);
    setPreview(null);
    setPreviewError(null);
    setFormError(null);
    void requestPreview(nextMoodId, caption);
  }

  function shuffle(): void {
    if (!moodId || previewLoading) return;
    void requestPreview(moodId, caption);
  }

  function startEditing(saved: StoredCheckin): void {
    const mood = getMood(saved.moodId);
    if (!mood) return;
    setName(saved.name);
    setMoodId(mood.id);
    setCaption(saved.caption);
    setPreview(null);
    setPreviewError(null);
    setFormError(null);
    setEditing(true);
    void requestPreview(mood.id, saved.caption);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;

    const cleanName = name.replace(/\s+/g, ' ').trim();
    const cleanCaption = normalizeCaption(caption);

    if (!cleanName) {
      setFormError('Add a name so people know whose cat this is.');
      return;
    }
    if (!moodId) {
      setFormError('Pick the cat that matches your mood.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      let chosen = preview;
      if (!chosen || chosen.moodId !== moodId || chosen.caption !== cleanCaption) {
        chosen = await requestPreview(moodId, cleanCaption);
      }
      if (!chosen) {
        setFormError('We could not fetch a cat for that caption. Try shuffling or editing the caption.');
        setSubmitting(false);
        return;
      }

      const result = await api.submitCheckin(code, {
        token,
        name: cleanName,
        moodId,
        caption: cleanCaption,
        previewToken: chosen.previewToken,
      });

      const next: StoredCheckin = {
        round: result.board.round,
        participantId: result.participant.id,
        name: result.participant.name,
        moodId: result.participant.moodId,
        caption: result.participant.caption,
        imageUrl: result.participant.imageUrl,
      };
      saveStoredCheckin(code, next);
      rememberName(cleanName);
      setStored(next);
      setBoard(result.board);
      setEditing(false);
      setPreview(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : 'Something went wrong while sending your cat. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="join-page">
        <TopBar>
          <span className="topbar-chip">Join · {code}</span>
        </TopBar>
        <main className="join-main">
          <div className="join-skeleton" aria-live="polite">
            <div className="shimmer skeleton-line skeleton-line-short" />
            <div className="shimmer skeleton-line skeleton-line-title" />
            <div className="shimmer skeleton-block" />
            <p className="field-hint center">Finding your board…</p>
          </div>
        </main>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="join-page">
        <TopBar>
          <span className="topbar-chip">Join · {code}</span>
        </TopBar>
        <PageCard emoji="🙀" title="We couldn’t find that board">
          <p className="message-body">
            The code <code>{code || '—'}</code> doesn’t match a live board. It may have expired, or
            the link may be incomplete. Double-check the code on the host’s screen.
          </p>
          <Link to="/" className="btn btn-primary">
            Back to home
          </Link>
        </PageCard>
      </div>
    );
  }

  if (!board) {
    return (
      <div className="join-page">
        <TopBar>
          <span className="topbar-chip">Join · {code}</span>
        </TopBar>
        <PageCard emoji="😿" title="We couldn’t load this board">
          <p className="message-body">{loadError ?? 'Something went wrong on the way to the cats.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void loadBoard()}>
            Try again
          </button>
        </PageCard>
      </div>
    );
  }

  if (currentSaved && !editing) {
    return (
      <div className="join-page">
        <TopBar>
          <span className="topbar-chip">Join · {code}</span>
        </TopBar>
        <main className="join-main join-success">
          <section className="success-head">
            <p className="eyebrow">You’re on the board</p>
            <h1 className="page-title">
              Nice to meet you, <em>{currentSaved.name}.</em>
            </h1>
            <p className="page-lede">
              Your cat just landed on the live wall. Look up at the host’s screen — that one’s
              yours.
            </p>
          </section>

          <div className="success-cat">
            <CatCard
              animate={false}
              participant={{
                id: currentSaved.participantId,
                name: currentSaved.name,
                moodId: currentSaved.moodId,
                caption: currentSaved.caption,
                imageUrl: currentSaved.imageUrl,
                createdAt: 0,
                updatedAt: 0,
              }}
            />
          </div>

          <div className="success-actions">
            <a
              className="btn btn-primary btn-large"
              href={`/board/${code}`}
              target="_blank"
              rel="noreferrer"
            >
              View the live board ↗
            </a>
            <button
              type="button"
              className="btn btn-secondary btn-large"
              onClick={() => startEditing(currentSaved)}
            >
              Edit my check-in
            </button>
          </div>

          {board.status === 'closed' && (
            <p className="field-hint center">
              This board is now closed, but your cat is still on the wall.
            </p>
          )}
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (board.status === 'closed') {
    return (
      <div className="join-page">
        <TopBar>
          <span className="topbar-chip">Join · {code}</span>
        </TopBar>
        <PageCard emoji="🌙" title="This board is closed">
          <p className="message-body">
            The host has closed this check-in. Ask them to reopen it or start a new round — or peek
            at the wall to see what the room said.
          </p>
          <div className="message-actions">
            <Link to={`/board/${code}`} className="btn btn-primary">
              See the wall
            </Link>
            <Link to="/" className="btn btn-ghost">
              Back to home
            </Link>
          </div>
        </PageCard>
      </div>
    );
  }

  const captionChanged = Boolean(preview && normalizeCaption(caption) !== preview.caption);

  return (
    <div className="join-page">
      <TopBar>
        <span className="topbar-chip">Join · {code}</span>
      </TopBar>

      <main className="join-main">
        <section className="join-prompt">
          <p className="eyebrow">You’re joining a live check-in</p>
          <h1 className="join-prompt-title">{board.prompt}</h1>
          <p className="join-prompt-sub">
            {board.participantCount === 0
              ? 'Be the first cat on the wall.'
              : `${board.participantCount} ${board.participantCount === 1 ? 'cat is' : 'cats are'} already on the wall.`}
          </p>
        </section>

        <form className="join-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="field-group">
            <label htmlFor="join-name" className="field-label">
              1 · Your name or nickname
            </label>
            <input
              id="join-name"
              className="input"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (formError) setFormError(null);
              }}
              maxLength={NAME_MAX}
              placeholder="e.g. Farah"
              autoComplete="given-name"
              autoCapitalize="words"
              enterKeyHint="next"
            />
          </div>

          <fieldset className="field-group mood-fieldset">
            <legend className="field-label">2 · How are you feeling right now?</legend>
            <div className="mood-grid" role="group" aria-label="Choose your mood">
              {MOODS.map((mood) => {
                const selected = moodId === mood.id;
                return (
                  <button
                    key={mood.id}
                    type="button"
                    className={`mood-option${selected ? ' is-selected' : ''}`}
                    style={{ '--tint': mood.tint } as CSSProperties}
                    aria-pressed={selected}
                    onClick={() => handleMoodSelect(mood.id)}
                  >
                    <span className="mood-emoji" aria-hidden="true">
                      {mood.emoji}
                    </span>
                    <span className="mood-text">
                      <strong>{mood.label}</strong>
                      <small>{mood.hint}</small>
                    </span>
                    <span className="mood-tick" aria-hidden="true">
                      {selected ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="field-group">
            <label htmlFor="join-caption" className="field-label">
              3 · Add a caption <span className="field-optional">(optional)</span>
            </label>
            <input
              id="join-caption"
              className="input"
              value={caption}
              onChange={(event) => {
                setCaption(event.target.value);
                if (formError) setFormError(null);
              }}
              maxLength={CAPTION_MAX}
              placeholder="e.g. running on 20% battery"
              autoComplete="off"
              enterKeyHint="done"
              aria-describedby="caption-hint"
            />
            <div className="prompt-hint-row">
              <p id="caption-hint" className="field-hint">
                Cataas prints it onto your cat. Keep it short and sweet.
              </p>
              <span className="char-count">
                {caption.length}/{CAPTION_MAX}
              </span>
            </div>
          </div>

          <div className="preview-zone" aria-live="polite">
            {!moodId ? (
              <div className="preview-empty">
                <span className="preview-empty-emoji" aria-hidden="true">
                  🐾
                </span>
                <p>Pick a mood above and we’ll find a cat that gets you.</p>
              </div>
            ) : previewLoading ? (
              <div className="preview-card preview-loading">
                <div className="shimmer preview-shimmer" aria-hidden="true" />
                <p>Finding a cat that gets you…</p>
              </div>
            ) : preview ? (
              <div className="preview-card">
                <div className="preview-media">
                  <img
                    src={preview.imageUrl}
                    alt={`Your cat for ${getMood(preview.moodId)?.label ?? 'your mood'}${preview.caption ? ` saying ${preview.caption}` : ''}`}
                    width={640}
                    height={640}
                  />
                </div>
                <div className="preview-actions">
                  <button
                    type="button"
                    className="btn btn-shuffle"
                    onClick={shuffle}
                    disabled={previewLoading}
                  >
                    <span aria-hidden="true">↻</span> Shuffle cat
                  </button>
                  {preview.fallback && (
                    <span className="preview-note">Cataas is napping — here’s a stand-in cat.</span>
                  )}
                </div>
              </div>
            ) : previewError ? (
              <div className="preview-empty preview-error">
                <p>{previewError}</p>
                <button
                  type="button"
                  className="btn btn-secondary btn-small"
                  onClick={shuffle}
                >
                  Try again
                </button>
              </div>
            ) : null}
          </div>

          {captionChanged && !previewLoading && (
            <p className="preview-hint">
              Caption changed — tap “Shuffle cat” for a new cat, or just send and we’ll update it.
            </p>
          )}

          {formError && (
            <p className="field-error form-error" role="alert">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-large btn-block"
            disabled={submitting || previewLoading}
          >
            {submitting
              ? 'Sending your cat…'
              : previewLoading
                ? 'Finding your cat…'
                : 'Send to the board →'}
          </button>
          <p className="field-hint center">
            Your cat appears live on the host’s screen. You can edit it any time before the board
            closes.
          </p>
        </form>
      </main>

      <SiteFooter />
    </div>
  );
}
