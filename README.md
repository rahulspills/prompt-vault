# Prompt Vault

Your private, Neo-Brutalist AI prompt library. Built for an existing personal Vercel + Supabase project, without paid APIs, paid external services, or laptop installations.

## What's new

- Original logo, solid cream/yellow/lavender palette, bold borders and offset shadows; matching dark theme, responsive grid/list views, accessible native dialogs.
- Search, filters, 24-card server-side pagination, nested collection paths (created when assigning a prompt); favorites now persist.
- Before/after slider (one original, up to five results); prompt variables written as `[subject]` or `{style}`; template duplication.
- Automatic history of the latest 100 content revisions. Restoring a revision records the previous current version.
- Recoverable Trash and deliberate permanent deletion. Images referenced by active, trash or historical records are retained. Manual unused-storage cleanup excludes references and uploads newer than 24 hours.
- Complete browser JSON backup with actual images, versions and Trash, plus non-overwriting restore. Legacy URL-only exports also supported if their images still exist.
- Optional installable PWA, with no offline caching of private data. You can always use the regular website.
- Server-verified HttpOnly session cookie, expiry (12 hours or remembered for 7 days), login rate limiting, per-request authentication, input checks, secure headers and signed image delivery.
- Patched Next.js and reproducible dependency lockfile.

## Upgrade from the existing live website (browser only)

**Do not merge/deploy before completing step 1. Do not make the images private before step 3.** These steps preserve existing data and URLs. The migration is additive; it does not drop prompt columns or rows. The live site still uses the old public image route until the upgrade is deployed.

1. Open your existing [Supabase dashboard](https://supabase.com/dashboard), select your existing project, open **SQL Editor → New query**, paste all of [supabase/01-upgrade.sql](supabase/01-upgrade.sql), and click Run. It adds columns, indices, revision triggers, a login limiter and storage cleanup functions; it revokes direct public database access. The old website uses the server-only service role/secret and should still work. Verify this on the existing site. If the schema differs or SQL errors, stop (the migration is transactional) and report the error before continuing.
2. In [Vercel](https://vercel.com/dashboard), verify the existing project still has `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (service role or server secret, never an anon/public key), and `VAULT_PASSCODE`, set for the intended environment. Use a strong, unique passphrase; existing passcode is accepted and old browser-stored passcodes are removed. Deploy the upgrade branch as a preview if preview deployments are enabled with those variables. **Preview uses the same database if configured that way: don't delete or modify real prompts unnecessarily.** Check unlock, existing images, favorite persistence, adding a test prompt, revision restore and Trash/restore. Download a fresh full backup. If everything is correct, merge the pull request into main and verify the production deployment.
3. Only after the upgraded production site displays old and new images, run [supabase/02-private-images.sql](supabase/02-private-images.sql) in Supabase SQL Editor. This makes the existing `prompt-images` bucket private and blocks anonymous/client access. Signed image delivery continues to work through the server. Verify the old public storage URLs no longer open without authorization; the vault should still display images. If the upgraded app is rolled back to the old version, its public URLs won't work until the bucket is made public again (which reduces privacy).

All three steps use free existing dashboards, not a terminal. Do not enable billing, add a paid service or upgrade plans just to deploy. Hosting/storage/bandwidth limits still apply and users should check their own account usage.

## Notes and limits

- Single-owner vault, not a multi-user service. Cookies are stateless: signing out clears the current browser session; rotating the passcode or server secret invalidates all existing signed sessions. Signed image URLs expire after 5 minutes, so they can still be used temporarily by someone who has the URL. Private storage protection requires step 3.
- Uploaded images must be JPEG, PNG, GIF or WebP (real file signatures checked), max 3 MB each. Older larger images can still be viewed and exported, but restore of those files will report a failure rather than silently compress or omit them. The editor offers opt-in on-device compression for oversized JPEG, PNG and WebP uploads; it leaves the original file unchanged and does not compress animated GIFs. Imported records are not overwritten; failed records are reported and can be retried. Backup is a point-in-time best effort: avoid simultaneous edits while exporting. Large backup files can use significant browser memory and storage bandwidth. Backup JSON includes private data; do not publish it.
- History keeps the newest 100 revisions per prompt. Trash never auto-purges; permanently delete only after exporting a backup. Use **Backup → Check unused storage** to review and explicitly remove up to 100 unused images older than 24 hours per run. This protects all images referenced in the current database, including history and Trash, but cannot protect old URL-only backups referencing files no longer in the database. Export a full backup first.
- Folders are collection paths attached to prompts, for example `Design/Portraits`; empty folders aren't stored.
- PWA installation is optional and depends on the browser/OS; online connection is required. No laptop setup is needed.

## Developer checks (for contributors, not required on your laptop)

Node 22 or newer. `npm ci`, `npm test`, `npm run build`. A local `.env` may be created from `.env.example`; never commit real credentials. For live integration use a dedicated test Supabase project or the existing preview with care.

## Mobile experience

The phone layout includes a bottom navigation bar, category chips, persistent one/two-column gallery preferences, full-screen editor and prompt view, sticky copy/favorite actions, an image viewer with swipe and pinch/zoom controls, on-device optional upload compression and supported clipboard image paste. Desktop retains the sidebar and grid/list preferences. Pull-to-refresh, clipboard reads, vibration and installation depend on browser support.

## V3 — fast, simpler mobile library

- Compact mobile toolbar: advanced filters, sort, view and bulk selection are in one sheet; quick actions are available through the card menu or a long press. Continuous paging retains previous cards. Recently used prompts are device-local.
- Drafts (including picked images) are encrypted in IndexedDB with a key issued only after authentication. Draft recovery is best effort, device/browser-specific, and passcode/secret rotation or clearing site data can make old drafts unavailable. Drafts are separate from the full backup. Auto-lock defaults to 15 minutes of inactivity; settings offers 5/15/30/60 minutes. If offline, the local lock marker blocks the site's normal session until explicitly unlocked.
- Gallery thumbnails are created without resizing originals in a separate private `prompt-thumbnails` bucket, automatically created using the existing service-role key. Existing images are generated lazily; if generation or storage is unavailable the original still displays. Thumbnails use some free storage; the dashboard reports image bucket usage, not official account quota/bandwidth. Cleanup also removes corresponding thumbnails when unused originals are removed.
- Reference library reuses images already attached to active prompts without creating duplicate uploads. Folder rename/merge/unfile acts on exact active collection paths (not descendants or Trash); folders continue to exist when prompts are assigned rather than storing empty folders. Multi-select moves and favorites or sends selected items to recoverable Trash.
- New backups stream records with an explicit completion marker and gzip compression where supported, using a file picker where available or an ordinary download otherwise. Restore still supports older JSON backups; it verifies that a new-format backup is complete before restoring anything. Very large exports on browsers without a streaming file picker may still need substantial memory. Backup files contain private data and are not encrypted.
- No additional SQL migration is required for V3. The original private image bucket and prompt database are unchanged. No paid API or additional subscription.

## Studio redesign and performance
- Restrained Neo-Brutalist light/dark themes, compact text-only rows, full-image tiles, thinner borders and mobile-first navigation. The original logo, features, sort order and stored data are retained.
- The gallery signs existing private thumbnail URLs in a single authenticated request per page (five-minute expiry); links are held in memory only. Missing or expired thumbnails fall back to the protected media route, which generates thumbnails lazily when available. The first visit to an ungenerated image can still take longer.
- Memoized cards, stable callbacks, offscreen rendering containment for longer feeds, fewer touch-move state updates, smaller thumbnail strips, and instant prompt-detail summaries while full history loads. No public caching of private prompts or new paid service.


### Resource Vault

The **Resources** tab saves HTTP(S) links, notes, categories, tags, up to five private image attachments, favorites and optional links to saved prompts. Link-only entries default to the website hostname; previews are generated locally (no third-party metadata request). Exact normalized duplicate URLs are checked before saving. Resource Trash is separate from prompt Trash.

Resources use the existing prompts table in a reserved collection namespace (`~pv-resource-71f4-v1~/`), excluded from normal prompt lists and folder moves. The existing passcode, storage cleanup protection, complete backups and restore include resource rows and their attachments. No additional migration, service, dependency or API key is required. Backups should be restored with this version or newer for the separate resource UI; older app versions may show these rows as ordinary prompts.

The installed web app advertises a text/link Web Share Target on compatible browsers (such as Android Chrome). Shared text is placed in a local, temporary editor draft and requires confirmation before saving; it is not automatically uploaded. Older installations may need an app refresh or reinstall to register the new share target. The normal Add Resource editor always works without installing the app.

### Optional NVIDIA AI Lab (testing and evaluation only)

The lab uses the NVIDIA-hosted `nvidia/nemotron-3.5-super-vl-120b-a12b` endpoint. It is disabled by default. To activate for internal testing, create a fresh testing key at the NVIDIA API Catalog, add it as a server-only Secret named `NVIDIA_API_KEY` in Vercel, set `NVIDIA_LAB_ENABLED=true`, and redeploy. Never commit or share the key; do not prefix it with NEXT_PUBLIC_. Remove the enable flag or key and redeploy to disable the lab. Do not use the trial service or trial-generated content in production workflows. Follow NVIDIA's API Trial Terms and account limits; testing keys can expire.

Open Settings → AI Lab or the optional AI suggestions button in a prompt/resource editor. The user must explicitly confirm non-confidential input before each request. Only the selected text and optional manually chosen single image are sent. Images are bounded and re-encoded without metadata before leaving the server. No vault content is automatically transmitted or saved. Suggestions can be copied or applied to a draft, which still requires a separate save. One request per Generate action, no automatic retries, no paid fallback, no background jobs. A 429 stops requests temporarily (client cooldown and best-effort per server instance); provider quotas remain authoritative. AI availability never blocks normal vault operations. No extra services or database migration required.
