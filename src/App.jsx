import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";

const EXAMPLES = [
  "The cat sat on the mat.",
  "A kitten is resting on the rug.",
  "Stock markets fell sharply after the interest rate announcement.",
  "Investors sold shares when the central bank raised rates.",
  "I love hiking in the mountains on weekends.",
];

// Rough labels tuned to Gemini Embedding 2, where unrelated sentences still score around 0.65–0.72.
function band(score) {
  if (score >= 0.84) return { label: "Very similar", tone: "high" };
  if (score >= 0.78) return { label: "Similar", tone: "mid" };
  if (score >= 0.73) return { label: "Somewhat related", tone: "low" };
  return { label: "Unrelated", tone: "none" };
}

export default function App() {
  const [health, setHealth] = useState(null);
  const [items, setItems] = useState([]);
  const [pairs, setPairs] = useState([]);
  const [dimension, setDimension] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selA, setSelA] = useState("");
  const [selB, setSelB] = useState("");
  const compareRef = useRef(null);

  const labels = useMemo(() => new Map(items.map((it, i) => [it.id, `S${i + 1}`])), [items]);
  const byId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  const refreshPairs = useCallback(async () => {
    const res = await api.pairs();
    setPairs(res.pairs);
    setDimension(res.dimension);
    // Start the compare panel on the most similar pair if nothing is selected yet.
    const top = res.pairs[0];
    if (top) {
      setSelA((a) => a || top.a);
      setSelB((b) => b || top.b);
    }
  }, []);

  const applyItems = useCallback(
    async (next) => {
      setItems(next);
      const ids = new Set(next.map((i) => i.id));
      setSelA((a) => (ids.has(a) ? a : ""));
      setSelB((b) => (ids.has(b) ? b : ""));
      await refreshPairs();
    },
    [refreshPairs]
  );

  useEffect(() => {
    (async () => {
      try {
        const [h, list] = await Promise.all([api.health(), api.list()]);
        setHealth(h);
        await applyItems(list.items);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [applyItems]);

  const run = async (fn) => {
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    }
  };

  const onAdd = (texts) =>
    run(async () => {
      const res = await api.add(texts);
      await applyItems(res.items);
      const parts = [`Embedded and stored ${res.added} new string${res.added === 1 ? "" : "s"}.`];
      if (res.skipped) parts.push(`${res.skipped} already stored, skipped.`);
      setNotice(parts.join(" "));
    });

  const onRemove = (id) => run(async () => applyItems((await api.remove(id)).items));
  const onClear = () => run(async () => applyItems((await api.clear()).items));

  const selectPair = (a, b) => {
    setSelA(a);
    setSelB(b);
    compareRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Cosine Similarity Explorer</h1>
          <p className="lede">
            Embed text with Gemini, store the vectors in a vector database, and see how close any two
            strings are in meaning.
          </p>
        </div>
        {health && (
          <div className="chips">
            <span className="chip">{health.model}</span>
            <span className="chip">{health.dimension}-dim</span>
            <span className={`chip ${health.vectorStore === "mongodb" ? "chip-ok" : "chip-warn"}`}>
              {health.vectorStore === "mongodb" ? "MongoDB Atlas Vector" : "In-memory store (dev)"}
            </span>
          </div>
        )}
      </header>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
          <button className="link" onClick={() => setError("")} aria-label="Dismiss error">
            Dismiss
          </button>
        </div>
      )}
      {notice && <div className="alert alert-ok">{notice}</div>}

      <div className="grid">
        <AddStrings onAdd={onAdd} disabled={loading} />
        <StoredList
          items={items}
          labels={labels}
          loading={loading}
          onRemove={onRemove}
          onClear={onClear}
        />
      </div>

      <section className="card" ref={compareRef}>
        <Compare
          items={items}
          labels={labels}
          byId={byId}
          selA={selA}
          selB={selB}
          setSelA={setSelA}
          setSelB={setSelB}
        />
      </section>

      <section className="card">
        <PairsTable
          pairs={pairs}
          labels={labels}
          byId={byId}
          dimension={dimension}
          active={[selA, selB]}
          onSelect={selectPair}
        />
      </section>

      <footer className="footer">
        Cosine similarity = (A · B) / (‖A‖ ‖B‖). Embeddings are generated on the server; the API key
        never reaches your browser.
      </footer>
    </div>
  );
}

function AddStrings({ onAdd, disabled }) {
  const [drafts, setDrafts] = useState(["", ""]);
  const [busy, setBusy] = useState(false);
  const filled = drafts.filter((d) => d.trim()).length;

  const update = (i, v) => setDrafts((d) => d.map((x, j) => (j === i ? v : x)));
  const removeRow = (i) => setDrafts((d) => (d.length > 1 ? d.filter((_, j) => j !== i) : d));
  const addRow = () => setDrafts((d) => [...d, ""]);

  const submit = async (e) => {
    e.preventDefault();
    if (!filled) return;
    setBusy(true);
    await onAdd(drafts);
    setBusy(false);
    setDrafts(["", ""]);
  };

  return (
    <form className="card" onSubmit={submit}>
      <div className="card-head">
        <h2>Add strings</h2>
        <button type="button" className="link" onClick={() => setDrafts([...EXAMPLES])}>
          Use examples
        </button>
      </div>
      <div className="drafts">
        {drafts.map((d, i) => (
          <div className="draft" key={i}>
            <textarea
              value={d}
              rows={2}
              maxLength={2000}
              placeholder={`String ${i + 1}`}
              aria-label={`String ${i + 1}`}
              onChange={(e) => update(i, e.target.value)}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => removeRow(i)}
              disabled={drafts.length === 1}
              aria-label={`Remove string ${i + 1}`}
              title="Remove"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="actions">
        <button type="button" className="btn btn-ghost" onClick={addRow}>
          + Add another
        </button>
        <button type="submit" className="btn btn-primary" disabled={!filled || busy || disabled}>
          {busy ? "Embedding…" : `Embed & store${filled ? ` (${filled})` : ""}`}
        </button>
      </div>
    </form>
  );
}

function StoredList({ items, labels, loading, onRemove, onClear }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>
          Stored in vector DB <span className="count">{items.length}</span>
        </h2>
        {items.length > 0 && (
          <button className="link danger" onClick={onClear}>
            Clear all
          </button>
        )}
      </div>
      {loading ? (
        <p className="muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="muted">Nothing stored yet. Add at least two strings to compare them.</p>
      ) : (
        <ul className="stored">
          {items.map((it) => (
            <li key={it.id}>
              <span className="tag">{labels.get(it.id)}</span>
              <span className="stored-text">{it.text}</span>
              <button
                className="icon-btn"
                onClick={() => onRemove(it.id)}
                aria-label={`Delete ${labels.get(it.id)}`}
                title="Delete"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Compare({ items, labels, byId, selA, selB, setSelA, setSelB }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    setResult(null);
    setErr("");
    if (!selA || !selB || selA === selB) return;
    let cancelled = false;
    setBusy(true);
    api
      .compare(selA, selB)
      .then((r) => !cancelled && setResult(r))
      .catch((e) => !cancelled && setErr(e.message))
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [selA, selB]);

  const option = (it) => (
    <option key={it.id} value={it.id}>
      {labels.get(it.id)}: {truncate(it.text, 60)}
    </option>
  );

  return (
    <>
      <div className="card-head">
        <h2>Compare two strings</h2>
      </div>
      {items.length < 2 ? (
        <p className="muted">Store at least two strings to compare them.</p>
      ) : (
        <>
          <div className="selects">
            <label>
              <span>String A</span>
              <select value={selA} onChange={(e) => setSelA(e.target.value)}>
                <option value="">Select…</option>
                {items.map(option)}
              </select>
            </label>
            <label>
              <span>String B</span>
              <select value={selB} onChange={(e) => setSelB(e.target.value)}>
                <option value="">Select…</option>
                {items.map(option)}
              </select>
            </label>
          </div>

          {selA && selA === selB && <p className="muted">Pick two different strings.</p>}
          {err && <p className="error-text">{err}</p>}
          {busy && <p className="muted">Calculating…</p>}
          {result && !busy && (
            <div className={`result tone-${band(result.score).tone}`}>
              <div className="result-score">
                <span className="score-big">{result.score.toFixed(4)}</span>
                <span className="band">{band(result.score).label}</span>
              </div>
              <ScoreBar score={result.score} />
              <div className="result-texts">
                <p>
                  <span className="tag">{labels.get(selA)}</span> {byId.get(selA)?.text}
                </p>
                <p>
                  <span className="tag">{labels.get(selB)}</span> {byId.get(selB)?.text}
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

function PairsTable({ pairs, labels, byId, dimension, active, onSelect }) {
  const [a, b] = active;
  return (
    <>
      <div className="card-head">
        <h2>
          All pairs <span className="count">{pairs.length}</span>
        </h2>
        {dimension > 0 && <span className="muted small">Sorted highest to lowest · click a row to compare</span>}
      </div>
      {pairs.length === 0 ? (
        <p className="muted">Pairwise scores appear here once two or more strings are stored.</p>
      ) : (
        <div className="table-wrap">
          <table className="pairs">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>String A</th>
                <th>String B</th>
                <th className="score-col">Cosine similarity</th>
              </tr>
            </thead>
            <tbody>
              {pairs.map((p, i) => {
                const isActive = (p.a === a && p.b === b) || (p.a === b && p.b === a);
                const tone = band(p.score).tone;
                return (
                  <tr
                    key={`${p.a}-${p.b}`}
                    className={isActive ? "active" : ""}
                    onClick={() => onSelect(p.a, p.b)}
                    tabIndex={0}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(p.a, p.b)}
                  >
                    <td className="num">{i + 1}</td>
                    <td>
                      <span className="tag">{labels.get(p.a)}</span> {truncate(byId.get(p.a)?.text, 90)}
                    </td>
                    <td>
                      <span className="tag">{labels.get(p.b)}</span> {truncate(byId.get(p.b)?.text, 90)}
                    </td>
                    <td className={`score-col tone-${tone}`}>
                      <div className="score-cell">
                        <span className="score">{p.score.toFixed(4)}</span>
                        <ScoreBar score={p.score} compact />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function ScoreBar({ score, compact }) {
  const pct = Math.max(0, Math.min(1, score)) * 100;
  return (
    <div className={`bar ${compact ? "bar-compact" : ""}`} aria-hidden="true">
      <div className="bar-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

function truncate(text = "", n) {
  return text.length > n ? `${text.slice(0, n - 1)}…` : text;
}
