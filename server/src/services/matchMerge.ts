import { Types } from "mongoose";
import { Match, Message } from "../models";

export interface MergeResult {
  /** Pairs that had more than one Match. */
  pairs: number;
  /** Duplicate Match documents removed. */
  removed: number;
  /** Messages moved onto a surviving Match. */
  messagesMoved: number;
}

/**
 * A pair of people has ONE chat, whatever mode it is in. Databases from before that have a Match per mode; this folds
 * each pair's duplicates into the most recently updated one: every Message is re-pointed at the survivor first, then
 * the duplicates are deleted, so no message is lost. The survivor keeps its own mode and label, and its last-message
 * fields become the newest of the group. Idempotent (a clean database is a no-op) and safe to re-run after a crash:
 * messages are moved before anything is deleted. Must run BEFORE the unique { pairKey } index is built.
 *
 * Works on the raw collection: Match.pairKey was only unique together with mode until now.
 */
export async function mergeDuplicateMatches(): Promise<MergeResult> {
  const result: MergeResult = { pairs: 0, removed: 0, messagesMoved: 0 };
  const dupes = await Match.collection
    .aggregate<{ _id: string; ids: Types.ObjectId[] }>([
      { $group: { _id: "$pairKey", ids: { $push: "$_id" }, n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
    ])
    .toArray();

  for (const group of dupes) {
    const docs = await Match.collection.find({ _id: { $in: group.ids } }).toArray();
    // Most recently updated wins; the id breaks ties so the choice is deterministic.
    docs.sort((a, b) => {
      const d = (b.updatedAt?.getTime?.() ?? 0) - (a.updatedAt?.getTime?.() ?? 0);
      return d !== 0 ? d : String(b._id).localeCompare(String(a._id));
    });
    const [keep, ...rest] = docs;
    if (!keep || !rest.length) continue;
    const restIds = rest.map((d) => d._id);

    const moved = await Message.collection.updateMany(
      { matchId: { $in: restIds } },
      { $set: { matchId: keep._id } },
    );
    result.messagesMoved += moved.modifiedCount;

    const latest = [keep, ...rest]
      .filter((d) => d.lastMessageAt)
      .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime())[0];
    const set: Record<string, unknown> = {};
    if (latest && latest !== keep) {
      set.lastMessageAt = latest.lastMessageAt;
      if (latest.lastMessagePreview) set.lastMessagePreview = latest.lastMessagePreview;
    }
    // A duplicate that was still active keeps the pair active even if the newest record was not.
    if (keep.status !== "active" && rest.some((d) => d.status === "active")) set.status = "active";
    if (Object.keys(set).length) await Match.collection.updateOne({ _id: keep._id }, { $set: set });

    const del = await Match.collection.deleteMany({ _id: { $in: restIds } });
    result.pairs += 1;
    result.removed += del.deletedCount;
  }
  return result;
}
