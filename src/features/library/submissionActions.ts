import type { MineState } from "./mine";

// What a recorder may do with something they already submitted. The server enforces the same rules.
//   pending    withdraw (deletes the submission and the uploaded audio)
//   rejected   delete the record
//   removed    delete the record (the lecture it became was already deleted)
//   approved / published   a lecture now exists: the recorder can only ASK an admin to remove it
export type SubmissionAction =
  | { kind: "delete"; label: string; title: string; body: string }
  | { kind: "requestRemoval"; label: string }
  | { kind: "removalPending"; label: string }
  | { kind: "none" };

export function actionFor(
  state: MineState,
  removalRequested: boolean,
): SubmissionAction {
  switch (state) {
    case "pending":
      return {
        kind: "delete",
        label: "Withdraw and delete",
        title: "Withdraw this recording?",
        body: "It leaves the review queue and the uploaded audio is deleted from the server. The copy on this phone is kept.",
      };
    case "rejected":
      return {
        kind: "delete",
        label: "Delete",
        title: "Delete this record?",
        body: "The rejected submission and its uploaded audio are deleted from the server. The copy on this phone is kept.",
      };
    case "removed":
      return {
        kind: "delete",
        label: "Delete",
        title: "Delete this record?",
        body: "The lecture was already removed. This clears the record from your list. The copy on this phone is kept.",
      };
    case "approved":
    case "published":
      return removalRequested
        ? {
            kind: "removalPending",
            label: "Removal requested. An admin will review it.",
          }
        : { kind: "requestRemoval", label: "Request removal" };
  }
}
