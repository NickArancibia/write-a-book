import { Search as SearchIcon } from "lucide-react";
import {
  forwardRef, useLayoutEffect, useRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes,
} from "react";

/** Labeled container for any form control. */
export function Field({ label, children, className = "", as = "label" }: {
  label: string; children: ReactNode; className?: string;
  /** "div" for controls that aren't an <input> (e.g. the text editor) */
  as?: "label" | "div";
}) {
  const Tag = as;
  return (
    <Tag className={`ui-field ${className}`}>
      <span className="ui-field__label">{label}</span>
      {children}
    </Tag>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function TextInput(
  { className = "", ...rest }, ref,
) {
  return <input ref={ref} className={`ui-input ${className}`} {...rest} />;
});

/** Large editable title (entity, note or project name). */
export const DisplayInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function DisplayInput(
  { className = "", ...rest }, ref,
) {
  return <input ref={ref} className={`ui-display-input ${className}`} {...rest} />;
});

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** "field" = form box · "page" = borderless writing page */
  appearance?: "field" | "page";
}

/** Textarea that grows with its content. */
export function TextArea({ appearance = "field", className = "", rows = 2, ...rest }: TextAreaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [rest.value]);
  return <textarea ref={ref} rows={rows} className={`ui-textarea ui-textarea--${appearance} ${className}`} {...rest} />;
}

/** Search field with an icon. */
export function SearchField({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`ui-search ${className}`}>
      <SearchIcon size={14} />
      <input type="text" {...rest} />
    </label>
  );
}
