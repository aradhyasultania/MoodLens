// Words page: the 30 library words. Each comes into focus once it's been used.

(function () {
    const { WORDS, CATEGORIES, still, $, shapeSVG, familyOf } = window.MoodLensWords;
    const Store = window.MoodLensStore;
    const LIBRARY = CATEGORIES.flatMap(c => Object.keys(WORDS).filter(w => WORDS[w].card && WORDS[w].card.category === c.id));
    const FILTERS = [
        { id: 'all', name: 'All', test: () => true },
        { id: 'used', name: 'Yours', test: (w) => used[w] },
        { id: 'new', name: 'Not yet', test: (w) => !used[w] },
        ...CATEGORIES.map(c => ({ ...c, test: (w) => WORDS[w].card.category === c.id }))
    ];
    let used = {};
    let filter = FILTERS[0];

    function tile(word) {
        const n = used[word];
        const times = !n ? 'Not used yet' : n === 1 ? 'Used once' : `Used ${n} times`;
        return `<button type="button" class="tile mood-${familyOf(word)}${n ? '' : ' unused'}" data-card="${word}" style="view-transition-name: word-${word.replace(/ /g, '-')}">
            <i>${shapeSVG(WORDS[word].shape)}</i><span><b>${word}</b><small>${times}</small></span></button>`;
    }

    function render() {
        used = Store.wordCounts(Store.history());
        $('#count').textContent = `${LIBRARY.filter(w => used[w]).length} of ${LIBRARY.length} words in focus`;
        $('#filters').innerHTML = FILTERS.map(f => `<button type="button" class="chip" data-filter="${f.id}" aria-pressed="${f === filter}">${f.name}</button>`).join('');
        const words = LIBRARY.filter(filter.test);
        $('#tiles').innerHTML = words.map(tile).join('') || '<p class="lead">None yet. Name a feeling and its word will land here.</p>';
    }

    $('#filters').addEventListener('click', (event) => {
        const chip = event.target.closest('.chip');
        if (!chip) return;
        filter = FILTERS.find(f => f.id === chip.dataset.filter);
        const update = () => {
            render();
            $(`[data-filter="${filter.id}"]`).focus({ preventScroll: true });
        };
        // Tiles that stay glide to their new place, where the browser can do it.
        if (document.startViewTransition && !still) document.startViewTransition(update);
        else update();
    });
    window.addEventListener('moodlens:account', render);
    render();
})();
