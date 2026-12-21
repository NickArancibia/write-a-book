import type { ReactNode } from "react";

/** Non-editable page title (same typography as DisplayInput). */
export function Heading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="ui-heading">
      <h1>{children}</h1>
      {aside && <span className="ui-heading__aside">{aside}</span>}
    </div>
  );
}
