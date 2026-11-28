export type PresentationTemplate = {
  id: string;
  name: string;
  description: string;
  colors: string[];
  preview: string;
};

export type PresentationSlideGroup = {
  section: string;
  slides: string[];
};

export function list(): PresentationTemplate[];
export function buildPresentation(
  templateId: string,
  data: unknown,
  options?: { outputPath?: string; slideFlow?: PresentationSlideGroup[] },
): Promise<string>;
export function buildFromProject(
  templateId: string,
  raw: unknown,
  options?: { outputPath?: string; slideFlow?: PresentationSlideGroup[] },
): Promise<string>;
