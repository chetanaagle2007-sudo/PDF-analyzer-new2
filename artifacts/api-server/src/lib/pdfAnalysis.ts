import crypto from "node:crypto";
import zlib from "node:zlib";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type RiskLevel = "low" | "medium" | "high" | "critical";

export interface KeywordHit {
  keyword: string;
  count: number;
  description: string;
}

export interface JavaScriptFinding {
  objectId: string;
  snippet: string;
  obfuscationIndicators: string[];
  suspiciousFunctions: string[];
}

export interface RiskFactor {
  label: string;
  points: number;
  severity: RiskLevel;
}

export interface PdfAnalysisResult {
  fileSize: number;
  sha256: string;
  md5: string;
  metadata: {
    author: string | null;
    creator: string | null;
    producer: string | null;
    creationDate: string | null;
    modDate: string | null;
    anomalies: string[];
  };
  objectSummary: {
    totalObjects: number;
    streamObjects: number;
    isEncrypted: boolean;
    keywordHits: KeywordHit[];
  };
  javascriptFindings: {
    found: boolean;
    scripts: JavaScriptFinding[];
  };
  iocs: {
    urls: string[];
    ips: string[];
    embeddedFiles: string[];
  };
  exploitIndicators: string[];
  riskScore: {
    score: number;
    level: RiskLevel;
    factors: RiskFactor[];
  };
  mitigations: string[];
}

// ---------------------------------------------------------------------------
// Keyword catalog
// ---------------------------------------------------------------------------

const STRUCTURAL_KEYWORDS: Array<{ keyword: string; description: string }> = [
  { keyword: "/JavaScript", description: "Embedded JavaScript definition" },
  { keyword: "/JS", description: "JavaScript action or content reference" },
  { keyword: "/OpenAction", description: "Action that runs automatically when the document is opened" },
  { keyword: "/AA", description: "Additional actions triggered on document events (open, close, print)" },
  { keyword: "/EmbeddedFile", description: "Embedded file attachment inside the PDF" },
  { keyword: "/Launch", description: "Action that can launch an external application or command" },
  { keyword: "/URI", description: "URI action or link reference" },
  { keyword: "/RichMedia", description: "Embedded Flash/rich media content (common exploit vector)" },
  { keyword: "/AcroForm", description: "Interactive form fields (can carry JavaScript triggers)" },
  { keyword: "/ObjStm", description: "Compressed object stream (can hide objects from casual inspection)" },
  { keyword: "/XFA", description: "XML Forms Architecture content" },
  { keyword: "/SubmitForm", description: "Action that submits form data, potentially to an attacker server" },
  { keyword: "/GoToE", description: "Action that navigates to an embedded file" },
  { keyword: "/GoToR", description: "Action that navigates to a remote document" },
];

const OBFUSCATION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /eval\s*\(/i, label: "eval() call" },
  { pattern: /unescape\s*\(/i, label: "unescape() call (common shellcode decoder)" },
  { pattern: /String\.fromCharCode/i, label: "String.fromCharCode() char-code obfuscation" },
  { pattern: /atob\s*\(/i, label: "atob() base64 decode" },
  { pattern: /(%u[0-9a-f]{4}){4,}/i, label: "repeated %uXXXX unicode escapes (possible shellcode/heap spray)" },
  { pattern: /new\s+Function\s*\(/i, label: "Function constructor (dynamic code execution)" },
  { pattern: /arguments\.callee/i, label: "arguments.callee (anti-debugging/obfuscation idiom)" },
  { pattern: /(?:[0-9a-f]{2}){40,}/i, label: "long contiguous hex byte string (possible encoded payload)" },
  { pattern: /replace\s*\(\s*\/[^/]*\/g?\s*,/i, label: "regex-based string reconstruction" },
];

const SUSPICIOUS_FUNCTION_TO_CVE: Array<{ pattern: RegExp; label: string; cve?: string }> = [
  { pattern: /Collab\.collectEmailInfo/i, label: "Collab.collectEmailInfo()", cve: "CVE-2007-5659" },
  { pattern: /Collab\.getIcon/i, label: "Collab.getIcon()", cve: "CVE-2009-0927" },
  { pattern: /util\.printf/i, label: "util.printf()", cve: "CVE-2008-2992" },
  { pattern: /media\.newPlayer/i, label: "media.newPlayer()", cve: "CVE-2009-4324" },
  { pattern: /spell\.customDictionaryOpen/i, label: "spell.customDictionaryOpen()", cve: "CVE-2009-3459" },
  { pattern: /this\.exportDataObject/i, label: "this.exportDataObject()" },
  { pattern: /app\.doc\.getAnnots/i, label: "app.doc.getAnnots()" },
  { pattern: /Util\.printd/i, label: "Util.printd()" },
  { pattern: /getAnnots/i, label: "getAnnots() annotation enumeration" },
  { pattern: /downloadObjects/i, label: "downloadObjects() network fetch" },
];

// Known CVE / exploit fingerprints unrelated to a specific JS API name.
const EXPLOIT_SIGNATURES: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /\/Subtype\s*\/Image[\s\S]{0,200}\/Filter\s*\/CCITTFaxDecode/i,
    label: "CCITTFaxDecode image filter used in known crafted-image exploits",
  },
  {
    pattern: /BitsPerComponent\s+1[\s\S]{0,60}\/DecodeParms/i,
    label: "TIFF predictor pattern associated with CVE-2010-0188 (LibTIFF integer overflow)",
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function extractPdfDate(raw: string): string | null {
  const cleaned = raw.trim();
  return cleaned.length > 0 ? cleaned : null;
}

function extractMetadataField(content: string, field: string): string | null {
  // Matches /Author (Some Text) or /Author<hex or literal>
  const literalMatch = content.match(
    new RegExp(`/${field}\\s*\\(([^)]*(?:\\\\\\)[^)]*)*)\\)`, "i"),
  );
  if (literalMatch) {
    return extractPdfDate(literalMatch[1].replace(/\\([()\\])/g, "$1"));
  }
  const hexMatch = content.match(new RegExp(`/${field}\\s*<([0-9a-fA-F\\s]+)>`, "i"));
  if (hexMatch) {
    try {
      const hex = hexMatch[1].replace(/\s+/g, "");
      const buf = Buffer.from(hex, "hex");
      return extractPdfDate(buf.toString("utf16le").replace(/\u0000/g, ""));
    } catch {
      return null;
    }
  }
  return null;
}

interface PdfObject {
  id: string;
  objNum: number;
  genNum: number;
  dict: string;
  streamRaw: Buffer | null;
  streamText: string | null;
}

function parseObjects(raw: string, buffer: Buffer): Map<number, PdfObject> {
  const objects = new Map<number, PdfObject>();
  const objHeaderRegex = /(\d+)\s+(\d+)\s+obj\b/g;
  let headerMatch: RegExpExecArray | null;

  while ((headerMatch = objHeaderRegex.exec(raw)) !== null) {
    const objNum = parseInt(headerMatch[1], 10);
    const genNum = parseInt(headerMatch[2], 10);
    const bodyAbsStart = headerMatch.index + headerMatch[0].length;
    const endobjAbsIdx = raw.indexOf("endobj", bodyAbsStart);
    if (endobjAbsIdx === -1) continue;

    const body = raw.slice(bodyAbsStart, endobjAbsIdx);

    let streamRaw: Buffer | null = null;
    let streamText: string | null = null;

    const streamRelIdx = body.search(/\bstream\b/);
    if (streamRelIdx !== -1) {
      const absStreamKeywordIdx = bodyAbsStart + streamRelIdx;
      let absContentStart = absStreamKeywordIdx + "stream".length;
      if (raw[absContentStart] === "\r") absContentStart++;
      if (raw[absContentStart] === "\n") absContentStart++;

      const dict = body.slice(0, streamRelIdx);

      // Prefer an explicit /Length declaration when it is a direct integer
      // (not an indirect reference) — this avoids truncating binary streams
      // that happen to contain the literal bytes "endstream" inside them.
      let declaredEnd = -1;
      const lengthMatch = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
      if (lengthMatch) {
        const declaredLength = parseInt(lengthMatch[1], 10);
        const candidateEnd = absContentStart + declaredLength;
        // Sanity-check: the declared end should be followed shortly by "endstream".
        const nearby = raw.slice(candidateEnd, candidateEnd + 32);
        if (/^\s*endstream/.test(nearby)) {
          declaredEnd = candidateEnd;
        }
      }

      const absEndstreamIdx = declaredEnd !== -1 ? declaredEnd : raw.indexOf("endstream", absContentStart);
      if (absEndstreamIdx !== -1) {
        streamRaw = buffer.subarray(absContentStart, absEndstreamIdx);
        const isFlate = /\/Filter\s*(\[[^\]]*\/FlateDecode[^\]]*\]|\/FlateDecode)/i.test(dict);
        if (isFlate) {
          try {
            streamText = zlib.inflateSync(streamRaw).toString("latin1");
          } catch {
            try {
              streamText = zlib.inflateRawSync(streamRaw).toString("latin1");
            } catch {
              streamText = null;
            }
          }
        } else {
          streamText = streamRaw.toString("latin1");
        }
      }
    }

    const dictOnly = streamRelIdx !== -1 ? body.slice(0, streamRelIdx) : body;

    objects.set(objNum, {
      id: `${objNum} ${genNum} R`,
      objNum,
      genNum,
      dict: dictOnly,
      streamRaw,
      streamText,
    });
  }

  return objects;
}

function findUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s()<>'"\]}]+/gi) ?? [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;]+$/, ""))));
}

function findIps(text: string): string[] {
  const matches =
    text.match(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d{1,2})\.){3}(?:25[0-5]|2[0-4]\d|1?\d{1,2})\b/g) ?? [];
  // Filter obvious false positives like version-looking numbers or PDF object refs.
  return Array.from(new Set(matches)).filter((ip) => !ip.startsWith("0.") && !ip.endsWith(".0.0.0"));
}

// ---------------------------------------------------------------------------
// Main analysis
// ---------------------------------------------------------------------------

export function analyzePdfBuffer(buffer: Buffer, fileName: string): PdfAnalysisResult {
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const md5 = crypto.createHash("md5").update(buffer).digest("hex");
  const raw = buffer.toString("latin1");

  // --- Metadata -------------------------------------------------------
  const author = extractMetadataField(raw, "Author");
  const creator = extractMetadataField(raw, "Creator");
  const producer = extractMetadataField(raw, "Producer");
  const creationDate = extractMetadataField(raw, "CreationDate");
  const modDate = extractMetadataField(raw, "ModDate");

  const anomalies: string[] = [];
  if (!author && !creator && !producer) {
    anomalies.push("No author, creator, or producer metadata found — unusual for legitimately authored documents");
  }
  if (creationDate && modDate && modDate < creationDate) {
    anomalies.push("Modification date precedes creation date — indicates tampered or forged metadata");
  }
  if (producer && /pdfkit|unknown|null/i.test(producer)) {
    anomalies.push(`Producer field ("${producer}") is generic or suspicious, common in programmatically crafted malicious PDFs`);
  }
  if (!raw.includes("/Info") && (author || creator || producer)) {
    anomalies.push("Metadata fields present without a standard /Info dictionary reference");
  }

  // --- Objects ----------------------------------------------------------
  const objects = parseObjects(raw, buffer);
  const totalObjects = objects.size;
  const streamObjects = Array.from(objects.values()).filter((o) => o.streamRaw !== null).length;
  const isEncrypted = /\/Encrypt\s+\d+\s+\d+\s+R/.test(raw) || /\/Encrypt\s*<</.test(raw);

  const keywordHits: KeywordHit[] = STRUCTURAL_KEYWORDS.map(({ keyword, description }) => {
    const escaped = keyword.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&");
    const count = (raw.match(new RegExp(escaped, "g")) ?? []).length;
    return { keyword, count, description };
  }).filter((hit) => hit.count > 0);

  // --- JavaScript ---------------------------------------------------------
  const scripts: JavaScriptFinding[] = [];
  const seenScriptText = new Set<string>();

  for (const obj of objects.values()) {
    const hasJsMarker = /\/S\s*\/JavaScript/.test(obj.dict) || /\/JS\b/.test(obj.dict) || /\/JavaScript\b/.test(obj.dict);
    if (!hasJsMarker) continue;

    let scriptText: string | null = null;

    if (obj.streamText) {
      scriptText = obj.streamText;
    } else {
      const inlineMatch = obj.dict.match(/\/JS\s*\(([^)]*(?:\\\)[^)]*)*)\)/);
      if (inlineMatch) {
        scriptText = inlineMatch[1].replace(/\\([()\\])/g, "$1");
      } else {
        const refMatch = obj.dict.match(/\/JS\s+(\d+)\s+\d+\s+R/);
        if (refMatch) {
          const refObj = objects.get(parseInt(refMatch[1], 10));
          if (refObj?.streamText) scriptText = refObj.streamText;
        }
      }
    }

    if (!scriptText || scriptText.trim().length === 0) continue;
    if (seenScriptText.has(scriptText)) continue;
    seenScriptText.add(scriptText);

    const obfuscationIndicators = OBFUSCATION_PATTERNS.filter((p) => p.pattern.test(scriptText!)).map(
      (p) => p.label,
    );
    const suspiciousFunctions = SUSPICIOUS_FUNCTION_TO_CVE.filter((p) => p.pattern.test(scriptText!)).map(
      (p) => (p.cve ? `${p.label} (${p.cve})` : p.label),
    );

    scripts.push({
      objectId: obj.id,
      snippet: scriptText.slice(0, 1500),
      obfuscationIndicators,
      suspiciousFunctions,
    });
  }

  // --- IOCs ---------------------------------------------------------------
  const decodedStreamsText = Array.from(objects.values())
    .map((o) => o.streamText ?? "")
    .join("\n");
  const fullSearchText = `${raw}\n${decodedStreamsText}`;

  const urls = findUrls(fullSearchText);
  const ips = findIps(fullSearchText);

  const embeddedFiles: string[] = [];
  const embeddedFileRegex = /\/Type\s*\/Filespec[\s\S]{0,300}?\/F\s*\(([^)]*)\)/gi;
  let efMatch: RegExpExecArray | null;
  while ((efMatch = embeddedFileRegex.exec(raw)) !== null) {
    embeddedFiles.push(efMatch[1]);
  }
  if (embeddedFiles.length === 0) {
    const genericFRegex = /\/EmbeddedFile[\s\S]{0,300}?\/F\s*\(([^)]*)\)/gi;
    let genMatch: RegExpExecArray | null;
    while ((genMatch = genericFRegex.exec(raw)) !== null) {
      embeddedFiles.push(genMatch[1]);
    }
  }

  // --- Exploit indicators --------------------------------------------------
  const exploitIndicators = new Set<string>();
  for (const script of scripts) {
    for (const fn of script.suspiciousFunctions) exploitIndicators.add(fn);
  }
  for (const sig of EXPLOIT_SIGNATURES) {
    if (sig.pattern.test(raw)) exploitIndicators.add(sig.label);
  }
  if (keywordHits.some((h) => h.keyword === "/Launch")) {
    exploitIndicators.add("/Launch action present — can execute arbitrary external commands or files");
  }

  // --- Risk scoring ---------------------------------------------------------
  const factors: RiskFactor[] = [];

  const jsFound = scripts.length > 0;
  if (jsFound) {
    factors.push({ label: "Embedded JavaScript present", points: 20, severity: "medium" });
  }
  const totalObfuscation = scripts.reduce((acc, s) => acc + s.obfuscationIndicators.length, 0);
  if (totalObfuscation > 0) {
    factors.push({
      label: `Obfuscated/encoded JavaScript detected (${totalObfuscation} indicator${totalObfuscation > 1 ? "s" : ""})`,
      points: Math.min(30, totalObfuscation * 10),
      severity: "high",
    });
  }
  if (exploitIndicators.size > 0) {
    factors.push({
      label: `Known exploit function or signature match (${exploitIndicators.size})`,
      points: 35,
      severity: "critical",
    });
  }
  if (keywordHits.some((h) => h.keyword === "/OpenAction")) {
    factors.push({ label: "Automatic action on document open (/OpenAction)", points: 10, severity: "medium" });
  }
  if (keywordHits.some((h) => h.keyword === "/Launch")) {
    factors.push({ label: "/Launch action can execute external commands", points: 25, severity: "critical" });
  }
  if (embeddedFiles.length > 0) {
    factors.push({
      label: `Embedded file attachment(s) present (${embeddedFiles.length})`,
      points: 15,
      severity: "medium",
    });
  }
  if (urls.length > 0) {
    factors.push({ label: `Network URL(s) referenced in document (${urls.length})`, points: 8, severity: "low" });
  }
  if (ips.length > 0) {
    factors.push({ label: `Raw IP address(es) referenced (${ips.length})`, points: 8, severity: "low" });
  }
  if (keywordHits.some((h) => h.keyword === "/ObjStm")) {
    factors.push({
      label: "Compressed object streams present (can conceal objects from casual inspection)",
      points: 5,
      severity: "low",
    });
  }
  if (anomalies.length > 0) {
    factors.push({
      label: `Metadata anomalies detected (${anomalies.length})`,
      points: 5 * anomalies.length,
      severity: "low",
    });
  }
  if (isEncrypted) {
    factors.push({
      label: "Document is encrypted — can hinder inspection and be used to evade scanners",
      points: 10,
      severity: "medium",
    });
  }

  const rawScore = factors.reduce((acc, f) => acc + f.points, 0);
  const score = Math.max(0, Math.min(100, rawScore));

  let level: RiskLevel;
  if (score >= 75) level = "critical";
  else if (score >= 50) level = "high";
  else if (score >= 25) level = "medium";
  else level = "low";

  // --- Mitigations ------------------------------------------------------
  const mitigations: string[] = [
    "Do not open this file with a standard PDF reader unless in an isolated, sandboxed environment.",
    "Compute and check the file hash (SHA-256 / MD5 provided above) against threat intelligence sources such as VirusTotal.",
  ];
  if (jsFound) {
    mitigations.push("Disable JavaScript execution in your PDF reader's security settings by default.");
  }
  if (exploitIndicators.size > 0) {
    mitigations.push("Ensure PDF reader software is fully patched — this file matches known exploit function signatures tied to disclosed CVEs.");
  }
  if (keywordHits.some((h) => h.keyword === "/Launch")) {
    mitigations.push("Block or strip /Launch actions at the email/document gateway — they can execute arbitrary commands on open.");
  }
  if (embeddedFiles.length > 0) {
    mitigations.push("Do not extract or execute embedded file attachments without separate malware analysis.");
  }
  if (urls.length > 0 || ips.length > 0) {
    mitigations.push("Treat any referenced URLs/IPs as potential command-and-control or phishing infrastructure; do not visit them directly.");
  }
  mitigations.push("Report this file to your security team and preserve it in a quarantined location for further investigation.");

  return {
    fileSize: buffer.length,
    sha256,
    md5,
    metadata: { author, creator, producer, creationDate, modDate, anomalies },
    objectSummary: { totalObjects, streamObjects, isEncrypted, keywordHits },
    javascriptFindings: { found: jsFound, scripts },
    iocs: { urls, ips, embeddedFiles },
    exploitIndicators: Array.from(exploitIndicators),
    riskScore: { score, level, factors },
    mitigations,
  };
}
