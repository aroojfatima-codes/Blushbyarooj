import { plural } from '../linker/EntityRegistry';
import type { Tool } from '../linker/toolFactory';

const VERBS: [RegExp, string[]][] = [
  [/\b(cancel|stop|call off|mansookh|mansukh)\b|منسوخ/i, ['cancel']],
  [/\b(delete|remove|erase|hatao|hata do)\b|حذف|ہٹا/i, ['delete']],
  [/\b(change|update|edit|set|correct|replace|badlo|badal)\b|بدل|تبدیل/i, ['update']],
  [/\b(create|add|new|place|make|banao)\b|نیا|بنا/i, ['create']],
];
const MAX_TOOLS = 12;

/**
 * Maps a message to the few tools it could need, out of the ones the caller's role already allows.
 * It only makes the list shorter. It can never add a tool, so a wrong guess is not a security problem.
 */
export function routeIntent<T extends { tool: Tool }>(texts: string[], allowed: T[], synonyms: Record<string, string[]> = {}): T[] {
  const text = texts.join('\n').toLowerCase();
  const says = (word: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(text);
  const about = (t: Tool) => [t.entity.key, t.entity.key.replace(/_/g, ' '), plural(t.entity.key).replace(/_/g, ' '), ...(synonyms[t.entity.key] ?? [])].some(says);

  const verbs = new Set(VERBS.filter(([re]) => re.test(text)).flatMap(([, v]) => v));
  const usable = allowed.filter(({ tool }) => !tool.write || verbs.has(tool.permission));
  const named = usable.filter(({ tool }) => about(tool));
  // A public catalogue is always worth a look
  const extra = usable.filter((x) => !named.includes(x) && (named.length === 0 || (x.tool.entity.visibility === 'public' && !x.tool.write)));
  return [...named, ...extra].slice(0, MAX_TOOLS);
}
