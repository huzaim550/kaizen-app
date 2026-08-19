# Manzar CDN Setup — Cloudflare R2 + `cdn.manzaronline.site`

Goal: store your movie/series files on **Cloudflare R2** (object storage with
zero egress fees) and serve them from your own subdomain:

```
https://cdn.manzaronline.site/movies/inception-2010/video.mp4
```

Why R2: egress is **always free** — you never pay per-GB streaming costs — and
because R2 lives inside Cloudflare, the custom domain, edge caching, and SSL
are all one-click. No bandwidth-alliance tricks, no URL-rewrite rules.

Do the steps in order. Total time: ~20 minutes.

---

## Step 0 — Put manzaronline.site on Cloudflare

Skip if the domain is already on Cloudflare (it must be on the **same account**
as the R2 bucket for the custom domain in Step 2 to work).

1. Create a free account at https://dash.cloudflare.com/sign-up
2. **Add a domain** → `manzaronline.site` → Free plan
3. Cloudflare shows you two nameservers (e.g. `ada.ns.cloudflare.com`, `bob.ns.cloudflare.com`).
   Go to your domain registrar (where you bought manzaronline.site), find
   **Nameservers**, and replace the existing ones with Cloudflare's two.
4. Wait for Cloudflare to say the domain is **Active** (minutes to a few hours).

## Step 1 — R2 bucket

1. Cloudflare dashboard → **R2 Object Storage** → **Create bucket**
   - Name: `manzar-media` (bucket names only need to be unique within your account)
   - Location: Automatic (or pick the region closest to your audience)
2. R2 needs a payment method on file even for free-tier usage — add one under
   R2 → Overview if prompted. First 10 GB of storage per month is free.

### Folder layout to use

```
movies/<slug>/video.mp4          e.g. movies/inception-2010/video.mp4
series/<slug>/s01/e01.mp4        e.g. series/breaking-bad/s01/e01.mp4
posters/<slug>.jpg               poster images
backdrops/<slug>.jpg             wide banner images
```

## Step 2 — The `cdn` subdomain (custom domain)

In the bucket: **Settings → Custom Domains → Connect Domain** → enter
`cdn.manzaronline.site` → Continue.

Cloudflare creates the DNS record, provisions SSL, and enables public access
through that hostname automatically — no CNAME to configure, no URL rewriting.
Objects are served straight from the bucket root:
`https://cdn.manzaronline.site/movies/…` maps to `movies/…` in the bucket.

> Don't enable the `r2.dev` public development URL — the custom domain is the
> production path and is the only one Cloudflare's cache sits in front of.

## Step 3 — Cache rule

Custom-domain traffic goes through Cloudflare's cache, but media benefits from
an explicit long TTL. Cloudflare → your domain (`manzaronline.site`) →
**Rules → Overview → Create rule → Cache Rule**:

- Name: `cache-cdn-media`
- If: Custom filter expression: `(http.host eq "cdn.manzaronline.site")`
- Then:
  - **Cache eligibility: Eligible for cache**
  - Edge TTL: **Ignore cache-control header and use this TTL → 1 month**
- Deploy.

> Optional but recommended — stop other sites from embedding your videos:
> **Security → WAF → Custom rules**: expression
> `(http.host eq "cdn.manzaronline.site" and not http.referer contains "manzaronline.site" and http.referer ne "")`
> with action **Block**. Note the app sends no Referer, which this rule allows.

## Step 4 — R2 API token (for uploads)

R2 → **Manage R2 API Tokens** (link on the R2 overview page) → **Create API token**:

- Permissions: **Object Read & Write**
- Scope: apply to the `manzar-media` bucket only
- Create, then note the three values shown once:
  **Access Key ID**, **Secret Access Key**, and the S3 endpoint
  `https://<accountid>.r2.cloudflarestorage.com` (your account ID is also on
  the R2 overview page).

## Step 5 — Uploading files with rclone

Install rclone (https://rclone.org/downloads/ — on Fedora: `sudo dnf install rclone`).

One-time config using the Step 4 credentials:

```bash
rclone config create r2 s3 provider Cloudflare \
  access_key_id <AccessKeyID> \
  secret_access_key <SecretAccessKey> \
  endpoint https://<accountid>.r2.cloudflarestorage.com \
  acl private \
  no_check_bucket true
```

(`no_check_bucket` matters: without it rclone tries a CreateBucket call before
uploading, which bucket-scoped R2 tokens are not allowed to make → 403.)

> The admin panel and `scripts/add-title.mjs` default to the bucket name
> `manzar-media`. If your bucket is named something else, set it in `.env`:
> `R2_REMOTE=r2:<your-bucket-name>`.

Upload:

```bash
# one movie file
rclone copy ./Inception.2010.1080p.mp4 r2:manzar-media/movies/inception-2010/ --progress
# rename to video.mp4 layout (or rename locally before upload)
rclone moveto r2:manzar-media/movies/inception-2010/Inception.2010.1080p.mp4 \
              r2:manzar-media/movies/inception-2010/video.mp4

# a whole season
rclone copy ./BreakingBad/S01/ r2:manzar-media/series/breaking-bad/s01/ --progress
```

### Video format

Use **MP4 with H.264 video + AAC audio** — it streams and seeks directly in the
app with zero extra infrastructure. If a file is a `.mkv` or uses H.265, convert once:

```bash
ffmpeg -i input.mkv -c:v libx264 -crf 21 -preset medium -c:a aac -movflags +faststart video.mp4
```

(`+faststart` matters — it puts the index at the front so playback starts instantly.)

## Step 6 — Verify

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

| Thing                          | Cost                                  |
|--------------------------------|---------------------------------------|
| R2 storage                     | $0.015/GB/month (~$15/TB/month)       |
| Egress (streaming to users)    | **Free, always**                      |
| Class A ops (uploads)          | $4.50/million (first 1M/month free)   |
| Class B ops (reads)            | $0.36/million (first 10M/month free)  |
| First 10 GB storage            | Free                                  |
| Cloudflare Free plan           | $0                                    |

## Later upgrades (not needed to launch)

- **HLS (multi-quality streaming)**: transcode with ffmpeg into `.m3u8` +
  segments for adaptive quality on slow connections. expo-video plays HLS natively.
- **Signed URLs**: if public hotlinking becomes a problem, a small Cloudflare
  Worker in front of R2 can require a signed token generated by a Supabase
  Edge Function (R2 bindings make this trivial).
- ⚠️ Only upload content you have the rights to distribute.
