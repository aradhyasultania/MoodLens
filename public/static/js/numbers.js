// The owner's private page of site totals. The database decides who may read them.

(function (root) {
    const ENOUGH = 20; // fewer answers than this is too few for a percentage to mean much

    const percent = (part, whole) => whole ? `${Math.round(part / whole * 100)}%` : '–';

    // Add up each step over rows of { day, step, total }.
    function addUp(rows) {
        const sum = {};
        rows.forEach(({ step, total }) => { sum[step] = (sum[step] || 0) + total; });
        const n = (step) => sum[step] || 0;
        const helped = n('helped_yes') + n('helped_little');
        return {
            people: n('first_check_in'), returned: n('returned'), cameBack: n('came_back'),
            started: n('started'), finished: n('finished'), named: n('named'),
            checkIns: n('finished') + n('named'), words: n('locked_in') + n('named'),
            helped, answers: helped + n('helped_no')
        };
    }

    function figures(t) {
        return [
            ['People who checked in', t.people, 'Browsers with a first check-in'],
            ['Check-ins finished', t.checkIns, `${t.finished} guided, ${t.named} by naming a feeling`],
            ['Completion rate', percent(t.finished, t.started), `${t.finished} of ${t.started} guided check-ins started`],
            ['Words locked in', t.words, 'Feelings people settled on a word for'],
            ['Said naming it helped', percent(t.helped, t.answers), `${t.helped} of ${t.answers} answered yes or a little`],
            ['Came back', t.returned, 'Checked in again an hour or more after their last one'],
            ['Came back a week later', t.cameBack, 'Checked in again 7 or more days after their first']
        ];
    }

    // One line that is true as written, or why it's too early for one.
    function resumeLine(t) {
        if (t.people < ENOUGH) return `Too early to quote. This fills in once ${ENOUGH} people have checked in; so far it’s ${t.people}.`;
        const parts = [`${t.people} people completed ${t.checkIns} emotional check-ins`];
        if (t.started >= ENOUGH) parts.push(`${percent(t.finished, t.started)} of guided check-ins were finished`);
        if (t.answers >= ENOUGH) parts.push(`${percent(t.helped, t.answers)} of ${t.answers} answers said naming the feeling helped at least a little`);
        return `Built and launched MoodLens: ${parts.join('; ')}.`;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { addUp, figures, resumeLine };
        return;
    }

    const $ = (id) => document.getElementById(id);
    const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    let data = null;

    function show(days) {
        // The database's days are New York days.
        const from = new Date(Date.now() - (days - 1) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
        const rows = days ? data.days.filter(r => r.day >= from) : data.days;
        $('figures').replaceChildren(...[...figures(addUp(rows)), ['Accounts, all time', data.accounts, 'Not counting yours']].map(([name, value, note]) => {
            const box = document.createElement('div');
            box.append(make('dt', name), make('dd', value), make('p', note));
            return box;
        }));

        const head = document.createElement('tr');
        head.append(...['Day', 'New people', 'Started', 'Finished', 'Named', 'Words', 'Helped', 'Came back', 'A week later'].map(t => make('th', t)));
        $('days').replaceChildren(head, ...[...new Set(rows.map(r => r.day))].map(day => {
            const t = addUp(rows.filter(r => r.day === day));
            const row = document.createElement('tr');
            row.append(...[day, t.people, t.started, t.finished, t.named, t.words, `${t.helped} of ${t.answers}`, t.returned, t.cameBack].map(v => make('td', v)));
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
