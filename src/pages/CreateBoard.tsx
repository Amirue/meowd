import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { FormEvent } from 'react';
import { TEMPLATES } from '../../shared/prompts.ts';
import type { TemplateId } from '../../shared/prompts.ts';
import { PROMPT_MAX, promptSchema } from '../../shared/schemas.ts';
import { api, ApiError } from '../lib/api.ts';
import { saveHostKey } from '../lib/storage.ts';
import { SiteFooter, TopBar } from '../components/Chrome.tsx';

export default function CreateBoard() {
  const navigate = useNavigate();
  const [templateId, setTemplateId] = useState<TemplateId>('checkin');
  const [prompt, setPrompt] = useState<string>(TEMPLATES[0].prompt);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function chooseTemplate(id: TemplateId, templatePrompt: string): void {
    setTemplateId(id);
    setPrompt(templatePrompt);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;

    const parsed = promptSchema.safeParse(prompt);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please write a prompt first.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await api.createBoard({ prompt: parsed.data, template: templateId });
      saveHostKey(result.code, result.hostKey);
      navigate(`/host/${result.code}`, { state: { hostKey: result.hostKey } });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the board. Please try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="site inner-page">
      <TopBar>
        <Link className="topbar-link" to="/">
          ← Home
        </Link>
      </TopBar>

      <main className="create-page">
        <div className="page-head">
          <h1 className="page-title">Start a board</h1>
          <p className="page-lede">
            Pick a prompt your room can answer in one mood. You’ll get a QR code and a link as soon
            as the board is open.
          </p>
        </div>

        <form className="create-layout" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="create-form">
            <div className="field-group" role="group" aria-labelledby="moment-label">
              <p id="moment-label" className="step-label">
                <span className="step-index" aria-hidden="true">
                  1
                </span>
                Choose a moment
              </p>
              <div className="template-grid">
                {TEMPLATES.map((template) => {
                  const selected = templateId === template.id;
                  return (
                    <button
                      key={template.id}
                      type="button"
                      className={`template-card${selected ? ' is-selected' : ''}${template.id === 'beforeafter' ? ' template-card-featured' : ''}`}
                      aria-pressed={selected}
                      onClick={() => chooseTemplate(template.id, template.prompt)}
                    >
                      <span className="template-text">
                        <strong>{template.label}</strong>
                        <small>{template.description}</small>
                      </span>
                      <span className="template-check" aria-hidden="true">
                        {selected ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-group prompt-block">
              <label htmlFor="prompt" className="step-label">
                <span className="step-index" aria-hidden="true">
                  2
                </span>
                What should the prompt ask?
              </label>
              <input
                id="prompt"
                className="input input-prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                maxLength={PROMPT_MAX}
                placeholder="e.g. How are you arriving today?"
                autoComplete="off"
                aria-describedby={error ? 'create-error' : 'prompt-hint'}
              />
              <div className="prompt-hint-row">
                <p id="prompt-hint" className="field-hint">
                  This shows at the top of the wall and on every phone.
                </p>
                <span className="char-count">
                  {prompt.length}/{PROMPT_MAX}
                </span>
              </div>
              {error && (
                <p id="create-error" className="field-error" role="alert">
                  {error}
                </p>
              )}
            </div>

            <div className="create-actions">
              <button type="submit" className="btn btn-coral btn-large" disabled={submitting}>
                {submitting ? (
                  'Opening your board…'
                ) : (
                  <>
                    Create board{' '}
                    <span className="btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </>
                )}
              </button>
              <p className="field-hint">Free to use. Boards expire 24 hours after they open.</p>
            </div>
          </div>

          <aside className="create-aside">
            <h2>What happens next</h2>
            <ol>
              <li>
                <strong>You get a host screen.</strong> It holds the QR code, the join link and the
                live wall.
              </li>
              <li>
                <strong>People join from their phones.</strong> No app, no account. They pick a mood
                and send their cat.
              </li>
              <li>
                <strong>You read the room.</strong> Start a new prompt, or run an after check-in and
                compare the same people.
              </li>
            </ol>
          </aside>
        </form>
      </main>

      <SiteFooter />
    </div>
  );
}
