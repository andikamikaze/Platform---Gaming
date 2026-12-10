export interface GameEntry {
  id: string;
  name: string;
  category: string;
  catLabel: string;
  description: string;
  kind: string;
  bestKey: string | null;
  legacyModule: string;
}
