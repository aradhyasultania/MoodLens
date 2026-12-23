# Turning on accounts

Accounts use a free [Supabase](https://supabase.com) project. Until the two settings in step 4 exist, MoodLens hides everything about accounts and works as before.

## 1. Create the database

1. In the [Supabase dashboard](https://supabase.com/dashboard), create a project on the Free plan.
2. Open **SQL Editor**, paste all of [`supabase/moodlens.sql`](../supabase/moodlens.sql), and run it.

## 2. Turn on Google sign-in

1. In Supabase, open **Authentication > Sign In / Providers > Google** and copy the callback URL shown there.
2. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), set up the app with the audience **External**. Keep only the basic scopes: `openid`, email and profile.
3. Under **Clients**, create a **Web application** client. Add `https://trymoodlens.vercel.app` and `https://mood-lens-lovat.vercel.app` as JavaScript origins, and the callback URL from step 1 as the redirect URI.
4. Paste the client ID and secret into Supabase's Google page and turn it on.
5. Under **Branding**, fill in the app name, support email (shown publicly), home page `https://trymoodlens.vercel.app`, privacy policy `https://trymoodlens.vercel.app/privacy`, and the authorized domains `trymoodlens.vercel.app` and your project's `<ref>.supabase.co`. Leave the logo empty: adding one starts a Google review.
6. Under **Audience** in Google, choose **Publish app**. While it says "Testing", only people you list can sign in.

GitHub works the same way, from **Authentication > Sign In / Providers > GitHub**. The Account page shows whichever of Google, GitHub and email are on.

**Turn the Email provider off for now.** Supabase's built-in email only reaches the project's own team. To offer email codes, first add your own mail service under **Authentication > Emails > SMTP Settings**, then put `{{ .Token }}` in both the **Magic link** and **Confirm sign up** templates, and turn Email back on.

## 3. Allow the site's addresses

In **Authentication > URL Configuration**, set the Site URL to `https://trymoodlens.vercel.app` and add these redirect URLs:

- `https://trymoodlens.vercel.app/account`
- `https://mood-lens-lovat.vercel.app/account`
- `http://localhost:5001/account`

## 4. Connect MoodLens

In Vercel, open the project's **Settings > Environment Variables** and add these, then redeploy:

- `SUPABASE_URL`: the project URL
- `SUPABASE_PUBLISHABLE_KEY`: the key that starts with `sb_publishable_`. Never the secret key.

## Good to know

- Nothing is saved to an account until the student agrees on the Account page. If what's saved changes in a way they should agree to again, follow `topics` in `public/static/js/account.js` and `store.js`: accounts that agreed earlier keep that field in the browser until they say yes on the Account page.
- Free Supabase projects pause after about a week with little use. Supabase emails a warning first, and **Resume project** brings everything back. While paused, sign-in is unavailable and the rest of MoodLens keeps working.
- The free plan has no automatic backups.
- To save a new field of a check-in to accounts, add it to `SAVED_FIELDS` in `public/static/js/store.js`. For anything else kept in the browser, add its key to `ITEM_KEYS`, or to `BROWSER_KEYS` if it must stay in the browser.
- If you set up the database before the "Share anonymous counts" option existed, run `supabase/moodlens.sql` again to add its table.

## Seeing the numbers

`/numbers` shows daily site totals (check-ins started and finished, words locked in, and so on) to the site's owner. To set it up:

1. Run `supabase/moodlens.sql` again to add the tables.
2. Sign in to MoodLens once, then make yourself the owner in the SQL editor: `insert into public.site_owners select id from auth.users where email = 'you@example.com';`
3. In Vercel, turn on **Analytics** for the project to count visitors too.

Only the addresses in `COUNTED_HOSTS` in `moodlens_simplified.py` are counted. A new address has to be added there.
