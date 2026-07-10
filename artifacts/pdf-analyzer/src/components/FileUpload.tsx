import { useState, useCallback, useRef } from "react";
import { UploadCloud, FileType2, AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAnalyzePdf } from "@workspace/api-client-react";
import { AnalysisReport } from "@workspace/api-client-react";

interface FileUploadProps {
  onAnalysisComplete: (report: AnalysisReport) => void;
}

export function FileUpload({ onAnalysisComplete }: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const analyzeMutation = useAnalyzePdf({
    mutation: {
      onSuccess: (data) => {
        toast({
          title: "Analysis Complete",
          description: `Successfully analyzed ${data.fileName}`,
        });
        onAnalysisComplete(data);
      },
      onError: (error) => {
        toast({
          title: "Analysis Failed",
          description:
            (error.data && typeof error.data === "object" && "error" in error.data
              ? String((error.data as { error?: string }).error)
              : error.message) || "An unexpected error occurred during analysis.",
          variant: "destructive",
        });
        setFile(null); // Reset to allow retry
      },
    }
  });

  const handleFile = useCallback((selectedFile: File) => {
    if (selectedFile.type !== "application/pdf" && !selectedFile.name.toLowerCase().endsWith('.pdf')) {
      toast({
        title: "Invalid file type",
        description: "Please upload a PDF file.",
        variant: "destructive",
      });
      return;
    }

    setFile(selectedFile);
    analyzeMutation.mutate({ data: { file: selectedFile } });
  }, [analyzeMutation, toast]);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  }, [handleFile]);

  if (file && analyzeMutation.isPending) {
    return (
      <div className="w-full max-w-2xl mx-auto mt-12 p-8 md:p-12 rounded-lg border-2 border-primary bg-card/50 shadow-xl flex flex-col items-center justify-center space-y-6 animate-pulse">
        <div className="relative">
          <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl animate-pulse"></div>
          <Loader2 className="w-16 h-16 text-primary animate-spin relative z-10" />
        </div>
        <div className="text-center space-y-2">
          <h3 className="font-bold text-xl">Analyzing {file.name}</h3>
          <p className="text-muted-foreground font-mono text-sm">
            Extracting metadata, parsing streams, and scanning for anomalies...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl mx-auto mt-12">
      <div
        className={cn(
          "relative group p-12 flex flex-col items-center justify-center border-2 border-dashed rounded-lg transition-all cursor-pointer overflow-hidden",
          isDragging 
            ? "border-primary bg-primary/5 scale-[1.02]" 
            : "border-border bg-card hover:border-primary/50 hover:bg-muted/50"
        )}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-[0.03] pointer-events-none"></div>
        <input 
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept=".pdf,application/pdf"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              handleFile(e.target.files[0]);
            }
          }}
        />
        
        <div className="bg-primary/10 p-4 rounded-full mb-6 group-hover:scale-110 transition-transform">
          <FileType2 className="w-10 h-10 text-primary" />
        </div>
        
        <h3 className="text-xl font-bold mb-2">Upload suspicious PDF</h3>
        <p className="text-muted-foreground text-center max-w-sm mb-6">
          Drag and drop a PDF file here, or click to browse. Safe to upload malicious samples; files are not executed.
        </p>
        
        <div className="flex items-center gap-2 text-xs font-mono text-amber-600 bg-amber-500/10 px-3 py-1.5 rounded text-left">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Maximum file size: 50MB</span>
        </div>
      </div>
    </div>
  );
}
