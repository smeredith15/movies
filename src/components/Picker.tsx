import { useEffect, useMemo, useRef, useState } from 'react';
import { filterOptions, type PickOption } from '../lib/pickOptions';

/**
 * A suggestion list the app draws itself.
 *
 * These slots used to lean on `<datalist>`, which hands the whole job to the
 * browser — and browsers disagree about every part of it: whether the list
 * opens on a tap, whether it matches inside a word or only at the front, and
 * whether an option's label is shown at all. Drawing it here is the same list
 * everywhere, with room for the quiet half of a row: a film's year, or the
 * film an actor is in.
 *
 * Typing is never blocked. Whatever is in the field stands on its own if it
 * matches nothing, because the pool is built from sources and sources miss
 * things.
 */
export function Picker({
  options,
  value,
  onType,
  onPick,
  placeholder,
  disabled,
  limit = 40,
}: {
  options: PickOption[];
  value: string;
  onType: (text: string) => void;
  onPick: (option: PickOption) => void;
  placeholder?: string;
  disabled?: boolean;
  limit?: number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  // While the list is closed the field shows the entry; while it is open it
  // shows what is being typed, which is what the list is filtered on.
  const text = query ?? value;
  const hits = useMemo(
    () => (open ? filterOptions(options, text, limit) : []),
    [open, options, text, limit]
  );

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('touchstart', outside);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('touchstart', outside);
    };
  }, [open]);

  function close() {
    setOpen(false);
    setQuery(null);
  }

  function choose(option: PickOption) {
    onPick(option);
    close();
  }

  function type(next: string) {
    setQuery(next);
    setCursor(0);
    setOpen(true);
    onType(next);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      close();
      return;
    }
    if (!open) {
      if (e.key === 'ArrowDown') setOpen(true);
      return;
    }
    if (hits.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => (c + 1) % hits.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => (c - 1 + hits.length) % hits.length);
    } else if (e.key === 'Enter' && hits[cursor]) {
      e.preventDefault();
      choose(hits[cursor]);
    }
  }

  return (
    <div className="combo slot-combo" ref={box}>
      <input
        className="slot"
        value={text}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
      />
      {open && (
        <ul className="combo-list" role="listbox">
          {hits.length === 0 && (
            <li className="muted small">
              Nothing matches — what you type is kept as a write-in.
            </li>
          )}
          {hits.map((o, i) => (
            <li
              key={o.key}
              role="option"
              aria-selected={i === cursor}
              className={i === cursor ? 'active' : ''}
              onMouseEnter={() => setCursor(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
            >
              <span className="combo-title">{o.label}</span>
              {o.meta && <span className="combo-meta">{o.meta}</span>}
            </li>
          ))}
          {hits.length === limit && (
            <li className="muted small combo-more">
              More matches than fit — keep typing to narrow it down.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
