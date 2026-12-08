// Applies the chosen theme before the first paint. A separate file: the security policy forbids
// inline scripts.
(() => {
  const root = document.documentElement;
  // Browser bar: the light shade of each accent in global.css, whatever the appearance.
  const BAR = { indigo: '#4338ca', violet: '#7e22ce', teal: '#115e59', orange: '#9a3412' };

  window.applyTheme = ({ mode = 'auto', accent = 'indigo' }) => {
    root.dataset.mode = mode;
    root.dataset.accent = accent;
    document.querySelector('meta[name="theme-color"]').content = BAR[accent] ?? BAR.indigo;
  };

  try {
    window.applyTheme(JSON.parse(localStorage.getItem('effleure.theme') ?? '{}'));
  } catch {
    window.applyTheme({});
  }
})();
