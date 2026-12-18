// Pembungkus binding Go supaya bisa dipanggil dengan objek biasa.
import * as Go from "../wailsjs/go/main/App";
import { EventsOn, OnFileDrop, OnFileDropOff } from "../wailsjs/runtime/runtime";
import { useEffect, useRef, useState } from "react";

export type EventStats = { participants: number; categories: number; templates: number; numbered: number; emailed: number };

// useFileDrop: aktifkan drag & drop file dari Windows Explorer selama komponen tampil.
export function useFileDrop(exts: string[], onDrop: (path: string) => void) {
  const [over, setOver] = useState(false);
  const cb = useRef(onDrop);
  cb.current = onDrop;
  useEffect(() => {
    let t: number | undefined;
    const enter = (e: DragEvent) => { e.preventDefault(); setOver(true); clearTimeout(t); };
    const leave = () => { clearTimeout(t); t = window.setTimeout(() => setOver(false), 80); };
    window.addEventListener("dragover", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", leave);
    OnFileDrop((_x, _y, paths) => {
      setOver(false);
      const p = paths.find((x) => exts.some((e) => x.toLowerCase().endsWith(e)));
      if (p) cb.current(p);
    }, false);
    return () => {
      OnFileDropOff();
      window.removeEventListener("dragover", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", leave);
    };
  }, [exts.join(",")]);
  return over;
}

export type Event = {
  id: number; name: string; code: string; date: string; location: string;
  numberFormat: string; nextSeq: number;
};
export type Category = { id: number; eventId: number; name: string; count: number };
export type Participant = {
  id: number; eventId: number; categoryId: number; categoryName: string;
  name: string; email: string; number: string; verifyCode: string; extra: Record<string, string>;
  emailStatus: "" | "sent" | "failed"; emailSentAt: string; emailError: string;
};
export type Field = {
  id: string; text: string; x: number; y: number; fontSize: number; font: string;
  color: string; align: "left" | "center" | "right"; maxWidth: number;
  type?: "" | "qr"; bg?: "" | "none";
};
export type Template = {
  id: number; eventId: number; categoryId: number; name: string; imagePath: string;
  width: number; height: number; fields: Field[];
};
export type Sheet = { headers: string[]; rows: string[][] };
export type FontInfo = { name: string; path: string; file: string };
export type GenerateResult = { outputDir: string; count: number; errors: string[]; seconds: number };
export type Progress = { done: number; total: number; name: string };
export type SMTPSettings = {
  host: string; port: number; security: "starttls" | "ssl" | "none"; username: string; password: string;
  hasPassword: boolean; fromName: string; fromAddr: string; delayMs: number;
};
export type BackupInfo = {
  createdAt: string; computer: string; events: number; participants: number; templates: number;
  auto: boolean; path: string; size: number; names: string[] | null;
};
export type VerifySettings = {
  baseUrl: string; title: string; org: string; exportDir: string; exported: string; count: number; pending: number;
};
export type EmailTemplate = { subject: string; body: string };
export type EmailProgress = { done: number; total: number; id: number; name: string; ok: boolean; error: string; sentAt: string };
export type SendEmailResult = { sent: number; failed: number; skipped: number; cancelled: boolean };

const G = Go as any;

export const api = {
  listEvents: (): Promise<Event[]> => G.ListEvents(),
  saveEvent: (e: Event): Promise<Event> => G.SaveEvent(e),
  deleteEvent: (id: number): Promise<void> => G.DeleteEvent(id),
  previewNumber: (e: Event): Promise<string> => G.PreviewNumber(e),
  resetNumbers: (id: number): Promise<void> => G.ResetNumbers(id),
  renumber: (id: number): Promise<number> => G.Renumber(id),

  listCategories: (eventId: number): Promise<Category[]> => G.ListCategories(eventId),
  addCategory: (eventId: number, name: string): Promise<number> => G.AddCategory(eventId, name),
  renameCategory: (id: number, name: string): Promise<void> => G.RenameCategory(id, name),
  deleteCategory: (id: number): Promise<void> => G.DeleteCategory(id),

  listParticipants: (eventId: number, categoryId = 0): Promise<Participant[]> => G.ListParticipants(eventId, categoryId),
  addParticipant: (p: Partial<Participant>): Promise<void> => G.AddParticipant(p),
  updateParticipant: (p: Participant): Promise<Participant> => G.UpdateParticipant(p),
  deleteParticipant: (id: number): Promise<void> => G.DeleteParticipant(id),
  deleteAllParticipants: (eventId: number): Promise<void> => G.DeleteAllParticipants(eventId),
  pickExcelFile: (): Promise<string> => G.PickExcelFile(),
  readExcel: (path: string): Promise<Sheet> => G.ReadExcel(path),
  saveImportTemplate: (eventId: number): Promise<string> => G.SaveImportTemplate(eventId),
  openFile: (path: string): Promise<void> => G.OpenFile(path),
  importExcel: (m: {
    path: string; eventId: number; nameCol: number; emailCol: number; categoryCol: number;
    numberCol: number; defaultCategoryId: number; skipDuplicates: boolean;
  }): Promise<{ imported: number; skipped: number; duplicates: string[] }> => G.ImportExcel(m),

  listTemplates: (eventId: number): Promise<Template[]> => G.ListTemplates(eventId),
  saveTemplate: (t: Template): Promise<Template> => G.SaveTemplate(t),
  deleteTemplate: (id: number): Promise<void> => G.DeleteTemplate(id),
  uploadTemplate: (eventId: number, categoryId: number): Promise<Template | null> => G.UploadTemplate(eventId, categoryId),
  uploadTemplateFromPath: (eventId: number, categoryId: number, path: string): Promise<Template | null> =>
    G.UploadTemplateFromPath(eventId, categoryId, path),
  stats: (eventId: number): Promise<EventStats> => G.GetEventStats(eventId),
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
  showFile: (p: string): Promise<void> => G.ShowFile(p),
  verify: (input: string): Promise<{
    found: boolean; participant: Participant; event: Event; image: string;
    suggestions: { participantId: number; number: string; verifyCode: string; name: string; eventName: string }[];
  }> => G.Verify(input),
  lastOutput: (eventId: number): Promise<string> => G.LastOutput(eventId),
  previewParticipant: (id: number): Promise<string> => G.PreviewParticipant(id),
  generateOne: (o: { participantId: number; png: boolean; pdf: boolean; replaceLast: boolean; outputDir: string }):
    Promise<{ dir: string; files: string[]; removed: string[]; number: string }> => G.GenerateOne(o),
  onProgress: (cb: (p: Progress) => void) => EventsOn("generate:progress", cb),

  duplicateEvent: (o: { sourceId: number; name: string; code: string; date: string; location: string;
    templates: boolean; email: boolean; participants: boolean }):
    Promise<{ event: Event; categories: number; templates: number; participants: number }> => G.DuplicateEvent(o),
  createBackup: (): Promise<BackupInfo | null> => G.CreateBackup(),
  listBackups: (): Promise<BackupInfo[]> => G.ListBackups(),
  pickBackup: (): Promise<BackupInfo | null> => G.PickBackup(),
  restoreBackup: (path: string): Promise<{ safetyBackup: string; smtpReset: boolean }> => G.RestoreBackup(path),
  openBackupFolder: (): Promise<void> => G.OpenBackupFolder(),
  getVerifySettings: (): Promise<VerifySettings> => G.GetVerifySettings(),
  saveVerifySettings: (s: VerifySettings): Promise<void> => G.SaveVerifySettings(s),
  exportVerifySite: (pick: boolean): Promise<VerifySettings> => G.ExportVerifySite(pick),
  getSMTP: (): Promise<SMTPSettings> => G.GetSMTP(),
  saveSMTP: (s: SMTPSettings): Promise<void> => G.SaveSMTP(s),
  testSMTP: (s: SMTPSettings, to: string): Promise<void> => G.TestSMTP(s, to),
  getEmailTemplate: (eventId: number): Promise<EmailTemplate> => G.GetEmailTemplate(eventId),
  saveEmailTemplate: (eventId: number, t: EmailTemplate): Promise<void> => G.SaveEmailTemplate(eventId, t),
  previewEmail: (eventId: number, participantId: number, t: EmailTemplate):
    Promise<{ to: string; subject: string; body: string; attachment: string; html: string }> => G.PreviewEmail(eventId, participantId, t),
  sendEmails: (o: { eventId: number; categoryIds: number[]; participantIds: number[]; skipSent: boolean; onlyFailed: boolean }):
    Promise<SendEmailResult> => G.SendEmails(o),
  cancelSendEmails: (): Promise<void> => G.CancelSendEmails(),
  onEmailProgress: (cb: (p: EmailProgress) => void) => EventsOn("email:progress", cb),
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
