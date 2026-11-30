import rawProjects from '@/data/projects.json';

export interface ProjectItem {
  id: string;
  name: string;
  repoUrl: string;
  description: string;
  status: string;
  tags: string[];
}

export const projectsData: ProjectItem[] = rawProjects;
