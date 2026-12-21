import { useState } from "react";
import { Plus, Trash2, User } from "lucide-react";
import {
  Badge, Button, Chip, ConfirmDialog, DisplayInput, Field, IconButton, SearchField, Segmented, Select, TextArea, TextInput,
} from "../ui";

const SWATCHES = [
  "--bg-0", "--bg-1", "--bg-2", "--bg-3", "--bg-4", "--line", "--line-strong",
  "--ink-1", "--ink-2", "--ink-3", "--accent", "--accent-soft", "--amber", "--amber-soft", "--rust", "--rust-soft",
];

/** Development only (`#catalog`): shows all design system tokens and components. */
export function Catalog() {
  const [seg, setSeg] = useState("es");
  const [sel, setSel] = useState("2");
  const [modal, setModal] = useState(false);
  return (
    <div className="main" style={{ height: "100%" }}>
      <div className="editor-page form-stack">
        <DisplayInput defaultValue="Design system" />
        <h4 className="section-label">Color</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 8 }}>
          {SWATCHES.map((s) => (
            <div key={s} style={{ fontSize: "var(--text-2xs)", color: "var(--ink-3)" }}>
              <div style={{ height: 44, borderRadius: "var(--radius-sm)", background: `var(${s})`, boxShadow: "inset 0 0 0 1px var(--line)" }} />
              {s}
            </div>
          ))}
        </div>
        <h4 className="section-label">Botones</h4>
        <div className="chips">
          <Button variant="primary" icon={<Plus size={15} />}>Primario</Button>
          <Button>Secundario</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="danger" onClick={() => setModal(true)}>Peligro</Button>
          <IconButton label="Tooltip propio" icon={<Trash2 size={16} />} tone="danger" />
          <Segmented value={seg} onChange={setSeg} ariaLabel="Idioma" options={[{ value: "es", label: "Es" }, { value: "en", label: "En" }]} />
          <Segmented size="md" value={seg} onChange={setSeg} ariaLabel="Modo" options={[{ value: "es", label: "Formato" }, { value: "en", label: "Markdown" }]} />
        </div>
        <h4 className="section-label">Etiquetas</h4>
        <div className="chips">
          <Badge icon={<User size={12} />}>Personaje</Badge>
          <Badge tone="amber">Pendiente</Badge>
          <Badge tone="neutral">Nota</Badge>
          <Chip>Provincia del Norte</Chip>
          <Chip variant="add" icon={<Plus size={13} />}>Agregar</Chip>
        </div>
        <h4 className="section-label">Formulario</h4>
        <div className="form-grid">
          <Field label="Texto"><TextInput placeholder="Placeholder…" /></Field>
          <Field label="Desplegable">
            <Select value={sel} onChange={setSel} searchPlaceholder="Buscar…" options={[
              { value: "", label: "— Ninguno —", muted: true },
              { value: "1", label: "Reino de Aster" },
              { value: "2", label: "Provincia del Norte", depth: 1 },
              { value: "3", label: "Puerto Ceniza", depth: 2 },
              { value: "4", label: "Valle Hondo", depth: 1 },
            ]} />
          </Field>
          <Field label="Buscador"><SearchField placeholder="Buscar…" /></Field>
        </div>
        <Field label="Párrafo"><TextArea placeholder="Escribí algo largo…" /></Field>
      </div>
      {modal && (
        <ConfirmDialog title="¿Borrar esta ficha?" message="Se va a borrar de forma permanente." confirmLabel="Borrar"
          cancelLabel="Cancelar" danger onCancel={() => setModal(false)} onConfirm={() => setModal(false)} />
      )}
    </div>
  );
}
