import type { ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./Button";

interface Props {
  title: ReactNode;
  eyebrow?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Right side panel, non-modal (what's behind it stays usable). */
export function Drawer({ title, eyebrow, closeLabel, onClose, children, footer }: Props) {
  return (
    <aside className="ui-drawer" role="complementary">
      <header className="ui-drawer__head">
        <div className="ui-drawer__titles">
          {eyebrow && <div className="ui-drawer__eyebrow">{eyebrow}</div>}
          <div className="ui-drawer__title">{title}</div>
        </div>
        <IconButton label={closeLabel} icon={<X size={16} />} onClick={onClose} tooltipSide="bottom" />
      </header>
      <div className="ui-drawer__body">{children}</div>
      {footer && <footer className="ui-drawer__foot">{footer}</footer>}
    </aside>
  );
}

/** Titled section inside a panel. */
export function PanelSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="ui-panel-section">
      <header>
        <h4>{title}</h4>
        {aside}
      </header>
      {children}
    </section>
  );
}
