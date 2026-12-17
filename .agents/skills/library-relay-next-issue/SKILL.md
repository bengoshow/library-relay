---
name: library-relay-next-issue
description: Start or resume the next Library Relay GitHub issue, with a five-hour Codex check-in, a feature branch, verification, version and release notes for app changes, and a draft PR. Use this in the Library Relay repository when Ben asks to run the next-issue workflow.
---

# Library Relay next issue

Run this workflow in the `bengoshow/library-relay` checkout. Read `STANDARDS.md`, applicable briefs, and the Issue workflow in `README.md` when present. Use the Lighthouse required checks and debrief. Use only the Codex subscription for this project.

## Pick up the work

- Check the thread, working tree, remote `main`, open GitHub issues, and active PRs. Resume an unfinished issue in this thread from its existing branch or working tree. Otherwise choose the open issue with the lowest remaining implementation and verification effort. Check for work already done on `main` or in a PR. State which issue you chose and why.
- Skip GitHub Discussions for bug fixes. For an idea, prepare a Discussion and obtain approval for the exact post before publishing it as the first step on GitHub. Apply the approved-brief requirement when the work is substantial.
- Start a `feature/` branch from current remote `main`. Preserve existing work and checkpoint meaningful progress with local commits.

## Schedule the check-in

Once the issue is identified, create a local Codex **thread heartbeat** through the desktop automation tool with `kind: heartbeat`, `destination: thread`, and cadence `FREQ=HOURLY;INTERVAL=5`. Verify creation and record its ID in the thread. Reuse the heartbeat for this issue on resume. Run the initial work in the current turn.

The heartbeat prompt should name the repository and issue and instruct Codex to read the thread checkpoint and inspect the checkout. If a Codex usage limit interrupted the work, it should continue from the working tree or latest commit when usage is available. It should avoid starting a duplicate run, preserve existing work, and honor pending approvals. It should pause itself when the draft PR opens or the only remaining step requires Ben's approval. If creation or pause fails, report the actual state in the handoff.

Keep the issue, branch, latest commit, pending checks, and blockers in a compact thread checkpoint. Update it before handing back. A heartbeat handles resumption on this issue. Opening the draft PR completes the run.

## Verify and hand back

- For bugs, reproduce before editing and repeat the failing steps on the fixed version. Use synthetic data through the normal app entry point and apply the project's checks. Report any check you could not perform.
- For app changes, update the package version and lockfile, macOS build number, installer verification, and `RELEASE_NOTES.md`. Verify the packaged version and signature when packaging applies.
- Prepare the exact draft PR against `main`, including the linked issue, version, and checks. Ask for explicit approval for the exact push and draft PR unless already authorized. Once approved, push the branch, open the draft PR, and verify its URL, base, head, and draft status. Use the GitHub connector when available. Keep acceptance, merge, and release subject to the project standards.
