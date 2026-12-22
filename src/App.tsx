import { SessionsPage } from "@/components/sessions/SessionsPage";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ProjectProvider } from "@/lib/project-provider";
import { useProject } from "@/lib/use-project";

function AppContent() {
  const { selected, isLoading, error, retry } = useProject();

  return (
    <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
      <Header />
      <main className="flex-1 overflow-hidden container mx-auto px-4 py-6">
        {selected ? (
          <SessionsPage key={selected} />
        ) : isLoading ? (
          <div className="flex justify-center p-8"><Spinner className="size-6" /></div>
        ) : (
          <div role="alert" className="mx-auto max-w-md space-y-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm">
            <p className="font-medium text-destructive">Couldn't load your projects</p>
            <p className="text-muted-foreground">
              {error} Check that the API server is running (<code>npm run dev</code>).
            </p>
            <Button variant="outline" size="sm" onClick={retry}>Try again</Button>
          </div>
        )}
      </main>
    </div>
  );
}

function App() {
  return (
    <ProjectProvider>
      <TooltipProvider>
        <AppContent />
      </TooltipProvider>
    </ProjectProvider>
  );
}

export default App;
