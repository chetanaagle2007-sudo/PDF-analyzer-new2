import { useRoute, Link } from "wouter";
import { useGetAnalysis } from "@workspace/api-client-react";
import { Layout } from "@/components/Layout";
import { AnalysisReportView } from "@/components/AnalysisReportView";
import { Loader2, ArrowLeft, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Report() {
  const [, params] = useRoute("/report/:id");
  const id = parseInt(params?.id || "0", 10);

  const { data: report, isLoading, error } = useGetAnalysis(id);

  if (isLoading) {
    return (
      <Layout>
        <div className="py-32 flex flex-col items-center justify-center">
          <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
          <p className="text-muted-foreground font-mono">Loading report data...</p>
        </div>
      </Layout>
    );
  }

  if (error || !report) {
    return (
      <Layout>
        <div className="py-32 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mb-6 text-destructive">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Report Not Found</h2>
          <p className="text-muted-foreground mb-8 max-w-md">
            The analysis report you're looking for doesn't exist or could not be loaded.
          </p>
          <Link href="/history" className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground shadow hover:bg-primary/90 h-9 px-4 py-2 font-mono">
            Back to History
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mb-6">
        <Link href="/history" className="inline-flex items-center gap-2 text-sm font-mono text-muted-foreground hover:text-primary transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to History
        </Link>
      </div>
      <AnalysisReportView report={report} />
    </Layout>
  );
}
