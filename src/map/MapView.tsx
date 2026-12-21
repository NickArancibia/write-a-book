import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Type } from "lucide-react";
import { useApp } from "../store";
import { useT } from "../i18n";
import { DEFAULT_MAP_SIZE, DEFAULT_TEXT_PROPS, RegionShape, type Region } from "../model/types";
import { RelationKind } from "../model/relations";
import { StorageKey, createToggleSetting } from "../lib/settings";
import { useEntityById } from "../hooks/useEntities";
import { MapCanvas, type CanvasHandle, type Tool } from "./MapCanvas";
import type { Pt } from "./geometry";
import { LINE_COLORS, MAP_COLOR_VALUES } from "./palette";
import { kindFromLabel, PLACE_ICONS, placeIconKey, textureOf } from "./kinds";
import { dividePreviewOf, generatePreviewOf, newSeed } from "./generation";
import { useMapHistory } from "./useMapHistory";
import { useGroupIds, useMapLayers } from "./useMapLayers";
import { useMapShortcuts } from "./useMapShortcuts";
import { HoverCard, MapEmptyState, MapHints, MapTopBar } from "./MapChrome";
import { GenerateDrawer } from "./SplitForms";
import { TextDrawer, type TextPatch } from "./TextDrawer";
import { RegionDrawer } from "./RegionDrawer";
import { NewRegionDialog, RemovePlacesDialog, type NewPlace } from "./MapDialogs";
import { KindPalette } from "./KindPalette";
import type { ActiveKind, Dividing, Generating, PlaceShape } from "./types";

/** "Poner varios seguidos" (Place several in a row), remembered across sessions. */
const useMapRepeat = createToggleSetting(StorageKey.MapRepeat, false, ["1", "0"]);

export function MapView({ id }: { id: string }) {
  const t = useT();
  const map = useApp((s) => s.maps.find((m) => m.id === id));
  const allRegions = useApp((s) => s.regions);
  const entities = useApp((s) => s.entities);
  const relations = useApp((s) => s.relations);
  const updateMap = useApp((s) => s.updateMap);
  const setMapRegions = useApp((s) => s.setMapRegions);
  const addRegion = useApp((s) => s.addRegion);
  const splitRegion = useApp((s) => s.splitRegion);
  const deleteEntities = useApp((s) => s.deleteEntities);
  const mapIntent = useApp((s) => s.mapIntent);
  const clearMapIntent = useApp((s) => s.clearMapIntent);
  const addRelation = useApp((s) => s.addRelation);

  const regions = useMemo(() => allRegions.filter((r) => r.mapId === id), [allRegions, id]);
  const canvas = useRef<CanvasHandle>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selectedId = selectedIds.size === 1 ? [...selectedIds][0] : null;
  const setSelectedId = (rid: string | null) => setSelectedIds(rid ? new Set([rid]) : new Set());
  const onSelect = (ids: string[], mode: "replace" | "toggle" | "add") => {
    setSelectedIds((prev) => {
      if (mode === "replace") return new Set(ids);
      const next = new Set(prev);
      for (const x of ids) {
        if (mode === "toggle" && next.has(x)) next.delete(x);
        else next.add(x);
      }
      return next;
    });
    setDividing(null);
  };
  const [hover, setHover] = useState<{ regionId: string; x: number; y: number } | null>(null);
  const [newShape, setNewShape] = useState<{ points: Pt[]; shape: PlaceShape } | null>(null);
  const [activeKind, setActiveKind] = useState<ActiveKind | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  /** "Poner varios seguidos" (Place several in a row): after creating a place, keep placing another of the same kind */
  const repeat = useMapRepeat((s) => s.on);
  const setRepeat = useMapRepeat((s) => s.set);
  const [dividing, setDividing] = useState<Dividing | null>(null);
  const [generating, setGenerating] = useState<Generating | null>(null);
  const [editingShape, setEditingShape] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const { commit, snapshot, undo, redo, reset: resetHistory, canUndo, canRedo } = useMapHistory(id, regions, setMapRegions);

  useEffect(() => { resetHistory(); setSelectedId(null); setDividing(null); setGenerating(null); }, [id]);

  const entityById = useEntityById();
  const { names, icons, areas, textures, territories, descendantsOf, containerParts } = useMapLayers(regions, entities, entityById);

  /* ---------- Free texts ---------- */
  const [focusText, setFocusText] = useState(0);
  const lastTextEdit = useRef<{ id: string; at: number } | null>(null);
  /** Changes a text; continuous typing (or adjusting) counts as a single undo step */
  const updateText = (rid: string, patch: TextPatch) => {
    const current = useApp.getState().regions.filter((r) => r.mapId === id);
    const next = current.map((r) => (r.id === rid ? { ...r, ...patch, props: { ...r.props!, ...patch.props } } : r));
    const now = Date.now();
    if (lastTextEdit.current?.id === rid && now - lastTextEdit.current.at < 1500) setMapRegions(id, next);
    else commit(next);
    lastTextEdit.current = { id: rid, at: now };
  };
  /** Size of a new text: proportional to the map */
  const newTextSize = Math.max(16, Math.round(Math.max(map?.width ?? DEFAULT_MAP_SIZE.width, map?.height ?? DEFAULT_MAP_SIZE.height) / 50));
  const createText = (points: Pt[]) => {
    const size = newTextSize;
    const r: Region = {
      id: crypto.randomUUID(), mapId: id, entityId: "", points, color: "", shape: RegionShape.Text,
      text: t.map.textDefault, props: { ...DEFAULT_TEXT_PROPS, size },
    };
    commit([...regions, r]);
    lastTextEdit.current = { id: r.id, at: Date.now() };
    setTool("select");
    setSelectedIds(new Set([r.id]));
    setFocusText((n) => n + 1);
  };

  const selected = regions.find((r) => r.id === selectedId) ?? null;
  const selectedPlace = selected ? entityById.get(selected.entityId) : undefined;
  /** Changes a field reading the current entry (a field may deliver its text when the selection changes) */
  const selectionKey = [...selectedIds].sort().join(",");
  useEffect(() => setEditingShape(false), [selectionKey]);
  const isContainer = !!selected && containerParts.has(selected.id);
  const parentRegion = selectedPlace?.parentId ? regions.find((r) => r.entityId === selectedPlace.parentId) : undefined;

  const groupIds = useGroupIds(selectedIds, regions, descendantsOf);

  // A text left empty disappears when it is deselected
  const prevSelection = useRef<Set<string>>(new Set());
  useEffect(() => {
    const gone = regions.filter((r) => r.shape === RegionShape.Text && prevSelection.current.has(r.id) && !selectedIds.has(r.id) && !(r.text ?? "").trim());
    prevSelection.current = new Set(selectedIds);
    if (gone.length) setMapRegions(id, regions.filter((r) => !gone.includes(r)));
  }, [selectedIds, regions, id, setMapRegions]);

  // Request coming from an entry: "ver en el mapa" (show on map) or "ubicar en el mapa" (place on map)
  useEffect(() => {
    if (!mapIntent || mapIntent.mapId !== id) return;
    clearMapIntent();
    if (mapIntent.region) { setTool("select"); setSelectedIds(new Set([mapIntent.region])); return; }
    const e = mapIntent.place ? entityById.get(mapIntent.place) : undefined;
    if (e) {
      const k = kindFromLabel(e.fields.kind);
      const shape = k?.shape ?? "point";
      setActiveKind({ label: e.name || t.common.unnamed, icon: placeIconKey(e), shape, color: k?.color ?? "", existingId: e.id });
      setSelectedIds(new Set());
      setTool(shape === "line" ? "line" : shape === "area" ? "pencil" : "place");
    }
  }, [mapIntent, id, clearMapIntent, entityById, t]);

  /** Place an existing place: its shape is created directly, without a dialog */
  const placeExisting = async (points: Pt[], shape: PlaceShape, k: ActiveKind) => {
    snapshot();
    const e = entityById.get(k.existingId!);
    let color = "";
    if (shape === "line") color = k.color || LINE_COLORS[0];
    if (shape === "area" && !textureOf(e)) {
      const used = new Set(areas.map((r) => r.color));
      color = MAP_COLOR_VALUES.find((c) => !used.has(c)) ?? MAP_COLOR_VALUES[0];
    }
    const r = await addRegion(id, points, color, { id: k.existingId! }, shape);
    setTool("select");
    setActiveKind(null);
    if (r) setSelectedId(r.id);
  };

  /** Creates the place drawn on the map (or draws an existing one), chosen in the new region dialog */
  const createPlace = async (drawn: { points: Pt[]; shape: PlaceShape }, place: NewPlace) => {
    snapshot();
    let color = "";
    const natural = !!activeKind?.shape && activeKind.shape === drawn.shape && !!kindFromLabel(activeKind.label)?.texture;
    if (drawn.shape === "area" && !natural) {
      const used = new Set(areas.map((r) => r.color));
      color = MAP_COLOR_VALUES.find((c) => !used.has(c)) ?? MAP_COLOR_VALUES[areas.length % MAP_COLOR_VALUES.length];
    } else if (drawn.shape === "line") {
      color = activeKind?.color || LINE_COLORS[0];
    }
    const withKind = "name" in place && activeKind && activeKind.shape === drawn.shape
      ? { ...place, fields: { kind: activeKind.label, icon: activeKind.icon } }
      : place;
    const r = await addRegion(id, drawn.points, color, withKind, drawn.shape);
    if (r && "also" in place) for (const other of place.also) addRelation(r.entityId, other, RelationKind.AlsoIn);
    setNewShape(null);
    // "Poner varios" (Place several): keep the same tool to place the next one
    if (repeat && activeKind && !activeKind.existingId && activeKind.shape === drawn.shape) return;
    // Otherwise, go back to the arrow and show what was created (to place another: P again)
    setTool("select");
    setActiveKind(null);
    if (r) setSelectedId(r.id);
  };

  /* ---------- Shortcuts ---------- */

  useMapShortcuts({
    canvas, regions, commit, undo, redo, tool, setTool, selectedIds, setSelectedIds, groupIds,
    dividing, setDividing, setGenerating, editingShape, setEditingShape, paletteOpen, setPaletteOpen, setConfirmRemove,
  });

  /* ---------- Split ---------- */

  const dividePreview = useMemo(() => {
    if (!dividing || !selected) return null;
    return dividePreviewOf(selected.points, dividing);
  }, [dividing, selected]);

  const generatePreview = useMemo(() => {
    if (!generating || !map) return null;
    return generatePreviewOf(map, areas, generating);
  }, [generating, map, areas]);

  const preview = generatePreview ?? dividePreview;

  const applyGenerate = async () => {
    if (!generating || !generatePreview) return;
    snapshot();
    if (generatePreview.width > map!.width) updateMap(id, { width: generatePreview.width }); // the canvas grows
    const r = await addRegion(id, generatePreview.outline, "#a39470", { name: generating.name.trim() || t.map.generate, parentId: null });
    if (r && generatePreview.cells.length) {
      await splitRegion(r.id, generatePreview.cells, generating.prefix.trim(), generatePreview.colors);
    }
    setGenerating(null);
    setTool("select");
    if (r) setSelectedId(r.id);
  };
  const startGenerate = () => {
    setSelectedId(null);
    setDividing(null);
    setTool("select");
    const first = regions.length === 0;
    setGenerating({
      name: first ? (map?.name ?? "") : t.map.islandName, parts: first ? 8 : 1, prefix: t.map.partPrefixDefault,
      seed: newSeed(), coast: "mid", borders: "mid", even: true, size: first ? "large" : "small",
    });
  };

  const applyDivide = async () => {
    if (!selected || !dividePreview || !dividing) return;
    snapshot();
    await splitRegion(selected.id, dividePreview.cells, dividing.prefix.trim(), dividePreview.colors);
    setDividing(null);
  };

  /** Switch to a drawing tool, leaving the selection and the generate form */
  const startTool = (next: Tool) => { setTool(next); setSelectedIds(new Set()); setGenerating(null); };

  if (!map) return null;
  const hoverRegion = hover ? regions.find((r) => r.id === hover.regionId) : undefined;

  return (
    <div className={`map-view ${(selected && tool === "select") || generating ? "has-drawer" : ""}`}>
      <MapCanvas
        ref={canvas}
        map={map}
        regions={regions}
        names={names}
        icons={icons}
        textures={textures}
        ghost={tool === "text" ? {
          icon: Type, label: t.map.textDefault, hint: t.map.ghostText, shape: "text", size: newTextSize,
        } : activeKind && (tool === "place" || tool === "line" || tool === "pencil") ? {
          icon: PLACE_ICONS[activeKind.icon] ?? MapPin,
          label: activeKind.label,
          hint: activeKind.shape === "line" ? t.map.ghostLine : activeKind.shape === "area" ? t.map.ghostArea : t.map.ghostPoint,
          shape: activeKind.shape === "point" ? "point" : "line",
        } : null}
        containerParts={containerParts}
        tool={tool}
        selectedIds={selectedIds}
        rightInset={(selected && tool === "select") || generating ? 360 : 0}
        groupIds={groupIds}
        editingShape={editingShape}
        onEnterEditShape={() => (selected?.shape === "text" ? setFocusText((n) => n + 1) : setEditingShape(true))}
        preview={preview}
        onSelect={onSelect}
        onHover={setHover}
        onCommit={commit}
        onDrawComplete={(points, shape) => {
          if (shape === "text") { createText(points); return; }
          if (activeKind?.existingId && activeKind.shape === shape) void placeExisting(points, shape, activeKind);
          else setNewShape({ points, shape });
        }}
        onDrawCancel={() => { setTool("select"); setActiveKind(null); }}
      />

      <MapTopBar
        map={map}
        empty={regions.length === 0}
        canvas={canvas}
        tool={tool}
        setTool={setTool}
        onStartTool={startTool}
        paletteOpen={paletteOpen}
        setPaletteOpen={setPaletteOpen}
        generating={!!generating}
        onGenerate={startGenerate}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
      />

      <MapHints
        tool={tool}
        activeKind={activeKind}
        repeat={repeat}
        setRepeat={setRepeat}
        selected={selected}
        dividing={dividing}
        editingShape={editingShape}
        isContainer={isContainer}
        selectionSize={selectedIds.size}
        regionCount={regions.length}
      >
        {paletteOpen && (
          <KindPalette
            mapId={id}
            onPick={(k) => {
              setActiveKind(k);
              setPaletteOpen(false);
              setSelectedIds(new Set());
              setGenerating(null);
              setTool(k.shape === "line" ? "line" : k.shape === "area" ? "pencil" : "place");
            }}
            onClose={() => setPaletteOpen(false)}
          />
        )}
      </MapHints>
      {regions.length === 0 && tool === "select" && !generating && (
        <MapEmptyState onGenerate={startGenerate} onDraw={() => setTool("pencil")} />
      )}

      {generating && <GenerateDrawer generating={generating} setGenerating={setGenerating} onApply={() => void applyGenerate()} />}

      {hoverRegion && hover && !selectedIds.has(hoverRegion.id) && (
        <HoverCard x={hover.x} y={hover.y} placeId={hoverRegion.entityId} entityById={entityById} relations={relations} />
      )}

      {selected?.shape === "text" && tool === "select" && !generating && (
        <TextDrawer
          text={selected}
          focusText={focusText}
          onClose={() => setSelectedId(null)}
          onDelete={() => { commit(regions.filter((r) => r.id !== selected.id)); setSelectedId(null); }}
          onChange={updateText}
        />
      )}

      {selected && selectedPlace && tool === "select" && !generating && (
        <RegionDrawer
          region={selected}
          place={selectedPlace}
          parentRegion={parentRegion}
          regions={regions}
          territories={territories}
          containerParts={containerParts}
          textures={textures}
          isContainer={isContainer}
          entities={entities}
          entityById={entityById}
          relations={relations}
          descendantsOf={descendantsOf}
          editingShape={editingShape}
          setEditingShape={setEditingShape}
          dividing={dividing}
          setDividing={setDividing}
          onApplyDivide={() => void applyDivide()}
          onPick={(rid) => setSelectedId(rid)}
          onClose={() => { setSelectedId(null); setDividing(null); }}
          onRemove={() => setConfirmRemove(true)}
          commit={commit}
        />
      )}

      {newShape && (
        <NewRegionDialog
          points={newShape.points}
          shape={newShape.shape}
          kind={activeKind && activeKind.shape === newShape.shape ? activeKind : null}
          regions={territories}
          nearRadius={Math.max(map.width, map.height) * 0.015}
          onCancel={() => setNewShape(null)}
          onCreate={(place) => createPlace(newShape, place)}
        />
      )}

      {confirmRemove && selectedIds.size > 0 && (
        <RemovePlacesDialog
          regions={regions}
          selectedIds={selectedIds}
          onCancel={() => setConfirmRemove(false)}
          onRemove={() => { setConfirmRemove(false); commit(regions.filter((r) => !groupIds.has(r.id))); setSelectedIds(new Set()); }}
          onDelete={(placeIds, textIds) => {
            setConfirmRemove(false);
            setSelectedIds(new Set());
            if (textIds.size) commit(regions.filter((r) => !textIds.has(r.id)));
            void deleteEntities(placeIds);
          }}
        />
      )}
    </div>
  );
}
