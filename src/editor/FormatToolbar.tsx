import { memo, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  Asterisk, Baseline, Bold, ChevronDown, CircleDot, Highlighter, Italic, List, ListOrdered, MessageSquareText, Redo2, RemoveFormatting, SpellCheck, Strikethrough,
  TextAlignCenter, TextAlignEnd, TextAlignJustify, TextAlignStart, Underline, Undo2,
} from "lucide-react";
import { useLocale, useT } from "../i18n";
import { Checkbox, Popover, Select, Toolbar, ToolbarButton, ToolbarDivider, type SelectOption } from "../ui";
import { WRITING_FONTS, fontById } from "./fonts";
import { listedSizes, parseFontSize } from "./fontSize";
import { useApp } from "../store";
import { TextMark, markIdsInSelection } from "./markedText";
import { TEXT_LANGUAGES, type TextLanguage } from "../model/language";
import { useSpell } from "../hooks/useSpell";
import { grammarExplained, useGrammar } from "../hooks/useGrammar";
import { GrammarDialog } from "./GrammarDialog";
import { useGrammarProblem } from "./grammarClient";
import { MOD_KEY } from "../lib/platform";

/** Text colors designed for both the dark and light themes */
const TEXT_COLORS = ["#d6b25e", "#e0796b", "#8fbf7a", "#7fb0cf", "#b593d6", "#c9a27e", "#9aa0a6"];
const HIGHLIGHTS = ["rgba(224,176,98,0.38)", "rgba(127,178,122,0.38)", "rgba(127,169,196,0.38)", "rgba(217,122,108,0.38)", "rgba(179,139,209,0.38)"];

const ALIGNMENTS = [
  { value: "left", icon: TextAlignStart },
  { value: "center", icon: TextAlignCenter },
  { value: "right", icon: TextAlignEnd },
  { value: "justify", icon: TextAlignJustify },
] as const;

/**
 * Fixed formatting bar (Word style) for the manuscript. Wrapped in `memo`: it updates itself from what happens in the
 * editor and doesn't need to re-render every time the text is saved (it was noticeable in long chapters).
 */
export const FormatToolbar = memo(function FormatToolbar({ editor }: { editor: Editor }) {
  const t = useT();
  const locale = useLocale();
  const bookFormat = useApp((st) => st.bookFormat);
  const setBookFormat = useApp((st) => st.setBookFormat);
  const spellOn = useSpell((st) => st.on);
  const toggleSpell = useSpell((st) => st.toggle);
  const grammarOn = useGrammar((st) => st.on);
  const toggleGrammar = useGrammar((st) => st.toggle);
  const grammarProblem = useGrammarProblem();
  const [explaining, setExplaining] = useState(false);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const ts = e.getAttributes("textStyle");
      return {
        style: e.isActive("heading", { level: 1 }) ? "h1" : e.isActive("heading", { level: 2 }) ? "h2"
          : e.isActive("heading", { level: 3 }) ? "h3" : e.isActive("blockquote") ? "quote" : "p",
        font: (ts.fontFamily as string | undefined) ?? "",
        size: (ts.fontSize as string | undefined) ?? "",
        color: (ts.color as string | undefined) ?? "",
        highlight: (e.getAttributes("highlight").color as string | undefined) ?? "",
        bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"),
        align: (["center", "right", "justify"].find((a) => e.isActive({ textAlign: a })) ?? "left"),
        bullets: e.isActive("bulletList"), numbers: e.isActive("orderedList"),
        pending: markIdsInSelection(e.state, TextMark.Pending).size > 0,
        comment: markIdsInSelection(e.state, TextMark.Comment).size > 0,
        canUndo: e.can().undo(), canRedo: e.can().redo(),
      };
    },
  });

  const chain = () => editor.chain().focus();
  // Only the text with the cursor is checked: back to it
  const switchGrammar = () => { toggleGrammar(); editor.commands.focus(undefined, { scrollIntoView: false }); };
  const styleOptions: SelectOption[] = ["p", "h1", "h2", "h3", "quote"].map((k) => ({ value: k, label: t.toolbar.styles[k] }));
  const setStyle = (v: string) => {
    if (v === "p") chain().setParagraph().run();
    else if (v === "quote") { if (!editor.isActive("blockquote")) chain().setParagraph().toggleBlockquote().run(); }
    else chain().setHeading({ level: Number(v.slice(1)) as 1 | 2 | 3 }).run();
  };
  const fontOptions: SelectOption[] = [
    // No font of its own: the book's font is shown (greyed out)
    { value: "", label: fontById(bookFormat.font).label, muted: true, fontFamily: fontById(bookFormat.font).css },
    ...WRITING_FONTS.map((f) => ({ value: f.css, label: f.label, fontFamily: f.css })),
  ];
  const sizeOption = (n: number): SelectOption => ({ value: `${n}px`, label: n.toLocaleString(locale) });
  const customSize = (typed: string) => { const n = parseFontSize(typed); return n === null ? null : sizeOption(n); };
  const ownSize = s?.size.endsWith("px") ? parseFloat(s.size) : NaN;
  const sizeOptions: SelectOption[] = [
    { value: "", label: bookFormat.size.toLocaleString(locale), muted: true },
    ...listedSizes(Number.isFinite(ownSize) ? ownSize : null).map(sizeOption),
  ];

  const AlignIcon = ALIGNMENTS.find((a) => a.value === s?.align)?.icon ?? TextAlignStart;

  return (
    <Toolbar className="format-toolbar">
      <ToolbarButton label={t.map.undo} shortcut={`${MOD_KEY}+Z`} icon={<Undo2 size={15} />} disabled={!s?.canUndo} onClick={() => chain().undo().run()} />
      <ToolbarButton label={t.map.redo} shortcut={`${MOD_KEY}+Shift+Z`} icon={<Redo2 size={15} />} disabled={!s?.canRedo} onClick={() => chain().redo().run()} />
      <ToolbarDivider />
      <div className="format-toolbar__select format-toolbar__select--style">
        <Select size="sm" ariaLabel={t.toolbar.paragraph} value={s?.style ?? "p"} options={styleOptions} onChange={setStyle} searchThreshold={99} />
      </div>
      <div className="format-toolbar__select format-toolbar__select--font">
        <Select size="sm" ariaLabel={t.toolbar.font} value={s?.font ?? ""} options={fontOptions} searchThreshold={99}
          onChange={(v) => (v ? chain().setFontFamily(v).run() : chain().unsetFontFamily().run())} />
      </div>
      <div className="format-toolbar__select format-toolbar__select--size">
        <Select size="sm" ariaLabel={t.toolbar.size} value={s?.size ?? ""} options={sizeOptions} custom={customSize} searchPlaceholder={t.toolbar.otherSize}
          onChange={(v) => (v ? chain().setFontSize(v).run() : chain().unsetFontSize().run())} />
      </div>
      <ToolbarDivider />
      <ToolbarButton label={t.editor.bold} shortcut={`${MOD_KEY}+B`} icon={<Bold size={15} />} active={s?.bold} onClick={() => chain().toggleBold().run()} />
      <ToolbarButton label={t.editor.italic} shortcut={`${MOD_KEY}+I`} icon={<Italic size={15} />} active={s?.italic} onClick={() => chain().toggleItalic().run()} />
      <ToolbarButton label={t.toolbar.underline} shortcut={`${MOD_KEY}+U`} icon={<Underline size={15} />} active={s?.underline} onClick={() => chain().toggleUnderline().run()} />
      <ToolbarButton label={t.toolbar.strike} icon={<Strikethrough size={15} />} active={s?.strike} onClick={() => chain().toggleStrike().run()} />
      <ColorPicker
        label={t.toolbar.color}
        icon={<Baseline size={15} />}
        value={s?.color ?? ""}
        colors={TEXT_COLORS}
        noneLabel={t.toolbar.noColor}
        onPick={(c) => (c ? chain().setColor(c).run() : chain().unsetColor().run())}
      />
      <ColorPicker
        label={t.toolbar.highlight}
        icon={<Highlighter size={15} />}
        value={s?.highlight ?? ""}
        colors={HIGHLIGHTS}
        noneLabel={t.toolbar.noColor}
        onPick={(c) => (c ? chain().setHighlight({ color: c }).run() : chain().unsetHighlight().run())}
      />
      <ToolbarDivider />
      <ToolbarPopover label={t.toolbar.alignAndLists} icon={<><AlignIcon size={15} /><ChevronDown size={11} /></>} width={156}>
        {(close) => {
          const pick = (run: () => void) => () => { run(); close(); };
          return (
            <div className="toolbar-panel">
              <div className="toolbar-panel__row">
                {ALIGNMENTS.map(({ value, icon: Icon }) => (
                  <ToolbarButton key={value} label={t.toolbar[value]} icon={<Icon size={15} />} active={s?.align === value}
                    onClick={pick(() => chain().setTextAlign(value).run())} />
                ))}
              </div>
              <div className="toolbar-panel__row">
                <ToolbarButton label={t.toolbar.bullets} icon={<List size={15} />} active={s?.bullets} onClick={pick(() => chain().toggleBulletList().run())} />
                <ToolbarButton label={t.toolbar.numbers} icon={<ListOrdered size={15} />} active={s?.numbers} onClick={pick(() => chain().toggleOrderedList().run())} />
              </div>
            </div>
          );
        }}
      </ToolbarPopover>
      <ToolbarButton label={t.toolbar.sceneBreak} shortcut={`*** + ${t.toolbar.space}`} icon={<Asterisk size={15} />} onClick={() => chain().setHorizontalRule().run()} />
      <ToolbarButton label={s?.pending ? t.editor.unmarkPending : t.editor.markPending} shortcut={`${MOD_KEY}+Shift+P`} tone="amber"
        icon={<CircleDot size={15} />} active={s?.pending} onClick={() => chain().togglePending().run()} />
      <ToolbarButton label={t.comments.add} shortcut={`${MOD_KEY}+Shift+M`} icon={<MessageSquareText size={15} />} active={s?.comment}
        onClick={() => editor.commands.startComment()} />
      <ToolbarButton label={t.toolbar.clear} icon={<RemoveFormatting size={15} />}
        onClick={() => chain().unsetMark("textStyle").unsetBold().unsetItalic().unsetUnderline().unsetStrike().unsetHighlight().unsetTextAlign().run()} />
      <ToolbarDivider />
      <ToolbarPopover label={t.toolbar.proofing} icon={<SpellCheck size={15} />} active={spellOn || grammarOn} width={240}>
        {(close) => (
          <div className="toolbar-panel toolbar-panel--list">
            <Checkbox checked={spellOn} onChange={toggleSpell} label={t.spell.menu} />
            <Checkbox checked={grammarOn} label={t.grammar.menu} onChange={() => {
              if (grammarOn || grammarExplained()) switchGrammar(); else { close(); setExplaining(true); }
            }} />
            <Select size="sm" ariaLabel={t.manuscript.language} value={bookFormat.language} searchThreshold={99}
              onChange={(language) => setBookFormat({ language: language as TextLanguage })}
              options={TEXT_LANGUAGES.map((l) => ({ value: l, label: t.manuscript.languages[l] }))} />
            {grammarOn && grammarProblem && <p className="toolbar-panel__note">{t.grammar.offline}</p>}
          </div>
        )}
      </ToolbarPopover>
      {explaining && <GrammarDialog onClose={() => setExplaining(false)} onAccept={() => { setExplaining(false); switchGrammar(); }} />}
    </Toolbar>
  );
});

/** A toolbar button that opens a small panel with more options (so the bar fits in one line). */
function ToolbarPopover({ label, icon, active, width, children }: {
  label: string; icon: ReactNode; active?: boolean; width: number; children: (close: () => void) => ReactNode;
}) {
  return (
    <Popover
      ariaLabel={label}
      width={width}
      trigger={(open, toggle, ref) => (
        <span ref={ref as unknown as React.RefObject<HTMLSpanElement>} className="toolbar-popover">
          <ToolbarButton label={label} icon={icon} active={open || active} onClick={toggle} />
        </span>
      )}
    >
      {children}
    </Popover>
  );
}

function ColorPicker({ label, icon, value, colors, noneLabel, onPick }: {
  label: string; icon: React.ReactNode; value: string; colors: string[]; noneLabel: string; onPick: (c: string) => void;
}) {
  return (
    <Popover
      ariaLabel={label}
      width={200}
      trigger={(open, toggle, ref) => (
        <span className="color-trigger" style={{ ["--swatch" as string]: value || "transparent" }}>
          <ToolbarButton label={label} icon={icon} active={open} onClick={toggle} />
          <span ref={ref as unknown as React.RefObject<HTMLSpanElement>} className="color-trigger__bar" />
        </span>
      )}
    >
      {(close) => (
        <div className="color-grid">
          {colors.map((c) => (
            <button key={c} type="button" aria-label={c} className={`color-grid__swatch ${c === value ? "is-selected" : ""}`}
              style={{ ["--swatch" as string]: c }} onClick={() => { onPick(c); close(); }} />
          ))}
          <button type="button" className="color-grid__none" onClick={() => { onPick(""); close(); }}>{noneLabel}</button>
        </div>
      )}
    </Popover>
  );
}
