import { useCallback, useEffect, useState, type ReactNode } from "react";
import { listProjects } from "./api";
import { getSelectedProject, setSelectedProject } from "./project-state";
import type { Project } from "./types";
import { ProjectContext } from "./use-project";

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelectedState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setSelected = useCallback((name: string) => {
    setSelectedProject(name); // before rendering: api.ts reads it synchronously
    setSelectedState(name);
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await listProjects();
      const stored = getSelectedProject();
      const initial = data.find((p) => p.name === stored) ?? data[0];
      setProjects(data);
      if (initial) setSelected(initial.name);
      else setError("The server has no projects configured.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load projects");
    } finally {
      setIsLoading(false);
    }
  }, [setSelected]);

  useEffect(() => {
    load();
  }, [load]);

  function retry() {
    setError(null);
    setIsLoading(true);
    load();
  }

  return (
    <ProjectContext.Provider
      value={{ projects, selected, setSelected, isLoading, error, retry }}
    >
      {children}
    </ProjectContext.Provider>
  );
}
