import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { BookMinus, BookPlus, Bold, CircleDot, EyeOff, Italic, MessageSquareText } from "lucide-react";
import { useApp } from "../store";
import { useT } from "../i18n";
import { Menu, Toolbar, ToolbarButton, ToolbarDivider, type MenuEntry } from "../ui";
import { editorExtensions } from "./extensions";
import { parseRich } from "./convert";
import { useFindRegistry } from "./FindContext";
import { TextMark, markIdsInSelection, markRange } from "./markedText";
import { Comments } from "./comments";
import { CommentCard } from "./CommentCard";
import { REPLACED_META, replaceText } from "./replace";
import { FormatToolbar } from "./FormatToolbar";
import { registerFlusher, setEditorDirty } from "./pendingEdits";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Selection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { Pagination, type PaginationStorage } from "./pagination";
import { pageStyle, type PageGeometry } from "./bookFormat";
import type { SpellcheckStorage, SpellMenuRequest } from "./spellcheck";
import { spell } from "./spellClient";
import { GrammarCheck, type GrammarMenuRequest, type GrammarStorage } from "./grammarCheck";
import { trackFresh } from "./freshText";
import { writingDay } from "../model/writing";
import { MOD_KEY } from "../lib/platform";
import { scrollerOf } from "../lib/scroll";
import { SheetHeading } from "./SheetHeading";

/** Delay before saving while typing (leaving the field saves immediately) */
const SAVE_DELAY_MS = 300;
/** Time for a text just opened to be laid out in pages */
const PAGES_READY_MS = 250;

interface Props {
  /** Stored value (editor JSON, or "" if empty) */
  value: string;
  onChange: (value: string) => void;
  /** Owning entity or document (for "go to" from Pendientes) */
  ownerId: string;
  /** Field name within the owner */
  field: string;
  /** "field" = form box · "page" = writing page · "manuscript" = chapter text (book format, pages) */
  appearance?: "field" | "page" | "manuscript";
  placeholder?: string;
  /** "manuscript" only: page for the page view (null = continuous page) */
  pages?: PageGeometry | null;
  /** How many pages the text takes (only with `pages`) */
  onPages?: (pages: number) => void;
  /** Number of the first page (only with `pages`; null = not known yet) */
  firstPage?: number | null;
  /** Whether the pages show their number (only with `pages`) */
  pageNumbers?: boolean;
  /** Chapter title, editable at the top of the first page (only with `pages`) */
  title?: string;
  titlePlaceholder?: string;
  /** Put the cursor in the title when it opens (a new chapter) */
  autoFocusTitle?: boolean;
  onTitle?: (title: string) => void;
  /** Where to draw the formatting bar (an element elsewhere on the screen; none = no bar) */
  toolbarSlot?: HTMLElement | null;
  /** Arrow key past the end (1) or the beginning (-1) of the text; true if it was handled */
  onEdge?: (direction: 1 | -1) => boolean;
  onEditor?: (editor: Editor | null) => void;
}

/** Direction in which an arrow key would leave the text (0 = it doesn't). */
function edgeOf(view: EditorView, event: KeyboardEvent): 1 | -1 | 0 {
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return 0;
  const direction = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
  const { doc, selection } = view.state;
  if (!direction || !selection.empty) return 0;
  const edge = direction === 1 ? Selection.atEnd(doc) : Selection.atStart(doc);
  if (selection.$head.start() !== edge.$head.start()) return 0;
  const side = { ArrowDown: "down", ArrowUp: "up", ArrowRight: "right", ArrowLeft: "left" } as const;
  return view.endOfTextblock(side[event.key as keyof typeof side]) ? direction : 0;
}

function RichTextImpl({ value, onChange, ownerId, field, appearance = "field", placeholder, pages = null, onPages, firstPage = 1, pageNumbers = true, title, titlePlaceholder, autoFocusTitle, onTitle, toolbarSlot, onEdge, onEditor }: Props) {
  const t = useT();
  const lastEmitted = useRef(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onTitleRef = useRef(onTitle);
  onTitleRef.current = onTitle;
  const onEdgeRef = useRef(onEdge);
  onEdgeRef.current = onEdge;
  const onEditorRef = useRef(onEditor);
  onEditorRef.current = onEditor;
  // Last unsaved document (ProseMirror nodes are immutable: keeping the reference is free)
  const unsaved = useRef<{ doc: PMNode; empty: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const token = useRef({}).current;
  const flush = useRef(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const u = unsaved.current;
    if (!u) return;
    unsaved.current = null;
    setEditorDirty(token, false);
    const next = u.empty ? "" : JSON.stringify(u.doc.toJSON());
    if (next === lastEmitted.current) return;
    lastEmitted.current = next;
    onChangeRef.current(next);
  }).current;

  const editor = useEditor(
    {
      extensions: appearance === "manuscript" ? [...editorExtensions(placeholder), Pagination, GrammarCheck, Comments] : editorExtensions(placeholder),
      content: parseRich(value) ?? "",
      editorProps: {
        attributes: { class: `rich rich--${appearance}`, "data-field": field, spellcheck: "false" },
        handleKeyDown: (view, event) => {
          const direction = onEdgeRef.current ? edgeOf(view, event) : 0;
          return direction !== 0 && onEdgeRef.current!(direction);
        },
      },
      onUpdate: ({ editor }) => {
        unsaved.current = { doc: editor.state.doc, empty: editor.isEmpty };
        setEditorDirty(token, true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(flush, SAVE_DELAY_MS);
      },
      onBlur: () => flush(),
      // Daily goal: follows which text was written today (chapters only)
      onTransaction: ({ transaction, appendedTransactions }) => {
        if (appearance !== "manuscript") return;
        const today = writingDay(new Date(), useApp.getState().writing.dayEnd);
        for (const tr of [transaction, ...appendedTransactions]) trackFresh(ownerId, tr, today);
      },
    },
    [ownerId, field],
  );

  // Save unsaved changes when switching documents, on unmount or on close (see pendingEdits)
  useEffect(() => registerFlusher(flush), [flush]);
  useEffect(() => () => flush(), [ownerId, field, flush]);

  // Changes coming from outside (e.g. resolving a pending item from the home page)
  useEffect(() => {
    if (!editor || value === lastEmitted.current || unsaved.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(parseRich(value) ?? "", { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    onEditorRef.current?.(editor);
    return () => onEditorRef.current?.(null);
  }, [editor]);

  // Page view: the extension computes the breaks; the background pages are drawn here
  const [sheets, setSheets] = useState(1);
  const selectionLayer = useRef<HTMLDivElement>(null);
  const onPagesRef = useRef(onPages);
  onPagesRef.current = onPages;
  useEffect(() => {
    const storage = (editor?.storage as { pagination?: PaginationStorage } | undefined)?.pagination;
    if (!storage) return;
    storage.geometry = pages;
    storage.selectionLayer = selectionLayer.current;
    storage.onPages = (n) => { setSheets(Math.max(1, n)); onPagesRef.current?.(n); };
    storage.refresh();
  }, [editor, pages]);

  // The title at the top of the first page pushes the text down
  const [headHeight, setHeadHeight] = useState(0);
  const heading = pages !== null && title !== undefined;
  useLayoutEffect(() => {
    (editor?.storage as { pagination?: PaginationStorage } | undefined)?.pagination?.refresh();
  }, [editor, headHeight, heading]);

  // Spellchecker: right-click on a marked word → suggestions
  const [spellMenu, setSpellMenu] = useState<(SpellMenuRequest & { suggestions: string[] }) | null>(null);
  const addToDictionary = useApp((s) => s.addToDictionary);
  const removeFromDictionary = useApp((s) => s.removeFromDictionary);
  const closeSpellMenu = useCallback(() => setSpellMenu(null), []);
  useEffect(() => {
    const storage = (editor?.storage as { spellcheck?: SpellcheckStorage } | undefined)?.spellcheck;
    if (!storage) return;
    let latest = 0;
    storage.onMenu = (req) => {
      const ask = ++latest;
      void (req.wrong ? spell.suggest(req.word) : Promise.resolve([])).then((suggestions) => {
        if (ask === latest) setSpellMenu({ ...req, suggestions });
      });
    };
    return () => { storage.onMenu = null; };
  }, [editor]);

  // Grammar (chapters only): right-click on a marked passage → suggestions
  const [grammarMenu, setGrammarMenu] = useState<GrammarMenuRequest | null>(null);
  const ignoreGrammar = useApp((s) => s.ignoreGrammar);
  const closeGrammarMenu = useCallback(() => setGrammarMenu(null), []);
  useEffect(() => {
    const storage = (editor?.storage as { grammar?: GrammarStorage } | undefined)?.grammar;
    if (!storage) return;
    storage.onMenu = setGrammarMenu;
    return () => { storage.onMenu = null; };
  }, [editor]);

  // Register for Ctrl+F
  // (depends only on `register`, which is stable: depending on the whole registry re-registered in a loop)
  const register = useFindRegistry()?.register;
  useEffect(() => (editor && register ? register(editor) : undefined), [editor, register]);

  // "Ir a este pendiente" (go to this pending item, or comment)
  const focus = useApp((s) => s.focus);
  const clearFocus = useApp((s) => s.clearFocus);
  useEffect(() => {
    if (!editor || !focus || focus.id !== ownerId || focus.field !== field) return;
    clearFocus();
    const { markId } = focus;
    const { doc } = editor.state;
    const comment = markRange(doc, TextMark.Comment, markId);
    const range = comment ?? markRange(doc, TextMark.Pending, markId);
    if (!range) return;
    const { from } = range;
    // In pages, once they're laid out (the gaps between them move the text down)
    const paged = (editor.storage as { pagination?: PaginationStorage }).pagination?.geometry;
    setTimeout(() => {
      if (editor.isDestroyed) return;
      editor.chain().focus(undefined, { scrollIntoView: false }).setTextSelection(comment ? from : range).run();
      const scroller = scrollerOf(editor.view.dom);
      if (!scroller) return;
      const coords = editor.view.coordsAtPos(from);
      const box = scroller.getBoundingClientRect();
      scroller.scrollTo({ top: scroller.scrollTop + coords.top - box.top - box.height / 3, behavior: paged ? "auto" : "smooth" });
      if (comment) editor.commands.openComment(markId);
    }, paged ? PAGES_READY_MS : 0);
  }, [editor, focus, ownerId, field, clearFocus]);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      pending: e ? markIdsInSelection(e.state, TextMark.Pending).size > 0 : false,
    }),
  });

  if (!editor) return null;

  /** One entry per suggested replacement for the text at `from`–`to` */
  const replacements = (suggestions: string[], from: number, to: number, text: string): MenuEntry[] =>
    suggestions.length === 0
      ? [{ label: t.spell.noSuggestions, disabled: true, onSelect: () => {} }]
      : suggestions.map((s): MenuEntry => ({
          label: s,
          onSelect: () => {
            const { state } = editor.view;
            // If the text changed meanwhile, leave it alone
            if (state.doc.textBetween(from, to) !== text) return;
            editor.view.dispatch(replaceText(state.tr.setMeta(REPLACED_META, true), { from, to }, s));
          },
        }));
  const grammarItems = ({ match, from, to, text }: GrammarMenuRequest): MenuEntry[] => [
    ...replacements(match.replacements, from, to, text),
    { kind: "separator" },
    { label: t.spell.ignore, icon: <EyeOff size={14} />, onSelect: () => ignoreGrammar(match.key) },
  ];
  const spellItems = (m: SpellMenuRequest & { suggestions: string[] }): MenuEntry[] => {
    if (!m.wrong) return [{ label: t.spell.remove, icon: <BookMinus size={14} />, onSelect: () => removeFromDictionary(m.word) }];
    return [
      ...replacements(m.suggestions, m.from, m.to, m.word),
      { kind: "separator" },
      { label: t.spell.add, icon: <BookPlus size={14} />, onSelect: () => addToDictionary(m.word) },
      { label: t.spell.ignore, icon: <EyeOff size={14} />, onSelect: () => spell.ignore(m.word) },
    ];
  };

  const pagesStyle: CSSProperties | undefined = pages
    ? { ...pageStyle(pages), ["--head-h" as string]: `${heading ? headHeight : 0}px` }
    : undefined;

  return (
    <>
      <BubbleMenu
        editor={editor}
        // Anchored to the start of the selection: it doesn't shift when bold/italic change the text width.
        // Measured on demand (not just once) so each computation uses the current position.
        getReferencedVirtualElement={() => ({
          getBoundingClientRect: () => {
            const c = editor.view.coordsAtPos(editor.state.selection.from);
            return new DOMRect(c.left, c.top, 0, c.bottom - c.top);
          },
        })}
        options={{
          placement: "top-start",
          offset: 8,
          // If there's no room above the selection (or the fixed formatting bar covers it), it goes below
          flip: () => ({ padding: { top: (toolbarSlot?.offsetHeight ?? 0) + 4 } }),
        }}
      >
        <Toolbar>
          <ToolbarButton label={t.editor.bold} shortcut={`${MOD_KEY}+B`} icon={<Bold size={15} />} active={state?.bold}
            onClick={() => editor.chain().focus().toggleBold().run()} />
          <ToolbarButton label={t.editor.italic} shortcut={`${MOD_KEY}+I`} icon={<Italic size={15} />} active={state?.italic}
            onClick={() => editor.chain().focus().toggleItalic().run()} />
          <ToolbarDivider />
          <ToolbarButton
            label={state?.pending ? t.editor.unmarkPending : t.editor.markPending}
            shortcut={`${MOD_KEY}+Shift+P`}
            tone="amber"
            icon={<CircleDot size={14} />}
            active={state?.pending}
            onClick={() => editor.chain().focus().togglePending().run()}
          >
            {t.editor.pending}
          </ToolbarButton>
          {appearance === "manuscript" && (
            <ToolbarButton label={t.comments.add} shortcut={`${MOD_KEY}+Shift+M`} icon={<MessageSquareText size={14} />}
              onClick={() => editor.commands.startComment()}>
              {t.comments.short}
            </ToolbarButton>
          )}
        </Toolbar>
      </BubbleMenu>
      {toolbarSlot && createPortal(<FormatToolbar editor={editor} />, toolbarSlot)}
      {/* `rich-host` is the floating menu's reference: that way it scrolls along with the text */}
      {/* The container always stays (so the editor isn't unmounted when switching from continuous page to pages) */}
      <div className={pages ? "paged" : "unpaged"} style={pagesStyle}>
        {pages && (
          <div className="paged__sheets" aria-hidden="true">
            {Array.from({ length: sheets }, (_, i) => (
              <div key={i} className="paged__sheet" style={{ top: i * (pages.height + pages.gap) }}>
                <span className="paged__num">{firstPage === null || !pageNumbers ? "" : firstPage + i}</span>
              </div>
            ))}
          </div>
        )}
        {pages && <div ref={selectionLayer} className="paged__selection" aria-hidden="true" />}
        {heading && (
          <SheetHeading title={title} placeholder={titlePlaceholder} autoFocus={autoFocusTitle} onHeight={setHeadHeight}
            onCommit={(v) => onTitleRef.current?.(v)} onLeave={() => editor.commands.focus("start")} />
        )}
        <EditorContent editor={editor} className="rich-host" />
        {appearance === "manuscript" && <CommentCard editor={editor} flush={flush} />}
      </div>
      {spellMenu && (
        <Menu at={{ x: spellMenu.x, y: spellMenu.y }} items={spellItems(spellMenu)} ariaLabel={t.spell.menu}
          onClose={closeSpellMenu} />
      )}
      {grammarMenu && (
        <Menu at={{ x: grammarMenu.x, y: grammarMenu.y }} items={grammarItems(grammarMenu)} ariaLabel={t.grammar.menu}
          onClose={closeGrammarMenu} />
      )}
    </>
  );
}

/**
 * Doesn't re-render when the parent changes for other reasons (e.g. saving another field of the same entity).
 * The callbacks are ignored: they're used via refs and callers only make them depend on the owner's id.
 */
export const RichText = memo(RichTextImpl, (a, b) =>
  a.value === b.value && a.ownerId === b.ownerId && a.field === b.field
  && a.appearance === b.appearance && a.placeholder === b.placeholder && a.pages === b.pages
  && a.firstPage === b.firstPage && a.pageNumbers === b.pageNumbers && a.title === b.title && a.titlePlaceholder === b.titlePlaceholder && a.toolbarSlot === b.toolbarSlot);
