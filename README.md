# Loona on Railway

This package uses Node 24, Express, SQLite and Google Gemini. It starts a fresh beta. It contains no private preview accounts, keys, local model weights or chat history.

## 1. Set up accounts

Sign in to [Railway](https://railway.com/) and [Google AI Studio](https://aistudio.google.com/apikey). Create a dedicated Gemini API key, restrict it to the Gemini API and keep it in the service’s secret variables. Review pricing, data terms and account limits before using tester data. Use fictional profiles until privacy and response quality are checked. A paid Gemini project is preferable for real tester data. Set usage alerts on both platforms. Alerts alone do not cap charges.

## 2. Create the service

1. Unzip Loona-Railway.zip into a new folder. Upload its contents to the root of a new private GitHub repository. Check that Dockerfile, package.json, railway.json and public/ are at the repository root. Keep credentials out of Git.
2. Create an empty Railway project and an empty service named loona. Choose a US region near testers. Attach a persistent volume at **/data** before the first successful deployment. Keep one replica and disable sleep for scheduled reminders.
3. In the service Variables tab add **GEMINI_API_KEY** as a secret. Optionally set **GEMINI_MODEL** to an available Gemini text model supporting streamGenerateContent. The default is gemini-3.5-flash-lite. The Dockerfile already sets invite-only access, manual email, Gemini and /data. Leave PORT and Railway’s volume metadata to Railway. Never use a VITE_ prefix for secrets.
4. Connect the repository in the service’s source settings and deploy. Use the included Dockerfile. If starting directly from GitHub, the app will refuse to start until the key and volume are configured. Redeploy after adding them.
5. In Networking select Generate Domain. Use the app's PORT if asked. Open /api/access on the generated HTTPS address. Expect beta and gemini to be true and email to be false. This checks configuration only. A successful reading is the live AI test.

## 3. Create the first admin

On a fresh database, add a private Railway service variable named `LOONA_FIRST_ADMIN`. Its value is your email address, a colon and a password-manager-generated random code of 32 letters and digits. Use no spaces. Keep it out of Git, chat and screenshots. Deploy and sign up within 24 hours with that email and only the code portion in the Invite code field. Choose a different account password and complete the birth form. Visit /admin, then delete the variable and deploy again. This cannot promote an existing account. To replace an expired code before the first signup, change the variable to a fresh random code and redeploy.

Alternatively, use the CLI. Open a shell inside the running service using Railway SSH. With the [Railway CLI](https://docs.railway.com/guides/cli), run railway login, railway link and railway ssh --service loona from the project folder, selecting the correct project and environment. Run the following inside the remote container, replacing the sample address with your own.

    cd /app
    node beta-admin.mjs invite owner@example.org

Copy the code privately. Sign up at the generated domain with that email, the code and fictional birth information. Then run this in the same remote service.

    node beta-admin.mjs owner owner@example.org

Reload /admin. Keep console access restricted. Enable scheduled volume backups and test a restore to a separate environment before inviting anyone. A local snapshot can be made with LOONA_BACKUP_DIR=/data/backups node backup.mjs. Same-volume copies cannot recover a lost volume.

## 4. Validate the beta

- Ask “Will I get married this year?” Check for a short, honest answer using a real placement. Ask “What does that mean for me?” and check continuity. Compare More with the actual chart. Try unknown birth time, daily advice and partner insights.
- Confirm the counter drops once after a successful chat. Failed generations should allow a retry. Confirm a new browser cannot sign up without an invite. Redeploy and verify the same login works.
- Check actual Railway and Google usage before expanding. Daily and partner requests also use AI. The app limits concurrent generations to eight. Provider quotas can be lower.
- Share each one-time code only with its matching email. It expires in seven days. Email recovery and payments remain off. Beta testers get Pro and ten weekly questions with rollover.
- Tell testers that Google processes calculated chart placements, relevant messages and partner signs. Chat can contain identifying details. Loona retains readable profiles, chats and journals on the Railway volume. Obtain permission before sharing anyone else’s data.

## Development

Run npm ci --ignore-scripts, npm run web and npm test. The tests use simulated provider responses. For a local Gemini run set LOONA_AI=gemini, GEMINI_API_KEY and a temporary LOONA_DATA directory before npm start. Keep all keys out of logs and screenshots.

## Beta Q&A review

Open /admin and choose **Question & answer log**. Search the text of completed Ask Loona exchanges and expand a question to read its answer. Export CSV downloads all matching entries across pages, newest first. Each row includes the final response, the question, a stable user code, model name, UTC completion time and server response time in milliseconds. The CSV prefixes formula-like values with an apostrophe for spreadsheet safety.

Collection starts with this release. No previous chat history is imported. Failed, cancelled and declined requests, automatic insights and locally expanded More cards are excluded. The log uses the same persistent SQLite database. The live review window is 90 days, with cleanup on startup and hourly. Clearing chat or deleting the account removes the associated log rows. Keep exports and backups private, limit access and delete obsolete copies. User codes are pseudonyms. Message text can identify people.
