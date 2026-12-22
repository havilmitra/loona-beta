# Loona's private Qwen comparison server

Use a separate Linux x86-64 machine with Docker Engine and Compose v2, curl, OpenSSL, sha256sum, at least 8 GB RAM and 4 CPU cores. Budget at least 8 GB of free storage. The CPU container runs one answer at a time. The download is about 2.5 GB. Use an unused DNS hostname pointing to this machine, with TCP ports 80 and 443 available for Caddy. Leave port 8080 private. The Railway app and database stay on Railway.

## Installation

In the extracted folder on the server, replace qwen.example.org with your hostname.

    umask 077
    printf 'DOMAIN=qwen.example.org\n' > .env
    test -s .env.key || openssl rand -hex 32 > .env.key
    sh setup-model.sh
    docker compose config -q
    docker compose up -d
    docker compose ps

The script verifies the Q4_K_M weights of Qwen3-4B-Instruct-2507 against a pinned checksum. Caddy obtains the TLS certificate automatically. Only POST /v1/chat/completions is proxied. The model server checks the Bearer key. Treat .env.key as a password and keep it out of Git, chat and screenshots.

## Verify and connect

Run the following from the same directory. It prints the synthetic answer without printing the key.

    . ./.env
    printf 'Authorization: Bearer %s\n' "$(cat .env.key)" | curl -fsS -H @- -H 'Content-Type: application/json' "https://$DOMAIN/v1/chat/completions" -d '{"model":"Qwen3-4B-Instruct-2507","messages":[{"role":"user","content":"My Sun is in Taurus. What is my Sun sign? Reply in one word."}],"max_tokens":30}'

In Railway, open loona-beta → Variables. Set QWEN_BASE_URL to https://qwen.example.org/v1 using your hostname. Set QWEN_API_KEY to the single line in .env.key using a private editor. Apply changes. Leave ANTHROPIC_API_KEY and GEMINI_API_KEY in place. Do not change LOONA_AI.

In /admin open Question & answer log, expand a synthetic question and run Compare answers. A configured badge only confirms that settings exist. A Qwen response confirms connectivity. A failed run can retry missing answers without regenerating saved ones. Slow machines may exceed the 95 second generation timeout. To stop this server, use docker compose down. Stop hosting separately if applicable.
