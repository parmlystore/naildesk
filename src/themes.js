// Three colour choices a studio can pick for its dashboard and booking page.
export const THEMES = {
  gold: { label: 'Gold', accent: '#A8863F', light: '#F1E6CF', side: '#2A2118', bg: '#FBF6EC', border: '#E6DCC8' },
  rose: { label: 'Rose', accent: '#B5547A', light: '#F6E1E9', side: '#3A1F2B', bg: '#FDF5F8', border: '#EDD5DE' },
  ocean: { label: 'Ocean', accent: '#2F7F8F', light: '#D9EDF1', side: '#14303A', bg: '#F3FAFB', border: '#CFE3E8' },
  sage: { label: 'Sage', accent: '#5E8A64', light: '#E0EDE1', side: '#1F2E22', bg: '#F5FAF5', border: '#D3E2D4' },
  lavender: { label: 'Lavender', accent: '#7C6BB5', light: '#E8E3F5', side: '#272041', bg: '#F8F6FD', border: '#DDD7EE' },
  coral: { label: 'Coral', accent: '#D1664A', light: '#F9E3DC', side: '#3B1F18', bg: '#FEF6F3', border: '#EFD6CD' },
  navy: { label: 'Navy', accent: '#3E5C9A', light: '#DDE5F4', side: '#17223B', bg: '#F5F8FD', border: '#D0DAEC' },
  mocha: { label: 'Mocha', accent: '#8B6B55', light: '#EDE2DA', side: '#2B211C', bg: '#FAF6F3', border: '#E3D6CC' },
};
export function applyTheme(key, { sidebar = true } = {}) {
  const t = THEMES[key] || THEMES.gold;
  const r = document.documentElement.style;
  r.setProperty('--pink-dark', t.accent);
  r.setProperty('--pink-light', t.light);
  r.setProperty('--border', t.border);
  if (sidebar) { r.setProperty('--sidebar', t.side); r.setProperty('--bg', t.bg); }
}
