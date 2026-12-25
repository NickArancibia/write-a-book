import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Replace, Search, X } from "lucide-react";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { undoNoScroll } from "@tiptap/pm/history";
import { useT } from "../i18n";
import { useFindReplace } from "../hooks/useFindReplace";
import { Button, Checkbox, IconButton } from "../ui";
import { scrollerOf } from "../lib/scroll";
import { useFindRegistry } from "./FindContext";
import { LOOSE_FIND, searchKey, type FindOptions, type TextRange } from "./search";
import { matchCase, matchesToReplace, replaceMatches } from "./replace";

interface Hit extends TextRange {
  editor: Editor;
  local: number;
}

/** Careful by default when replacing: "Ana" shouldn't touch "mañana", nor "el" change "él" */
const REPLACE_OPTIONS: FindOptions = { wholeWords: true, accents: true, cases: false };

/** Pause in the typing before searching: the letters come first */
const SEARCH_DELAY_MS = 180;

interface Replaced {
  count: number;
  /** Texts changed, as they were left */
  texts: { editor: Editor; doc: PMNode }[];
}

/**
 * Search bar (Ctrl+F) across all editors on the page, with a second row to replace (Ctrl+H). `onOpenChange` lets a
 * page that only mounts some of its editors bring in the rest while searching; `loading` = they aren't all there yet.
 */
export function FindBar({ onOpenChange, loading = false }: { onOpenChange?: (open: boolean) => void; loading?: boolean } = {}) {
  const t = useT();
  const registry = useFindRegistry();
  const bar = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  /** What's being searched: `query` once the typing pauses */
  const [searched, setSearched] = useState("");
  const waiting = query !== searched;
  const [hits, setHits] = useState<Hit[]>([]);
  const [active, setActive] = useState(0);
  const replacing = useFindReplace((s) => s.on);
  const setReplacing = useFindReplace((s) => s.set);
  const [replacement, setReplacement] = useState("");
  const [strict, setStrict] = useState(REPLACE_OPTIONS);
  /** Last "replace all", while it can still be undone as a whole */
  const [replaced, setReplaced] = useState<Replaced | null>(null);
  // The options are only in sight while replacing: they don't apply otherwise
  const options = replacing ? strict : LOOSE_FIND;

  const hitsRef = useRef(hits);
  hitsRef.current = hits;
  const currentRef = useRef<Hit | undefined>(undefined);
  currentRef.current = hits[active];
  const lastQuery = useRef("");
  /** Match already scrolled to (finding more matches elsewhere doesn't scroll again) */
  const shown = useRef<Hit | undefined>(undefined);

  useEffect(() => onOpenChange?.(open), [open, onOpenChange]);

  useEffect(() => {
    if (!query) { setSearched(""); return; }
    const timer = setTimeout(() => setSearched(query), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const collect = useCallback((): Hit[] => {
    if (!registry) return [];
    const out: Hit[] = [];
    for (const editor of registry.editors()) {
      const st = searchKey.getState(editor.state);
      st?.matches.forEach((m, local) => out.push({ ...m, editor, local }));
    }
    return out;
  }, [registry]);

  // Apply the search to all editors
  useEffect(() => {
    if (!registry) return;
    const q = open ? searched : "";
    let changed = false;
    for (const e of registry.editors()) {
      const st = searchKey.getState(e.state);
      if (st?.query !== q || (q && st.options !== options)) { e.commands.setFindQuery(q, options); changed = true; }
    }
    const next = collect();
    const sameQuery = lastQuery.current === q;
    lastQuery.current = q;
    if (sameQuery && !changed && next.length === hitsRef.current.length) return;
    // Same search, with more (or fewer) editors: stay on the match we were at
    const at = sameQuery ? currentRef.current : undefined;
    setHits(next);
    setActive(Math.max(0, at ? next.findIndex((h) => h.editor === at.editor && h.from === at.from) : 0));
  }, [searched, options, open, registry, registry?.version, collect]);

  // If the text changes while searching, recompute
  useEffect(() => {
    if (!registry || !open) return;
    const eds = registry.editors();
    const onUpdate = () => { setHits(collect()); setReplaced(null); };
    eds.forEach((e) => e.on("update", onUpdate));
    return () => eds.forEach((e) => e.off("update", onUpdate));
  }, [registry, registry?.version, open, collect]);

  // Mark the active match and scroll it into view
  useEffect(() => {
    if (!registry) return;
    const current = hits[active];
    for (const e of registry.editors()) {
      const local = current && current.editor === e ? current.local : -1;
      if (searchKey.getState(e.state)?.active !== local) e.commands.setFindActive(local);
    }
    const previous = shown.current;
    shown.current = current;
    if (!current || current.editor.isDestroyed) return;
    if (previous && previous.editor === current.editor && previous.from === current.from && previous.to === current.to) return;
    const coords = current.editor.view.coordsAtPos(current.from);
    const scroller = scrollerOf(current.editor.view.dom);
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    // (the bar covers the top of the page)
    if (coords.top < box.top + (bar.current?.offsetHeight ?? 0) + 50 || coords.bottom > box.bottom - 40) {
      scroller.scrollTo({ top: scroller.scrollTop + coords.top - box.top - box.height / 3, behavior: "smooth" });
    }
  }, [hits, active, registry]);

  // Ctrl+F (Ctrl+H to replace) opens with the selection as the query, Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (key === "f" || key === "h")) {
        e.preventDefault();
        const sel = window.getSelection()?.toString().trim();
        if (sel && !sel.includes("\n") && sel.length < 80) setQuery(sel);
        if (key === "h") setReplacing(true);
        setOpen(true);
        requestAnimationFrame(() => input.current?.select());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setReplacing]);

  const close = () => { setOpen(false); setQuery(""); setReplaced(null); };
  const move = (delta: number) => hits.length && setActive((i) => (i + delta + hits.length) % hits.length);

  /** Replaces the match on screen and goes to the next one */
  const replaceOne = () => {
    const hit = hits[active];
    if (waiting || !registry || !hit || hit.editor.isDestroyed) return;
    const found = hit.editor.state.doc.textBetween(hit.from, hit.to);
    replaceMatches(hit.editor, [hit], replacement, options.cases);
    // Past what was just written: it may contain what's being searched ("Ana" → "Ana María")
    const end = hit.from + (options.cases ? replacement : matchCase(found, replacement)).length;
    const order = registry.editors();
    const at = order.indexOf(hit.editor);
    const next = collect();
    const following = next.findIndex((h) => (h.editor === hit.editor ? h.from >= end : order.indexOf(h.editor) > at));
    setHits(next);
    setActive(Math.max(0, following));
  };

  const replaceAll = () => {
    if (waiting || !registry) return;
    const done: Replaced = { count: 0, texts: [] };
    for (const editor of registry.editors()) {
      const matches = matchesToReplace(editor.state.doc, searched, replacement, options);
      if (!matches.length) continue;
      replaceMatches(editor, matches, replacement, options.cases);
      done.count += matches.length;
      done.texts.push({ editor, doc: editor.state.doc });
    }
    // (after the changes: each one clears it)
    setReplaced(done);
  };

  const undoAll = () => {
    for (const { editor, doc } of replaced?.texts ?? []) {
      if (!editor.isDestroyed && editor.state.doc === doc) undoNoScroll(editor.state, editor.view.dispatch);
    }
    setReplaced(null);
  };

  if (!open) return null;
  const option = (key: keyof FindOptions, label: string) => (
    <Checkbox checked={strict[key]} onChange={(on) => setStrict({ ...strict, [key]: on })} label={label} />
  );
  const onEscape = (e: React.KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(); } };

  return (
    <div ref={bar} className="find-bar" role="search" onKeyDown={onEscape}>
      <div className="find-bar__row">
        <Search size={14} className="find-bar__icon" />
        <input
          ref={input}
          value={query}
          placeholder={t.find.placeholder}
          aria-label={t.find.placeholder}
          onChange={(e) => { setQuery(e.target.value); setReplaced(null); }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            // Still typing: search it now, which goes to the first match
            if (waiting) setSearched(query); else move(e.shiftKey ? -1 : 1);
          }}
        />
        <span className="find-bar__count">
          {searched ? (hits.length ? t.find.count(active + 1, hits.length) : t.find.none) : ""}
        </span>
        <IconButton label={t.find.prev} icon={<ChevronUp size={15} />} onClick={() => move(-1)} disabled={!hits.length} tooltipSide="bottom" />
        <IconButton label={t.find.next} icon={<ChevronDown size={15} />} onClick={() => move(1)} disabled={!hits.length} tooltipSide="bottom" />
        <IconButton label={replacing ? t.find.hideReplace : t.find.showReplace} icon={<Replace size={15} />} onClick={() => setReplacing(!replacing)} tooltipSide="bottom" />
        <IconButton label={t.find.close} icon={<X size={15} />} onClick={close} tooltipSide="bottom" />
      </div>
      {replacing && (
        <>
          <div className="find-bar__row">
            <Replace size={14} className="find-bar__icon" />
            <input
              value={replacement}
              placeholder={t.find.replacePlaceholder}
              aria-label={t.find.replacePlaceholder}
              onChange={(e) => setReplacement(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); replaceOne(); } }}
            />
            <Button size="sm" onClick={replaceOne} disabled={!hits.length || waiting}>{t.find.replace}</Button>
            <Button size="sm" onClick={replaceAll} disabled={!hits.length || loading || waiting}>{t.find.replaceAll}</Button>
          </div>
          <div className="find-bar__options">
            {option("wholeWords", t.find.wholeWords)}
            {option("accents", t.find.accents)}
            {option("cases", t.find.cases)}
          </div>
          {replaced && (
            <div className="find-bar__done" role="status">
              <span>{t.find.replaced(replaced.count)}</span>
              {replaced.count > 0 && <Button size="sm" variant="ghost" onClick={undoAll}>{t.find.undo}</Button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
