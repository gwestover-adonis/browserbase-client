import { createContext, useContext } from "react";
import type { Project } from "./types";

interface ProjectContextValue {
  projects: Project[];
  selected: string | null;
  setSelected: (name: string) => void;
  isLoading: boolean;
  /** Why the project list could not be loaded, or null. */
  error: string | null;
  retry: () => void;
}

export const ProjectContext = createContext<ProjectContextValue | null>(null);

export function useProject() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error("useProject must be used within ProjectProvider");
  return ctx;
}
