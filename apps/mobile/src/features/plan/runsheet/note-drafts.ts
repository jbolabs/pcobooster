import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import type { PlanContentWriter } from "../content-writes";

interface NoteDraft {
  readonly category: NoteCategory;
  readonly text: string;
}

/**
 * The team notes typed in one open item form. Each text is sent once: a refused one stays in
 * its field, and goes again only after it changes.
 */
export class NoteDrafts {
  private readonly itemId: string;
  private readonly drafts = new Map<string, NoteDraft>();
  /** The last text sent for each team, or what the item had when the form opened. */
  private readonly sent: Map<string, string>;
  constructor(item: PlanItem) {
    this.itemId = item.id;
    this.sent = new Map(
      (item.notes ?? []).map(({ category, content }) => [category, content])
    );
  }

  change(category: NoteCategory, text: string): void {
    this.drafts.set(category.name, { category, text });
  }

  async commit(writer: PlanContentWriter): Promise<void> {
    const changed: NoteDraft[] = [];
    for (const [name, { category, text }] of this.drafts) {
      const content = text.trim();
      if (content !== (this.sent.get(name) ?? "")) {
        this.sent.set(name, content);
        changed.push({ category, text: content });
      }
    }
    await Promise.all(
      changed.map(
        async ({ category, text }) =>
          await writer.setNote(this.itemId, category, text)
      )
    );
  }
}
