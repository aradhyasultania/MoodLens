// Signing in, and keeping this browser and the student's account in step.
// The Supabase library loads only on the Account page or once someone is signed in.
// Nothing is saved to an account until its owner has agreed to that.
// Fires "moodlens:account" on window when the history or the sign-in changes.

(function () {
    const Store = window.MoodLensStore;
    const config = window.MOODLENS_ACCOUNTS; // null until accounts are switched on
    const SESSION_KEY = 'moodlens_session';
    const SAVE_DELAY = 400;
    const POLICY_DATE = '2026-12-23'; // the privacy page students agreed to
    let clientPromise = null;
    let waitingToAgree = null;
    let syncing = null;
    let timer = 0;

    const changed = () => window.dispatchEvent(new Event('moodlens:account'));

    function client() {
        clientPromise = clientPromise || new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = config.library;
            script.onload = resolve;
            script.onerror = () => { clientPromise = null; script.remove(); reject(new Error('Could not load sign-in')); };
            document.head.append(script);
        }).then(() => {
            const supabase = window.supabase.createClient(config.url, config.key, {
                auth: { flowType: 'pkce', storageKey: SESSION_KEY }
            });
            // Signed out in another tab, or the account no longer exists.
            supabase.auth.onAuthStateChange((event) => {
                if (event === 'SIGNED_OUT' && Store.account()) {
                    Store.leaveAccount({ keepUnsaved: true });
                    changed();
                }
            });
            return supabase;
        });
        return clientPromise;
    }

    async function ask(request) {
        const { data, error } = await request;
        if (error) throw error;
        return data;
    }

    function nameOf(user) {
        const details = user.user_metadata || {};
        if (typeof details.call_me === 'string') return details.call_me;
        return String(details.given_name || details.full_name || details.name || '').trim().split(/\s+/)[0];
    }

    // The site totals, or null unless this account owns the site.
    const siteNumbers = async () => ask((await client()).rpc('site_numbers'));

    const agreement = (user) => (user.user_metadata || {}).agreed;
    const hasAgreed = (user) => Boolean(agreement(user));
    // Asked for separately from anyone who agreed before every check-in had a topic.
    const agreedToTopics = (user) => Boolean((agreement(user) || {}).topics);

    // Match this browser to whoever is signed in. Returns the user, or null.
    // Until they agree, the browser carries on as if there were no account.
    async function start() {
        const supabase = await client();
        const { session } = await ask(supabase.auth.getSession());
        if (!session) {
            waitingToAgree = null;
            if (Store.account()) Store.leaveAccount({ keepUnsaved: true });
            changed();
            return null;
        }
        let { user } = session;
        // They may have agreed on another device since this session began.
        if (!agreedToTopics(user)) ({ user } = await ask(supabase.auth.getUser()));
        const before = Store.account();
        if (!hasAgreed(user)) {
            if (before) Store.pauseAccount();
            waitingToAgree = user;
            changed();
            return user;
        }
        waitingToAgree = null;
        if (before && before.id !== user.id) Store.leaveAccount({ keepUnsaved: true });
        // Asked once per sign-in. The person who runs MoodLens is never counted, and
        // neither is a browser they have signed in on, even after they sign out.
        const same = before && before.id === user.id;
        const owner = same && before.owner !== undefined ? before.owner
            : await siteNumbers().then(Boolean).catch(() => undefined);
        Store.setAccount({ id: user.id, name: nameOf(user), email: user.email, owner, topics: agreedToTopics(user) });
        if (owner) window.MoodLensSettings.setCounted(false);
        changed();
        return user;
    }

    async function syncNow() {
        const supabase = await client();
        const id = Store.account().id;
        const sent = Store.outgoing();
        const mine = (row) => ({ user_id: id, ...row });
        if (sent.checkIns.length) {
            await ask(supabase.from('check_ins').upsert(sent.checkIns.map(record => mine({ recorded_at: record.timestamp, record }))));
        }
        if (sent.items.length) await ask(supabase.from('saved_items').upsert(sent.items.map(mine)));
        // Signed out or switched accounts while waiting: leave this browser alone.
        const still = () => Store.account() && Store.account().id === id;
        if (!still()) return;
        Store.markSaved(sent);
        const [rows, items] = await Promise.all([
            ask(supabase.from('check_ins').select('record').order('recorded_at', { ascending: false }).limit(1000)),
            ask(supabase.from('saved_items').select('name, value'))
        ]);
        if (still() && Store.receive(rows.map(r => r.record), items)) changed();
    }

    function sync() {
        clearTimeout(timer);
        if (!Store.account()) return Promise.resolve();
        syncing = syncing || syncNow().finally(() => { syncing = null; });
        return syncing;
    }

    // Save shortly after a change; anything missed goes with the next page.
    function saveSoon() {
        clearTimeout(timer);
        timer = setTimeout(() => {
            Promise.resolve(syncing).catch(() => {}).then(sync)
                .catch(error => console.error('Not saved to the account yet:', error));
        }, SAVE_DELAY);
    }

    // Everything waiting is saved, or this throws.
    async function saveAll() {
        await Promise.resolve(syncing).catch(() => {});
        await sync();
    }

    async function deleteHistory() {
        const { id } = Store.account() || waitingToAgree || {};
        if (id) {
            await Promise.resolve(syncing).catch(() => {});
            const supabase = await client();
            await ask(supabase.from('check_ins').delete().eq('user_id', id));
            await ask(supabase.from('saved_items').delete().eq('user_id', id));
        }
        Store.eraseBrowser();
    }

    async function endSession() {
        if (Store.account()) Store.leaveAccount();
        waitingToAgree = null;
        const supabase = await client();
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        // Offline, the library may keep the session; this browser must not.
        Object.keys(localStorage).filter(key => key.startsWith(SESSION_KEY)).forEach(key => localStorage.removeItem(key));
        changed();
    }

    window.MoodLensAccount = {
        enabled: Boolean(config),
        start,
        sync,
        saveAll,
        deleteHistory,
        signOut: endSession,
        // Signed in, whether or not they've agreed to saving yet.
        hasSession: () => Boolean(Store.account() || localStorage.getItem(SESSION_KEY)),
        // Signed in, but hasn't agreed to saving yet.
        waitingToAgree: () => waitingToAgree,
        async agree() {
            await ask((await client()).auth.updateUser({ data: { agreed: { policy: POLICY_DATE, topics: true, at: new Date().toISOString() } } }));
            return start();
        },

        // Which ways to sign in are switched on in Supabase.
        async providers() {
            const response = await fetch(`${config.url}/auth/v1/settings`, { headers: { apikey: config.key } });
            if (!response.ok) throw new Error('Could not load sign-in options');
            return (await response.json()).external;
        },
        signInWith: async (provider) => ask((await client()).auth.signInWithOAuth({
            provider, options: { redirectTo: `${location.origin}/account` }
        })),
        sendCode: async (email) => ask((await client()).auth.signInWithOtp({
            email, options: { emailRedirectTo: `${location.origin}/account` }
        })),
        checkCode: async (email, token) => ask((await client()).auth.verifyOtp({ email, token, type: 'email' })),
        async setName(name) {
            await ask((await client()).auth.updateUser({ data: { call_me: name } }));
            Store.setAccount({ ...Store.account(), name });
        },
        siteNumbers,
        async deleteAccount() {
            await ask((await client()).rpc('delete_my_account'));
            await endSession();
        }
    };

    if (!config) return;
    Store.onUnsaved = saveSoon;
    // The Account page starts itself.
    if (Store.account() && location.pathname !== '/account') {
        start().then(sync).catch(error => console.error('Could not reach the account:', error));
    }
})();
