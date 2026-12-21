// Runs before anything is drawn, so that someone who chose light or dark never sees the other one first.
try { const t = localStorage.getItem('theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch { /* storage is off */ }
