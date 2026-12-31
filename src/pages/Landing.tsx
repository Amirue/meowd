import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CSSProperties, FormEvent } from 'react';
import { getMood } from '../../shared/moods.ts';
import type { PublicBoard } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { SiteFooter, TopBar } from '../components/Chrome.tsx';

interface CollageCard {
  imageUrl: string | null;
  name: string;
  moodId: string;
  caption: string;
}

const FALLBACK_CARDS: CollageCard[] = [
  { imageUrl: null, name: 'Farah', moodId: 'sleepy', caption: 'running on 20% battery' },
  { imageUrl: null, name: 'Aiman', moodId: 'excited', caption: 'let’s gooo' },
  { imageUrl: null, name: 'Mei', moodId: 'curious', caption: 'here to learn everything' },
];

const PAIN_POINTS = [
  { emoji: '🦗', quote: '“So… can everyone see my screen?”', note: 'The first five minutes disappear into silence.' },
  { emoji: '📉', quote: '“I’ll just drop a poll in the chat.”', note: 'Two responses out of twelve. Nobody feels obliged.' },
  { emoji: '🧊', quote: '“Let’s wait for everyone to join.”', note: 'Cameras off, walls up, and the session starts cold.' },
];

const STEPS = [
  {
    number: '01',
    emoji: '🔗',
    title: 'Open a board and share it',
    body: 'Pick a prompt like “How are you arriving today?” and share the link or QR code on your screen. No accounts for anyone.',
  },
  {
    number: '02',
    emoji: '😸',
    title: 'Everyone picks a mood cat',
    body: 'On their phone, each person chooses the cat that matches their mood and adds a short caption. Cataas puts their words on the cat — live.',
  },
  {
    number: '03',
    emoji: '✨',
    title: 'Watch the room come alive',
    body: 'Cats land on the shared wall in real time, and a room-pulse summary shows you the energy at a glance. Then start the real conversation.',
  },
];

const FEATURES = [
  {
    emoji: '⏱️',
    title: '20 seconds, zero accounts',
    body: 'Participants scan, tap, type and send. Nothing to install, nothing to remember, no “please register first”.',
  },
  {
    emoji: '🎭',
    title: 'Moods, not multiple choice',
    body: 'Eight feelings — from Happy to Overwhelmed — each matched to its own cat. People say more with a caption than with a 1–5 rating.',
  },
  {
    emoji: '📊',
    title: 'A room pulse for the host',
    body: 'See which moods are in the room and how they shift. Run the same check-in at the end of a session and compare the wall.',
  },
  {
    emoji: '📱',
    title: 'Big screen + small screen',
    body: 'Built for a projector in the room and a thumb on a phone. Live updates arrive by Server-Sent Events, with a polling fallback when networks wobble.',
  },
];

const CATAAS_NOTES = [
  {
    title: 'Hand-picked cats, vetted tags',
    body: 'The browser sends a mood — never a tag. Each mood maps to a curated set of Cataas cats, with allowlisted tag pools as a tested fallback.',
  },
  {
    title: 'Cats that stay put',
    body: 'Each card is rendered once through Cataas and stored by its cat ID, so the cat you pick is the cat everyone sees, even after a refresh.',
  },
  {
    title: 'Graceful when Cataas naps',
    body: 'Rendered images are proxied and cached on our server, requests time out and retry, and a hand-drawn placeholder keeps the board alive.',
  },
];

export default function Landing() {
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [demo, setDemo] = useState<PublicBoard | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getBoard('DEMO')
      .then((board) => {
        if (active) setDemo(board);
      })
      .catch(() => {
        // The landing page still works without the demo data.
      });
    return () => {
      active = false;
    };
  }, []);

  const cards: CollageCard[] = (demo?.participants ?? []).slice(0, 3).map((participant) => ({
    imageUrl: participant.imageUrl,
    name: participant.name,
    moodId: participant.moodId,
    caption: participant.caption,
  }));
  for (let index = cards.length; index < 3; index += 1) {
    const fallback = FALLBACK_CARDS[index];
    if (fallback) cards.push(fallback);
  }

  function handleJoin(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) {
      setJoinError('Enter the 4–8 character code shown on the host’s screen.');
      return;
    }
    setJoinError(null);
    navigate(`/j/${code}`);
  }

  return (
    <div className="landing">
      <TopBar>
        <a className="topbar-link topbar-link-nav" href="#how">
          How it works
        </a>
        <Link className="topbar-link topbar-link-nav" to="/board/DEMO">
          Live demo
        </Link>
        <a
          className="topbar-link topbar-link-nav"
          href="https://github.com/Amirue/meowd"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
        <Link className="btn btn-primary btn-small" to="/new">
          Start a board
        </Link>
      </TopBar>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow eyebrow-pill">
              <span className="eyebrow-dot" aria-hidden="true" />
              Cat-powered check-ins for better sessions
            </p>
            <h1 className="hero-title">
              Read the room in <em>60 seconds.</em>
            </h1>
            <p className="hero-lede">
              Meowd turns a boring mood check-in into a live wall of cats that say how everyone
              really feels — before the meeting gets quiet.
            </p>
            <div className="hero-cta">
              <Link to="/new" className="btn btn-primary btn-large">
                Start a board — it’s free <span aria-hidden="true">→</span>
              </Link>
              <Link to="/board/DEMO" className="btn btn-secondary btn-large">
                See a live demo
              </Link>
            </div>

            <form className="join-inline" onSubmit={handleJoin} noValidate>
              <label htmlFor="join-code" className="join-inline-label">
                Got a code from the host?
              </label>
              <div className="join-inline-row">
                <input
                  id="join-code"
                  className="input join-code-input"
                  placeholder="e.g. K7M2P"
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                  maxLength={8}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-describedby={joinError ? 'join-error' : undefined}
                />
                <button type="submit" className="btn btn-ghost">
                  Join a board
                </button>
              </div>
              {joinError && (
                <p id="join-error" className="field-error" role="alert">
                  {joinError}
                </p>
              )}
            </form>

            <p className="hero-note">No sign-up · Works on any phone · Powered by Cataas</p>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="hero-blob" />
            {cards.map((card, index) => {
              const mood = getMood(card.moodId);
              return (
                <div key={`${card.name}-${index}`} className={`collage-card collage-${index + 1}`}>
                  <div
                    className="collage-media"
                    style={{ background: mood?.tint ?? '#FFD66B' } as CSSProperties}
                  >
                    {card.imageUrl ? (
                      <img src={card.imageUrl} alt="" loading="lazy" />
                    ) : (
                      <>
                        <span className="collage-emoji">{mood?.emoji ?? '🐱'}</span>
                        <span className="collage-caption">{card.caption}</span>
                      </>
                    )}
                  </div>
                  <div className="collage-meta">
                    <strong>{card.name}</strong>
                    <span>{mood?.label ?? 'Mood'}</span>
                  </div>
                </div>
              );
            })}
            <div className="hero-sticker">
              <span className="sticker-dot" /> live wall
            </div>
          </div>
        </section>

        <section className="pain-strip" aria-label="Sound familiar?">
          <p className="strip-title">Sound familiar?</p>
          <div className="pain-grid">
            {PAIN_POINTS.map((point) => (
              <div key={point.quote} className="pain-card">
                <span className="pain-emoji" aria-hidden="true">
                  {point.emoji}
                </span>
                <p className="pain-quote">{point.quote}</p>
                <p className="pain-note">{point.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section how" id="how">
          <div className="section-head">
            <p className="eyebrow">How it works</p>
            <h2 className="section-title">
              From cold open to <em>warm room</em> in three taps.
            </h2>
          </div>
          <div className="step-grid">
            {STEPS.map((step) => (
              <article key={step.number} className="step-card">
                <div className="step-top">
                  <span className="step-number">{step.number}</span>
                  <span className="step-emoji" aria-hidden="true">
                    {step.emoji}
                  </span>
                </div>
                <h3 className="step-title">{step.title}</h3>
                <p className="step-body">{step.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section features" id="why">
          <div className="section-head">
            <p className="eyebrow">Why it works</p>
            <h2 className="section-title">
              Low effort for the room. <em>High signal</em> for the facilitator.
            </h2>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="feature-card">
                <span className="feature-emoji" aria-hidden="true">
                  {feature.emoji}
                </span>
                <h3 className="feature-title">{feature.title}</h3>
                <p className="feature-body">{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section cataas-band" aria-label="How Cataas powers Meowd">
          <div className="cataas-card">
            <div className="cataas-head">
              <p className="eyebrow eyebrow-light">Under the cute</p>
              <h2 className="section-title section-title-light">
                Every cat is a real <em>Cataas</em> render — handled with care.
              </h2>
              <p className="cataas-lede">
                Cataas is the engine behind every card. We treat its open, community-tagged
                library like production infrastructure, not a toy.
              </p>
            </div>
            <div className="cataas-grid">
              {CATAAS_NOTES.map((note) => (
                <div key={note.title} className="cataas-note">
                  <h3>{note.title}</h3>
                  <p>{note.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="cta-band">
          <div className="cta-card">
            <div>
              <h2 className="cta-title">
                Your next workshop deserves better than “can everyone see my screen?”
              </h2>
              <p className="cta-sub">
                Open a board now, share the QR, and watch the room turn into cats.
              </p>
            </div>
            <div className="cta-actions">
              <Link to="/new" className="btn btn-primary btn-large">
                Start a board <span aria-hidden="true">→</span>
              </Link>
              <Link to="/board/DEMO" className="btn btn-ghost btn-large">
                Try the demo wall
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
