import { Link } from 'react-router-dom';
import { PageCard, TopBar } from '../components/Chrome.tsx';

export default function NotFound() {
  return (
    <div className="site inner-page">
      <TopBar>
        <Link className="topbar-link" to="/">
          ← Home
        </Link>
      </TopBar>
      <PageCard emoji="🧭" title="This page wandered off">
        <p className="message-body">
          The link may be wrong, or the page has moved. Let’s get you back to the cats.
        </p>
        <div className="message-actions">
          <Link to="/" className="btn btn-ink">
            Go home
          </Link>
          <Link to="/new" className="btn btn-outline">
            Start a board
          </Link>
        </div>
      </PageCard>
    </div>
  );
}
