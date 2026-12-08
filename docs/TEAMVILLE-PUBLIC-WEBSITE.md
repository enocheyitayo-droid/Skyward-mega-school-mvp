# Teamville public website

The root `/` now shows the Teamville public website, using the design and six supplied images recovered from the existing `codex/teamville-school-website` branch. Other school workspaces are preserved. Public navigation links to `/school-portal`, a coming-soon page; it does not advertise demo or staff logins.

## Included

School introduction, nursery and primary learning, Cultural Day and activities, admissions flyer and enquiry steps, filterable photo gallery with full-size previews, video-ready school stories, contact FAQ, phone, WhatsApp, email, TikTok and an embedded Google map.

## Before final publication

- The user supplied the address: 16 University Cres Rd, Ibadan 200285, Oyo, Nigeria. Contact details, the map embed and Google Maps directions use this address.
- Add the new Cultural Day, playground and other supplied media. Existing images remain labelled by their actual content; no video is presented as playable before a file is supplied.
- Confirm the chosen domain has been registered and connect it to the hosting site. No domain purchase or deployment is performed by these changes.

## Adding videos

Put MP4 files and posters in `public/school/videos/`, then add entries to `src/lib/teamville-media.ts`. Each entry has `src`, `poster`, `title`, `description`, `hasSpeech` and optional `captions` (WebVTT). Spoken clips need captions to appear. The page uses native controls without autoplay and does not preload videos.

## Portal integration

The public site uses `/school-portal` as its single portal entry point. Replace that page with the approved portal entry or a redirect to a dedicated portal host when ready. Existing `/portal`, `/demo` and school authentication code remain intact for ongoing development. The public root has its own Teamville metadata and indexing policy; the existing root layout's portal metadata is unchanged.

## Public pages and motion

Main navigation now opens `/about`, `/learning`, `/activities`, `/admissions`, `/gallery` and `/contact`. Home keeps a shorter introduction and links into these pages. Class labels are Nursery 1–2 and Grades 1–5, based on the user’s latest direction. Each page has its own title, metadata, image introduction and active navigation state.

The root loading fallback uses the Teamville logo with an animated orbit. Home has a brief logo entrance; page introductions, photo framing, scroll reveals and pointer responses add motion. Reduced-motion preferences disable these effects. No timer delays page navigation or content loading.
## Head of School draft

The user supplied Google/Facebook-result screenshots naming Mrs. Titilope Eleshinnla and describing studies in Humanities at the University of Ibadan. The profile at https://www.facebook.com/titilope.yoloye could not be independently retrieved (lookup throttled on 29 October 2026). The website uses this supplied name and education, with original introductory copy centred on the school's stated ethos. It does not present the text as her personal quotation. Her portrait remains pending.

The number of children is uncertain and excluded. Google's AI summary about PEPVAN, advocacy, family and other activities was not used as a verified biography. Confirm spelling and education with her when collecting the final portrait and profile.

Profile update: the user subsequently confirmed that Mrs. Eleshinnla is an event planner and a mother of four, and requested a caring, humanitarian emphasis. These details now appear in the home summary and full introduction. The copy is an editorial profile, not a signed personal message. It names no unverified charitable programme, donation, award or beneficiary. Her portrait is still pending.

Portrait received: the supplied photograph is copied unchanged to `public/school/head-of-school.png` and is now used by the shared home/profile component.

Netlify download: `node scripts/export-teamville.mjs` builds a separate static export using only public website sources. The ZIP contains the resulting HTML, JS, CSS and media, without environment files or portal/database code. Values scrolling is continuous at the user’s request, with no pause button or hover/focus pausing.

Official profile replacement: user supplied the complete biography and the full name Titilope Opeyemi Eleshinnla. This supersedes the earlier editorial draft, education summary and family references. The home section shows the supplied opening paragraph and professional titles; Read more opens the complete nine-paragraph biography. The existing portrait is retained.

Schoolcube integration: the owner supplied separate Parent, Staff and Student login URLs for school identifier AJMS1071.php. `/school-portal` now provides these role choices, opening the exact URLs in new tabs. Home, navigation and FAQ no longer describe the portal as coming soon. Remote login pages could not be fetched with the web lookup; authenticated access is not tested.
