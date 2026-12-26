/**
 * A Worker that reads the PDF it is sent as `read_song_file` does. Bundled into workerd by
 * `song-file-text.test.ts`.
 */
import { readSongFile } from "@pcobooster/api/modules/assistant/song-files";
import { Effect } from "effect";

export default {
  async fetch(request: Request): Promise<Response> {
    const bytes = await request.arrayBuffer();
    const answer = await Effect.runPromise(
      readSongFile(
        { songId: "1", fileId: "901" },
        {
          getAttachmentsPage: () =>
            Effect.succeed({
              data: [
                {
                  type: "Attachment",
                  id: "901",
                  attributes: { filename: "Still Waters.pdf" },
                },
              ],
              next: null,
            }),
          openChartAttachment: () =>
            Effect.succeed("https://files.s3.amazonaws.com/901"),
        },
        async () => await Promise.resolve(new Response(bytes))
      )
    );
    return Response.json(answer);
  },
};
