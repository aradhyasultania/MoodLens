// Makes the main tabs open at once: their pages are fetched ahead of time, and a
// tapped tab is marked before the next page arrives.

(function () {
    const tabs = () => [...document.querySelectorAll('.tabs a')];

    // Everything here can be kept by the browser, so on later pages this costs nothing.
    async function fetchAhead() {
        if (navigator.connection && navigator.connection.saveData) return;
        const seen = new Set();
        for (const tab of tabs()) {
            if (tab.hasAttribute('aria-current')) continue;
            const page = await (await fetch(tab.href, { priority: 'low' })).text();
            const files = [...page.matchAll(/(?:src|href)="(\/[^"]+\?v=[^"]+)"/g)].map(m => m[1]);
            await Promise.all(files.filter(f => !seen.has(f) && seen.add(f)).map(f => fetch(f, { priority: 'low' })));
        }
    }
    window.addEventListener('load', () => setTimeout(() => fetchAhead().catch(() => {}), 1200));

    const root = document.documentElement;
    document.addEventListener('click', (event) => {
        if (event.target.closest && event.target.closest('a[href$="/check-in#start"]')) root.classList.add('to-check-in');
    });
    window.addEventListener('pageshow', () => root.classList.remove('to-check-in'));

    let was = null;
    let timer = 0;
    document.addEventListener('click', (event) => {
        const tab = event.target.closest && event.target.closest('.tabs a');
        if (!tab || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
        // If the page is already here, its own marker slides over instead.
        clearTimeout(timer);
        timer = setTimeout(() => {
            was = was || tabs().find(t => t.hasAttribute('aria-current')) || tab;
            tabs().forEach(t => t.removeAttribute('aria-current'));
            tab.setAttribute('aria-current', 'page');
        }, 120);
    });
    // Coming back with the browser's Back button shows this page as it was left.
    window.addEventListener('pageshow', (event) => {
        clearTimeout(timer);
        if (!event.persisted || !was) return;
        tabs().forEach(t => t.removeAttribute('aria-current'));
        was.setAttribute('aria-current', 'page');
        was = null;
    });
})();
