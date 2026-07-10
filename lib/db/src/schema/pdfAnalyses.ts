import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";

export const pdfAnalysesTable = pgTable("pdf_analyses", {
  id: serial("id").primaryKey(),
  fileName: text("file_name").notNull(),
  fileSize: integer("file_size").notNull(),
  sha256: text("sha256").notNull(),
  md5: text("md5").notNull(),
  riskScore: integer("risk_score").notNull(),
  riskLevel: text("risk_level").notNull(),
  isEncrypted: boolean("is_encrypted").notNull().default(false),
  report: jsonb("report").notNull(),
  analyzedAt: timestamp("analyzed_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PdfAnalysisRow = typeof pdfAnalysesTable.$inferSelect;
export type InsertPdfAnalysisRow = typeof pdfAnalysesTable.$inferInsert;
