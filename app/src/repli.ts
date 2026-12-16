// Le moteur copie ses données avec structuredClone : solution de repli si le
// moteur JavaScript du téléphone ne le fournit pas (les données sont du JSON).
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = (<T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T) as typeof structuredClone;
}
export {};
