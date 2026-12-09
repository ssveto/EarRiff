# Deploying EarRiff

EarRiff is a pure static build. There is no API, database, or background
process: `npm run build` produces `dist/`, and Nginx serves it. The only
server-side moving parts are the checkout, the Node toolchain used to build,
and the certificate.

Tested target: the existing Fedora VPS that runs `game_hub` and `remi`, with
Node 22, npm 10, Nginx 1.30, and certbot 5.

## Layout

| Path                              | Purpose                                  |
| --------------------------------- | ---------------------------------------- |
| `/srv/earriff`                    | Home directory of the `earriff` user     |
| `/srv/earriff/repo`               | Git checkout, owned by `earriff`         |
| `/srv/earriff/repo/dist`          | Built static site; Nginx document root    |
| `/srv/earriff/.ssh/id_ed25519`    | Read-only GitHub deploy key              |
| `/etc/nginx/conf.d/piano.remi.ba.conf` | The vhost from `deploy/nginx.conf`   |
| `/usr/local/bin/earriff-deploy`   | Update helper from `deploy/update.sh`     |

A dedicated `earriff` system user owns the checkout, matching `gamehub`. It
cannot read the other projects' files and the deploy key is scoped to this one
repository.

## 1. DNS and the deploy key

`piano.remi.ba` is an A record for the VPS. Create the key on the VPS, not on a
laptop, so it never leaves the server:

```sh
sudo useradd --system --create-home --home-dir /srv/earriff --shell /bin/bash earriff
sudo install -d -m 0700 -o earriff -g earriff /srv/earriff/.ssh
sudo -u earriff ssh-keygen -t ed25519 -C "earriff@piano.remi.ba" \
  -f /srv/earriff/.ssh/id_ed25519 -N ""
sudo -u earriff ssh-keyscan -t ed25519 github.com > /srv/earriff/.ssh/known_hosts
```

Add `id_ed25519.pub` at **GitHub → repo → Settings → Deploy keys → Add deploy
key**. Leave *Allow write access* off: the server only ever pulls.

Verify before cloning:

```sh
sudo -u earriff ssh -T git@github.com    # "Hi ssveto/EarRiff! You've successfully authenticated..."
```

That greeting names the repository; a plain "Hi ssveto!" means the key is a
user key rather than a deploy key.

## 2. Clone and build

```sh
sudo -u earriff git clone git@github.com:ssveto/EarRiff.git /srv/earriff/repo
```

The clone cannot land in `/srv/earriff` itself because that is the user's home
directory and already exists. Either clone to `/srv/earriff/repo` (as above and
as the rest of this file assumes) or clone to a temp dir and move the contents.

```sh
sudo -u earriff bash -lc 'cd /srv/earriff/repo && npm ci && npm run build'
```

Node 20.19+ is required; the VPS ships 22, which is fine. `npm ci` respects
`package-lock.json`, and the build runs `tsc --noEmit` before Vite.

## 3. Certificate

Get TLS before enabling the vhost, because `nginx -t` fails on a missing
certificate path:

```sh
sudo install -d -m 0755 /var/www/certbot
sudo certbot certonly --webroot -w /var/www/certbot -d piano.remi.ba
```

Renewal is the existing timer; `certbot renew` picks up the webroot from the
renewal config. Confirm with `sudo certbot renew --dry-run`.

## 4. Nginx

```sh
sudo cp /srv/earriff/repo/deploy/nginx.conf /etc/nginx/conf.d/piano.remi.ba.conf
sudo nginx -t && sudo systemctl reload nginx
curl -sI https://piano.remi.ba | head
```

The vhost keys cache busting off the build: `assets/` is immutable for a year,
while `sw.js`, `manifest.webmanifest`, and `index.html` are always revalidated.
That combination is what lets `registerType: 'autoUpdate'` actually ship a new
version instead of pinning the old service worker.

## 5. Updating

```sh
sudo -u earriff /usr/local/bin/earriff-deploy
```

`deploy/update.sh` fetches, fast-forwards, installs, and rebuilds. It refuses to
run on a dirty checkout rather than clobbering a hotfix. Nginx serves the new
files as soon as the build finishes; installed clients pick them up on their
next visit because the service worker revalidates.

Roll back by checking out the previous commit and rebuilding:

```sh
sudo -u earriff bash -lc 'cd /srv/earriff/repo && git checkout <sha> && npm ci && npm run build'
```

## Notes

- `dist/` is gitignored. Never edit files under it; change source and rebuild.
- Builds run on the VPS, so the server needs the dev dependencies. That is the
  same trade-off `game_hub` makes.
- No environment variables or secrets are involved in the build. Share links
  are compressed into the URL hash and validated client-side; nothing is
  uploaded.
- If the build runs out of memory, add `NODE_OPTIONS=--max-old-space-size=2048`
  to the update script; the current build peaks well below the 4 GB box's limit.
