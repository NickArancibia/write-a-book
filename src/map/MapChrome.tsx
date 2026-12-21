import { useRef, type ReactNode, type RefObject } from "react";
import {
  Hand, ImageMinus, ImagePlus, MapPin, Maximize, MousePointer2, Pencil, PenTool, Redo2, Shapes, Type, Undo2, Wand2, ZoomIn, ZoomOut,
} from "lucide-react";
import { useApp } from "../store";
import { useT } from "../i18n";
import { RegionShape, type Entity, type MapMeta, type Region, type Relation } from "../model/types";
import { placeLinksTo } from "../model/relations";
import { EntityType } from "../model/entities";
import { Avatar, Button, Checkbox, Toolbar, ToolbarButton, ToolbarDivider } from "../ui";
import { DraftInput } from "../editor/DraftInput";
import type { CanvasHandle, Tool } from "./MapCanvas";
import { useRelationLabel } from "./PlaceLinks";
import type { ActiveKind, Dividing } from "./types";

/* Overlays drawn over the canvas: top bar, contextual hints, empty state and hover card. */

const MAX_BG = 2400;

/** Reads an image file as a data URL, scaled down (as webp) if larger than MAX_BG */
async function readBackground(file: File) {
  const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(file); });
  const img = new Image();
  await new Promise((res) => { img.onload = res; img.src = url; });
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  let data = url;
  if (Math.max(w, h) > MAX_BG) {
    const f = MAX_BG / Math.max(w, h);
    w = Math.round(w * f);
    h = Math.round(h * f);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    data = c.toDataURL("image/webp", 0.9);
  }
  return { data, w, h };
}

/** Map name, tools, undo/redo, zoom and background image */
export function MapTopBar({ map, empty, canvas, tool, setTool, onStartTool, paletteOpen, setPaletteOpen, generating, onGenerate, canUndo, canRedo, onUndo, onRedo }: {
  map: MapMeta;
  /** No regions drawn yet */
  empty: boolean;
  canvas: RefObject<CanvasHandle | null>;
  tool: Tool;
  setTool: (tool: Tool) => void;
  /** Switch to a drawing tool, clearing the selection and the generate form */
  onStartTool: (tool: Tool) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  generating: boolean;
  onGenerate: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const t = useT();
  const updateMap = useApp((s) => s.updateMap);
  const fileInput = useRef<HTMLInputElement>(null);
  const id = map.id;

  const onPickImage = async (file: File | undefined) => {
    if (!file) return;
    const { data, w, h } = await readBackground(file);
    // With no regions drawn, the map takes on the image's proportions
    if (empty) updateMap(id, { background: data, width: w, height: h });
    else updateMap(id, { background: data });
  };

  return (
    <div className="map-top">
      <DraftInput
        key={id}
        variant="bare"
        className="map-name"
        value={map.name}
        placeholder={t.map.namePlaceholder}
        onCommit={(name) => updateMap(id, { name })}
      />
      <Toolbar>
        <ToolbarButton label={t.map.select} shortcut="V" icon={<MousePointer2 size={15} />} active={tool === "select"} onClick={() => setTool("select")} />
        <ToolbarButton label={t.map.hand} shortcut="H" icon={<Hand size={15} />} active={tool === "hand"} onClick={() => setTool("hand")} />
        <ToolbarButton label={t.map.pencil} shortcut="L" icon={<Pencil size={15} />} active={tool === "pencil"} onClick={() => onStartTool("pencil")} />
        <ToolbarButton label={t.map.draw} shortcut="R" icon={<PenTool size={15} />} active={tool === "draw"} onClick={() => onStartTool("draw")} />
        <ToolbarButton label={t.map.placeTool} shortcut="P" icon={<MapPin size={15} />} active={tool === "place" || tool === "line" || paletteOpen}
          onClick={() => setPaletteOpen(!paletteOpen)} />
        <ToolbarButton label={t.map.textTool} shortcut="T" icon={<Type size={15} />} active={tool === "text"}
          onClick={() => onStartTool("text")} />
        <ToolbarButton label={t.map.generate} icon={<Wand2 size={15} />} active={generating} onClick={onGenerate} />
        <ToolbarDivider />
        <ToolbarButton label={t.map.undo} shortcut="Ctrl+Z" icon={<Undo2 size={15} />} disabled={!canUndo} onClick={onUndo} />
        <ToolbarButton label={t.map.redo} shortcut="Ctrl+Shift+Z" icon={<Redo2 size={15} />} disabled={!canRedo} onClick={onRedo} />
        <ToolbarDivider />
        <ToolbarButton label={t.map.zoomOut} shortcut="−" icon={<ZoomOut size={15} />} onClick={() => canvas.current?.zoomBy(0.8)} />
        <ToolbarButton label={t.map.zoomIn} shortcut="+" icon={<ZoomIn size={15} />} onClick={() => canvas.current?.zoomBy(1.25)} />
        <ToolbarButton label={t.map.fit} shortcut="0" icon={<Maximize size={15} />} onClick={() => canvas.current?.fit()} />
        <ToolbarDivider />
        {map.background ? (
          <ToolbarButton label={t.map.removeBackground} icon={<ImageMinus size={15} />} onClick={() => updateMap(id, { background: "" })} />
        ) : (
          <ToolbarButton label={t.map.background} icon={<ImagePlus size={15} />} onClick={() => fileInput.current?.click()} />
        )}
      </Toolbar>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { void onPickImage(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

/**
 * Contextual help for the current tool and selection.
 * `children` (the kind palette) goes between the placing hint and the others, as in the original layout.
 */
export function MapHints({ tool, activeKind, repeat, setRepeat, selected, dividing, editingShape, isContainer, selectionSize, regionCount, children }: {
  tool: Tool;
  activeKind: ActiveKind | null;
  repeat: boolean;
  setRepeat: (on: boolean) => void;
  /** The single selected region, if any */
  selected: Region | null;
  dividing: Dividing | null;
  editingShape: boolean;
  isContainer: boolean;
  selectionSize: number;
  regionCount: number;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <>
      {tool === "draw" && <div className="map-hint">{t.map.drawHint}</div>}
      {(tool === "place" || tool === "line" || tool === "pencil") && activeKind && (
        <div className="map-hint map-hint--tool">
          <span className="map-hint__text">
            {tool === "place" ? t.map.placeHint(activeKind.label) : tool === "line" ? t.map.lineHint(activeKind.label) : t.map.areaHint(activeKind.label)}
            {" · "}{repeat && !activeKind.existingId ? t.map.escDone : t.map.escCancel}
          </span>
          {!activeKind.existingId && <Checkbox checked={repeat} onChange={setRepeat} label={t.map.repeat} />}
        </div>
      )}
      {children}
      {tool === "pencil" && !activeKind && <div className="map-hint">{t.map.pencilHint}</div>}
      {tool === "text" && <div className="map-hint">{t.map.textHint}</div>}
      {tool === "select" && selected && !dividing && (
        <div className="map-hint">
          {selected.shape === RegionShape.Text ? t.map.textEditHint : editingShape ? t.map.editHint
            : selected.shape === "area" && !isContainer ? t.map.areaTransformHint : t.map.transformHint}
        </div>
      )}
      {tool === "select" && selectionSize > 1 && <div className="map-hint">{t.map.multiHint(selectionSize)}</div>}
      {tool === "select" && selectionSize === 0 && regionCount > 1 && <div className="map-hint map-hint--quiet">{t.map.selectHint}</div>}
      {tool === "hand" && <div className="map-hint">{t.map.handHint}</div>}
    </>
  );
}

/** Shown on a map with nothing drawn yet */
export function MapEmptyState({ onGenerate, onDraw }: { onGenerate: () => void; onDraw: () => void }) {
  const t = useT();
  return (
    <div className="map-empty">
      <Shapes size={22} />
      <h3>{t.map.emptyTitle}</h3>
      <p>{t.map.emptyBody}</p>
      <div className="map-empty__actions">
        <Button variant="primary" icon={<Wand2 size={15} />} onClick={onGenerate}>{t.map.generate}</Button>
        <Button icon={<Pencil size={15} />} onClick={onDraw}>{t.map.drawManual}</Button>
      </div>
    </div>
  );
}

/** Card next to the pointer over a place: its name, kind and the people linked to it */
export function HoverCard({ x, y, placeId, entityById, relations }: {
  x: number; y: number; placeId: string; entityById: Map<string, Entity>; relations: Relation[];
}) {
  const t = useT();
  const relLabel = useRelationLabel();
  const place = entityById.get(placeId);
  const links = placeLinksTo(relations, new Set([placeId]), (id) => entityById.get(id)?.type === EntityType.Character);
  const shown = links.slice(0, 6);
  const left = Math.min(x + 16, window.innerWidth - 280);
  const top = Math.min(y + 16, window.innerHeight - 60 - shown.length * 30);
  return (
    <div className="map-hover" style={{ left, top }}>
      <div className="map-hover__title">{place?.name || t.common.unnamed}</div>
      {place?.fields.kind && <div className="map-hover__type">{place.fields.kind}</div>}
      {links.length === 0 ? (
        <div className="map-hover__empty">{t.map.noPeople}</div>
      ) : (
        <ul>
          {shown.map((l) => {
            const person = entityById.get(l.fromId)!;
            return (
              <li key={l.id}>
                <Avatar name={person.name || "?"} size={22} />
                <span className="map-hover__name">{person.name || t.common.unnamed}</span>
                <span className="map-hover__kind">{relLabel(l)}</span>
              </li>
            );
          })}
          {links.length > shown.length && <li className="map-hover__more">{t.map.morePeople(links.length - shown.length)}</li>}
        </ul>
      )}
    </div>
  );
}
