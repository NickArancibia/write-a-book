import { Trash2, Type } from "lucide-react";
import { useT } from "../i18n";
import type { Region, TextProps } from "../model/types";
import { Badge, Button, Drawer, Field, PanelSection, Segmented, Stepper, Swatches } from "../ui";
import { DraftTextArea } from "../editor/DraftInput";
import { TEXT_COLORS } from "./palette";

export type TextPatch = Partial<Pick<Region, "text" | "color">> & { props?: Partial<TextProps> };

/** Side drawer of a selected free text */
export function TextDrawer({ text, focusText, onClose, onDelete, onChange }: {
  text: Region;
  /** Increases each time the text should be focused (new text, double click on the map) */
  focusText: number;
  onClose: () => void;
  onDelete: () => void;
  onChange: (rid: string, patch: TextPatch) => void;
}) {
  const t = useT();
  return (
    <Drawer
      closeLabel={t.find.close}
      onClose={onClose}
      eyebrow={<span className="drawer-eyebrow"><Badge icon={<Type size={12} />}>{t.map.textBadge}</Badge></span>}
      title={(text.text ?? "").split("\n")[0] || t.map.textDefault}
      footer={
        <Button variant="quiet-danger" size="sm" icon={<Trash2 size={14} />} onClick={onDelete}>
          {t.map.textDelete}
        </Button>
      }
    >
      <PanelSection title={t.map.textContent}>
        <DraftTextArea
          key={`${text.id}:${focusText}`}
          autoFocus={focusText > 0}
          rows={2}
          value={text.text ?? ""}
          placeholder={t.map.textPlaceholder}
          onFocus={(e) => e.currentTarget.select()}
          onCommit={(value) => onChange(text.id, { text: value })}
        />
      </PanelSection>
      <PanelSection title={t.map.textStyle}>
        <Segmented<TextProps["font"]>
          size="sm"
          ariaLabel={t.map.textStyle}
          value={text.props?.font ?? "classic"}
          options={(["classic", "italic", "plain"] as const).map((f) => ({ value: f, label: t.map.textFonts[f] }))}
          onChange={(font) => onChange(text.id, { props: { font } })}
        />
      </PanelSection>
      <div className="drawer-row">
        <Field as="div" label={t.map.textSize}>
          <Stepper ariaLabel={t.map.textSize} min={8} max={240} step={4} value={text.props?.size ?? 32}
            onChange={(size) => onChange(text.id, { props: { size } })} />
        </Field>
        <Field as="div" label={t.map.textAngle}>
          <Stepper ariaLabel={t.map.textAngle} min={-90} max={90} step={5} value={text.props?.angle ?? 0}
            onChange={(angle) => onChange(text.id, { props: { angle } })} />
        </Field>
      </div>
      <PanelSection title={t.map.textColor}>
        <Swatches
          ariaLabel={t.map.textColor}
          value={text.color}
          colors={[{ value: "", label: t.map.textInk, swatch: "var(--ink-1)" }, ...TEXT_COLORS.map((c) => ({ value: c.value, label: t.map.colors[c.name] }))]}
          onChange={(color) => onChange(text.id, { color })}
        />
      </PanelSection>
    </Drawer>
  );
}
