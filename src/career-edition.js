// The game page opts into baseball at the module boundary so reading *any*
// slot, including an unselected old slot, uses the same migration. Importers
// of the original career APIs can still use the complete, synchronous story
// functions once their module graph resolves.
export const baseballEdition=globalThis.document?.documentElement?.dataset?.career==='baseball';
export const [arcs,dialogues]=baseballEdition?[null,null]:await Promise.all([
  import('./story-arcs.js'),import('./heroine-dialogues.js'),
]);
