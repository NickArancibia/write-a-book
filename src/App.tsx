import { useEffect, useLayoutEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useApp } from "./store";
import { Welcome } from "./components/app/Welcome";
import { Sidebar } from "./components/sidebar/Sidebar";
import { EntityEditor } from "./components/entity/EntityEditor";
import { NoteEditor } from "./components/note/NoteEditor";
import { Overview } from "./components/home/Overview";
import { PendingView } from "./components/pending/PendingView";
import { MapView } from "./map/MapView";
import { BookView } from "./components/book/BookView";
import { ManuscriptView } from "./components/book/ManuscriptView";
import { RelationsView } from "./components/relations/RelationsView";
import { TimelineView } from "./components/timeline/TimelineView";
import { Catalog } from "./dev/Catalog";
import { PanelLeftOpen } from "lucide-react";
import { IconButton } from "./ui";
import { useT } from "./i18n";
import { useSidebar } from "./hooks/useSidebar";
import { isTauri } from "./lib/platform";
import { useSpellSync } from "./editor/useSpellSync";
import { useGrammarSync } from "./editor/useGrammarSync";

const devView = import.meta.env.DEV ? location.hash.slice(1).split("&")[0] : "";

export default function App() {
  const project = useApp((s) => s.project);
  const selection = useApp((s) => s.selection);
  useSpellSync();
  useGrammarSync();
  const sidebarOpen = useSidebar((s) => s.on);
  const toggleSidebar = useSidebar((s) => s.toggle);
  const t = useT();
  const docKind = useApp((s) => (s.selection?.kind === "doc" ? s.docs.find((d) => d.id === (s.selection as { id: string }).id)?.kind : undefined));

  // Every screen opens at the top (the scrolling area is the same for all of them)
  const main = useRef<HTMLElement>(null);
  const screen = selection ? `${selection.kind}:${"id" in selection ? selection.id : ""}` : "home";
  useLayoutEffect(() => { if (main.current) main.current.scrollTop = 0; }, [screen]);

  // Before closing the window, write any pending change
  useEffect(() => {
    if (!isTauri) return;
    const unlisten = getCurrentWindow().onCloseRequested(async () => {
      await useApp.getState().flush();
    });
    return () => { void unlisten.then((f) => f()); };
  }, []);

  // Ctrl+\ collapses or expands the sidebar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "\\") { e.preventDefault(); toggleSidebar(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  // Ctrl+A outside a writing area doesn't select the whole screen (it's an app, not a web page).
  // Inside a text, a field or a search box it still works; the map has its own Ctrl+A.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "a" || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const editable = !!el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT");
      if (!editable) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (devView === "catalog") return <Catalog />;
  if (!project) return <Welcome />;

  return (
    <div className={sidebarOpen ? "layout" : "layout layout--collapsed"}>
      {/* The sidebar stays mounted when collapsed (keeps search and groups); "inert" removes it from focus and keyboard */}
      <div className="side-shell">
        <div className="side-shell__panel" inert={!sidebarOpen}>
          <Sidebar />
        </div>
        <div className="side-rail" inert={sidebarOpen}>
          <IconButton label={t.sidebar.showSidebar} tooltipSide="bottom" icon={<PanelLeftOpen size={16} />} onClick={toggleSidebar} />
        </div>
      </div>
      <main ref={main} className={selection?.kind === "map" || selection?.kind === "relations" || selection?.kind === "manuscript" ? "main main--map" : "main"}>
        {selection?.kind === "entity" ? (
          <EntityEditor id={selection.id} />
        ) : selection?.kind === "doc" ? (
          docKind === "book" ? <BookView id={selection.id} /> : <NoteEditor id={selection.id} />
        ) : selection?.kind === "manuscript" ? (
          <ManuscriptView key={selection.book} selection={selection} />
        ) : selection?.kind === "pending" ? (
          <PendingView />
        ) : selection?.kind === "map" ? (
          <MapView id={selection.id} />
        ) : selection?.kind === "relations" ? (
          <RelationsView focus={selection.focus} />
        ) : selection?.kind === "timeline" ? (
          <TimelineView who={selection.who} book={selection.book} event={selection.event} />
        ) : (
          <Overview />
        )}
      </main>
    </div>
  );
}
