# AI assistants

A person can connect the AI assistant they already use to pcobooster.com and ask it about their church's songs and sets. pcobooster.com runs no model and pays for none: the assistant supplies the understanding, and `/mcp` supplies focused, read-only tools over live Planning Center data (the [Model Context Protocol](https://modelcontextprotocol.io)).

The `assistant` [feature flag](environment.md#feature-flags) gates the endpoint and the `/connect` page. It is on for everyone, but not announced yet: no menu, page, or email links to `/connect`, so people arrive with the connector address or from their assistant.

## Tools

| Tool | Reads | Planning Center requests |
| --- | --- | --- |
| `search_songs` | Title, author, themes, notes, copyright, CCLI number, and last scheduled date | 1 per 100 songs, cached for an hour; key or tempo filters add 1 per song |
| `song_details` | Past-year use, keys used, upcoming plans, arrangements, and optional lyrics | 3 per song |
| `song_files` | Files attached to a song, its arrangements, and their keys | 1, plus 1 for the song and for each arrangement and key, up to 25 |
| `read_song_file` | The text of one PDF or plain text file, 8 pages at a time, with a picture of a page that has none | 2, then the file itself |
| `find_plans` | Plans over 30 days | The Services list's own |
| `review_set` | One plan's order, key changes, repeats, and length | The plan page's own |

- **No embeddings and no index.** The assistant turns "songs about surrender" into many words and titles, `search_songs` matches them all at once, and the assistant judges the results. Nothing about a church's songs is stored beyond the shared read cache.
- **Limits it reports.** The library read stops at 1,500 songs and says so (`libraryTruncated`). Planning Center keeps keys and tempo on arrangements, so those filters read 20 songs per call and return `nextOffset`. Lyrics cannot be searched across the library.
- **Files.** `read_song_file` returns text and pictures, never Planning Center's link, which opens the file for anyone who has it. PDF.js (the `unpdf` build, which runs in Workers) reads the text; the spacing that places chords over words is lost. A page without text, such as a scan, comes as a PNG that PDFium draws, one per answer, and `asPicture` asks for one of any page. Claude caps an answer near 150,000 characters, so the picture loses shades of gray, then size, until it fits. The original PDF can't be sent: Claude takes [files from connectors](https://claude.com/docs/connectors/building/files.md) only when they are listed in its directory. Files over 8 MB, other formats, and files Planning Center doesn't allow to be downloaded are refused.
- **Nothing about people.** No tool reads teams or schedules, and a plan item's free-text notes are left out because they can name people.

`packages/api/src/application/assistant-tools.ts` defines the inputs and programs, `modules/assistant/` the behavior, and `http/assistant.ts` the endpoint, which applies the same request cap and outcome lines as the product API.

## Connecting

1. The person adds `https://pcobooster.com/mcp` to their assistant. It answers 401 and points at `/.well-known/oauth-protected-resource/mcp`.
2. The assistant sends them to `/api/auth/oauth2/authorize` (OAuth 2.1 with PKCE, Better Auth's `mcp` plugin), which opens `/connect`. A signed-out person signs in with Planning Center first and returns to the same request.
3. They choose Allow, and the assistant exchanges its code for an access token and a refresh token.

An assistant identifies itself by the URL of a metadata document it publishes. Only the hosts in `packages/api/src/auth/assistant-sign-in.ts` are read, and there is no registration endpoint.

Tokens are random, stored hashed in D1, and work only on `/mcp`; a web or iPhone session does not work there. Each consent covers one Planning Center account, the one selected at the time. Every call reads the consent, so disconnecting on `/connect` takes effect at once. Deleting an account deletes its consents and tokens.

## Rollback

Turn the `assistant` flag off: `/mcp` refuses every call and `/connect` is not found. The `oauth*` tables can stay; nothing else reads them.
