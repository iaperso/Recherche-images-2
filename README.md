# Visual Search 2
Independent federated media search using public PeerTube, Mastodon and Pixelfed endpoints, with Open Library book references and direct book sources. Public endpoint coverage and playback vary by instance.

## Optional VK BOOK catalogue

The BOOK tab can also index an explicitly configured public VK community using the official API. It does not use a Vkomic token or copy its source code. The other tabs are unaffected.

Set server-only environment variables on a test/preview deployment:
- `VK_BOOKS_PUBLIC_GROUP_ID`: numeric ID of a public community whose catalogue and documents may be redistributed.
- `VK_BOOKS_ACCESS_TOKEN`: a valid VK API token authorised for reading that community's board. Never use NEXT_PUBLIC_ variables or commit a token.

The administrator must verify the community is public and the documents are authorised for sharing before enabling this source. With neither variable present, the existing BOOK sources work as before. No access restrictions are bypassed. The catalogue view lists matching discussion titles. The direct view lists PDF, EPUB and CBZ attachments only when a HEAD request confirms an appropriate content type; the original source link remains available. No file is proxied or stored by the application.

The adapter caches topic metadata briefly in server memory and bounds work (up to 500 topics, 200 comments per topic and 30 file checks per topic). It reports partial results when these limits or API errors occur. The UI layout and stylesheet are unchanged; the existing format labels and file links include CBZ and individual attachment titles.

Before production, test using an authorised VK community with accessible and inaccessible files, search and pagination, and check that all original BOOK sources and other tabs still work. Do not configure production secrets until the preview has been verified.
