// Light or dark mode, chosen with the button in the top right corner. Loaded in <head> before
// anything is drawn, so that a dark page never flashes white first. A plain file rather than part
// of the app, because the home page has no other JavaScript.
(() => {
	const KEY = 'theme';
	const root = document.documentElement;

	function apply() {
		let theme;
		try {
			theme = localStorage.getItem(KEY);
		} catch {
			// Storage is blocked. The button still works, for this page only.
		}
		root.dataset.theme = theme === 'dark' ? 'dark' : 'light';
	}

	apply();
	// After going back, and when the theme is changed in another tab.
	addEventListener('pageshow', (event) => event.persisted && apply());
	addEventListener('storage', apply);

	document.addEventListener('click', (event) => {
		if (!event.target.closest('.theme-toggle')) return;
		const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
		root.dataset.theme = theme;
		try {
			localStorage.setItem(KEY, theme);
		} catch {
			// See above.
		}
	});
})();
