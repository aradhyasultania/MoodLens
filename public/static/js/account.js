// Signing in, and keeping this browser and the student's account in step.
// The Supabase library loads only on the Account page or once someone is signed in.
// Fires "moodlens:account" on window when the history or the sign-in changes.

(function () {
    const Store = window.MoodLensStore;
    const config = window.MOODLENS_ACCOUNTS; // null until accounts are switched on
    const SESSION_KEY = 'moodlens_session';
    const SAVE_DELAY = 400;
    let clientPromise = null;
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

    // Match this browser to whoever is signed in. Returns the user, or null.
    async function start() {
        const supabase = await client();
        const { session } = await ask(supabase.auth.getSession());
        if (!session) {
            if (Store.account()) Store.leaveAccount({ keepUnsaved: true });
            changed();
            return null;
        }
        const { user } = session;
        const before = Store.account();
        if (before && before.id !== user.id) Store.leaveAccount({ keepUnsaved: true });
        Store.setAccount({ id: user.id, name: nameOf(user), email: user.email });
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
        if (Store.account()) {
            await Promise.resolve(syncing).catch(() => {});
            const supabase = await client();
            const { id } = Store.account();
            await ask(supabase.from('check_ins').delete().eq('user_id', id));
            await ask(supabase.from('saved_items').delete().eq('user_id', id));
        }
        Store.removeAll();
    }

    async function endSession() {
        Store.leaveAccount();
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
