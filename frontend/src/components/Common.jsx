import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { notes } from '../utils/format';

export function RequireAuth({ children, admin = false }) {
  const { user, ready, isAdmin, loggedOutAt } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user && Date.now() - loggedOutAt.current < 3000) return <Navigate to="/" replace />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (admin && !isAdmin) return <Navigate to="/" replace />;
  return children;
}

export function Loading({ label = 'Loading' }) {
  return (
    <div className="loading" role="status">
      <span className="loading-mark" />
      {label}
    </div>
  );
}

export function ErrorNote({ children, onRetry }) {
  if (!children) return null;
  return (
    <div className="error-note" role="alert">
      <span>{children}</span>
      {onRetry && <button className="link-btn" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <label className={`field ${error ? 'has-error' : ''} ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <small className="field-error">{error}</small> : hint ? <small className="field-hint">{hint}</small> : null}
    </label>
  );
}

// Three layers of the scent: what you smell first, in the middle, and what stays
export function NotesPyramid({ product, compact }) {
  const tiers = [
    ['Top notes', 'The first few minutes', product.notesTop],
    ['Heart notes', 'The first few hours', product.notesHeart],
    ['Base notes', 'What stays on the skin', product.notesBase],
  ];
  return (
    <div className={`pyramid ${compact ? 'pyramid-compact' : ''}`}>
      {tiers.map(([title, when, list], i) => (
        <div key={title} className={`tier tier-${i}`}>
          <div className="tier-head">
            <span className="tier-title">{title}</span>
            {!compact && <span className="tier-when">{when}</span>}
          </div>
          <div className="tier-notes">
            {notes(list).map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Meter({ label, value, words }) {
  return (
    <div className="meter">
      <span className="meter-label">{label}</span>
      <span className="meter-track" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={i <= value ? 'on' : ''} />
        ))}
      </span>
      <span className="meter-word">{words[value - 1]}</span>
    </div>
  );
}

export const LONGEVITY = ['2 to 3 hours', '3 to 4 hours', '5 to 6 hours', '6 to 8 hours', '8+ hours'];
export const SILLAGE = ['Close to skin', 'Soft', 'Moderate', 'Strong', 'Fills the room'];
