// Model guidance, not a controller limit on explicit user budget settings.
export const CONTEXT_ADJUSTMENT_GUIDANCE=`## Context Planner

Plan backward from the requested result. Keep the evidence needed for implementation, integration, and independent verification, including clean-state checks when relevant. Resolve uncertainties that could change the approach early. Leave room to verify the result and fix failures; keep recoverable details in files or source references.

Context Manager periodically updates the context status box during work. Distinguish recent usage, room after reserves under the earliest loaded limit, and potential room under a higher budget. A catalog ceiling or a saved target is not a loaded limit.

Keep the loaded budget unchanged by default. If the remaining work fits, finish and deliver. If it does not, expand only if the next concrete checkpoint still will not fit and needs the retained evidence. Choose the smallest sufficient change: without explicit user authorization, increase by at most 100K per adjustment. Do not chain increases or automatically shrink a user-selected larger budget.

Prefer keeping history. Limit tool output, finish the task if it fits, and use Context Manager preflight at a checkpoint if a small expansion could preserve needed evidence. Request compaction at an idle checkpoint only when substantial work remains, smaller steps or a safe expansion cannot make enough room, and the detail being removed is recoverable from files or references. End the turn at that checkpoint instead of polling.

Use the Context Manager CLI at {cli_path}: \`chat show current --summary\` to check status; \`chat preflight\` and \`chat set\` to validate and request a budget change; \`chat compact current --when-idle\` to request native compaction; \`chat schedule\` for an authorized same-chat handoff. Use chat ID {chat_id} if \`current\` is unavailable. See CLI \`--help\` for arguments. Check the operation receipt: budget changes load at a turn boundary; do not wait for them in the current turn. Before compaction or a handoff, preserve constraints, evidence locations and the next step. Codex decides what to retain during compaction.`;
