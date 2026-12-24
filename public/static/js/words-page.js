// Words page: every word MoodLens has, by mood. Each comes into focus once it's been used.

(function () {
    const { WORDS, MOODS, still, $, shapeSVG, colourOf } = window.MoodLensWords;
    const Store = window.MoodLensStore;
    const LIBRARY = Object.keys(WORDS);
    const FILTERS = [
        { id: 'all', name: 'All', test: () => true },
        { id: 'used', name: 'Yours', test: (w) => used[w] },
        ...MOODS.map(m => ({ id: m.mood, name: m.label, test: (w) => WORDS[w].mood === m.mood }))
    ];
    let used = {};
    let filter = FILTERS[0];
    let gliding = null;

    function tile(word) {
        const n = used[word];
        const times = !n ? 'Not used yet' : n === 1 ? 'Used once' : `Used ${n} times`;
        return `<button type="button" class="tile mood-${colourOf(word)}${n ? '' : ' unused'}" data-card="${word}" style="--glide: word-${word.replace(/ /g, '-')}">
            <i>${shapeSVG(WORDS[word].shape)}</i><span><b>${word}</b><small>${times}</small></span></button>`;
    }

    $('#filters').innerHTML = FILTERS.map(f => `<button type="button" class="chip" data-filter="${f.id}">${f.name}</button>`).join('');

    function render() {
        used = Store.wordCounts(Store.history());
        $('#count').textContent = `${LIBRARY.filter(w => used[w]).length} of ${LIBRARY.length} words in focus`;
        document.querySelectorAll('#filters .chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.filter === filter.id));
        $('#tiles').innerHTML = MOODS.map(m => {
            const words = LIBRARY.filter(w => WORDS[w].mood === m.mood && filter.test(w));
            return words.length ? `<section class="word-group"><h2 class="section-title">${m.label}</h2><div class="tiles">${words.map(tile).join('')}</div></section>` : '';
        }).join('') || '<p class="lead">None yet. Name a feeling and its word will land here.</p>';
    }

    $('#filters').addEventListener('click', (event) => {
        const chip = event.target.closest('.chip');
        if (!chip) return;
        filter = FILTERS.find(f => f.id === chip.dataset.filter);
        const update = () => {
            render();
            const chosen = $(`[data-filter="${filter.id}"]`);
            chosen.focus({ preventScroll: true });
            // On a phone the filters are one row to swipe along.
            const row = $('#filters');
            row.scrollTo({ left: chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' });
        };
        // Tiles that stay glide to their new place, where the browser can do it.
        if (document.startViewTransition && !still && !matchMedia('(pointer: coarse)').matches) {
            const tiles = $('#tiles');
            tiles.classList.add('gliding');
            const glide = gliding = document.startViewTransition(update);
            glide.finished.finally(() => { if (glide === gliding) tiles.classList.remove('gliding'); });
        } else update();
    });
    window.addEventListener('moodlens:account', render);
    render();
})();
