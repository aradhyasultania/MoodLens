// The owner's private page of site totals. The database decides who may read them.

(function (root) {
    const ENOUGH = 20; // fewer answers than this is too few for a percentage to mean much

    const percent = (part, whole) => whole ? `${Math.round(part / whole * 100)}%` : '–';

    // Add up each step over rows of { day, step, total }.
    function addUp(rows) {
        const sum = {};
        rows.forEach(({ step, total }) => { sum[step] = (sum[step] || 0) + total; });
        const n = (step) => sum[step] || 0;
        const answers = (question) => {
            const good = n(`${question}_yes`) + n(`${question}_little`);
            return { good, all: good + n(`${question}_no`) };
        };
        return {
            people: n('first_check_in'), returned: n('returned'), cameBack: n('came_back'),
            started: n('started'), finished: n('finished'), named: n('named'),
            checkIns: n('finished') + n('named'), words: n('locked_in') + n('named'),
            fit: answers('fit'), action: answers('action'), later: answers('later'),
            // Asked right after locking in, before December 23, 2026.
            earlier: answers('helped')
        };
    }

    const answered = ({ good, all }, note) => all ? `${good} of ${all} answers were ${note}` : 'No answers yet';

    function figures(t) {
        return [
            ['People who checked in', t.people, 'Finished at least one check-in'],
            ['Check-ins finished', t.checkIns, `${t.finished} with the guided questions, ${t.named} by choosing “I have a word”`],
            ['Completion rate', percent(t.finished, t.started), `${t.started} guided check-ins started, ${t.finished} finished`],
            ['Words locked in', t.words, 'Times someone chose a final word for their feeling'],
            ['Said the word fit', percent(t.fit.good, t.fit.all), answered(t.fit, '“Yes” or “Mostly”, right after locking in a word')],
            ['Said an action helped', percent(t.action.good, t.action.all), answered(t.action, '“Yes” or “A little”, after trying a suggestion')],
            ['Said naming it helped', percent(t.later.good, t.later.all), answered(t.later, '“Yes” or “A little”, about their last word on their next visit')],
            ['Came back', t.returned, 'People who checked in again, at least an hour after their last check-in'],
            ['Came back a week later', t.cameBack, 'People who checked in again, at least 7 days after their first check-in'],
            ['Old question: naming it helped', percent(t.earlier.good, t.earlier.all), `${answered(t.earlier, '“Yes” or “A little”')}. Asked right after locking in, until December 23, 2026.`]
        ];
    }

    // One line that is true as written, or why it's too early for one.
    function resumeLine(t) {
        if (t.people < ENOUGH) return `Too early to quote. This fills in once ${ENOUGH} people have checked in; so far it’s ${t.people}.`;
        const parts = [`${t.people} people completed ${t.checkIns} emotional check-ins`];
        if (t.started >= ENOUGH) parts.push(`${percent(t.finished, t.started)} of guided check-ins were finished`);
        if (t.fit.all >= ENOUGH) parts.push(`${percent(t.fit.good, t.fit.all)} of ${t.fit.all} answers said the word fit how they felt`);
        if (t.action.all >= ENOUGH) parts.push(`${percent(t.action.good, t.action.all)} of ${t.action.all} answers said a suggested action helped at least a little`);
        if (t.later.all >= ENOUGH) parts.push(`${percent(t.later.good, t.later.all)} of ${t.later.all} answers on a later visit said naming the feeling had helped at least a little`);
        return `Built and launched MoodLens: ${parts.join('; ')}.`;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { addUp, figures, resumeLine };
        return;
    }

    const $ = (id) => document.getElementById(id);
    const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    const share = ({ good, all }) => all ? `${good} of ${all}` : '–';
    let data = null;

    function show(days) {
        // The database's days are New York days.
        const from = new Date(Date.now() - (days - 1) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
        const rows = days ? data.days.filter(r => r.day >= from) : data.days;
        $('figures').replaceChildren(...[...figures(addUp(rows)), ['Accounts, all time', data.accounts, 'People who signed in, not counting you']].map(([name, value, note]) => {
            const box = document.createElement('div');
            box.append(make('dt', name), make('dd', value), make('p', note));
            return box;
        }));

        const head = document.createElement('tr');
        head.append(...['Day', 'New people', 'Guided started', 'Guided finished', 'Had a word', 'Words locked in', 'Word fit', 'Action helped', 'Naming helped', 'Came back', 'A week later', 'Old question'].map(t => make('th', t)));
        $('days').replaceChildren(head, ...[...new Set(rows.map(r => r.day))].map(day => {
            const t = addUp(rows.filter(r => r.day === day));
            const row = document.createElement('tr');
            row.append(...[day, t.people, t.started, t.finished, t.named, t.words, share(t.fit), share(t.action), share(t.later), t.returned, t.cameBack, share(t.earlier)].map(v => make('td', v)));
            return row;
        }));
        document.querySelectorAll('#ranges .chip').forEach(c => c.setAttribute('aria-pressed', String(Number(c.dataset.days) === days)));
    }

    async function open() {
        const Account = root.MoodLensAccount;
        const user = Account.enabled && await Account.start();
        data = user && await Account.siteNumbers();
        if (!data) {
            $('status').textContent = user ? 'This page is only for the person who runs MoodLens.' : 'Sign in first. Then choose “See MoodLens’s numbers” on your Account page.';
            $('toSignIn').hidden = Boolean(user);
            return;
        }
        $('resume').textContent = resumeLine(addUp(data.days));
        $('status').textContent = 'Whether MoodLens is working, in totals. Only you can see this.';
        $('numbers').hidden = false;
        show(0);
    }

    $('ranges').addEventListener('click', (event) => {
        const chip = event.target.closest('.chip');
        if (chip) show(Number(chip.dataset.days));
    });
    open().catch(error => {
        console.error(error);
        $('status').textContent = 'Couldn’t load the numbers. Check your connection and try again.';
    });
})(typeof window !== 'undefined' ? window : globalThis);
