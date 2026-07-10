import { Router, type IRouter } from "express";
import multer from "multer";
import { desc, eq } from "drizzle-orm";
import { db, pdfAnalysesTable } from "@workspace/db";
import { AnalyzePdfResponse, GetAnalysisParams, GetAnalysisResponse, ListAnalysesResponse } from "@workspace/api-zod";
import { analyzePdfBuffer, type PdfAnalysisResult } from "../lib/pdfAnalysis";

const router: IRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function toReport(row: typeof pdfAnalysesTable.$inferSelect) {
  const report = row.report as PdfAnalysisResult;
  return {
    id: row.id,
    fileName: row.fileName,
    analyzedAt: row.analyzedAt.toISOString(),
    ...report,
  };
}

router.get("/analyses", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(pdfAnalysesTable)
    .orderBy(desc(pdfAnalysesTable.analyzedAt));

  const summaries = rows.map((row) => ({
    id: row.id,
    fileName: row.fileName,
    fileSize: row.fileSize,
    sha256: row.sha256,
    riskScore: row.riskScore,
    riskLevel: row.riskLevel,
    analyzedAt: row.analyzedAt.toISOString(),
  }));

  res.json(ListAnalysesResponse.parse(summaries));
});

function handleUpload(req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) {
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({ error: "Uploaded file exceeds the 25MB size limit." });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    if (err) {
      res.status(400).json({ error: "Failed to process the uploaded file." });
      return;
    }
    next();
  });
}

router.post("/analyses", handleUpload, async (req, res): Promise<void> => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "No file uploaded. Include a 'file' field in the multipart form." });
    return;
  }

  const isPdf =
    file.mimetype === "application/pdf" ||
    file.originalname.toLowerCase().endsWith(".pdf") ||
    file.buffer.subarray(0, 5).toString("latin1") === "%PDF-";

  if (!isPdf) {
    res.status(400).json({ error: "Uploaded file does not appear to be a valid PDF." });
    return;
  }

  let report: PdfAnalysisResult;
  try {
    report = analyzePdfBuffer(file.buffer, file.originalname);
  } catch (err) {
    req.log.error({ err }, "Failed to analyze uploaded PDF");
    res.status(400).json({ error: "Failed to parse the uploaded PDF — it may be corrupted or malformed." });
    return;
  }

  const [row] = await db
    .insert(pdfAnalysesTable)
    .values({
      fileName: file.originalname,
      fileSize: report.fileSize,
      sha256: report.sha256,
      md5: report.md5,
      riskScore: report.riskScore.score,
      riskLevel: report.riskScore.level,
      isEncrypted: report.objectSummary.isEncrypted,
      report,
    })
    .returning();

  res.json(AnalyzePdfResponse.parse(toReport(row)));
});

router.get("/analyses/:id", async (req, res): Promise<void> => {
  const params = GetAnalysisParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [row] = await db
    .select()
    .from(pdfAnalysesTable)
    .where(eq(pdfAnalysesTable.id, params.data.id));

  if (!row) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }

  res.json(GetAnalysisResponse.parse(toReport(row)));
});

export default router;
