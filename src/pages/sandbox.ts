import { parseProgram } from '../engine';
import { loadSavedProgram, mountEditor } from '../editor/editor';
import { EXAMPLES } from '../examples';
import type { Page } from './page';

const STORAGE_KEY = 'llt.sandbox.v1';

export function sandboxPage(root: HTMLElement): Page {
  const editor = mountEditor(root, {
    initial: loadSavedProgram(STORAGE_KEY) ?? parseProgram(EXAMPLES[0].source),
    storageKey: STORAGE_KEY,
    fileTools: true,
  });
  return { destroy: () => editor.destroy() };
}
