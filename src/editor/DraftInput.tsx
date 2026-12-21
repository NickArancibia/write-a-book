import { forwardRef, useEffect, useRef, useState, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { DisplayInput, TextArea, TextInput } from "../ui";
import { registerFlusher, setEditorDirty } from "./pendingEdits";

/** Delay before committing typed text (leaving the field commits immediately) */
const COMMIT_DELAY_MS = 300;

/**
 * Text committed on a typing pause (or when leaving the field), not on every keystroke: updating
 * the app state per keystroke re-rendered the whole sidebar, entity or map, and typing felt it.
 * Careful: the field must be remounted (with `key`) when its owner changes, so unsaved text is committed
 * to the previous owner.
 */
export function useDraft(value: string, onCommit: (value: string) => void) {
  const [draft, setDraft] = useState(value);
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;
  const unsaved = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const token = useRef({}).current;
  const flush = useRef(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const next = unsaved.current;
    if (next === null) return;
    unsaved.current = null;
    setEditorDirty(token, false);
    commitRef.current(next);
  }).current;

  // Save unsaved text on unmount or on close (see pendingEdits)
  useEffect(() => registerFlusher(flush), [flush]);
  useEffect(() => () => flush(), [flush]);

  // Changes coming from outside (e.g. renaming from the sidebar, undo on the map)
  useEffect(() => {
    if (unsaved.current === null) setDraft(value);
  }, [value]);

  const change = (next: string) => {
    setDraft(next);
    unsaved.current = next;
    setEditorDirty(token, true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, COMMIT_DELAY_MS);
  };
  return { draft, change, flush };
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: string;
  /** Receives the text after a typing pause or when leaving the field (not on every keystroke) */
  onCommit: (value: string) => void;
  /** "field" = form box · "display" = large title · "bare" = <input> without design-system styles */
  variant?: "field" | "display" | "bare";
};

/** Single-line field that saves on a pause (see `useDraft`). */
export const DraftInput = forwardRef<HTMLInputElement, InputProps>(function DraftInput(
  { value, onCommit, variant = "field", onBlur, ...rest }, ref,
) {
  const { draft, change, flush } = useDraft(value, onCommit);
  const props = {
    ...rest,
    value: draft,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => change(e.target.value),
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => { flush(); onBlur?.(e); },
  };
  if (variant === "bare") return <input ref={ref} {...props} />;
  if (variant === "display") return <DisplayInput ref={ref} {...props} />;
  return <TextInput ref={ref} {...props} />;
});

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onCommit: (value: string) => void;
  appearance?: "field" | "page";
};

/** Textarea that saves on a pause (see `useDraft`). */
export function DraftTextArea({ value, onCommit, onBlur, ...rest }: AreaProps) {
  const { draft, change, flush } = useDraft(value, onCommit);
  return (
    <TextArea
      {...rest}
      value={draft}
      onChange={(e) => change(e.target.value)}
      onBlur={(e) => { flush(); onBlur?.(e); }}
    />
  );
}
