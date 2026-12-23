# Loona on Railway

This package uses Node 24, Express, SQLite and Qwen3-235B via OpenRouter. It starts a fresh beta. It contains no private preview accounts, keys, local model weights or chat history.

## 1. Set up accounts

Sign in to [Railway](https://railway.com/) and the [OpenRouter dashboard](https://openrouter.ai/settings/keys). Create a dedicated API key with billing enabled. Set a workspace spending limit and review privacy terms before inviting testers. Never commit credentials.

## 2. Create the service

1. Unzip Loona-Railway.zip into a new folder. Upload its contents to the root of a new private GitHub repository. Check that Dockerfile, package.json, railway.json and public/ are at the repository root. Keep credentials out of Git.
2. Create an empty Railway project and an empty service named loona. Choose a US region near testers. Attach a persistent volume at **/data** before the first successful deployment. Keep one replica and disable sleep for scheduled reminders.
3. Add **OPENROUTER_API_KEY** as a server secret. Keep the existing /data volume. Docker sets LOONA_LIVE_AI=qwen235, which takes priority over legacy LOONA_AI. All tiers use Qwen3-235B with zero retention required and no cross-model retries. For manual rollback set LOONA_LIVE_AI=claude with ANTHROPIC_API_KEY and redeploy.
4. Connect the repository in the service’s source settings and deploy. Use the included Dockerfile. If starting directly from GitHub, the app will refuse to start until the key and volume are configured. Redeploy after adding them.
5. Open /api/access and check for provider openrouter and model qwen/qwen3-235b-a22b-2507. Railway sends one short synthetic test on startup if no successful generation for that model is recorded. This uses a small amount of API credit. A verified liveCheck means a generation succeeded previously or during startup.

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

Run npm ci --ignore-scripts, npm run web and npm test. The tests use simulated provider responses. For a local Sonnet run set LOONA_AI=claude, ANTHROPIC_API_KEY and a temporary LOONA_DATA directory before npm start. Keep all keys out of logs and screenshots.

## Beta Q&A review

Open /admin and choose **Question log** (Question & answer log on mobile). Search the text of submitted Ask Loona exchanges and expand a question to read its answer. Export CSV downloads all matching entries across pages, newest first. Each row includes the final response, the question, a stable user code, model name, UTC completion time and server response time in milliseconds. The CSV prefixes formula-like values with an apostrophe for spreadsheet safety.

Collection starts with this release. No previous chat history is imported. The dashboard release records new chat submissions accepted for generation with an outcome, including failed, declined and cancelled attempts. Only delivered answers are eligible for comparisons. Automatic insights, locally expanded More cards and requests blocked before generation are excluded. The log uses the same persistent SQLite database. The live review window is 90 days, with cleanup on startup and hourly. Clearing chat or deleting the account removes the associated log rows. Keep exports and backups private, limit access and delete obsolete copies. User codes are pseudonyms. Message text can identify people.

## Admin comparisons

In /admin → Question & answer log, search by the exact pseudonymous user ID or text from the question or delivered answer. Expand one question. Compare answers runs only after owner confirmation. Ensure that testers have authorized sharing this content with the listed processors. Provider calls can cost money. They do not use tester credits or update chats. No bulk provider requests run on export.

The original is the delivered reply including any Loona formatting or timing correction, excluding local More content. Alternatives are model responses to the saved system prompt, relevant conversation and question. Older entries missing that snapshot use question-only alternatives and cannot support a controlled chart comparison. Snapshots stay server-side, follow the same 90-day expiry and are removed with the log entry. Results and reasons are exported in CSV. Treat exports as sensitive.

Keep ANTHROPIC_API_KEY for Claude and scoring, GEMINI_API_KEY for Google, and follow qwen-server/README.md for the separate Qwen3-4B service. Disconnected models are skipped. Successful responses are saved, and adding a missing response triggers fresh scores for the full set. Claude sees shuffled answers without model labels. Scores measure directness (50), context (30) and focus (20). The judge can favor its own style and can be influenced by untrusted chat content. Review manually before drawing conclusions.

### Run Qwen directly in the admin browser

On desktop Chrome, open /admin → Question & answer log. Follow the download link for the 2.5 GB Qwen3-4B-Instruct-2507 Q4_K_M GGUF and choose that file in the panel. The browser verifies the file hash, then loads the model into memory using wllama. The dedicated /admin document enables cross-origin isolation for CPU threads. Allow at least 8 GB RAM. Loading and generation can take minutes. Use Unload model to release memory, or close the tab. Select the downloaded file again in a new session.

Expand a question and choose Run Qwen locally to process it on the admin device without a cloud model request. The server sends the saved prompt and relevant history to the signed-in owner and stores the resulting text marked as admin-browser output. This is trusted owner input, not a verified provider response. Existing Qwen results are preserved. Local-only generation leaves scores pending. Compare answers can also call paid providers and send saved answers to Claude for scoring after confirmation. A loaded browser model takes precedence for missing Qwen answers. No Qwen server variables are required.

For the optional browser integration test, run npm run web followed by TEST_QWEN_FILE=/absolute/path/to/model.gguf node tests/beta.mjs. The test uses a temporary SQLite database and synthetic messages.

## Desktop dashboard

Sign in as the owner at /admin on a viewport at least 960 CSS pixels wide. Overview, User activity and AI usage use 7, 30 or 90 UTC calendar days including today. Rolling windows in User activity are always measured from the last refresh. An active user is a distinct signed-in account with a foreground app event or an accepted chat question. The app sends a timestamp signal on opening, refocusing and interaction, throttled to one per minute. No keystrokes or pointer coordinates are sent. At most one timestamp is stored per user per five-minute bucket. Dashboard requests do not count as activity. Older activity can only be inferred from retained Q&A rows.

Topics are estimated locally using the first matching English keyword category. The log and CSV support search, topic and outcome filters across the retained 90 days, independent of the dashboard range. Reply latency includes generation and queue time for completed questions. AI requests cover calls since tracking began, including summaries, comparisons and scoring. Token totals depend on provider reporting and exclude missing usage, including failed calls. Local Qwen results count on save. These measures are not invoices. Usage records have no account IDs. Account deletion removes activity records and Q&A. Clearing chat removes Q&A, including snapshots and comparison results. Activity and usage expire after 90 days.

### Optional OpenRouter reviews

Set `OPENROUTER_API_KEY` in the Railway service variables and redeploy. Signing into OpenRouter with GitHub alone does not provision the key. The server checks authentication once on beta startup using GET /api/v1/key. The comparisonGateway field on /api/access reports startup status only. Authentication does not verify credits or model availability.

In Admin → Question log, expand an answered question, select **Use OpenRouter for this review** and confirm. Missing Gemini answers use google/gemini-3.8-flash. OpenAI GPT-4.1 mini scores shuffled answers via OpenRouter. Both routes require zero data retention and deny data collection. Disable prompt logging in OpenRouter and review data permissions before use. Existing answers are reused. Successful rescoring replaces previous scores. No automatic fallback to another judge. Direct Claude and Qwen settings stay unchanged. Local-only Qwen runs in the admin browser. The review checkbox has no effect on live Qwen3-235B routing.
