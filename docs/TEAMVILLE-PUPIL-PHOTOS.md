# Pupil profile photos

School administrators upload or replace a JPG, PNG or WebP still photo (3 MB maximum) from Pupils → open child → Profile photo. Families and assigned teachers see the photo on accessible pupil profiles. Parent/student dashboards also show it. The read-only developer workspace does not receive photo access.

Private storage: teamville-pupil-photos; metadata: teamville_pupil_photos. Authenticated image endpoint checks account readiness and row access and returns no-store JPEG responses. Uploads decode with a 16-million-pixel limit, resize to 512 pixels, re-encode to JPEG, and strip EXIF/GPS. Admin-only audited metadata RPC verifies the object and pupil. Replacements preserve the existing image until the new photo is committed, then remove the obsolete object. Storage is never public. No real child photo was supplied or uploaded during implementation.

Migration: 20261104030000_pupil_photos.sql. Tests: tests/teamville-pupil-photo.test.ts; live QA artifacts/check-pupil-photo-live.mjs uses a synthetic image and disposable account/pupil.

Website header/mobile navigation and footer Staff portal links lead directly to /school/login. The school portal landing page offers staff sign-in while family invitations remain pending.
