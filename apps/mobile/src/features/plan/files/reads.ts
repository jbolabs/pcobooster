import { callForQuery } from "@pcobooster/client/query";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import { savedFileUri } from "../../practice/saved-files";
import { MAX_PREVIEW_BYTES } from "../../songs/attachments";
import {
  isPdfBase64,
  PreviewError,
  previewFolderSegment,
  safeFileName,
  secureUrl,
} from "../../songs/previews";
import type { PreviewFiles } from "../../songs/previews";
import type { PlanIds, PlanReadContext } from "../reads";
import { planFileKind } from "./model";

export const planFilesKey = (scope: string, ids: PlanIds) =>
  [scope, "planFiles.list", ids.serviceTypeId, ids.planId] as const;

export const planFilesRead = (
  { client, scope }: PlanReadContext,
  ids: PlanIds
) =>
  infiniteQueryOptions({
    queryKey: planFilesKey(scope, ids),
    initialPageParam: 0,
    queryFn: async (context) =>
      await callForQuery(context, client, (api) =>
        api.planFiles.list({
          params: ids,
          query:
            context.pageParam === 0
              ? {}
              : { offset: String(context.pageParam) },
        })
      ),
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    staleTime: 60_000,
  });

/** Only recordings and PDFs are saved for offline use. */
const savedKind = (kind: ReturnType<typeof planFileKind>) =>
  kind === "audio" ? ("audio" as const) : ("pdf" as const);

export const planFileRead = (
  { client, scope }: PlanReadContext,
  files: PreviewFiles,
  ids: PlanIds,
  file: PlanFile
) => {
  const kind = planFileKind(file);
  const savedUri = savedFileUri(files, scope, ids, file);
  return queryOptions({
    queryKey: [
      scope,
      "preview.planFile",
      ids.serviceTypeId,
      ids.planId,
      file.id,
      file.filename,
      file.size,
    ] as const,
    // A file saved for offline use opens without a connection.
    networkMode: savedUri === null ? ("online" as const) : ("always" as const),
    queryFn: async (context) => {
      if (savedUri !== null) {
        return { kind: savedKind(kind), uri: savedUri, name: file.name };
      }
      const writer = files.begin(scope, context.signal);
      if (
        (kind === "pdf" || kind === "document") &&
        file.size > MAX_PREVIEW_BYTES
      ) {
        throw new Error("This file is too large to preview on this device.");
      }
      const asksForPdf = kind === "pdf" || kind === "unknown";
      const result = await callForQuery(context, client, (api) =>
        api.planFiles.open({
          params: { ...ids, attachmentId: file.id },
          query: asksForPdf ? { as: "pdf" } : {},
        })
      );
      const name = safeFileName(file.filename || file.name, "Attachment");
      const folder = `plan-${previewFolderSegment(ids.serviceTypeId, ids.planId, file.id)}`;
      const pdf =
        result.data !== undefined && isPdfBase64(result.data)
          ? result.data
          : null;
      const pdfName = name.endsWith(".pdf") ? name : `${name}.pdf`;
      // A file without a type is a PDF when its bytes are one; otherwise it opens as its link.
      if (kind === "pdf" || (kind === "unknown" && pdf !== null)) {
        if (pdf !== null) {
          return {
            kind: "pdf" as const,
            uri: writer.writeBase64(folder, pdfName, pdf),
            name,
          };
        }
        if (result.data !== undefined) {
          throw new PreviewError("undrawable");
        }
      }
      const url = secureUrl(result.url);
      if (url === null) {
        throw new PreviewError("insecure-link");
      }
      // The API answers a PDF past its preview limit with the link alone; this device downloads it.
      if (kind === "pdf") {
        return {
          kind,
          uri: await writer.download(folder, pdfName, url),
          name,
        };
      }
      if (kind === "document") {
        return { kind, uri: await writer.download(folder, name, url), name };
      }
      if (kind === "audio" || kind === "video") {
        return { kind, uri: await writer.playable(folder, name, url), name };
      }
      return { kind: "link" as const, uri: url.href, name };
    },
    staleTime: (query) => {
      const uri = query.state.data?.uri;
      return uri !== undefined && uri.startsWith("file:") && files.exists(uri)
        ? Number.POSITIVE_INFINITY
        : 0;
    },
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
};
