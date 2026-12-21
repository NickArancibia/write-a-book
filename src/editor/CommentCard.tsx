import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useT } from "../i18n";
import { scrollerOf } from "../lib/scroll";
import { Button, TextArea, useDismiss } from "../ui";
import { commentText, openCommentOf, type OpenComment } from "./comments";
import { registerFlusher } from "./pendingEdits";

/** Space between the card and the page or the text */
const GAP = 10;

/** The open comment of a chapter: in the page's margin if it fits there, next to its passage if not. */
export function CommentCard({ editor, flush }: {
  editor: Editor;
  /** Saves the chapter right away */
  flush: () => void;
}) {
  const open = useEditorState({ editor, selector: ({ editor: e }) => openCommentOf(e.state) });
  return open && <Card key={open.id ?? "new"} open={open} editor={editor} flush={flush} />;
}

function Card({ open, editor, flush }: { open: OpenComment; editor: Editor; flush: () => void }) {
  const t = useT();
  const card = useRef<HTMLDivElement>(null);
  const [saved] = useState(() => (open.id ? commentText(editor.state.doc, open.id) : ""));
  const [text, setText] = useState(saved);
  const textRef = useRef(text);
  textRef.current = text;

  /** Leaves the comment, keeping what was typed (an empty one is left as it was, or not created) */
  const save = useCallback(() => {
    if (editor.isDestroyed || !openCommentOf(editor.state)) return;
    const next = textRef.current.trim();
    if (next && next !== saved) editor.commands.saveComment(next);
    else editor.commands.closeComment();
  }, [editor, saved]);
  const backToText = () => editor.commands.focus(undefined, { scrollIntoView: false });

  useDismiss(true, card, save, { defer: true, capture: true });
  // Closing the app with a comment half written
  useEffect(() => registerFlusher(() => { save(); flush(); }), [save, flush]);

  // Placed once per comment, without moving around as it's written
  const { from, to, editing } = open;
  const place = useRef({ from, to, editing }).current;
  useLayoutEffect(() => {
    const el = card.current!;
    const sheet = el.parentElement!.getBoundingClientRect();
    const view = scrollerOf(el)?.getBoundingClientRect() ?? sheet;
    const start = editor.view.coordsAtPos(place.from, 1);
    const end = editor.view.coordsAtPos(place.to, -1);
    const { width, height } = el.getBoundingClientRect();
    let left = sheet.width + GAP;
    let top = start.top;
    if (view.right - sheet.right < width + GAP * 2) {
      left = Math.max(GAP, Math.min(end.left - sheet.left - width / 2, sheet.width - width - GAP));
      top = end.bottom + GAP;
      if (top + height > view.bottom) top = start.top - GAP - height;
    }
    // A long passage can have both ends out of sight
    top = Math.max(view.top + GAP, Math.min(top, view.bottom - height - GAP));
    el.style.left = `${left}px`;
    el.style.top = `${top - sheet.top}px`;
    if (place.editing) {
      const area = el.querySelector("textarea")!;
      area.focus({ preventScroll: true });
      area.setSelectionRange(area.value.length, area.value.length);
    }
  }, [editor, place]);

  return (
    <div ref={card} className="comment-card" role="dialog" aria-label={t.comments.one}>
      <TextArea
        value={text}
        spellCheck={false}
        placeholder={t.comments.placeholder}
        aria-label={t.comments.one}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); editor.commands.closeComment(); backToText(); }
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); backToText(); }
        }}
      />
      <div className="comment-card__actions">
        {open.id !== null && (
          <Button size="sm" variant="ghost" icon={<Check size={14} />} onClick={() => { editor.commands.removeComment(open.id!); backToText(); }}>
            {t.comments.resolve}
          </Button>
        )}
        <span className="comment-card__space" />
        {open.id === null && (
          <Button size="sm" variant="ghost" onClick={() => { editor.commands.closeComment(); backToText(); }}>{t.common.cancel}</Button>
        )}
        {(open.id === null || text !== saved) && (
          <Button size="sm" disabled={!text.trim()} onClick={() => { save(); backToText(); }}>{t.comments.save}</Button>
        )}
      </div>
    </div>
  );
}
