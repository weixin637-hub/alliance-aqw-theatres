type Child = Node | string | false | undefined;
/** Builds an element. Text always goes in as plain text, never as HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> & { attrs?: Record<string, string> } = {}, ...children: Child[]) {
  const { attrs, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  for (const [k, v] of Object.entries(attrs ?? {})) node.setAttribute(k, v);
  node.append(...children.filter((c): c is Node | string => c !== undefined && c !== false));
  return node;
}
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const button = (label: string, onclick: () => void, className = '') => el('button', { type: 'button', textContent: label, onclick, className });

/** Calls the server. Throws an Error with words fit to show. */
export async function api<T = Record<string, unknown>>(path: string, body?: object): Promise<T> {
  let reply: Response;
  try {
    reply = await fetch(`/api/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Drive-In': '1' }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new Error('The site can’t be reached. Check your connection and try again.');
  }
  const data = (await reply.json().catch(() => ({}))) as T & { error?: string };
  if (!reply.ok) throw new Error(data.error ?? 'Something went wrong. Try again in a moment.');
  return data;
}

/** A window over the world. Esc and a click outside both close it. */
export function openDialog(title: string, ...content: Child[]) {
  const box = el('dialog', { className: 'panel', attrs: { 'aria-label': title } });
  const close = button('Close', () => box.close(), 'quiet');
  box.append(el('header', {}, el('h2', { textContent: title }), close), ...content.filter((c): c is Node => c instanceof Node));
  box.addEventListener('click', (e) => e.target === box && box.close());
  box.addEventListener('close', () => box.remove());
  // Typing in a window must not walk the avatar.
  box.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(box);
  box.showModal();
  return box;
}
export const pictureUrl = (pic: string) => (pic ? `https://cdn.discordapp.com/avatars/${pic}.webp?size=64` : '');
