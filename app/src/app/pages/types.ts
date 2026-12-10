export interface Page {
  el: HTMLElement;
  /** Runs after the element is attached to the document, e.g. to mount Phaser. */
  mounted?(): void;
  destroy(): void;
}
