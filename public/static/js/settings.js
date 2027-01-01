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
    async function sendFeedback(note, kind) {
        // Previews and local copies don't add to the real list.
        if (!window.MOODLENS_COUNTING) return true;
        const config = window.MOODLENS_ACCOUNTS;
        try {
            const response = await fetch(`${config.url}/rest/v1/rpc/send_feedback`, {
                method: 'POST',
                headers: { apikey: config.key, 'Content-Type': 'application/json' },
                body: JSON.stringify({ note, kind })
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

    // Whether this is someone's first visit or a later one ("new" or "back"), worked out
    // here from when this browser first started a check-in. Each browser is counted
    // once as a new person, and once when it comes back an hour or more later.
    const STARTED_KEY = 'moodlens_started';

    // One trip to the site: a new one begins after 30 minutes away. Each check-in belongs
    // to one visit, so starting a second check-in counts as a new visit, and visits minus
    // check-ins started is how many visits had none.
    const VISIT_KEY = 'moodlens_visit';
    const TABS = { '/words': 'words', '/results': 'tools', '/history': 'patterns' };
    function visit(starting) {
        if (!window.MOODLENS_COUNTING || !isCounted()) return;
        const before = JSON.parse(localStorage.getItem(VISIT_KEY));
        const going = before && Date.now() - before.at < 30 * 60 * 1000 && !(starting && before.started);
        const now = going ? before : { opened: [] };
        if (!going) countStep('visit');
        const tab = TABS[location.pathname];
        if (tab && !now.opened.includes(tab)) {
            countStep(`visit_${tab}`);
            now.opened.push(tab);
        }
        keepVisit({ ...now, started: now.started || Boolean(starting) });
    }
    function keepVisit(now) {
        if (!now) return;
        try {
            localStorage.setItem(VISIT_KEY, JSON.stringify({ ...now, at: Date.now() }));
        } catch (error) {
            console.error('Could not remember this visit:', error);
        }
    }
    function whoStarts() {
        const HOUR = 60 * 60 * 1000;
        const { at, back } = JSON.parse(localStorage.getItem(STARTED_KEY)) || {};
        const [earliest] = Store.history();
        const first = Math.min(at || Infinity, earliest ? new Date(earliest.timestamp).getTime() : Infinity);
        const who = Date.now() - first >= HOUR ? 'back' : 'new';
        if (!window.MOODLENS_COUNTING || !isCounted()) return who;
        visit(true);
        if (first === Infinity) countStep('new_person');
        if (who === 'back' && !back) countStep('back_person');
        try {
            localStorage.setItem(STARTED_KEY, JSON.stringify({ at: first === Infinity ? Date.now() : first, back: back || who === 'back' }));
        } catch (error) {
            console.error('Could not remember this start:', error);
        }
        return who;
    }

    // Count each step of one check-in the first time it's reached, along with any step
    // before it that was skipped, so the totals show where people leave.
    const GUIDED = ['start', 'q1', 'q2', 'q3', 'q4', 'write', 'voice', 'face', 'wait', 'words', 'tap', 'lock'];
    const NAMING = ['name', 'about', 'named'];
    function follow(steps, who) {
        let done = 0;
        return (step) => {
            const reached = steps.indexOf(step) + 1;
            if (done < reached) keepVisit(JSON.parse(localStorage.getItem(VISIT_KEY))); // still here
            while (done < reached) countStep(`${who}_${steps[done++]}`);
        };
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

    window.MoodLensSettings = { showCampus, sendCounts, isCounted, setCounted, countStep, sendFeedback, countCheckIn, countAnswer, askAi, whoStarts, follow, GUIDED, NAMING };
    window.addEventListener('moodlens:account', showCampus);
    showCampus();
    sendCounts();
    visit();
    countVisit();
})();
