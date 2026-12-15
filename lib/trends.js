import { sb, must } from './supabase.js';
const get = async (u) => { const r = await fetch(u, { headers: { 'user-agent': 'escritorio-virtual/0.1' }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${u} ${r.status}`); return r; };
async function hn() {
  const ids = (await (await get('https://hacker-news.firebaseio.com/v0/topstories.json')).json()).slice(0, 12);
  const items = await Promise.all(ids.map((i) => get(`https://hacker-news.firebaseio.com/v0/item/${i}.json`).then((r) => r.json())));
  return items.filter((i) => i?.url && i.title).map((i) => ({ source: 'Hacker News', title: i.title, summary: `${i.score} pontos`, url: i.url }));
}
async function devto() {
  const a = await (await get('https://dev.to/api/articles?top=1&per_page=12')).json();
  return a.map((x) => ({ source: 'Dev.to', title: x.title, summary: (x.description || '').slice(0, 160), url: x.url }));
}
async function rss(url, source) {
  const xml = await (await get(url)).text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 8).map(([, b]) => {
    const g = (t) => (b.match(new RegExp(`<${t}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)) || [])[1]?.trim() || '';
    return { source, title: g('title'), summary: g('description').replace(/<[^>]+>/g, '').slice(0, 160), url: g('link') };
  }).filter((i) => i.url && i.title);
}
// Código puro, zero tokens. Guarda no cache só links reais ainda não vistos.
export async function refreshTrends() {
  const res = await Promise.allSettled([hn(), devto(), rss('https://css-tricks.com/feed/', 'CSS-Tricks'), rss('https://www.smashingmagazine.com/feed/', 'Smashing Magazine')]);
  const items = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (items.length) await must(sb().from('trend_cache').upsert(items, { onConflict: 'url', ignoreDuplicates: true }));
  return items.length;
}
export const nextUnevaluated = async () => (await must(sb().from('trend_cache').select('*').eq('evaluated', false).order('fetched_at', { ascending: false }).limit(1)))[0] || null;
export const markEvaluated = (url) => must(sb().from('trend_cache').update({ evaluated: true }).eq('url', url));
