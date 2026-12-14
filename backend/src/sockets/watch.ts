import type { Connection } from "mongoose";
import { verificationModels } from "../models/verification.ts";
import { notificationModel } from "../models/notification.ts";
import { authModels } from "../models/auth.ts";

type Delivery = {
  report: (change: {
    id: string;
    facilityId: string;
    reportId?: string;
    cause: string;
    resolved: boolean;
  }) => void;
  notification: (user: string, id: string, read: boolean) => void;
  refreshInbox: (user: string) => void;
  revoke: (room: string) => void;
  recover: () => void;
};
// MongoDB exposes transaction writes to change streams only after commit.
// Each API process fans out to its own clients. REST fills any gaps after reconnects.
export async function watchCommits(
  db: Connection,
  production: boolean,
  deliver: Delivery,
) {
  const { Session, User } = authModels(db);
  const sessions = Session.collection.name,
    users = User.collection.name;
  const transitions = verificationModels(db).Transition.collection.name;
  const notifications = notificationModel(db).collection.name;
  const pipeline = [
    {
      $match: {
        $or: [
          { "ns.coll": transitions, operationType: "insert" },
          { "ns.coll": notifications, operationType: "insert" },
          {
            "ns.coll": notifications,
            "updateDescription.updatedFields.read": true,
          },
          {
            "ns.coll": notifications,
            "updateDescription.updatedFields.suppressed": { $type: "bool" },
          },
          {
            "ns.coll": sessions,
            "updateDescription.updatedFields.revokedAt": { $type: "date" },
          },
          { "ns.coll": users, "updateDescription.updatedFields.active": false },
          { "ns.coll": { $in: [users, sessions] }, operationType: "delete" },
        ],
      },
    },
    {
      $project: {
        ns: 1,
        operationType: 1,
        documentKey: 1,
        "updateDescription.updatedFields.suppressed": 1,
        "fullDocument.recipient": 1,
        "fullDocument.demo": 1,
        "fullDocument.facility": 1,
        "fullDocument.report": 1,
        "fullDocument.cause": 1,
        "fullDocument.resolved": 1,
      },
    },
  ];
  const open = () =>
    db.db!.watch(pipeline, {
      fullDocument: "updateLookup",
      maxAwaitTimeMS: 500,
    });
  let stream = open(),
    closed = false;
  type Event = NonNullable<Awaited<ReturnType<typeof stream.tryNext>>>;
  function route(event: Event) {
    if (!("ns" in event && "documentKey" in event)) return;
    const collection = event.ns.coll,
      id = String(event.documentKey._id);
    if (collection === sessions) return deliver.revoke("session:" + id);
    if (collection === users) return deliver.revoke("user:" + id);
    const row = "fullDocument" in event ? event.fullDocument : null;
    if (!row || (production && row.demo !== false)) return;
    if (
      collection === notifications &&
      event.operationType === "update" &&
      typeof event.updateDescription?.updatedFields?.suppressed === "boolean"
    )
      return deliver.refreshInbox(String(row.recipient));
    if (collection === notifications)
      deliver.notification(
        String(row.recipient),
        id,
        event.operationType === "update",
      );
    if (collection === transitions)
      deliver.report({
        id,
        facilityId: String(row.facility),
        reportId: row.report ? String(row.report) : undefined,
        cause: row.cause,
        resolved: row.resolved,
      });
  }
  async function consume() {
    while (!closed) {
      try {
        for await (const event of stream) route(event);
      } catch {
        if (!closed)
          console.error("Live updates interrupted. Retrying MongoDB stream.");
      }
      if (closed) return;
      await stream.close().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (closed) return;
      stream = open();
      deliver.recover();
    }
  }
  const first = await stream.tryNext();
  if (first) route(first);
  void consume();
  return async () => {
    closed = true;
    await stream.close();
  };
}
