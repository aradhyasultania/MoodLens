// Settings that reach every page: the campus counseling number in "Get help
// now", and the anonymous counts for students who chose to share them.

(function () {
    const Store = window.MoodLensStore;

    function showCampus() {
        const { campus } = Store.settings();
        document.getElementById('campusHelp').hidden = !campus;
        document.getElementById('campusAdd').hidden = Boolean(campus);
        if (!campus) return;
        document.getElementById('campusNumber').textContent = campus;
        document.getElementById('campusCall').href = `tel:${campus.replace(/[^\d+]/g, '')}`;
    }

    // Two totals under a random id. No words, notes, topics or account.
    async function sendCounts() {
        const config = window.MOODLENS_ACCOUNTS;
        const { counts_id: id, counts_sent: sent } = Store.settings();
        const history = Store.history();
        const totals = { check_ins: history.length, words: Object.keys(Store.wordCounts(history)).length };
        const now = `${totals.check_ins}/${totals.words}`;
        if (!config || !id || !totals.check_ins || now === sent) return;
        try {
            const response = await fetch(`${config.url}/rest/v1/usage_counts`, {
                method: 'POST',
                headers: { apikey: config.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
                body: JSON.stringify({ anon_id: id, ...totals })
            });
            if (response.ok) Store.saveSettings({ counts_sent: now });
        } catch (error) {
            // Counts never get in the student's way.
            console.error('Could not send counts:', error);
        }
    }

    window.MoodLensSettings = { showCampus, sendCounts };
    window.addEventListener('moodlens:account', showCampus);
    showCampus();
    sendCounts();
})();
