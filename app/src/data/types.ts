export interface GameEntry {
  id: string;
  name: string;
  category: string;
  catLabel: string;
  description: string;
  kind: string;
  bestKey: string | null;
  legacyModule: string;
  /** Icon name from JS/icons.js, mapped by JS/game-icons.js. */
  icon: string;
}
