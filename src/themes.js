// Three colour choices a studio can pick for its dashboard and booking page.
export const THEMES = {
  gold: { label: 'Gold', accent: '#A8863F', light: '#F1E6CF', side: '#2A2118', bg: '#FBF6EC', border: '#E6DCC8' },
  rose: { label: 'Rose', accent: '#B5547A', light: '#F6E1E9', side: '#3A1F2B', bg: '#FDF5F8', border: '#EDD5DE' },
  ocean: { label: 'Ocean', accent: '#2F7F8F', light: '#D9EDF1', side: '#14303A', bg: '#F3FAFB', border: '#CFE3E8' },
};
export function applyTheme(key, { sidebar = true } = {}) {
  const t = THEMES[key] || THEMES.gold;
  const r = document.documentElement.style;
  r.setProperty('--pink-dark', t.accent);
  r.setProperty('--pink-light', t.light);
  r.setProperty('--border', t.border);
  if (sidebar) { r.setProperty('--sidebar', t.side); r.setProperty('--bg', t.bg); }
}
