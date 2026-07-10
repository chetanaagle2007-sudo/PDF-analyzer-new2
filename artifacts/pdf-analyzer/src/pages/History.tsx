import { Layout } from "@/components/Layout";
import { useListAnalyses } from "@workspace/api-client-react";
import { Link } from "wouter";
import { formatBytes, formatDate, cn } from "@/lib/utils";
import { RiskLevel } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { FileSearch, Loader2, FileType } from "lucide-react";

const RISK_COLORS: Record<RiskLevel, string> = {
  critical: "text-risk-critical border-risk-critical",
  high: "text-risk-high border-risk-high",
  medium: "text-risk-medium border-risk-medium",
  low: "text-risk-low border-risk-low",
};

export function History() {
  const { data: analyses, isLoading, error } = useListAnalyses();

  return (
    <Layout>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">Analysis History</h1>
          <p className="text-muted-foreground">Previously scanned documents and their risk scores.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="py-24 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <div className="py-12 text-center border rounded-lg bg-destructive/10 text-destructive">
          <p>Failed to load analysis history.</p>
        </div>
      ) : !analyses || analyses.length === 0 ? (
        <div className="py-24 flex flex-col items-center justify-center text-center border-2 border-dashed rounded-lg bg-card/50">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
            <FileSearch className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-bold mb-2">No past analyses</h3>
          <p className="text-muted-foreground mb-6 max-w-sm">
            You haven't analyzed any PDF files yet. Upload a file to see it here.
          </p>
          <Link href="/" className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground shadow hover:bg-primary/90 h-9 px-4 py-2 font-mono">
            Analyze File
          </Link>
        </div>
      ) : (
        <div className="rounded-md border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="w-[300px]">File Name</TableHead>
                <TableHead>SHA256</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Risk Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {analyses.map((analysis) => (
                <TableRow key={analysis.id} className="group">
                  <TableCell className="font-medium">
                    <Link href={`/report/${analysis.id}`} className="flex items-center gap-2 hover:text-primary transition-colors">
                      <FileType className="w-4 h-4 text-muted-foreground" />
                      <span className="truncate max-w-[250px] block" title={analysis.fileName}>
                        {analysis.fileName}
                      </span>
                    </Link>
                    <div className="text-xs text-muted-foreground mt-1 font-mono">
                      {formatBytes(analysis.fileSize)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs text-muted-foreground truncate max-w-[150px] inline-block" title={analysis.sha256}>
                      {analysis.sha256}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {formatDate(analysis.analyzedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-3">
                      <span className="font-mono font-bold">{analysis.riskScore}</span>
                      <Badge variant="outline" className={cn(
                        "uppercase text-[10px] w-20 justify-center",
                        RISK_COLORS[analysis.riskLevel]
                      )}>
                        {analysis.riskLevel}
                      </Badge>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Layout>
  );
}
