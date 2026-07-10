import { AnalysisReport, RiskLevel } from "@workspace/api-client-react";
import { formatBytes, formatDate, cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShieldAlert, Info, ShieldCheck, Bug, Search, FileCode2, Link as LinkIcon, Download, AlertTriangle } from "lucide-react";

interface Props {
  report: AnalysisReport;
}

const RISK_COLORS: Record<RiskLevel, string> = {
  critical: "text-risk-critical border-risk-critical",
  high: "text-risk-high border-risk-high",
  medium: "text-risk-medium border-risk-medium",
  low: "text-risk-low border-risk-low",
};

const RISK_BG_COLORS: Record<RiskLevel, string> = {
  critical: "bg-risk-critical/10",
  high: "bg-risk-high/10",
  medium: "bg-risk-medium/10",
  low: "bg-risk-low/10",
};

export function AnalysisReportView({ report }: Props) {
  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2 flex items-center gap-3">
            {report.fileName}
          </h1>
          <div className="flex flex-wrap gap-4 text-sm font-mono text-muted-foreground">
            <span className="flex items-center gap-1">
              <Download className="w-4 h-4" /> {formatBytes(report.fileSize)}
            </span>
            <span>•</span>
            <span>{formatDate(report.analyzedAt)}</span>
            <span>•</span>
            <span className="truncate" title={report.sha256}>SHA256: {report.sha256.substring(0, 16)}...</span>
          </div>
        </div>

        <Card className={cn(
          "shrink-0 min-w-[200px] border-2", 
          RISK_COLORS[report.riskScore.level],
          RISK_BG_COLORS[report.riskScore.level]
        )}>
          <CardContent className="p-6 flex flex-col items-center justify-center h-full">
            <div className="text-sm font-mono font-bold uppercase tracking-wider mb-1">
              Risk Score
            </div>
            <div className="text-5xl font-black mb-1">
              {report.riskScore.score}
            </div>
            <Badge variant="outline" className={cn(
              "uppercase font-black text-xs border-current",
              RISK_COLORS[report.riskScore.level]
            )}>
              {report.riskScore.level}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid w-full grid-cols-4 lg:w-[600px] mb-8">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="structure">Structure</TabsTrigger>
          <TabsTrigger value="javascript" className={cn(report.javascriptFindings.found && "text-risk-high")}>
            JavaScript {report.javascriptFindings.found && "(!)"}
          </TabsTrigger>
          <TabsTrigger value="iocs">Indicators</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Risk Factors */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5" /> Risk Factors
                </CardTitle>
                <CardDescription>Factors contributing to the final score</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.riskScore.factors.length > 0 ? (
                  report.riskScore.factors.map((factor, idx) => (
                    <div key={idx} className="flex items-start justify-between p-3 rounded bg-muted/50 border">
                      <div>
                        <div className="font-semibold text-sm">{factor.label}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold">+{factor.points}</span>
                        <Badge variant="outline" className={cn("text-[10px] uppercase", RISK_COLORS[factor.severity])}>
                          {factor.severity}
                        </Badge>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-muted-foreground flex flex-col items-center">
                    <ShieldCheck className="w-8 h-8 mb-2 text-green-500" />
                    <p>No significant risk factors identified.</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Metadata & Anomalies */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Info className="w-5 h-5" /> Metadata
                </CardTitle>
                <CardDescription>Document properties and anomalies</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-1 gap-y-4 text-sm font-mono">
                  <div className="grid grid-cols-3">
                    <dt className="text-muted-foreground">Author</dt>
                    <dd className="col-span-2">{report.metadata.author || <span className="opacity-50">N/A</span>}</dd>
                  </div>
                  <div className="grid grid-cols-3">
                    <dt className="text-muted-foreground">Creator</dt>
                    <dd className="col-span-2">{report.metadata.creator || <span className="opacity-50">N/A</span>}</dd>
                  </div>
                  <div className="grid grid-cols-3">
                    <dt className="text-muted-foreground">Producer</dt>
                    <dd className="col-span-2">{report.metadata.producer || <span className="opacity-50">N/A</span>}</dd>
                  </div>
                  <div className="grid grid-cols-3">
                    <dt className="text-muted-foreground">Created</dt>
                    <dd className="col-span-2">{report.metadata.creationDate || <span className="opacity-50">N/A</span>}</dd>
                  </div>
                </dl>

                {report.metadata.anomalies.length > 0 && (
                  <div className="mt-6 pt-6 border-t">
                    <h4 className="font-bold text-sm mb-3 flex items-center gap-2 text-risk-medium">
                      <AlertTriangle className="w-4 h-4" /> Metadata Anomalies
                    </h4>
                    <ul className="space-y-2">
                      {report.metadata.anomalies.map((anomaly, idx) => (
                        <li key={idx} className="text-sm font-mono bg-muted/50 p-2 rounded border">
                          {anomaly}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Mitigations */}
          {report.mitigations.length > 0 && (
            <Card className="border-risk-low">
              <CardHeader className="bg-risk-low/5 pb-4">
                <CardTitle className="flex items-center gap-2 text-risk-low">
                  <ShieldCheck className="w-5 h-5" /> Recommended Mitigations
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <ul className="list-disc list-inside space-y-2 pl-4 text-sm">
                  {report.mitigations.map((mitigation, idx) => (
                    <li key={idx}>{mitigation}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="structure" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <Card>
              <CardContent className="pt-6">
                <div className="text-sm font-mono text-muted-foreground mb-2">Total Objects</div>
                <div className="text-3xl font-bold">{report.objectSummary.totalObjects}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-sm font-mono text-muted-foreground mb-2">Stream Objects</div>
                <div className="text-3xl font-bold">{report.objectSummary.streamObjects}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-sm font-mono text-muted-foreground mb-2">Encryption</div>
                <div className="text-3xl font-bold">
                  {report.objectSummary.isEncrypted ? (
                    <span className="text-risk-high">Yes</span>
                  ) : (
                    <span className="text-muted-foreground">No</span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Search className="w-5 h-5" /> Keyword Hits
              </CardTitle>
              <CardDescription>Suspicious PDF object keywords and commands</CardDescription>
            </CardHeader>
            <CardContent>
              {report.objectSummary.keywordHits.length > 0 ? (
                <div className="space-y-4">
                  {report.objectSummary.keywordHits.map((hit, idx) => (
                    <div key={idx} className="flex flex-col md:flex-row md:items-center justify-between p-4 border rounded-lg bg-card gap-4">
                      <div>
                        <div className="font-mono font-bold text-risk-high">{hit.keyword}</div>
                        <div className="text-sm text-muted-foreground mt-1">{hit.description}</div>
                      </div>
                      <Badge variant="secondary" className="w-fit font-mono text-sm px-3 py-1">
                        Count: {hit.count}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-sm py-4">No suspicious keywords found in the document structure.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="javascript" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileCode2 className="w-5 h-5" /> Embedded JavaScript
              </CardTitle>
              <CardDescription>Extracted scripts and obfuscation analysis</CardDescription>
            </CardHeader>
            <CardContent>
              {!report.javascriptFindings.found ? (
                <div className="text-center py-12 text-muted-foreground border-2 border-dashed rounded-lg">
                  <ShieldCheck className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No JavaScript embedded in this document.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {report.javascriptFindings.scripts.map((script, idx) => (
                    <div key={idx} className="border rounded-lg overflow-hidden border-risk-medium">
                      <div className="bg-risk-medium/10 p-3 border-b border-risk-medium/30 flex justify-between items-center">
                        <span className="font-mono font-bold text-sm">Object ID: {script.objectId}</span>
                      </div>
                      
                      {script.suspiciousFunctions.length > 0 && (
                        <div className="p-3 bg-muted/30 border-b">
                          <div className="text-xs font-bold mb-2 uppercase text-muted-foreground">Suspicious Functions</div>
                          <div className="flex flex-wrap gap-2">
                            {script.suspiciousFunctions.map((fn, i) => (
                              <Badge key={i} variant="destructive" className="font-mono text-[10px]">{fn}</Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {script.obfuscationIndicators.length > 0 && (
                        <div className="p-3 bg-muted/30 border-b">
                          <div className="text-xs font-bold mb-2 uppercase text-muted-foreground">Obfuscation Indicators</div>
                          <ul className="list-disc list-inside text-sm text-risk-medium font-mono">
                            {script.obfuscationIndicators.map((ind, i) => (
                              <li key={i}>{ind}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="p-4 bg-[#1e1e2e] text-[#cdd6f4] font-mono text-sm overflow-x-auto">
                        <pre><code>{script.snippet}</code></pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="iocs" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <LinkIcon className="w-5 h-5" /> Network Indicators
                </CardTitle>
                <CardDescription>URLs and IP addresses found in the file</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="font-bold text-sm mb-3 flex items-center justify-between">
                    URLs <Badge variant="secondary">{report.iocs.urls.length}</Badge>
                  </h4>
                  {report.iocs.urls.length > 0 ? (
                    <ul className="space-y-2">
                      {report.iocs.urls.map((url, idx) => (
                        <li key={idx} className="font-mono text-xs bg-muted p-2 rounded break-all border text-risk-medium">
                          {url.replace(/^http/, 'hXXp')} {/* Defang */}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">None found</p>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-sm mb-3 flex items-center justify-between">
                    IP Addresses <Badge variant="secondary">{report.iocs.ips.length}</Badge>
                  </h4>
                  {report.iocs.ips.length > 0 ? (
                    <ul className="space-y-2">
                      {report.iocs.ips.map((ip, idx) => (
                        <li key={idx} className="font-mono text-xs bg-muted p-2 rounded border">
                          {ip}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">None found</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bug className="w-5 h-5" /> Exploits & Payloads
                </CardTitle>
                <CardDescription>Known exploit signatures and embedded files</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="font-bold text-sm mb-3 flex items-center justify-between">
                    Exploit Indicators <Badge variant="secondary">{report.exploitIndicators.length}</Badge>
                  </h4>
                  {report.exploitIndicators.length > 0 ? (
                    <ul className="space-y-2">
                      {report.exploitIndicators.map((exp, idx) => (
                        <li key={idx} className="font-mono text-xs bg-risk-high/10 border border-risk-high/30 text-risk-high p-2 rounded">
                          {exp}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">None found</p>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-sm mb-3 flex items-center justify-between">
                    Embedded Files <Badge variant="secondary">{report.iocs.embeddedFiles.length}</Badge>
                  </h4>
                  {report.iocs.embeddedFiles.length > 0 ? (
                    <ul className="space-y-2">
                      {report.iocs.embeddedFiles.map((file, idx) => (
                        <li key={idx} className="font-mono text-xs bg-muted p-2 rounded border">
                          {file}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">None found</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
