import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CSSProperties, FormEvent } from 'react';
import { getMood } from '../../shared/moods.ts';
import type { PublicBoard } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { SiteFooter, TopBar } from '../components/Chrome.tsx';

interface StageCard {
  imageUrl: string | null;
  name: string;
  moodId: string;
  caption: string;
}

const FALLBACK_CARDS: StageCard[] = [
  { imageUrl: null, name: 'Farah', moodId: 'sleepy', caption: 'running on 20% battery' },
  { imageUrl: null, name: 'Aiman', moodId: 'excited', caption: 'let’s gooo' },
  { imageUrl: null, name: 'Mei', moodId: 'curious', caption: 'here to learn everything' },
];

const STEPS = [
  {
    number: '01',
    title: 'Open a board and share it',
    body: 'Pick a prompt like “How are you arriving today?” and put the QR code on your screen. Nobody has to sign up.',
  },
  {
    number: '02',
    title: 'Everyone picks a mood',
    body: 'On their phone, each person chooses the cat that matches how they feel and adds a short caption. Cataas prints the caption onto the cat.',
  },
  {
    number: '03',
    title: 'Read the room at a glance',
    body: 'Cats land on the wall as they are sent, and the room pulse totals the moods. Start the conversation with what you see.',
  },
];

const FEATURES = [
  {
    title: 'Join in seconds',
    body: 'Scan the QR code or open the link. Enter a name, pick a mood, add a caption if you want one. No app and no account.',
  },
  {
    title: 'Moods, not a numbered scale',
    body: 'Eight options from Happy to Overwhelmed, each with its own cat. One tap says how someone feels. A caption lets them say why.',
  },
  {
    title: 'A pulse you can read from the back of the room',
    body: 'Every card shows up on the wall as it arrives. The room pulse counts which moods are in the room, so you can adjust the pace. Run a closing check-in and see how each person’s cat changed.',
  },
  {
    title: 'Built for projectors and phones',
    body: 'The host view is made for a big screen. The check-in is made for a thumb. Updates stream in live, with auto-refresh when the venue Wi-Fi wobbles.',
  },
];

const CATAAS_NOTES = [
  {
    number: '01',
    title: 'Hand-picked cats',
    body: 'Each mood maps to eight Cataas cats chosen by eye, so a Happy card actually looks happy. Shuffle swaps in another from the same mood.',
  },
  {
    number: '02',
    title: 'The same cat every time',
    body: 'Every card is rendered once with the participant’s caption and cached on our server. Refreshing the page never changes a cat.',
  },
  {
    number: '03',
    title: 'Fails soft',
    body: 'If Cataas is slow or a cat goes missing, Meowd tries the next pinned cat, then a vetted tag pool, then a hand-drawn placeholder. A check-in never fails.',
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

  const cards: StageCard[] = (demo?.participants ?? []).slice(0, 3).map((participant) => ({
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
      setJoinError('Enter the code from the host’s screen (4 to 8 letters or numbers).');
      return;
    }
    setJoinError(null);
    navigate(`/j/${code}`);
  }

  return (
    <div className="site landing">
      <TopBar>
        <a className="topbar-link topbar-link-nav" href="#how">
          How it works
        </a>
        <Link className="topbar-link topbar-link-nav" to="/board/DEMO">
          Demo wall
        </Link>
        <a
          className="topbar-link topbar-link-nav"
          href="https://github.com/Amirue/meowd"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
        <Link className="btn btn-coral btn-small" to="/new">
          Start a board
        </Link>
      </TopBar>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <h1 className="hero-title">
              Read the room in <span className="hero-mark">60 seconds.</span>
            </h1>
            <p className="hero-lede">
              A live mood check-in for workshops, lectures and team sessions. Your audience scans a
              QR code, picks how they feel, and gets a cat with their caption on it. The whole room
              shows up on one wall.
            </p>
            <div className="hero-cta">
              <Link to="/new" className="btn btn-coral btn-large">
                Start a board
              </Link>
              <Link to="/board/DEMO" className="btn btn-outline btn-large">
                Open the demo wall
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
                <button type="submit" className="btn btn-ink">
                  Join
                </button>
              </div>
              {joinError && (
                <p id="join-error" className="field-error" role="alert">
                  {joinError}
                </p>
              )}
            </form>

            <p className="hero-note">
              No sign-up for you or your audience. Works in any phone browser.{' '}
              <Link to="/board/DEMO?view=compare" className="hero-demo-link">
                See a before → after demo
              </Link>
            </p>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="stage-wrap">
              <svg className="stage-tail" viewBox="0 0 120 96" focusable="false">
                <path
                  className="tail-outline"
                  d="M112 90 C 74 98 42 74 38 48 C 35 28 48 12 64 20"
                />
                <path
                  className="tail-fill"
                  d="M112 90 C 74 98 42 74 38 48 C 35 28 48 12 64 20"
                />
              </svg>
              <div className="hero-stage">
                <svg
                  className="stage-ears"
                  viewBox="0 0 500 44"
                  preserveAspectRatio="none"
                  focusable="false"
                >
                  <path className="ear" d="M18 42 L44 4 L92 34 Z" />
                  <path className="ear" d="M408 34 L456 4 L482 42 Z" />
                  <path className="ear-inner" d="M35 37 L47 15 L73 31 Z" />
                  <path className="ear-inner" d="M427 31 L453 15 L465 37 Z" />
                </svg>
                <div className="stage-bar">
                  <span className="stage-brand">
                    meowd<span className="stage-brand-dot">.</span>
                  </span>
                  <span className="stage-code">DEMO</span>
                  <span className="stage-live">
                    <span className="stage-live-dot" /> Live
                  </span>
                </div>
                <div className="stage-wall">
                  {cards.map((card, index) => {
                    const mood = getMood(card.moodId);
                    return (
                      <div
                        key={`${card.name}-${index}`}
                        className={`stage-card stage-card-${index + 1}`}
                      >
                        <div
                          className="stage-card-media"
                          style={{ background: mood?.tint ?? '#FFD66B' } as CSSProperties}
                        >
                          {card.imageUrl ? (
                            <img src={card.imageUrl} alt="" loading="lazy" />
                          ) : (
                            <span className="stage-fallback">
                              <span className="stage-fallback-emoji">{mood?.emoji ?? '🐱'}</span>
                              <em>{card.caption}</em>
                            </span>
                          )}
                        </div>
                        <div className="stage-card-meta">
                          <strong>{card.name}</strong>
                          <span>{mood?.label ?? 'Mood'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="stage-sticker">Live wall</div>
            </div>
          </div>
        </section>

        <section className="statement" aria-label="Why Meowd exists">
          <div className="statement-inner">
            <h2 className="statement-lead">Most sessions start with five awkward minutes.</h2>
            <div className="statement-cols">
              <p>
                You ask how everyone is doing. A few people nod. A chat poll gets two replies. By
                the time the room warms up, a quarter of the session is gone.
              </p>
              <p>
                Meowd turns that moment into one wall everyone can see. People answer in seconds,
                and you get a read of the room before you start.
              </p>
            </div>
            <p className="statement-uses">
              Workshops · Training days · University lectures · Team retrospectives · Onboarding ·
              Client sessions
            </p>
          </div>
        </section>

        <section className="section how" id="how">
          <h2 className="section-title">Three steps, one minute.</h2>
          <ol className="steps">
            {STEPS.map((step) => (
              <li key={step.number} className="step">
                <span className="step-num">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="rooms" aria-label="Who Meowd is for">
          <article className="room-card room-corporate">
            <h2>For workshops and training rooms</h2>
            <p>
              Open with a check-in and close with an after check-in. Each person’s two cats sit
              side by side, so trainers see who is following along before the quiz does.
            </p>
            <ul>
              <li>Workshops, sprints and retrospectives</li>
              <li>Corporate training and onboarding</li>
              <li>Client discovery sessions</li>
            </ul>
          </article>
          <article className="room-card room-lecture">
            <h2>For lectures and tutorials</h2>
            <p>
              Ask the whole hall a question without making anyone raise a hand. A cluster of
              Confused cats means explain it again before moving on.
            </p>
            <ul>
              <li>University and college lectures</li>
              <li>Tutorials, labs and bootcamps</li>
              <li>Orientation and Q&amp;A sessions</li>
            </ul>
          </article>
        </section>

        <section className="section features" id="why">
          <h2 className="section-title features-title">One tap to answer. One glance to read.</h2>
          <div className="features-grid">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="feature">
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="cataas" aria-label="How Cataas powers Meowd">
          <div className="cataas-inner">
            <h2 className="section-title">
              Every cat is a live <span className="hl-butter">Cataas</span> render.
            </h2>
            <p className="cataas-lede">
              Cataas turns each participant’s mood and caption into the image on their card. We
              treat its community library like production infrastructure.
            </p>
            <div className="cataas-grid">
              {CATAAS_NOTES.map((note) => (
                <div key={note.number} className="cataas-note">
                  <span className="note-num">{note.number}</span>
                  <h3>{note.title}</h3>
                  <p>{note.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="cta">
          <div className="cta-inner">
            <div>
              <h2 className="cta-title">Open a board. Share the code. See the room.</h2>
              <p className="cta-sub">
                Set-up takes about a minute. Your audience only needs the QR code.
              </p>
            </div>
            <div className="cta-actions">
              <Link to="/new" className="btn btn-ink btn-large">
                Start a board
              </Link>
              <Link to="/board/DEMO" className="btn btn-outline btn-large">
                Open the demo wall
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
