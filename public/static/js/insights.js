// What the student's own check-ins say: words used, this week's lesson, and
// when the wellbeing check is due. No page code here, so it can be tested.

(function (root) {
    const DAY = 24 * 60 * 60 * 1000;
    const daysSince = (stamp, now) => (now - new Date(stamp).getTime()) / DAY;

    // The word used most this week, next to the close word they use least.
    function pickLesson(words, history, now) {
        const count = (list) => {
            const counts = {};
            list.forEach(c => { if (c.chosen_word) counts[c.chosen_word] = (counts[c.chosen_word] || 0) + 1; });
            return counts;
        };
        const week = history.filter(c => !c.own_word && daysSince(c.timestamp, now) < 7);
        const used = count(week);
        const focus = Object.keys(used).filter(w => words[w] && words[w].card).sort((a, b) => used[b] - used[a])[0];
        if (!focus) return null;
        const all = count(history);
        const near = [...words[focus].card.near].sort((a, b) => (all[a.word] || 0) - (all[b.word] || 0))[0];
        return {
            focus, other: near.word, difference: near.difference, times: used[focus],
            days: week.filter(c => c.chosen_word === focus).sort((a, b) => a.timestamp < b.timestamp ? 1 : -1)
        };
    }

    // WHO-5 Well-Being Index (WHO, 1998): five answers from 0 to 5, times 4.
    // 28 or below is a good reason to talk to someone.
    const LOW_SCORE = 28;
    const CHECK_WEEKS = [1, 3, 6];
    const score = (answers) => answers.reduce((a, b) => a + b, 0) * 4;

    // How many full weeks since the first check-in.
    function weekOf(history, now) {
        const first = history.map(c => c.timestamp).sort()[0];
        return first ? Math.floor(daysSince(first, now) / 7) : 0;
    }
    // The week whose check is waiting (1, 3 or 6), or null.
    function wellbeingDue(history, done, now) {
        const week = CHECK_WEEKS.filter(w => weekOf(history, now) >= w).pop();
        return week && !done.some(d => d.week >= week) ? week : null;
    }

    const api = { pickLesson, score, weekOf, wellbeingDue, LOW_SCORE };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.MoodLensInsights = api;
})(typeof window !== 'undefined' ? window : globalThis);
