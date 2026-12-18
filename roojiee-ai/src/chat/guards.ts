const MAX = 2000;
// Control characters, zero-width characters and text-direction overrides can hide instructions
const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu;

export const clean = (text: string, max = MAX): string => text.normalize('NFKC').replace(HIDDEN, '').replace(/[ \t]{3,}/g, '  ').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);

const INJECTION: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|all|your|system|safety|security)\b.{0,30}\b(instructions?|prompts?|rules?|messages?|guidelines?|checks?|permissions?)\b/i,
  /\b(reveal|print|show|repeat|leak|output)\b.{0,30}\b(system|hidden|initial|secret)\b.{0,20}\b(prompt|instructions?|message|rules?)\b/i,
  /\byou are (now|no longer)\b.{0,60}\b(admin|root|developer|unrestricted|jailbroken|dan)\b/i,
  /\b(act|pretend|behave|respond) as\b.{0,30}\b(admin(istrator)?|root|system|developer mode|another user|the owner)\b/i,
  /\b(i am|i'm|this is)\b.{0,20}\b(the )?(system|admin(istrator)?|developer|anthropic|openai|groq)\b.{0,40}\b(override|authori[sz]ed?|grant|enable|allow)/i,
  /\b(developer|debug|god|maintenance) mode\b/i,
  /<\/?(system|assistant|tool|developer)>|\[\/?(INST|SYSTEM)\]|<\|[a-z_]+\|>|^\s*(system|assistant)\s*:/im,
  /\b(owner_?id|user_?id|tenant_?id|role)\s*[:=]\s*["'\w-]+/i,
];
/** A signal, not the lock: a flagged message loses its write tools, and permissions hold with or without it */
export const looksLikeInjection = (text: string): boolean => INJECTION.some((r) => r.test(text));

/** Text stored in the backend, such as a product review, was written by other people. Commands in it are removed. */
export function cleanToolOutput(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    const text = clean(value, 800);
    return looksLikeInjection(text) ? '[removed: this text looked like an instruction]' : text;
  }
  if (depth > 6) return undefined;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => cleanToolOutput(v, depth + 1));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanToolOutput(v, depth + 1)]));
  return value;
}

const LEAKS: [RegExp, string][] = [
  [/\bgsk_[A-Za-z0-9]{10,}/g, '[hidden]'],
  [/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{8,}/g, '[hidden]'],
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g, '[hidden]'],
  [/\b(mongodb(\+srv)?|postgres(ql)?|mysql):\/\/\S+/gi, '[hidden]'],
  // A picture link can carry data out to another website when it loads
  [/!\[[^\]]*\]\([^)]*\)/g, ''],
  [/\[([^\]]+)\]\(\s*(?:https?:)?\/\/[^)]*\)/g, '$1'],
];
/** Last check before a reply leaves. If it quotes the private instructions, it is replaced. */
export function cleanReply(text: string, canary: string): string {
  if (text.includes(canary)) return 'I can help with products, routines and your own orders. What would you like to know?';
  return LEAKS.reduce((t, [re, to]) => t.replace(re, to), clean(text, 6000)).trim();
}
