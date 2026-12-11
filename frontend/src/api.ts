// Pembungkus binding Go supaya bisa dipanggil dengan objek biasa.
import * as Go from "../wailsjs/go/main/App";
import { EventsOn } from "../wailsjs/runtime/runtime";

export type Event = {
  id: number; name: string; code: string; date: string; location: string;
  numberFormat: string; nextSeq: number;
};
export type Category = { id: number; eventId: number; name: string; count: number };
export type Participant = {
  id: number; eventId: number; categoryId: number; categoryName: string;
  name: string; email: string; number: string; extra: Record<string, string>;
};
export type Field = {
  id: string; text: string; x: number; y: number; fontSize: number; font: string;
  color: string; align: "left" | "center" | "right"; maxWidth: number;
};
export type Template = {
  id: number; eventId: number; categoryId: number; name: string; imagePath: string;
  width: number; height: number; fields: Field[];
};
export type Sheet = { headers: string[]; rows: string[][] };
export type FontInfo = { name: string; path: string };
export type GenerateResult = { outputDir: string; count: number; errors: string[]; seconds: number };
export type Progress = { done: number; total: number; name: string };

const G = Go as any;

export const api = {
  listEvents: (): Promise<Event[]> => G.ListEvents(),
  saveEvent: (e: Event): Promise<Event> => G.SaveEvent(e),
  deleteEvent: (id: number): Promise<void> => G.DeleteEvent(id),
  previewNumber: (e: Event): Promise<string> => G.PreviewNumber(e),
  resetNumbers: (id: number): Promise<void> => G.ResetNumbers(id),

  listCategories: (eventId: number): Promise<Category[]> => G.ListCategories(eventId),
  addCategory: (eventId: number, name: string): Promise<number> => G.AddCategory(eventId, name),
  renameCategory: (id: number, name: string): Promise<void> => G.RenameCategory(id, name),
  deleteCategory: (id: number): Promise<void> => G.DeleteCategory(id),

  listParticipants: (eventId: number, categoryId = 0): Promise<Participant[]> => G.ListParticipants(eventId, categoryId),
  addParticipant: (p: Partial<Participant>): Promise<void> => G.AddParticipant(p),
  updateParticipant: (p: Participant): Promise<void> => G.UpdateParticipant(p),
  deleteParticipant: (id: number): Promise<void> => G.DeleteParticipant(id),
  deleteAllParticipants: (eventId: number): Promise<void> => G.DeleteAllParticipants(eventId),
  pickExcelFile: (): Promise<string> => G.PickExcelFile(),
  readExcel: (path: string): Promise<Sheet> => G.ReadExcel(path),
  importExcel: (m: {
    path: string; eventId: number; nameCol: number; emailCol: number; categoryCol: number;
    numberCol: number; defaultCategoryId: number; skipDuplicates: boolean;
  }): Promise<{ imported: number; skipped: number; duplicates: string[] }> => G.ImportExcel(m),

  listTemplates: (eventId: number): Promise<Template[]> => G.ListTemplates(eventId),
  saveTemplate: (t: Template): Promise<Template> => G.SaveTemplate(t),
  deleteTemplate: (id: number): Promise<void> => G.DeleteTemplate(id),
  uploadTemplate: (eventId: number, categoryId: number): Promise<Template | null> => G.UploadTemplate(eventId, categoryId),
  imageDataURL: (path: string): Promise<string> => G.ImageDataURL(path),
  variables: (eventId: number): Promise<string[]> => G.Variables(eventId),

  listFonts: (): Promise<FontInfo[]> => G.ListFonts(),
  addFont: (): Promise<FontInfo | null> => G.AddFont(),
  fontDataURL: (path: string): Promise<string> => G.FontDataURL(path),

  preview: (t: Template, participantId: number): Promise<string> => G.Preview(t, participantId),
  pickOutputDir: (): Promise<string> => G.PickOutputDir(),
  generate: (o: {
    eventId: number; categoryIds: number[]; png: boolean; pdf: boolean;
    mergedPdf: boolean; zip: boolean; outputDir: string;
  }): Promise<GenerateResult> => G.Generate(o),
  openFolder: (p: string): Promise<void> => G.OpenFolder(p),
  onProgress: (cb: (p: Progress) => void) => EventsOn("generate:progress", cb),
};

export function errMsg(e: unknown): string {
  return typeof e === "string" ? e : (e as any)?.message ?? String(e);
}

// Memuat file TTF ke browser agar editor menampilkan font yang sama dengan hasil akhir.
const loadedFonts = new Map<string, string>();
export async function cssFontFamily(path: string): Promise<string> {
  if (!path) return "Arial";
  const cached = loadedFonts.get(path);
  if (cached) return cached;
  const family = "f_" + Array.from(path).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
  try {
    const url = await api.fontDataURL(path);
    const face = new FontFace(family, `url(${url})`);
    await face.load();
    (document.fonts as any).add(face);
    loadedFonts.set(path, family);
    return family;
  } catch {
    return "Arial";
  }
}
