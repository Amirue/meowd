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
    <div className="page-shell">
      <TopBar>
        <Link className="topbar-link" to="/">
          ← Home
        </Link>
      </TopBar>

      <main className="create-page">
        <div className="create-head">
          <p className="eyebrow">New board</p>
          <h1 className="page-title">
            Set up your board in <em>one click.</em>
          </h1>
          <p className="page-lede">
            Pick a prompt for the room. You’ll get a join link and QR code to share — no accounts
            needed for you or your participants.
          </p>
        </div>

        <form className="create-layout" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <fieldset className="template-fieldset">
            <legend className="field-label">1 · Choose a moment</legend>
            <div className="template-grid">
              {TEMPLATES.map((template) => {
                const selected = templateId === template.id;
                return (
                  <button
                    key={template.id}
                    type="button"
                    className={`template-card${selected ? ' is-selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => chooseTemplate(template.id, template.prompt)}
                  >
                    <span className="template-emoji" aria-hidden="true">
                      {template.emoji}
                    </span>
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
          </fieldset>

          <div className="prompt-block">
            <label htmlFor="prompt" className="field-label">
              2 · What should the prompt ask?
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
                Shown big on the board and on every participant’s phone.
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
            <button type="submit" className="btn btn-primary btn-large" disabled={submitting}>
              {submitting ? 'Opening your board…' : 'Create board →'}
            </button>
            <p className="field-hint">Free · No sign-up · Boards expire automatically after 24 hours</p>
          </div>
        </form>
      </main>

      <SiteFooter />
    </div>
  );
}
