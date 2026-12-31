import { getMood } from '../../shared/moods.ts';
import type { PublicBoard } from '../../shared/types.ts';

export function Pulse({
  board,
  activeMood = null,
  onSelectMood,
  onHoverMood,
}: {
  board: PublicBoard;
  activeMood?: string | null;
  onSelectMood?: (moodId: string) => void;
  onHoverMood?: (moodId: string | null) => void;
}) {
  const active = board.moods
    .map((entry) => ({ ...entry, mood: getMood(entry.id) }))
    .filter((entry) => entry.count > 0);

  if (active.length === 0) return null;

  const max = Math.max(...active.map((entry) => entry.count), 1);

  return (
    <div className="pulse" aria-label="Room pulse">
      <p className="pulse-title">Room pulse</p>
      <div className="pulse-grid">
        {active.map((entry) => {
          const label = entry.mood?.label ?? entry.id;
          const inner = (
            <>
              <span className="pulse-emoji" aria-hidden="true">
                {entry.mood?.emoji ?? '🐱'}
              </span>
              <span className="pulse-label">{label}</span>
              <span className="pulse-count">{entry.count}</span>
              <span className="pulse-bar" aria-hidden="true">
                <span
                  style={{
                    width: `${Math.max(10, Math.round((entry.count / max) * 100))}%`,
                    background: entry.mood?.tint ?? '#FFD66B',
                  }}
                />
              </span>
            </>
          );

          if (!onSelectMood) {
            return (
              <div key={entry.id} className="pulse-item">
                {inner}
              </div>
            );
          }

          const selected = activeMood === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              className={`pulse-item${selected ? ' is-active' : ''}`}
              aria-pressed={selected}
              title={selected ? `Stop filtering by ${label}` : `Show only ${label} cats`}
              onClick={() => onSelectMood(entry.id)}
              onMouseEnter={() => onHoverMood?.(entry.id)}
              onMouseLeave={() => onHoverMood?.(null)}
              onFocus={() => onHoverMood?.(entry.id)}
              onBlur={() => onHoverMood?.(null)}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}
