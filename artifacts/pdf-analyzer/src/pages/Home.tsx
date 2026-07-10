import { useState } from "react";
import { AnalysisReport } from "@workspace/api-client-react";
import { FileUpload } from "@/components/FileUpload";
import { AnalysisReportView } from "@/components/AnalysisReportView";
import { Layout } from "@/components/Layout";
import { useQueryClient } from "@tanstack/react-query";
import { getListAnalysesQueryKey } from "@workspace/api-client-react";

export function Home() {
  const [currentReport, setCurrentReport] = useState<AnalysisReport | null>(null);
  const queryClient = useQueryClient();

  const handleAnalysisComplete = (report: AnalysisReport) => {
    setCurrentReport(report);
    // Invalidate history to make sure it's fresh when navigating away
    queryClient.invalidateQueries({ queryKey: getListAnalysesQueryKey() });
  };

  return (
    <Layout>
      {!currentReport ? (
        <div className="max-w-4xl mx-auto py-12 flex flex-col items-center">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold tracking-tight mb-4">Static PDF Analysis Engine</h1>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Analyze potentially malicious PDF files without executing them. Extracts JavaScript, structural anomalies, and embedded indicators of compromise.
            </p>
          </div>
          <FileUpload onAnalysisComplete={handleAnalysisComplete} />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex justify-end mb-4">
            <button 
              onClick={() => setCurrentReport(null)}
              className="text-sm font-mono text-muted-foreground hover:text-primary underline underline-offset-4"
            >
              ← Analyze another file
            </button>
          </div>
          <AnalysisReportView report={currentReport} />
        </div>
      )}
    </Layout>
  );
}
