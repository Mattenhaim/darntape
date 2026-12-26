# Run DarnTape on a Fly Sprite

This guide assumes Node 20 or later and a current Fly CLI with Sprites 2. The project has no package installs. Review [Fly’s setup guide](https://docs.fly.io/sprites/quickstart), [pricing](https://fly.io/pricing/) and [connector guide](https://docs.fly.io/sprites/sprites-2/connectors) before deploying. An account, sufficient credit and a configured connection are required for a live provider. Keep a private Sprite for any real recordings.

## Run locally first

```sh
npm test
node agent/cli.mjs --demo --exclude old-phone.wav
node agent/cli.mjs --demo
npm start
```

Open http://127.0.0.1:8080/ and choose **Mend 3 gaps**. The local server uses the fixed fixtures. To produce an independent, double-clickable player, run `node tools/portable.mjs dist/DarnTape.html`. The single-file build embeds the fonts, examples and audio worker and blocks network fetches.

## Put the code on a Sprite

Pick an unused name. This example caps CPU and RAM, enables short idle suspension and sets a modest monthly spend limit before starting work. A monthly limit may reset while a demo is still public. Review usage, credit expiry and your own plan independently.

```sh
export S=your-darntape
fly sprites create "$S" --skip-console --label darntape-demo --max-cpus 1 --max-ram-gb 1 --idle-timeout 30s --no-start
fly sprites spend-limit set "$S" 0.30 --yes
fly sprites spend-limit "$S" --json
git archive --format=tar -o darntape.tar HEAD agent site tests tools package.json ':!site/watch'
fly sprites file push -s "$S" darntape.tar /tmp/darntape.tar
fly sprites exec -s "$S" -- bash -lc 'mkdir -p /home/sprite/darntape && cd /home/sprite/darntape && tar -xf /tmp/darntape.tar && node --test'
```

The deploy archive contains tracked application files only. The short film is hosted separately on GitHub Pages. The organization owns the connector. Neither the app nor the archive needs a provider API key. On a Sprite, discover the actual granted gateway with `sprite-env connectors find SERVICE`. Do not print credentials into logs.

## Live entry · Custom API

The competition demo uses the [official Custom API connector](https://docs.fly.io/sprites/api/connectors/create-a-custom-api-connector) with a link-scoped locator in the URL path. **Use the synthetic fixture only.** An [unlisted gist](https://docs.github.com/en/get-started/writing-on-github/editing-and-sharing-content-with-gists/creating-gists) is readable by anyone who gets its URL. It offers no privacy guarantee. The response can also contain public GitHub profile information. DarnTape discards that metadata and checks only a fixed file. There is no broad GitHub OAuth grant.

1. Run `node tools/package-reply.mjs` to write a JSON envelope in `dist`. Publish that single fixture as an unlisted GitHub Gist named `DarnTape-reply.json`. Note its ID and exact 40-character revision from its history.
2. In Fly's Sprites Connectors, add a **Custom API** connector called `darntape-reply`. Set the base to `https://api.github.com`. In URL path mode, use `/gists/{token}`. The token here is the **unlisted gist ID**. Set the test path to `/REVISION`, replacing REVISION with the exact revision hash. Scope the policy to the demo Sprite label, its name prefix and that single revision path. Leave Allow all off. Test the connection.
3. Keep the revision in the deployment configuration. The agent discovers the named gateway inside the Sprite. It never needs the GitHub account credential. Treat the URL itself as shareable and the audio as public.
4. The production app is deployed to a fresh directory using this *smaller* archive. The general test suite above uses all five local files. To demonstrate a genuine fetch, this live directory excludes the phone fixture, any old cache and all tests. The previous full bundle is independent.

```sh
export REVISION=PUT_THE_40_CHARACTER_GIST_REVISION_HERE
git archive --format=tar -o live.tar HEAD agent site tools package.json ':!site/watch' ':!site/tapes/old-phone.wav'
fly sprites file push -s "$S" live.tar /tmp/live.tar
fly sprites exec -s "$S" -- bash -lc 'mkdir /home/sprite/darntape-live && cd /home/sprite/darntape-live && tar -xf /tmp/live.tar && test ! -e site/tapes/old-phone.wav'
fly sprites exec -s "$S" -- bash -lc "cd /home/sprite/darntape-live && DARN_REVISION=$REVISION node agent/cli.mjs --demo --via custom_api"
fly sprites services register "$S" http --port 8080 --cwd /home/sprite/darntape-live --env HOST=0.0.0.0 --env DARN_SOURCE=custom_api --env "DARN_REVISION=$REVISION" --cmd 'node agent/server.mjs'
```

Use the private health check below and continue with **Audit and stop**. The next two sections describe optional adapters with different permissions. They are not required for this deployment.

## Box adapter

Use a dedicated account with a new empty folder. The Box grant asks for broad file access. In Fly, restrict it to the intended Sprite by label and name prefix, and allow only the paths needed below. Keep this account separate from any personal or company files.

1. Put exactly the five WAVs in [site/tapes](../site/tapes) into the **same** Box subfolder, preserving their names and bytes. Record the numeric folder ID. Do not upload credentials, a complete original, Git data, or the manifest.
2. In the Fly dashboard, add the **Box** connector. Authorize the dedicated account. For the demo allow the folder listing `/2.0/folders/FOLDER_ID/items` and five specific `/2.0/files/FILE_ID/content` paths. The demo uses GET requests. Do not give the public app upload, sharing or version-management privileges.
3. Check the result from inside the Sprite. If the provider is unavailable, review consent and the label policy. Do not paste a Box token into the shell.

```sh
cd /home/sprite/darntape
sprite-env connectors find box
node agent/cli.mjs --demo --via box --folder FOLDER_ID
```

For private work, use a separate folder, private Sprite and appropriate policy. `--history` opts into looking for prior versions of the target if gaps remain. It requires access to the target's versions endpoint and Box plan support. Set a small fetch budget and identify reserve files by name if you have them.

```sh
node agent/cli.mjs --via box --folder FOLDER_ID --target message.wav --reserve phone.wav --budget 12 --history
node agent/cli.mjs --via folder --folder /path/to/copies --target message.wav --reserve phone.wav
```

## GitHub OAuth adapter

A separate adapter can read a repository through the official GitHub connector. Check its requested scopes before authorizing. Give the Sprite only the required content paths. Files must fit the GitHub contents API response limits. A public repository alone does not configure a connector.

```sh
node agent/cli.mjs --demo --via github --repo Mattenhaim/darntape
```

## Expose only the synthetic player

After a successful CLI check, register the service. The example below targets the Box adapter. Substitute your actual folder ID and keep personal files out of the deployment.

```sh
fly sprites services register "$S" http --port 8080 --cwd /home/sprite/darntape --env HOST=0.0.0.0 --env DARN_SOURCE=box --env DARN_BOX_FOLDER=FOLDER_ID --cmd 'node agent/server.mjs'
fly sprites exec -s "$S" -- curl -fsS http://127.0.0.1:8080/api/health
fly sprites exec -s "$S" -- curl -fsS http://127.0.0.1:8080/api/mend/15
```

For a local fixture smoke test use `DARN_SOURCE=folder`. For GitHub use `DARN_SOURCE=github` and `DARN_REPO=owner/repo`. Keep the service private until you have verified it. If you want a public demo, `fly sprites config update "$S" --url-auth public` publishes the HTTP service. The app serves a fixed set of public assets and 16 bounded example jobs. It never accepts an arbitrary file path or cloud identifier from a visitor.

## Audit and stop

```sh
node tools/check-deployment.mjs https://YOUR-DEMO.sprites.app/
fly sprites spend-limit "$S" --json
fly sprites config update "$S" --url-auth sprite
```

The first command reads the public demo, requests each of the 16 source combinations, replays the edit lists on an independent machine and checks all expected outcomes. It will wake the Sprite. The last command restores private access. When finished, remove any connector grant you no longer need from the Fly dashboard.

The server combines simultaneous requests for a given subset and caches only verified example bytes. Each process reuses successful results for at most 16 different choices. An unavailable cloud run is labeled as a browser fallback. Checking the JSON API directly produces a failure in this situation, so an offline reconstruction cannot silently pass the deployment audit.
