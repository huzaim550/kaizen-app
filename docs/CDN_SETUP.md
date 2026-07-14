# Manzar CDN Setup — Backblaze B2 + Cloudflare + `cdn.manzaronline.site`

Goal: store your movie/series files on **Backblaze B2** (cheap storage) and serve
them through **Cloudflare** (free bandwidth) on your own subdomain:

```
https://cdn.manzaronline.site/movies/inception-2010/video.mp4
```

Why this combo: B2 storage costs ~$6/TB/month, and because Backblaze and
Cloudflare are Bandwidth-Alliance partners, **egress from B2 to Cloudflare is
free** — you don't pay per-GB streaming costs. Cloudflare then caches the
video at its edge and serves it fast worldwide.

Do the steps in order. Total time: ~30 minutes.

---

## Step 1 — Backblaze B2 bucket

1. Create an account at https://www.backblaze.com/sign-up/cloud-storage
2. In the B2 console: **Buckets → Create a Bucket**
   - Bucket name: `manzar-media` (must be globally unique — if taken, use e.g. `manzar-media-01` and use that name everywhere below)
   - Files: **Public**
   - Encryption: disabled, Object Lock: disabled
3. Open the bucket → **Bucket Settings** and note the **Endpoint** shown for the bucket, e.g.
   `s3.us-west-004.backblazeb2.com`. The *friendly* download hostname is the
   `f`-variant of the same cluster: `f004.backblazeb2.com` (the 3-digit number
   matches your endpoint's cluster: us-west-004 → f004, eu-central-003 → f003, etc.).
   You can confirm it by uploading any test file and clicking it — the "Friendly URL" looks like:
   `https://f004.backblazeb2.com/file/manzar-media/test.mp4`
4. **Cache headers** (so Cloudflare caches your videos long-term): in
   Bucket Settings → **Bucket Info**, paste:
   ```json
   {"cache-control": "public, max-age=31536000"}
   ```

### Folder layout to use

```
movies/<slug>/video.mp4          e.g. movies/inception-2010/video.mp4
series/<slug>/s01/e01.mp4        e.g. series/breaking-bad/s01/e01.mp4
posters/<slug>.jpg               poster images
backdrops/<slug>.jpg             wide banner images
```

---

## Step 2 — Put manzaronline.site on Cloudflare

Skip if the domain is already on Cloudflare.

1. Create a free account at https://dash.cloudflare.com/sign-up
2. **Add a domain** → `manzaronline.site` → Free plan
3. Cloudflare shows you two nameservers (e.g. `ada.ns.cloudflare.com`, `bob.ns.cloudflare.com`).
   Go to your domain registrar (where you bought manzaronline.site), find
   **Nameservers**, and replace the existing ones with Cloudflare's two.
4. Wait for Cloudflare to say the domain is **Active** (minutes to a few hours).

## Step 3 — The `cdn` subdomain

In Cloudflare: your domain → **DNS → Records → Add record**

| Field  | Value                     |
|--------|---------------------------|
| Type   | CNAME                     |
| Name   | `cdn`                     |
| Target | `f004.backblazeb2.com` *(your f-host from Step 1)* |
| Proxy  | **Proxied** (orange cloud ☁️→🟠) — this is what makes bandwidth free |

Also check **SSL/TLS → Overview** is set to **Full** (default is fine).

## Step 4 — Clean URLs (URL rewrite)

B2's native URLs contain `/file/manzar-media/...`. This rule hides that so the
app can use `cdn.manzaronline.site/movies/...` directly.

Cloudflare → your domain → **Rules → Overview → Create rule → Rewrite URL**
(on older dashboards: Rules → Transform Rules → Rewrite URL):

- Name: `b2-clean-urls`
- If: **Custom filter expression**:
  ```
  (http.host eq "cdn.manzaronline.site" and not starts_with(http.request.uri.path, "/file/"))
  ```
- Then: **Rewrite to… → Path → Dynamic**:
  ```
  concat("/file/manzar-media", http.request.uri.path)
  ```
- Deploy.

## Step 5 — Cache rule

Cloudflare → **Rules → Overview → Create rule → Cache Rule**:

- Name: `cache-cdn-media`
- If: Custom filter expression: `(http.host eq "cdn.manzaronline.site")`
- Then:
  - **Cache eligibility: Eligible for cache**
  - Edge TTL: *Use cache-control header if present, bypass if not* (or set 1 month)
- Deploy.

> Optional but recommended — stop other sites from embedding your videos:
> **Security → WAF → Custom rules**: expression
> `(http.host eq "cdn.manzaronline.site" and not http.referer contains "manzaronline.site" and http.referer ne "")`
> with action **Block**. Note the app sends no Referer, which this rule allows.

## Step 6 — Uploading files with rclone

Install rclone (https://rclone.org/downloads/ — on Fedora: `sudo dnf install rclone`).

One-time config — in B2 console create an **Application Key**
(App Keys → Add a New Application Key, allow access to `manzar-media`), then:

```bash
rclone config create b2 b2 account <keyID> key <applicationKey>
```

Upload:

```bash
# one movie file
rclone copy ./Inception.2010.1080p.mp4 b2:manzar-media/movies/inception-2010/ --progress
# rename to video.mp4 layout (or rename locally before upload)
rclone moveto b2:manzar-media/movies/inception-2010/Inception.2010.1080p.mp4 \
              b2:manzar-media/movies/inception-2010/video.mp4

# a whole season
rclone copy ./BreakingBad/S01/ b2:manzar-media/series/breaking-bad/s01/ --progress
```

### Video format

Use **MP4 with H.264 video + AAC audio** — it streams and seeks directly in the
app with zero extra infrastructure. If a file is a `.mkv` or uses H.265, convert once:

```bash
ffmpeg -i input.mkv -c:v libx264 -crf 21 -preset medium -c:a aac -movflags +faststart video.mp4
```

(`+faststart` matters — it puts the index at the front so playback starts instantly.)

## Step 7 — Verify

```bash
# 1. Plays in browser?
#    Open: https://cdn.manzaronline.site/movies/inception-2010/video.mp4

# 2. Cloudflare caching? Run twice; second time should say HIT:
curl -sI https://cdn.manzaronline.site/movies/inception-2010/video.mp4 | grep -i cf-cache-status

# 3. Range requests work (needed for seeking)?
curl -sI -H "Range: bytes=0-1023" https://cdn.manzaronline.site/movies/inception-2010/video.mp4 | head -1
#    → should say "206 Partial Content"
```

---

## Costs at a glance

| Thing                          | Cost                       |
|--------------------------------|----------------------------|
| B2 storage                     | ~$6/TB/month               |
| B2 → Cloudflare egress         | **Free** (Bandwidth Alliance) |
| Cloudflare Free plan           | $0                         |
| First 10 GB on B2              | Free                       |

## Later upgrades (not needed to launch)

- **HLS (multi-quality streaming)**: transcode with ffmpeg into `.m3u8` +
  segments for adaptive quality on slow connections. expo-video plays HLS natively.
- **Signed URLs**: if public hotlinking becomes a problem, a small Cloudflare
  Worker can require a signed token generated by a Supabase Edge Function.
- ⚠️ Only upload content you have the rights to distribute.
