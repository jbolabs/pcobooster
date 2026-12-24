# AI assistants

A person can connect the AI assistant they already use to pcobooster.com and ask it about their church's songs and sets. pcobooster.com runs no model and pays for none: the assistant supplies the understanding, and `/mcp` supplies focused, read-only tools over live Planning Center data (the [Model Context Protocol](https://modelcontextprotocol.io)).

The `assistant` [feature flag](environment.md#feature-flags) gates the endpoint, the `/connect` page, and its menu link.

## Tools

| Tool | Reads | Planning Center requests |
| --- | --- | --- |
| `search_songs` | Title, author, themes, notes, copyright, CCLI number, and last scheduled date | 1 per 100 songs, cached for an hour; key or tempo filters add 1 per song |
| `song_details` | Past-year use, keys used, upcoming plans, arrangements, and optional lyrics | 3 per song |
| `find_plans` | Plans over 30 days | The Services list's own |
| `review_set` | One plan's order, key changes, repeats, and length | The plan page's own |

- **No embeddings and no index.** The assistant turns "songs about surrender" into many words and titles, `search_songs` matches them all at once, and the assistant judges the results. Nothing about a church's songs is stored beyond the shared read cache.
- **Limits it reports.** The library read stops at 1,500 songs and says so (`libraryTruncated`). Planning Center keeps keys and tempo on arrangements, so those filters read 20 songs per call and return `nextOffset`. Lyrics cannot be searched across the library.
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
