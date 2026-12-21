import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Plus, Shapes } from "lucide-react";
import { useApp } from "../store";
import { useLang, useT } from "../i18n";
import { RegionShape } from "../model/types";
import { EntityType } from "../model/entities";
import { Button, Checkbox, IconButton, IconPicker, TextInput } from "../ui";
import { LINE_COLORS } from "./palette";
import { kindFromLabel, MAP_KINDS, PLACE_ICONS, placeIconKey, type PlaceKind } from "./kinds";
import type { ActiveKind } from "./types";

/* ---------- Place kind palette ---------- */

export function KindPalette({ mapId, onPick, onClose }: { mapId: string; onPick: (k: ActiveKind) => void; onClose: () => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const entities = useApp((s) => s.entities);
  const regions = useApp((s) => s.regions);
  const [custom, setCustom] = useState<{ label: string; icon: string; line: boolean } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      // don't close when using the icon picker (it lives in a portal)
      if (!ref.current?.contains(el) && !el.closest(".ui-popover")) onClose();
    };
    // Only listen after the click that opened the palette: otherwise that same click closes it
    const timer = setTimeout(() => window.addEventListener("mousedown", onDown));
    return () => { clearTimeout(timer); window.removeEventListener("mousedown", onDown); };
  }, [onClose]);

  const label = (k: PlaceKind) => t.map.placeKinds[k.id];
  const pick = (k: PlaceKind) => onPick({ label: label(k), icon: k.icon, shape: k.shape, color: k.color ?? "" });

  // Custom kinds: those the user already created (not predefined) on point places or lines
  const mine = useMemo(() => {
    const shapeOf = new Map(regions.filter((r) => r.shape !== RegionShape.Area).map((r) => [r.entityId, r]));
    const out = new Map<string, ActiveKind>();
    for (const e of entities) {
      const r = shapeOf.get(e.id);
      const kindLabel = e.fields.kind?.trim();
      if (!r || !kindLabel || kindFromLabel(kindLabel) || out.has(kindLabel.toLowerCase())) continue;
      out.set(kindLabel.toLowerCase(), { label: kindLabel, icon: placeIconKey(e), shape: r.shape === RegionShape.Line ? "line" : "point", color: r.color });
    }
    return [...out.values()];
  }, [entities, regions]);

  const group = (title: string, kinds: PlaceKind[]) => (
    <section>
      <h4 className="section-label">{title}</h4>
      <div className="kind-grid">
        {kinds.map((k) => {
          const Icon = PLACE_ICONS[k.icon];
          return (
            <button key={k.id} type="button" className="kind-item" onClick={() => pick(k)}>
              <Icon size={16} /> <span>{label(k)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );

  // Places that already exist but are not on this map (excluding forests/lakes already drawn elsewhere)
  const unplaced = useMemo(() => {
    const onThisMap = new Set(regions.filter((r) => r.mapId === mapId).map((r) => r.entityId));
    return entities.filter((e) => e.type === EntityType.Place && e.name.trim() && !onThisMap.has(e.id))
      .sort((a, b) => a.name.localeCompare(b.name, lang));
  }, [entities, regions, mapId, lang]);
  const pickExisting = (e: (typeof entities)[number], forceArea = false) => {
    const k = kindFromLabel(e.fields.kind);
    const shape = forceArea ? "area" : (k?.shape ?? "point");
    onPick({ label: e.name, icon: placeIconKey(e), shape, color: k?.color ?? "", existingId: e.id });
  };

  return (
    <div ref={ref} className="kind-palette" role="dialog" aria-label={t.map.placeTool}>
      {unplaced.length > 0 && (
        <section>
          <h4 className="section-label">{t.map.unplaced}</h4>
          <div className="kind-grid kind-grid--existing">
            {unplaced.map((e) => {
              const Icon = PLACE_ICONS[placeIconKey(e)] ?? MapPin;
              const k = kindFromLabel(e.fields.kind);
              return (
                <div key={e.id} className="kind-existing">
                  <button type="button" className="kind-item" onClick={() => pickExisting(e)}>
                    <Icon size={16} /> <span>{e.name}</span>
                  </button>
                  {(k?.shape ?? "point") === "point" && (
                    <IconButton label={t.map.drawArea} icon={<Shapes size={14} />} onClick={() => pickExisting(e, true)} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {group(t.map.kindsBuilt, MAP_KINDS.filter((k) => k.group === "built"))}
      {group(t.map.kindsNatural, MAP_KINDS.filter((k) => k.group === "natural"))}
      {group(t.map.kindsLines, MAP_KINDS.filter((k) => k.group === "line"))}
      {mine.length > 0 && (
        <section>
          <h4 className="section-label">{t.map.kindsMine}</h4>
          <div className="kind-grid">
            {mine.map((k) => {
              const Icon = PLACE_ICONS[k.icon] ?? MapPin;
              return (
                <button key={k.label} type="button" className="kind-item" onClick={() => onPick(k)}>
                  <Icon size={16} /> <span>{k.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <section>
        {custom ? (
          <div className="kind-custom">
            <div className="kind-custom__row">
              <IconPicker ariaLabel={t.map.icon} icons={PLACE_ICONS} value={custom.icon} onChange={(icon) => setCustom({ ...custom, icon })} />
              <TextInput
                autoFocus
                value={custom.label}
                placeholder={t.map.customKindPlaceholder}
                aria-label={t.map.customKind}
                onChange={(e) => setCustom({ ...custom, label: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && custom.label.trim()) onPick({ label: custom.label.trim(), icon: custom.icon, shape: custom.line ? "line" : "point", color: custom.line ? LINE_COLORS[0] : "" });
                }}
              />
            </div>
            <div className="kind-custom__row">
              <Checkbox checked={custom.line} onChange={(line) => setCustom({ ...custom, line })} label={t.map.customIsLine} />
              <span style={{ flex: 1 }} />
              <Button size="sm" variant="primary" disabled={!custom.label.trim()}
                onClick={() => onPick({ label: custom.label.trim(), icon: custom.icon, shape: custom.line ? "line" : "point", color: custom.line ? LINE_COLORS[0] : "" })}>
                {t.map.use}
              </Button>
            </div>
          </div>
        ) : (
          <button type="button" className="kind-item kind-item--other" onClick={() => setCustom({ label: "", icon: "flower", line: false })}>
            <Plus size={16} /> <span>{t.map.otherKind}</span>
          </button>
        )}
      </section>
    </div>
  );
}
