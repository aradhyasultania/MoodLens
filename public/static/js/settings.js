// Settings that reach every page: the campus counseling number in "Get help
// now", the anonymous counts for students who chose to share them, and the site
// totals (how many check-ins were started, finished and so on).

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

    // Kept apart from the other settings so it outlasts signing in or out and
    // "Delete everything": someone who asked not to be counted stays uncounted.
    const UNCOUNTED_KEY = 'moodlens_uncounted';
    const isCounted = () => localStorage.getItem(UNCOUNTED_KEY) === null;
    function setCounted(on) {
        if (on) localStorage.removeItem(UNCOUNTED_KEY);
        else localStorage.setItem(UNCOUNTED_KEY, '1');
    }

    // Add one to a site total. Only the step's name is sent: see count_step in supabase/moodlens.sql.
    async function countStep(step) {
        const config = window.MOODLENS_ACCOUNTS;
        if (!window.MOODLENS_COUNTING || !config || !isCounted()) return;
        try {
            await fetch(`${config.url}/rest/v1/rpc/count_step`, {
                method: 'POST',
                headers: { apikey: config.key, 'Content-Type': 'application/json' },
                body: JSON.stringify({ step_name: step }),
                keepalive: true
            });
        } catch (error) {
            console.error('Could not count a step:', error);
        }
    }

    // An answer to "What's one thing you'd change?". Only the text is sent, never who is signed
    // in: see send_feedback in supabase/moodlens.sql. Returns whether it was saved.
    async function sendFeedback(note) {
        // Previews and local copies don't add to the real list.
        if (!window.MOODLENS_COUNTING) return true;
        const config = window.MOODLENS_ACCOUNTS;
        try {
            const response = await fetch(`${config.url}/rest/v1/rpc/send_feedback`, {
                method: 'POST',
                headers: { apikey: config.key, 'Content-Type': 'application/json' },
                body: JSON.stringify({ note })
            });
            return response.ok && await response.json() === true;
        } catch (error) {
            console.error('Could not send feedback:', error);
            return false;
        }
    }

    // A check-in was just saved: count it, and whether it's someone's first or a return.
    function countCheckIn(step) {
        countStep(step);
        Store.milestones(Store.history()).forEach(countStep);
    }

    // `question` is action or later: see ask.js.
    const countAnswer = (question, value) => countStep(`${question}_${{ 1: 'yes', 0.5: 'little', 0: 'no' }[value]}`);

    // Ask once, before a check-in starts, if AI may read what they write. Nothing is
    // sent without a yes, and closing the question counts as a no. Then carry on.
    function askAi(carryOn) {
        const sheet = document.getElementById('aiAsk');
        if (!sheet || Store.ai() !== undefined) return carryOn();
        document.getElementById('aiAskAccount').hidden = !Store.account();
        sheet.returnValue = '';
        sheet.addEventListener('close', () => {
            Store.saveAi(sheet.returnValue === 'yes');
            carryOn();
        }, { once: true });
        sheet.showModal();
    }

    // Vercel Web Analytics: page views, without cookies. Only the page's path is sent.
    function countVisit() {
        if (!window.MOODLENS_COUNTING || !isCounted()) return;
        window.va = (...args) => (window.vaq = window.vaq || []).push(args);
        window.va('beforeSend', (event) => ({ ...event, url: event.url.split(/[?#]/)[0] }));
        const script = document.createElement('script');
        script.src = '/_vercel/insights/script.js';
        document.head.append(script);
    }

    window.MoodLensSettings = { showCampus, sendCounts, isCounted, setCounted, countStep, sendFeedback, countCheckIn, countAnswer, askAi };
    window.addEventListener('moodlens:account', showCampus);
    showCampus();
    sendCounts();
    countVisit();
})();
