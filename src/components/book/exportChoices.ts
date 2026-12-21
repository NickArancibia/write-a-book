import { ExportFormat, type ExportOptions } from "../../export/book";
import { StorageKey, readSetting, writeSetting } from "../../lib/settings";

export const EXPORT_FORMATS: ExportFormat[] = [ExportFormat.Docx, ExportFormat.Pdf, ExportFormat.Epub, ExportFormat.Markdown];

export interface ExportChoices { format: ExportFormat; options: ExportOptions }
const DEFAULTS: ExportChoices = { format: ExportFormat.Docx, options: { titlePage: true, numberChapters: true } };

/** Last choices in the export dialog (the writer usually exports the same way every time). */
export function loadExportChoices(): ExportChoices {
  try {
    const v = JSON.parse(readSetting(StorageKey.Export) ?? "null") as Partial<ExportChoices> | null;
    return {
      format: v?.format && EXPORT_FORMATS.includes(v.format) ? v.format : DEFAULTS.format,
      options: { ...DEFAULTS.options, ...v?.options },
    };
  } catch { return DEFAULTS; }
}

export function saveExportChoices(choices: ExportChoices) {
  writeSetting(StorageKey.Export, JSON.stringify(choices));
}
