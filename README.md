# RoClips Creator Campaigns

A static website (no build step) where visitors browse campaigns and an admin signs in to create, edit, publish, unpublish and delete them.

Files: `index.html`, `styles.css`, `app.js`, `config.js`, `supabase.sql`.

## Try it first (demo mode)

Open `index.html` through any local web server, or just publish it as below. With `config.js` left empty it runs in **demo mode**: sample campaigns, and the admin page accepts any details. Data lives only in your own browser, so use this to look at the site, not to run it.

## Go live: Supabase backend (free)

A static site cannot safely check a password by itself, because anyone can read its source. So sign-in and storage are handled by Supabase.

1. **Create a project** at supabase.com (free plan).
2. **Create the tables.** SQL Editor -> New query -> paste `supabase.sql` -> Run.
3. **Create your admin user.** Authentication -> Users -> Add user -> enter your email and a **strong, new password**, and tick "Auto Confirm User".
4. **Switch off public sign-ups.** Authentication -> Sign In / Providers -> Email -> turn off "Allow new users to sign up".
5. **Make that user an admin.** SQL Editor, run (with your email):
   `insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';`
6. **Connect the site.** Project Settings -> API. Copy the Project URL and the `anon` public key into `config.js`. Never use the `service_role` key.

Sign in at `yoursite/#/admin` with that email and password. Campaigns set to **Published** show on the public page, and **Draft** ones stay hidden.

## Publish on GitHub Pages

1. On github.com create a **new repository** (e.g. `roclips-site`). A fork is not needed.
2. Upload these files to the repo root (Add file -> Upload files), then commit.
3. Settings -> Pages -> Build and deployment -> Source: "Deploy from a branch", Branch: `main`, folder `/ (root)` -> Save.
4. After a minute your site is live at `https://YOUR-USERNAME.github.io/roclips-site/`.

## Security notes

- Do not put a username or password in the code: anyone can view it. Access is controlled by Supabase and the row-level-security rules in `supabase.sql`.
- The `anon` key is meant to be public. The rules in `supabase.sql` are what protect your data.
- Use a strong, unique admin password, and change any password you have shared in chat or elsewhere.

## Restyling to match your Figma design

All colours are variables at the top of `styles.css`. Layout lives in `index.html` and the view functions in `app.js`.
