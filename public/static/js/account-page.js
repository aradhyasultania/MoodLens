// Account page: signing in and out, bringing in this browser's check-ins,
// and downloading or deleting everything.

(function () {
    const Store = window.MoodLensStore;
    const Account = window.MoodLensAccount;
    const $ = (id) => document.getElementById(id);
    const checkIns = (n) => `${n} check-in${n === 1 ? '' : 's'}`;
    const SAMPLE = { energy_level: 'moderate', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'laughing' };
    // They were about to start a check-in when they chose to sign in.
    const checkInNext = Boolean(sessionStorage.getItem('moodlens_check_in_next'));
    let email = '';

    function say(text) {
        $('notice').textContent = text;
        $('notice').hidden = !text;
    }

    // Run a button's work once at a time, and explain a failure in plain words.
    async function attempt(button, work, failure) {
        say('');
        button.disabled = true;
        try {
            await work();
        } catch (error) {
            console.error(error);
            say(error.status === 429 ? 'Too many tries. Wait a minute, then try again.' : failure);
        } finally {
            button.disabled = false;
        }
    }

    function render() {
        const account = Store.account();
        const waiting = Account.waitingToAgree();
        $('signedIn').hidden = !account;
        $('consent').hidden = !waiting;
        $('signedOut').hidden = Boolean(account || waiting) || !Account.enabled;
        renderSettings();
        $('deleteAccount').hidden = !account && !waiting;
        const latest = Store.history().slice(-1)[0];
        const shape = window.MoodLensShape.shapeSVG(latest ? latest.user_responses : SAMPLE);
        $(account ? 'inShape' : waiting ? 'consentShape' : 'outShape').innerHTML = shape;
        if (!account) return;
        $('ownerNumbers').hidden = !account.owner;
        $('topicsAsk').hidden = account.topics;
        $('hello').textContent = account.name ? `Hi, ${account.name}` : 'You’re signed in';
        const total = Store.history().length;
        $('savedCount').textContent = `${total ? checkIns(total) : 'No check-ins yet'}. Signed in as ${account.email}.`;
        const here = Store.deviceHistory().length;
        $('adopt').hidden = !here;
        $('adoptText').textContent = `This browser has ${checkIns(here)} made without an account. Only add them if they’re yours.`;
    }

    // ---- Settings ----
    function renderSettings() {
        const settings = Store.settings();
        if ($('ai')) $('ai').setAttribute('aria-checked', String(settings.ai === true));
        if ($('counts')) $('counts').setAttribute('aria-checked', String(Boolean(settings.counts_id)));
        if ($('uncounted')) $('uncounted').setAttribute('aria-checked', String(!window.MoodLensSettings.isCounted()));
        if (document.activeElement !== $('campus')) $('campus').value = settings.campus || '';
        const scores = Store.wellbeing().length;
        $('dataCount').textContent = `${checkIns(Store.history().length)}${scores ? ` and ${scores} wellbeing check${scores === 1 ? '' : 's'}` : ''}, with your notes and settings, in one file.`;
    }
    if ($('ai')) $('ai').addEventListener('click', () => {
        Store.saveSettings({ ai: !Store.settings().ai });
        renderSettings();
    });
    if ($('counts')) $('counts').addEventListener('click', () => {
        // A new random id each time it's turned on, so the counts can't be joined up.
        const on = !Store.settings().counts_id;
        Store.saveSettings({ counts_id: on ? crypto.randomUUID() : null, counts_sent: null });
        renderSettings();
        window.MoodLensSettings.sendCounts();
    });
    if ($('uncounted')) $('uncounted').addEventListener('click', () => {
        window.MoodLensSettings.setCounted(!window.MoodLensSettings.isCounted());
        renderSettings();
    });
    $('campusForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const campus = $('campus').value.replace(/[^\d+() .-]/g, '').trim();
        Store.saveSettings({ campus });
        $('campus').value = campus;
        window.MoodLensSettings.showCampus();
        say(campus ? 'Saved. It’s now in Get help now.' : 'Campus number removed.');
        $('notice').scrollIntoView({ block: 'center' });
    });
    $('deleteAll').addEventListener('click', () => {
        $('deleteAllError').textContent = '';
        $('deleteAllWhere').textContent = Store.account() || Account.waitingToAgree() ? 'your account and this browser' : 'this browser';
        $('deleteAllSheet').showModal();
    });
    $('confirmDeleteAll').addEventListener('click', async () => {
        try {
            await Account.deleteHistory();
        } catch (error) {
            console.error(error);
            $('deleteAllError').textContent = 'Couldn’t reach your account, so nothing was deleted. Check your connection and try again.';
            return;
        }
        $('deleteAllSheet').close();
        render();
        window.MoodLensSettings.showCampus();
        say('Everything is deleted.');
        $('notice').scrollIntoView({ block: 'center' });
    });

    async function showSignIn() {
        try {
            const on = await Account.providers();
            const buttons = [...document.querySelectorAll('[data-provider]')];
            buttons.forEach(b => { b.hidden = !on[b.dataset.provider]; });
            $('emailForm').hidden = !on.email;
            const any = on.email || buttons.some(b => !b.hidden);
            $('signIn').hidden = !any;
            $('signInUnavailable').hidden = any;
        } catch (error) {
            console.error(error);
            $('signInUnavailable').hidden = false;
        }
    }

    async function open() {
        const user = await Account.start();
        if (user && Account.waitingToAgree()) return;
        if (user) {
            $('name').value = Store.account().name;
            await Account.sync();
            // Earlier check-ins in this browser need a choice here first.
            if (checkInNext && !Store.deviceHistory().length) location.replace('/?start');
        } else {
            await showSignIn();
        }
    }

    document.querySelectorAll('[data-provider]').forEach(button => button.addEventListener('click', () =>
        attempt(button, () => Account.signInWith(button.dataset.provider), 'Couldn’t open that sign-in. Try again.')));

    $('emailForm').addEventListener('submit', (event) => {
        event.preventDefault();
        attempt(event.submitter, async () => {
            email = $('email').value.trim();
            await Account.sendCode(email);
            $('codeSent').textContent = `Sent to ${email}. It can take a minute, so check spam too.`;
            $('emailForm').hidden = true;
            $('codeForm').hidden = false;
            $('code').focus();
        }, 'Couldn’t send a code to that address. Check it and try again.');
    });
    $('otherEmail').addEventListener('click', () => {
        $('codeForm').hidden = true;
        $('emailForm').hidden = false;
        $('email').focus();
    });
    $('codeForm').addEventListener('submit', (event) => {
        event.preventDefault();
        attempt(event.submitter, async () => {
            await Account.checkCode(email, $('code').value.trim());
            $('codeForm').reset();
            await open();
        }, 'That code didn’t work. Check the numbers, or ask for a new code.');
    });

    $('adoptButton').addEventListener('click', () => attempt($('adoptButton'), async () => {
        Store.adoptDeviceHistory();
        render();
        await Account.saveAll();
        say('Added to your account.');
    }, 'They’re in your history here, and will save to your account when you’re back online.'));

    $('topicsButton').addEventListener('click', () => attempt($('topicsButton'), async () => {
        await Account.agree();
        await Account.sync();
        say('Topics will be saved to your account from now on.');
    }, 'Couldn’t save your choice. Check your connection and try again.'));

    $('nameForm').addEventListener('submit', (event) => {
        event.preventDefault();
        attempt(event.submitter, async () => {
            await Account.setName($('name').value.trim());
            render();
            say('Saved.');
        }, 'Couldn’t save your name. Check your connection and try again.');
    });

    async function leave() {
        await Account.signOut();
        $('signOutSheet').close();
        say('You’re signed out.');
        await showSignIn();
    }
    $('consentForm').addEventListener('submit', (event) => {
        event.preventDefault();
        attempt(event.submitter, async () => {
            await Account.agree();
            $('consentForm').reset();
            await open();
        }, 'Couldn’t save your choice. Check your connection and try again.');
    });
    $('declineConsent').addEventListener('click', () => attempt($('declineConsent'), leave, 'Couldn’t sign out. Try again.'));
    $('signOut').addEventListener('click', () => attempt($('signOut'), async () => {
        const { check_ins: records, items } = Store.unsaved();
        if (records.length || items.length) {
            try {
                await Account.saveAll();
            } catch (error) {
                return $('signOutSheet').showModal();
            }
        }
        await leave();
    }, 'Couldn’t sign out. Try again.'));
    $('signOutAnyway').addEventListener('click', () => attempt($('signOutAnyway'), leave, 'Couldn’t sign out. Try again.'));

    $('download').addEventListener('click', () => attempt($('download'), async () => {
        if (Store.account()) await Account.saveAll();
        const file = new Blob([JSON.stringify(Store.exportData(), null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = 'moodlens-data.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }, 'Couldn’t reach your account. Check your connection and try again.'));

    $('deleteAccount').addEventListener('click', () => {
        $('deleteError').textContent = '';
        $('deleteSheet').showModal();
    });
    $('confirmDelete').addEventListener('click', async () => {
        $('confirmDelete').disabled = true;
        try {
            await Account.deleteAccount();
            $('deleteSheet').close();
            say('Your account and everything in it are deleted.');
            await showSignIn();
        } catch (error) {
            console.error(error);
            $('deleteError').textContent = 'Couldn’t delete your account. Nothing was removed. Check your connection and try again.';
        } finally {
            $('confirmDelete').disabled = false;
        }
    });

    document.querySelectorAll('[data-check-in-next]').forEach(link => { link.hidden = !checkInNext; });
    $('skipSignIn').addEventListener('click', () => Store.saveSettings({ skip_sign_in: true }));

    window.addEventListener('moodlens:account', render);
    render();
    if (location.hash === '#campus') $('campus').focus();
    if (!Account.enabled) return;
    // Google or GitHub sends the student back here with an error if they cancel.
    const failed = new URLSearchParams(location.search).has('error');
    open().catch(error => {
        console.error(error);
        if (Store.account()) say('Can’t reach your account right now. This is the copy in this browser.');
        else $('signInUnavailable').hidden = false;
    }).then(() => {
        if (location.search || location.hash) history.replaceState(null, '', '/account');
        if (failed && !Store.account()) say('Sign-in didn’t finish. You can try again.');
    });
})();
