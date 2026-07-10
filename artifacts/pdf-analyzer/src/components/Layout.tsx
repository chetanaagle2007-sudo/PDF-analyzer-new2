import { Link, useLocation } from "wouter";
import { ShieldCheck, History, UploadCloud, Terminal, Activity } from "lucide-react";
import { useHealthCheck } from "@workspace/api-client-react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: health, isError } = useHealthCheck();

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b bg-card sticky top-0 z-30">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-primary hover:opacity-80 transition-opacity">
            <div className="w-8 h-8 rounded bg-primary text-primary-foreground flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-bold tracking-tight text-foreground">Aegis</span>
              <span className="text-[10px] font-mono font-bold tracking-widest text-muted-foreground uppercase">PDF Analyzer</span>
            </div>
          </Link>
          <nav className="flex items-center gap-1 font-mono text-sm">
            <Link 
              href="/" 
              className={`flex items-center gap-2 px-4 py-2 rounded-md font-bold transition-colors ${location === '/' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
            >
              <UploadCloud className="w-4 h-4" />
              Analyze
            </Link>
            <Link 
              href="/history" 
              className={`flex items-center gap-2 px-4 py-2 rounded-md font-bold transition-colors ${location === '/history' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
            >
              <History className="w-4 h-4" />
              History
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1 container mx-auto px-4 py-8 max-w-7xl">
        {children}
      </main>
      <footer className="border-t py-6 mt-12 bg-card">
        <div className="container mx-auto px-4 flex items-center justify-between text-muted-foreground font-mono text-xs">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              <span>Aegis Static Analysis Engine</span>
            </div>
            <div className="flex items-center gap-2 border-l pl-4 border-border">
              <Activity className="w-4 h-4" />
              <span className="flex items-center gap-1.5">
                Status: 
                {isError ? (
                  <span className="text-[hsl(var(--risk-critical))] font-bold">OFFLINE</span>
                ) : health?.status === 'ok' ? (
                  <span className="text-[hsl(var(--risk-low))] font-bold">ONLINE</span>
                ) : (
                  <span className="text-[hsl(var(--risk-medium))] font-bold">CONNECTING...</span>
                )}
              </span>
            </div>
          </div>
          <span>v1.0.4-stable</span>
        </div>
      </footer>
    </div>
  );
}
