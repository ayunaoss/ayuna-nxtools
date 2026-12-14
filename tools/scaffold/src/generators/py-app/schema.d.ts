export interface PyAppGeneratorSchema {
  repoNamespace: string;
  name: string;
  authorName: string;
  authorEmail: string;
  license?: string;
  summary?: string;
}
