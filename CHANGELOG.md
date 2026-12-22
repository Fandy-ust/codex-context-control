## 0.28.58

- Show a floating update window with live download progress, verification and installation status on Windows and macOS. Pause, resume or cancel downloads.

## 0.28.54

- Show masked accounts and historical plan tiers by response range in timeline details. Keep switch and fork markers on the chart. Mark generic Pro estimates explicitly.

## 0.28.53

- Label the souvenir ticket QR code in Chinese and English. Hover over it to see the GitHub project URL.

## 0.28.52

- Mark the first response on each fork and collapse unused event rows and legend entries.

## 0.28.51

- Continue fork trends from the verified parent prefix. Keep inherited API estimates out of branch totals.

## 0.28.50

- Mark the first response after an account change and restart cache smoothing there.

## 0.28.49

- Show independent 5hr and Weekly estimates in the response tooltip footer.

## 0.28.48

- Show estimated five-hour quota per response below the API price in the timeline.

## 0.28.47

- Speed up account switching with a native Windows process inventory and one vault read per switch on both platforms. Limit the optional quota lookup during manual switches to 2.5 seconds.

## 0.28.46

- List quota-blocked sends and allow manually adding the selected chat. Resume sends only “继续”. Reuse a verified quota reading after switching accounts.

## 0.28.45

- Preview hourly request counts at the tips of the annual clock and explore daily activity and rankings on hover. The souvenir ticket now shows the API cost estimate and a scannable project code.

## 0.28.44

- Compare model rankings by request count and total tokens side by side. Simplify the annual token summary.

## 0.28.43

- Track Codex usage-limit failures, resume after verified account changes with “继续”, and stop the selected turn from Quick tools.

- Show chat and project podiums side by side, rank individual requests separately, and animate each annual report stop.
- Retain local plan history per account and estimate subscription periods from usage when no manual costs were entered.

## 0.28.42

- Align the Windows chat API estimate with the right content edge of its card.

## 0.28.41

- Add an optional local switch to resume quota-interrupted chats when the original account has available quota again.

## 0.28.40

- Read compressed Codex history in annual reports and quota analytics without counting requests again when a chat is compressed or restored.

## 0.28.39

- Add a 16-page illustrated annual Codex report above Quick Tools on Windows and macOS. Compare accounts, projects, chat costs, cache hits and usage patterns, and keep yearly subscription costs locally.

## 0.28.38

- Restore official price updates across pricing page formats and add a contextual refresh button to chat costs on Windows and macOS.

## 0.28.37

- Show the estimated API cost per response in conversation trends, averaging grouped responses when all prices are available.

## 0.28.36

- Compact menu quota windows and keep the local interrupted chat list visible even when empty.

## 0.28.35

- Keep a local list of chats interrupted by quota protection across sign-ins. Continue one or all after checking the latest turn.

## 0.28.34

- Compare estimated API value per quota point across cycles, independently of chart grouping and smoothing. Keep balance trends visible below the cost chart.

## 0.28.33

- Compare remaining quota at aligned cycle ages, select ranges in one calendar and stabilize short cost series.

## 0.28.32

- Exempt an individual chat from Chat quota limits for its current login, including prompt hooks, queued tasks and running turns.

## 0.28.31

- Gate new turns after account switches, refresh verified destination quota once, and isolate cycle pauses by login and workspace.

## 0.28.30

- Clarify quota comparison ranges, show weighted costs and sample counts, and add cycle and ranking filters.

## 0.28.29

- Add synced Codex quota reserves with per-cycle pauses, tray controls and a quick toolbox.

## 0.28.28

- Show newer matching Codex desktop quota snapshots in the sidebar without extra network requests. Mark expired inactive periods.

## 0.28.27

- Prepare the default annual cost calendar and 28-day quota intervals ahead of the first view. Recompute forecasts, reset countdowns and scan progress at request time.

## 0.28.26

- Prepare quota history in the background on Windows and macOS. Reuse past records while incorporating live usage, account changes and synced data on first open.

## 0.28.25

- Speed up conversation statistics and quota analytics on Windows and macOS with Rust token counting, quota cycle normalization and batch cost estimates. Reuse unchanged ledger data when switching filters.

## 0.28.24

- Hide the Context Control end-of-turn message when Codex Speed summaries are turned off. Background usage tracking continues.

## 0.28.23

- Keep Windows tray clicks and double-clicks in the popup. Use its Open main window button to open the dashboard.

## 0.28.22

- Keep the Windows tray popup open while MyDockFinder dismisses its icon list. Open it on the display where the icon was clicked.

## 0.28.21

- Check the installed Codex hook status on Windows and macOS. Enabled reminder switches turn red when a required hook needs review, is disabled or is missing. Settings show the affected events and report budget hook problems separately.

## 0.28.20

- Keep Windows and macOS Stop and context reminder commands stable across upgrades. Review the new CLI commands once during migration. Codex still reviews changed definitions.
- Notify during tool use only at 85%, 90%, 95% and 98% of the loaded compaction threshold. Keep prompt submission and post-compaction guidance.
- Add the Codex Speed summary preference for compatible local hooks and model list refresh controls.

## 0.28.15

- Remove the saved sign-in count limit and show newly saved accounts in the sidebar with quick switching while they await their first quota reading.
- Open a taller main window on Windows and macOS, and scroll the account list independently to preserve room for chats.

## 0.28.14

- Show completed compaction sources in the Windows and macOS chat logs. Correlate Codex PostCompact triggers with App requests and include the available token sample, configured thresholds and turn ID.
- Discard pre-compaction usage for subsequent input guards. Prefer preserving history and checking a small budget expansion at a safe boundary before requesting compaction.

## 0.28.13

- Send a short next-step prompt with each context reminder and add milestones at 75%, 85%, and 90% of the loaded auto-compaction threshold.
- When automatic context management is enabled, protect eligible manual turns at 95% after tool inactivity. Verify the native interruption and resume once in the same chat when quota and room allow. Record protection outcomes and completed native compactions in the chat log.

## 0.28.12

- Show membership expiration for locally available sign-ins and list saved accounts with their last local quota snapshot in Account quota settings on Windows and macOS. Remove redundant quota settings descriptions.

## 0.28.11

- Keep manual messages moving when model metadata or token-usage evidence is temporarily unavailable. Apply deferred budgets at an idle boundary after validation.
- Save a local copy of confirmed unsent input and report its location on submission failure.

## 0.28.10

- Keep accepting messages on the loaded context budget when the previous turn’s history is still being written. Apply pending budget changes after the history and preflight checks are ready.

## 0.28.9

- Reset the Token cost calendar dates when switching periods, limit custom dates to the selected period, and keep heatmap cells square on Windows and macOS.

## 0.28.8

- Show the desktop window while the local service starts. Record first window visibility and first successful state load in the local UI diagnostics on Windows and macOS.

## 0.28.7

- Update model prices from OpenAI's official pricing documentation and list added models or changed rates after a manual refresh. Keep existing prices when a download fails or cannot be parsed.
- Add maintenance actions for refreshing prices and the connected Codex model list. Limit automatic price update attempts to one per local day when prices are missing.
- Keep API pricing bands as the default for cost estimates and add a flat Standard-rate option. The setting applies to chat and quota cost estimates.

## 0.28.4

- Display new Codex client quota observations sooner using the local service. Show the last synchronized reading and distinguish it from cached values.

## 0.28.3

- Keep automatic startup disabled after removing its registration. Diagnostics no longer restore the old registration from a recovery copy on Windows or macOS.

## 0.28.2

- Show live Codex bridge connectivity in Windows integration settings instead of always requesting a restart. Distinguish disabled integration with an existing connection from a fully disconnected state.
- Show connected chats without a budget operation as connected on both Windows and macOS.

## 0.28.0

- Release the experimental Context Planner, status reminders, injection history and independent same-chat continuation for Windows and macOS.
- Consolidate settings and preserve local project assignments when switching accounts.

## 0.27.55

- Fix Windows lifecycle hooks using PowerShell command invocation and verify the Planner appears in native model input.
- Record full Planner deliveries in the chat log and distinguish Codex acknowledgements from unconfirmed returns.

## 0.27.54

- Give same-chat continuation a separate switch. Pausing regular queue monitoring does not block continuations; they still use the same quota and context checks.

## 0.27.53

- Add a per-chat log for status injections, expansion requests, and compaction requests, including reminder triggers and the latest available request state.

## 0.27.52

- Add optional system notifications for Context Planner and status injections, CLI expansion requests, and CLI compaction requests on Windows and macOS.

## 0.27.51

- Align the chat's automatic context management switch with the budget note. Add an optional all-chats default with individual opt-outs.
- Send the full Context Planner at the first eligible hook after enabling, including when a turn is already running.

## 0.27.50

- Make experimental context management opt-in per chat on Windows and macOS. The global switch enables the feature and preserves individual chat preferences when paused.
- Update the default English planner with early compaction guidance and a 100K per-adjustment default.

## 0.27.49

- Expand the English Context Planner with verification, evidence, the status box, and the shipped CLI. Send rules on user submissions and after compaction; routine tool updates and scheduled handoffs send status only.

## 0.27.48

- Preserve compaction invalidation across experiment parameter edits, reminder toggles and controller restarts, until fresh native usage arrives. Keep immediate next-hook parameter activation without reviving old headroom estimates.

## 0.27.47

- Add an experiment parameters subpanel on both platforms for editing the English prompt, status template and injection frequency; support preview, restore defaults, local persistence, next-hook activation and revision conflicts.
- Tighten English context guidance: retain the loaded budget unless fresh occupancy and concrete next-checkpoint growth require a change; finish when the remaining work fits. Default autonomous increases to at most 50K per adjustment and a 450K ceiling without explicit user authorization; prohibit chained speculative increases. Apply the same rule in reminder messages and the bundled skill.

## 0.27.46

- Add an off-by-default Context reminders switch under Settings → Experimental on Windows and macOS. Opting in installs informational UserPromptSubmit, PostToolUse and PostCompact hooks, with bounded local IPC, stale-data labels and per-chat throttling.
- Preserve external hooks on enable, update and disable; require normal Codex hook trust review. Disabling stops injections for existing sessions too. No automatic expansion, compaction, interruption or new turns.


## 0.27.45

- Integrate Accounts, Task queues and Account quota directly into the same Settings navigation on Windows and macOS. Remove the separate Workspace shell and the nested management entry in General settings.

## 0.27.44

- Remove the sidebar Accounts/Queues/Quota toolbar and place account/queue management in General settings. Keep the existing quota entry.
- Align Projects and Recent disclosure icons at the right edge, using fixed-size icons instead of text glyphs on Windows and macOS.

## 0.27.43

- Make Projects and Recent section headings toggle their lists, with clear expansion indicators and independently persisted states on Windows and macOS. Preserve project expansion and selected chats when hiding a section.

## 0.27.42

- Simplify settings into five groups on Windows and macOS. Move accounts, queues and quota into workspace tools; consolidate global queue automation, context defaults and maintenance actions.
- Remove duplicate global account-switch controls from individual queues and the obsolete Windows compaction-patch notice.

## 0.27.41

- Synchronize local chat project moves and explicit projectless changes when switching to an account that already has projects, while preserving cloud memberships.

## 0.27.40

- Ship the quota display continuity, empty-chat first submission, and startup catalog safeguards together for macOS and Windows, on top of the published project preservation and null-config fixes.
- Make the shared Context Manager skill guide agents to plan context at useful checkpoints, estimate growth, and preserve relevant evidence before compaction or handoff.

## 0.27.39

- Reject scoped startup model caches containing only hidden models or missing the configured model before generating the desktop model catalog. Keep native model discovery available instead of pinning an incomplete list across the runtime lifetime.
- Preserve model names, visibility, and hidden entries when the cache is usable. Apply the startup guard to macOS and Windows; retain first-turn historical-accounting behavior from 0.27.38.

## 0.27.38

- Send the first message of a newly created empty chat with its already-loaded context budget, without waiting for historical reasoning accounting or its model metadata. Start accounting checks after the first submission.
- Preserve checks for resumed and forked chats, second messages after interrupted turns, and oversized first inputs. Apply the shared bridge behavior to macOS and Windows, including automatic tasks.

## 0.27.37

- Keep showing the last quota and Credits values while Codex reconnects or confirms the account on macOS and Windows. Replace them when a new reading arrives, without a cache label.
- Keep displayed fallback values separate from quota checks for queues and Credits protection.

## 0.27.36

- Preserve local projects and their saved chat assignments when switching to an account with an empty desktop project list. Support account-scoped renderer state on Windows and macOS without copying cloud identities, remote projects or permissions.
- Verify destination identity before preparing project state, keep existing destination projects, and roll back project files with credentials and configuration if account commit fails.

## 0.27.35

- Fix a shared bridge crash when Codex sends an explicit null configuration while starting or resuming a chat with context extension enabled. Treat null like an omitted configuration so the local runtime connection stays available on macOS and Windows.
- Add regressions for null configuration defaults, chat start/resume forwarding and subsequent requests.

## 0.27.34

- Restore the complete main-panel chat list through a lightweight cached catalog. The twenty-chat limit applies to hot state/usage reads, not sidebar visibility.
- Transfer the catalog once and resend only when its revision changes. Selecting an old chat immediately requests its latest state and retains its numeric cache. Apply on both native macOS and Windows.

## 0.27.33

- Keep the controller working directory in persistent app data so replacing/reinstalling code cannot break all statistics workers with ENOENT uv_cwd. Apply to both desktop platforms and direct service startup.
- Add a real-service regression that removes its original launch directory and verifies statistics still work.

## 0.27.32

- Return an explicit agent instruction when a one-shot handoff requires ending the current turn; replayed/completed receipts request inspection instead.
- Document context exploration, soft budget adjustment, urgent handoff, user-interview precedence, expected receipts and continuation verification in the shared skill.

## 0.27.31

- Limit automatic discovery, usage-tail reads and state hydration to the latest 20 chats, retaining active work, pending queues/operations and explicit UI selections as exceptions. Load older chat metadata by ID or a lightweight paged index without changing recency.
- Restrict normal analytics backfill to recent/active sources; retain existing history and reserve wider scans for explicit refresh. Avoid loading every saved chat to check account-switch safety.
- Reduce main-window refreshes to two seconds on both platforms while retaining responsive Mac menu controls. Preserve official runtime launching and signing.

## 0.27.30

- Apply history reasoning estimates together with context-window and compaction changes at safe boundaries. Keep the real target within the native limit or the optional 920K extension; reserve separate runtime accounting space without patching Codex.
- Allow one-shot handoffs to use fresh, identified extra Credits while honoring existing Credits-stop settings. Ordinary queue percentage reserves remain unchanged.
- Return target versus accounting values separately to agents; preserve the browser-compatible official-runtime launch chain.

## 0.27.29

- Add one-shot same-chat handoffs through the existing scheduler: CLI registration returns context/headroom and readiness, then agents can finish the current turn while the app waits for exact completion, loaded budgets, explicit compaction and quota gates.
- Preserve ordinary queue switches and pending work. Bind waiting intent to source input/model/budget/history, cancel on user takeover or pauses, expire after 15 minutes, and never retry uncertain submissions or replay after service restart.
- Update the shared skill to proactively optimize task performance and choose continuation, interview or a scheduled handoff. Both platforms share behavior; the browser-compatible native launch path is unchanged.

## 0.27.28

- Release browser-compatible macOS runtime launching together with agent-facing context summaries, explicit preflight, lightweight speed reports, tracked idle compaction and interactive skill guidance.
- Restore model/provider-bound inherited usage after a fork returns to its measured model, without treating new content or unfinished work as a valid observation.
- Integrate and retain the published fixes for messages waiting on usage and duplicate notify keys during Codex configuration restore. Both platforms share this version.

## 0.27.27

- Preserve the official macOS Codex executable as the desktop app's direct child. A native exec launcher moves the existing communication bridge into a child of Codex, fixing browser peer-authorization failures caused by the previous parent proxy without changing the Codex binary, signature or security checks.
- Keep the same shared budget, compaction and queue behavior on both platforms. Windows retains its existing launcher; macOS keeps its native UI and gains a bounded preparation handshake, untouched-input fallback and inherited-transport cleanup.

## 0.27.26

- Prevent duplicate `notify` keys after restoring older Codex configurations: normalize only the quoted root key spelling before manual or automatic recovery, preserving commands, comments, configuration values and original backup blocks.
- Recheck legacy queued restore jobs before applying. Reject conflicting duplicate-key snapshots and retain damaged evidence; recovery still waits for Codex to exit. The shared restore service covers Windows and macOS.

## 0.27.25

- Fix manual messages and queued tasks getting stuck after a model switch or missing usage observation. Defer budget changes while allowing a normal request under the current runtime configuration, then retry budget application after fresh usage arrives.
- Preserve compaction and reload-error blocks, prevent background budget reloads racing a submitted request, and clarify the waiting-for-usage status on both desktops.

## 0.27.24

- Remove the redundant post-save budget guidance from both desktop main windows; retain the existing runtime status and operation errors.
- Include the Zstandard decoder in the Windows payload so its installed service can start.

## 0.27.23

- Read plain and Zstandard-compressed Codex histories through one bounded, streaming reader. Follow immutable fork/edit boundaries in decompressed bytes, recognize representation changes, and distinguish missing, conflicting and damaged history.
- Apply proven expansions before the first fork message, without requiring a model request. Read valid local usage on demand for other changes, preserve shrink preflight, and stop manual and queued messages from silently using an unapplied budget.
- Preserve applied configuration when an already loaded thread is resumed. Show loaded/awaiting-confirmation separately from actual readback on both desktops, and clear stale context details when switching chats.
- Replace startup app-server probes with cached local protocol-schema inspection. No additional listening runtime or model-list download is needed for compatibility checks; automatic discovery skips cold compressed histories.

## 0.27.22

- Keep existing macOS settings tabs visible in their original order when adding backup and restore.

## 0.27.21

- Add Codex backup history and restore controls in Windows and macOS Settings. Show timestamps, protected files and storage use, with manual backup and restore cancellation.
- Add one-click close, restore and reopen. Pause manager queues and scheduled activation, close Codex/CLI, wait for a stable exit, restore and verify files, then reopen. Manual-exit mode remains available.
- Stage and validate recovery points before queueing, preserve current files for journaled rollback, and recover interrupted restores offline. Never write restoration data while Codex still has cached state in a running process.

## 0.27.20

- Replace fixed recovery-point counts with calendar retention on Windows and macOS: daily for the last seven days, weekly up to one month, and monthly up to three months, plus the latest working point. Keep the newest successful snapshot in each local calendar bucket.
- Preserve compressed incremental blocks, independent historical storage and the 200 MiB capacity limit.

## 0.27.19

- Harden manager writes with file flushes, atomic replacement and two validated recovery copies. Recover corrupted JSON without discarding the damaged original; runtime patch opt-ins continue to fail closed.
- Add local Codex protection on Windows and macOS: check every five minutes, capture changes using consistent SQLite backups and compressed, deduplicated 64 KiB blocks. Daily backups use a separate block pool.
- Keep up to eight recent and seven daily recovery points within a 200 MiB storage budget. Restore corrupt/missing protected files only after Codex processes exit; valid empty project lists are preserved.

## 0.27.18

- Remove cached-reading and refresh-needed text from quota displays and tooltips on Windows and macOS.
- Apply existing client quota notifications immediately instead of waiting for the ten-second local refresh timer. Refresh the visible Windows interface every second using the local service only.

## 0.27.17

- Keep quota displays current while the client connection that supplied the displayed reading remains connected. Quiet periods no longer show a refresh warning after 20 seconds on Windows or macOS.
- Retain warnings for disconnected clients, missing observations and read failures. Preserve observation timestamps and age checks for task queues, Credits protection and baseline resets.
- Clarify that quota refresh reads existing client observations locally and does not trigger an extra server request.

## 0.27.16

- Replace quota polling runtimes with passive synchronization of existing ChatGPT/Codex account responses and rate-limit updates on macOS and Windows.
- Preserve original observation timestamps, merge sparse quota buckets, and clear cached observations on account changes.
- Automatic and manual quota refresh no longer initialize a new Codex runtime or fetch model/plugin catalogs. Restart the client once after upgrading to attach the new observer.

# Changes

## 0.27.15 — Reopen Windows Codex after Store updates

- Discover the currently registered Windows Codex installation when reopening after account switching, using Open Codex, and checking automatic account handoffs. Resolve the current package even if a previous version directory still exists.
- Preserve 0.27.14 authorization link copying and embedded sign-in fixes. Keep macOS launch behavior unchanged and retain the existing update feeds and installation format for upgrades from 0.27.14.

## 0.27.14 — Embedded sign-in interaction fixes

- Keep verification frames separate from top-level navigation so email sign-in can load its verification dependencies.
- Preserve isolated popup sessions, opener callbacks and form submissions for third-party sign-in on macOS and Windows.
- Add native JavaScript dialogs, explicit browser layout and recovery actions on macOS; show navigation/load failures and browser recovery actions on both platforms.

## 0.27.13

- macOS 和 Windows 在账号授权等待期间支持复制授权链接，方便在其他浏览器中完成登录。
- 浏览器打开失败时保留授权流程，允许复制链接后继续；授权结束或取消后立即停用链接复制。

## 0.27.12 — GPT-6.1 Terra cost estimates

- Add official GPT-6.1 Terra input, cached-read, 30-minute cache-write and output rates, including long-context, Fast and Flex pricing.
- Include Terra requests in chat and historical API cost estimates on Windows and macOS through the shared price book. Displayed totals continue to use Standard base rates.
- Prices checked against the official Terra model page on October 27, 2026; unsupported Ultrafast rates remain unpriced.

## 0.27.11 — Credits exhaustion alerts and one-shot task protection

- Notify when fresh current-account Codex quota reaches zero. Default to both 5-hour and weekly windows being exhausted, with an optional either-window trigger. Exhaustion indicates potential Credits use, not a confirmed charge.
- Add an optional one-shot interruption of all current turns in connected sessions and pause all task queues. Default off; persist each account exhaustion episode so service restarts and account switches do not repeat stops. Fresh recovered quota rearms protection.
- Add matching macOS and Windows settings, notification delivery, and interruption results. Reopen Codex after updating to load the new runtime capability. Unconnected CLI sessions cannot be interrupted.

## 0.27.10 — One-click switching with background runtime recovery

- Switch saved accounts directly from settings or the quota sidebar on macOS and Windows, pausing queues and closing Codex/CLI sessions without additional dialogs.
- Stop sessions restarted by background supervisors during shutdown and repeat shutdown after account validation before committing credentials. Preserve active credentials when shutdown fails; automatic handoffs still refuse newly appeared sessions.
- Display the version in the macOS installer and split a large native cloud-sync view to avoid compiler type-check timeouts.

## 0.27.8 — Launch Windows Codex through its registered app

- Reopen the Microsoft Store Codex app through its registered Windows application ID after account switching, using a single activation. Keep the macOS app launch behavior unchanged.

## 0.27.7 — Keep inherited Windows launchers current

- Redirect owned Windows launchers left in a running Codex process to the newly installed manager code for subsequent subprocess launches. Keep active subprocesses intact and clean up redirected launchers after Codex exits.
- Start Codex from account switching with the current integration path even when the manager inherited an older environment. macOS continues to use its updated in-place launcher; active subprocesses on either platform still require a restart to load new code.

## 0.27.6 — Repeat Windows desktop activation

- Remove the three-second delay before manager-initiated Windows Codex desktop launches. Open immediately, then request the same application once more after one second to exercise its existing-instance activation path. Repeat only the application-open request, never credentials or queued tasks; skip the second request if the first launch fails. macOS keeps its existing single launch.

## 0.27.5 — Desktop launch timing and account process checks

- Reuse windows created during early activation instead of leaving an unmanaged duplicate.
- Experimentally delay manager-initiated Windows Codex desktop launches by three seconds and remove Electron node-mode inheritance. Direct system-icon launches are unaffected.
- Restrict account-switch blockers to Codex/ChatGPT and the known CLI wrapper; exclude auxiliary codex-* tools and zombie processes, including on macOS. Live CLI sessions remain blockers.

## 0.27.4 — Visible Windows startup and reload recovery

- Show a startup placeholder before loading the Windows interface and connecting to the local service. After ten seconds, offer a manual interface reload; module-load failures show a reload action immediately. Reloading the interface does not create or replay queued tasks.
- Keep the native macOS startup/status interface unchanged; both platforms retain the shared version. This does not establish the cause of the reported transient blank window.

## 0.27.3 — Queue account handoff, quota sync and bounded retries

- Add opt-in automatic account switching for quota-paused queues. Check fresh quota using saved local logins, wait for managed chats to be idle, reopen Codex and verify the account before continuing. Preserve manual pauses and uncertain submissions.
- Sync encrypted account labels, Credits and quota/reset snapshots across devices signed into different accounts. Mark remote observations with their source and original timestamp; credentials remain local.
- Retry confirmed failures or quota checks at cumulative minutes 1, 3, 5, 10, 15, 30, 45 and 60 after the first failure. Persist the schedule, skip missed slots without bursts, preserve task order and stop after eight attempts. Per-task and default settings can disable retries; manual stops and unknown submissions require manual handling.
- Update Windows, native macOS controls and the context-manager skill together.

## 0.27.2 — Daily quota activation schedules

- Replace the date-time reservation with local time selection and Off, Every day, or Tomorrow only modes on Windows and macOS. Display the saved next occurrence.
- Persist daily occurrences before dispatch, preserve local clock time across daylight saving changes, and skip missed days without replaying a backlog or cancelling the next day. Cancelling removes recurrence; legacy one-time reservations remain readable.

## 0.27.1 — Queue controls and automatic context recovery

- Expand the bundled and installed context-manager skill with chat selection, queue additions, full-order reordering, global quota-monitor controls and retry guidance.
- Follow the target chat's observed model and reasoning effort for queued tasks; use Medium when reasoning effort is unknown rather than silently selecting the catalog's Low default.
- Add visible drag handles and drop feedback, preserve cards while dragging, and keep running tasks fixed while reordering pending tasks on Windows and macOS.
- Automatically request native compaction when context preflight blocks queued work. Wait for completion and fresh usage, recheck the budget, and send the original task once. Failed compaction, missing usage or stopping preparation prevents submission.

## 0.27.0 — Experimental authorized account switching

- Show the same cached Credits and quota windows in account cards as in the sidebar. Strengthen sidebar labels and add a confirmed quick-switch action for unambiguously linked inactive sign-ins.

- Add a dedicated account switcher with official Codex browser OAuth, an optional isolated in-app sign-in window, saved-login naming/removal, and current file-login capture on Windows and macOS.
- Encrypt the local credential vault with AES-GCM and protect its key through DPAPI/Keychain. Keep login credentials outside numeric cloud sync and public UI state.
- Respect global monitoring pause and disconnected observations when checking for running work. If sessions or queues remain active, offer an explicit force-stop confirmation that pauses queues and closes Codex runtimes, verifies exit, then switches. Suspend queue dispatch throughout the switch.
- Save outgoing credentials, validate the selected identity, preserve rotated credentials, check concurrent writers, and switch the file-backed login before attempting to reopen Codex.
- Preserve configuration and chat history, with rollback for ordinary write failures. Native desktop hot switching, automatic quota rotation and cross-device token sync are excluded. See `docs/releases/0.27.0.md` for validation limits.

## 0.26.7 — Manage accounts and stack saved quota

- Rename remembered accounts, with the account email as the default label. Add a per-account sidebar visibility switch independent of statistics and cloud sync selections.
- Stack quota rows with the signed-in account first. Preserve each account’s last observed balances and exact reset timestamps across switches and restarts; mute inactive component colors without an overlay or extra card borders.
- Delete an account’s local quota cache, credit baselines, quota history, token/cost statistics and downloaded sync statistics after confirmation. Keep other accounts intact and suppress deleted history during rescans and subsequent imports. The signed-in account may collect new observations after deletion; original cloud and other-device data remains.
- Apply the shared behavior to Windows and macOS, with native account controls and quota rows on macOS.

## 0.26.6 — Revalidate Codex enhancements after runtime updates

- Only wrap recognized direct stdio commands. Pass startup configuration reads, sign-out, help, unknown commands/options and other transports through unchanged.
- Check the native runtime in an isolated home using initialize, initialized and config/read before enabling enhancements. Confirm manager-owned context overrides, cache successful checks, and invalidate them when the runtime, manager build or enhancement configuration changes.
- Use the original runtime and arguments when preparation or validation fails. Cool down failed checks, preserve saved settings, and never replay an already submitted request. Existing context, budget, fork and queue behavior stays enabled on verified runtimes.
- Share the compatibility gate across Windows and macOS; use the full handshake in the Windows executable preflight. Report compatibility evidence through doctor and log specific disconnect causes.

## 0.26.5 — Restore Codex desktop startup policy reads

- Pass the new `app-server proxy` command through unchanged instead of treating it as a direct stdio server and injecting context settings into it.
- Allow the native Codex app-server to finish sending its response after stdin EOF instead of terminating it immediately. Retain bounded cleanup for runtimes that remain alive after EOF.
- Apply the shared runtime fix to Windows and macOS, and cover graceful completion and timeout cleanup with regression tests.

## 0.26.3 — Cross-platform runtime ownership cleanup

- End the owned native stdio runtime when its client disconnects, its original parent disappears, or its wrapper exits. This prevents orphaned old connections from repeatedly claiming the same chats after upgrades.
- Keep genuine multi-client conflicts protected, and validate cleanup with a real client/wrapper/native-process regression test.
- Publish the accumulated stable LZMA2 Windows installer, quota activation, reset notifications and settings improvements for both desktops.

## 0.26.2 — Native quota reset notifications

- Notify through Windows and macOS when the 5-hour quota, weekly quota, or both reset. Combine adjacent readings and persist delivery IDs to avoid duplicate alerts.
- Add an independent notification switch, enabled by default, without requiring automatic model probes.

## 0.26.1 — Settings switches and connection conflict guidance

- Use sliding switches in Windows settings and native switch controls for quota activation on macOS.
- Show an explicit multiple-connection warning instead of asking users to open an already registered chat. Keep budget edits blocked until the conflict is resolved.
- Continue the stable LZMA2 installer and existing in-place update path; this is not the Lab distribution.

## 0.26.0 — LZMA2 stable upgrade and quota activation

- Package the normal Windows installation with LZMA2; preserve existing data, integration and ZIP automatic updates. No isolated Lab profile.
- Include weekly reset probing, one-time activation schedules and wake-up lead recommendations on Windows and macOS.

## 1.0.0 — Smaller Windows installers (research branch)

- Compress the complete Windows payload with LZMA2, with a pinned, embedded public-domain decoder; preserve the existing installer UI, application UI and runtime files.
- Retain destination validation, checksums, cleanup and standalone installation. Keep standard ZIP updates readable by existing versions.
- Share version 1.0.0 across Windows and macOS. macOS packaging and behavior are unchanged; this branch is not a published release.

## 0.25.4 — Read long chat histories in bounded chunks

- Stream history records before projecting statistics, allowing projected histories up to 1 GiB per segment instead of rejecting every chat above 128 MiB.
- Preserve complete-record, fork byte/ordinal boundary, append-cache and UTF-8 handling in the shared Windows/macOS reader.

## 0.25.3 — Interactive quota charts

- Add an independent pointer-following guide and data tooltip to each quota chart, with the projected depletion date and time shown beside the forecast.

## 0.25.2 — Independent menu entry and safe compensation retirement

- Give macOS a stable independent product identity and migrate legacy native preferences without changing the installation or shared data directory.
- Separate status-entry, icon and main-window lifecycles on both desktops; distinguish resource readiness from actual visibility.
- Retire external compaction compensation, migrate enabled settings to off and remove its controls on both platforms. Native thresholds and saved budgets remain available.
- Retain applied compensation across reconnects, retry incomplete restoration, and stop compensation-triggered compaction immediately after disabling.
- Clarify that reported usage and native compaction accounting can differ; a 920K target does not guarantee a 900K reported-usage boundary.

## 0.25.1 — Reliable global shortcuts

- Add native Mac shortcut settings alongside Windows, including recording, disabling, clearing and restoring the default.
- Reject bare typing keys and Shift-only character shortcuts; normalize equivalent modifier names before registering or saving.
- End recording when leaving the shortcut page, changing applications, clearing or restoring a binding; report a failed resume accurately.
- Add shared validation fixtures, native registration and lifecycle tests, and packaged Windows recording/clear regressions.
- Retain installer payload and OTA archive verification while removing the standalone Windows EXE checksum file.

## 0.25.0 — Real-budget compensation and update identity

- Recognize a running installation-owned Windows UI even when the install pointer has moved to a different version, so upgrades can close it before launching the replacement.
- Reject same-version, older and malformed offers again at the Windows prompt; use the native Mac bundle version for displayed versions and update eligibility.
- Separate the local accounting catalog from real context budgets so historical-reasoning compensation works near the configured capacity, with real-usage compaction at turn boundaries.
- Keep usage, capacity and rings based on the original budget on both desktops. Preserve the official Codex executable, existing settings and cloud-sync data.
- Verify an installed Windows controller from its recorded daemon script and bundled Node executable when Windows does not expose the process command line. Continue refusing to stop unidentified processes.

## 0.24.3 — Use the installed app version for update checks

- Run update discovery and verified installation from the desktop app, using its own product version as the authority. A stale or newer background controller can no longer offer the UI's current version as an update.
- Store desktop and controller update caches separately to prevent version races. Recheck against the desktop version immediately before installing on Windows and macOS.
- Keep the controller's own background update checks for service maintenance; its cached status no longer controls the desktop prompt or update button.

## 0.24.2 — Accounts and devices in cloud sync

- Identify Codex accounts automatically and keep each account's local and synced history separate, including after login or plan changes.
- Discover accounts and named devices through an encrypted directory. Share one private repository and sync key across accounts and devices.
- Choose current, all, or selected accounts, select devices for cost/token totals, and pause sync independently per account. Selections are local; unchecking preserves cached history.
- Preserve account-specific import caches and attribute requests using observed login periods. Unassigned older records remain available through an explicit display option.
- Windows and macOS share the same controls and accounting rules. Existing 0.24.1 numeric manifests remain readable; update all devices to 0.24.2 to discover accounts across devices.

## 0.24.1 — Copy saved cloud credentials and start sync directly

- Keep saved Token and key visibly masked and marked Saved on both platforms; dedicated copy buttons work after saving and reopening settings. Credentials remain in DPAPI / Keychain and are retrieved only on explicit copy.
- Remove the 16-character minimum for nonempty sync keys.
- Make Enable and sync / Save and sync available before the enabled setting has been saved, fixing the grey Mac sync button. Refresh account quota before syncing and verify credential writes by reading them back.

## 0.24.0 — Encrypted multi-device sync and persistent quota monitoring

- Add private repository / Secret Gist cloud sync to both desktop settings, with OS-protected credentials, encrypted numeric records, account isolation, response deduplication and configurable intervals. See [setup](docs/en/CLOUD_SYNC.md).
- Keep per-chat quota monitoring active after queues finish, protect later manual turns and add a global monitoring switch.
- Fix compensation action routing and Cloud sync tab navigation; preserve sidebar selection position and add scroll-edge blur, model/effort event lanes and response timestamps.

## 0.23.5 — Compaction compensation after interruption and message edits

- Recognize interrupted turns as persisted terminal events, so continuing after a pause can reserve historical reasoning overhead before applying a smaller context budget.
- Resolve inherited history by immutable rollout ID after message edits, including repeated edits of the same chat. Preserve byte and ordinal boundaries, reject ambiguous files and cycles, and reuse bounded history caches.
- Mark older running Codex bridges as needing a restart to load these compensation fixes.
- Validate the pause/shrink/continue path against the unmodified runtime with local mock responses, alongside history and cache regressions. Shared fixes apply to macOS and Windows.

## 0.23.4 — English extension skill and tighter sidebar spacing

- Place the sidebar scrollbar close to the divider instead of leaving a wide unused strip.
- Rewrite the bundled skill in English and describe Context Manager as a local Codex extension for context control and quota-aware task queues.
- Explain reserves, release stages and pause/resume scheduling around 5-hour and weekly quota windows, with the existing CLI entry points and installation method.
- Align English/Chinese introductions and CLI guides with this positioning.

## 0.23.3 — Stable slim sidebar scrolling

- Keep a fixed narrow scrollbar gutter on both platforms, with a thin grey track and thumb that do not widen or flash white during interaction. Expanding Recent no longer changes the content width.
- Use thinner white outlines for project and Recent icons. Preserve native scrolling and drag controls.
- Simplify native speed formatting to avoid Swift type-checker timeouts without changing displayed values.

## 0.23.2 — Smaller Windows packages and fresh update checks

- Add a one-shot outline-then-fill quota icon intro, respecting reduced motion; enlarge the tray Apply button and remove its redundant cancel control. Show continuously refreshed observed response speed, a recent trend and direction arrows for running chats.
- Make Recent collapsible and persist its state; projects and recent chats share one scroll area with content-driven heights.
- Use open/closed folder icons without chevrons, highlight hovered project rows, and remove sidebar blur bands on both platforms.
- Show a compact update action beside the version in both sidebar headers, including the running update state.
- Keep Check for updates available after finding a release on both desktops; manual checks bypass the successful-result cache, and installation refreshes the release before launching. Failed refreshes preserve the offer without silently installing stale builds.
- Package only the supported English/Chinese Electron locales, preserve the graphics/runtime components and independent Node, and use stronger compatible ZIP/Deflate compression when 7-Zip is available at build time.
- Validate the packaged Windows interface in both languages as well as installation and OTA.
- Trim unused tokenizer encodings and duplicate bundles from Windows packages using the same packaging rule as macOS. Keep input-budget checks and statistics unchanged.

## 0.23.1 — One-command skill installation

- Install or update the bundled GitHub skill with `context-manager skill install` on both platforms, with a custom skills-directory option.
- Preserve local edits and unrelated files; require explicit `--force` to replace modified skill content.
- Document the skill’s purpose, CLI scope and installation in English and Chinese.

## 0.23.0 — Optional compaction compensation and agent queue CLI

- Add a bundled context-manager skill and global/chat CLI commands for defaults, visible context budgets and read-only speed analysis; no speed-mode switching.
- Add a JSON queue CLI backed by the existing controller, with revision checks, idempotent add requests, literal file/stdin input and bundled-runtime launchers for both platforms.
- Add an independent, default-off experimental switch on Mac and Windows. Preserve the official runtime and label the larger runtime window separately from the app's target budget.
- Reconstruct active reasoning lengths from bounded local-history caches, respecting compaction replacement and fork boundaries. Restore the original window when disabled; show unavailable or insufficient-headroom states without guessing.
- Keep logical budgets and incoming-input preflight unchanged while reserving native accounting headroom between turns. Preserve the preference across upgrades.
- Validate the original-runtime control reproduction, compensation, readback and restoration with isolated loopback fixtures; this does not establish live-provider or Computer Use acceptance.


## 0.22.5 — Task composer and quota graph improvements

- Fix Electron 44 image/file clipboard handling; align composer actions, remove the expand action and redundant model chevron, and place square attachments above the prompt.
- Keep the practical current-cycle forecast first, with optional cycle overlay disabled by default. Place USD per quota percentage point and historical comparisons below, with six-cycle overlays, compact dates alongside the legend and precise hover cards.
- Add configurable smoothing isolated by cycle/segment while preserving raw hover values and forecasts. Center period controls and slightly increase line weight.
- Include cumulative 0.22.1–0.22.4 task settings, background chat execution, compaction commands, budget startup fixes, finer quota sampling, Credits history and automatic queue archives. Keep queues marked EXP.
- Synchronize native SwiftUI/AppKit macOS UI and the Windows desktop; publish both platform installers together after Actions validation.

## 0.21.7 — Manual compaction and macOS parity audit

- Add a bordered Compact now action beside Apply on both platforms, available only for an idle connected chat. Use native compaction with runtime checks, duplicate protection and safe handling of input arriving during compaction.
- Align native cost range defaults with the selected calendar day, clear stale native chart hover selections when data changes, and include Token / pp in native hover details.
- Audit recent analytics parity across both native Swift Charts and Windows charts; macOS execution still requires a Mac.

## 0.21.6 — Reliable slider handle dragging

- Fix Windows maximum-window handle hit testing: the visible outer half now receives pointer input. Pick the actual pressed handle and retain its grab offset throughout dragging.
- Keep linked compression scaling and model limits. Improve macOS close-handle selection and retain the grab offset; native handles already fit within their control bounds.
- Verify a real mouse drag from the outer edge at maximum capacity, including no initial jump and linked threshold reduction.

## 0.21.5 — Simpler analysis and date selection

- Add historical date selection and exact custom start/end times to the Token cost calendar on macOS and Windows.
- Default to Simple mode for practical quota and usage charts; keep statistical charts in Advanced analysis, with model comparisons shown in Simple only when at least two models have comparable data.
- Replace prominent fit statistics with plain-language interpretations. Collapse technical details and mark conversion ratios as insufficient, limited, or relatively consistent observations rather than official exchange rates.
- Move chart reading guidance into title info controls and hide weak fit lines.

## 0.21.4 — Token cost calendar

- Add local Token API cost estimates as a contribution-style heatmap or line chart on macOS and Windows, with day/week/month/year views and model filtering. Yearly lines aggregate the latest 12 calendar months.
- Reuse chat Standard pricing and cache-write assumptions; show missing and unpriced records separately. Retain up to 366 days and backfill available local logs.
- Match analytics hover cards to the conversation chart tooltip style and hide them during scrolling.
- Keep bordered return controls visible while scrolling in analytics and native defaults settings.

## 0.21.3 — One quota page

- Show quota predictions first, followed directly by advanced analysis on the same scrollable page on Mac and Windows.
- Remove the Advanced analysis / Back to prediction navigation toggle; retain the bordered Back to budget button.
- Keep model filters, chart categories, and reading guidance directly available below the outlook, preserving scroll position when filters change.

## 0.21.2 — Model-specific advanced analysis

- Add a model selector to advanced quota analysis on macOS and Windows, filtering local Token totals, rankings, and comparable intervals together.
- Calculate model quota relationships only from single-model intervals; keep account usage curves and forecasts labelled as account-wide.
- Replace expandable chart data dumps with shared reading guidance explaining each graph and how to interpret comparisons.

## 0.21.1 — Compact project sidebar

- Remove the main sidebar quota analytics entry on both platforms; keep analytics available in quota settings.
- Place the version before Settings and tighten project heading and project row spacing.
- Preserve Recent chat spacing and quota footer height, with native SwiftUI/AppKit on Mac and the existing Windows UI.
- Show quota analytics across the full application content area with the standard bordered Back button.
- Suspend chart hover updates during scrolling on both platforms; defer Windows page replacement until scrolling is idle.

## 0.21.0 — Quota outlook for 5-hour and weekly limits

- Make remaining quota, time to use it all, and expected unused quota at reset the default analytics view on both platforms.
- Forecast each reported cycle independently from fresh observations of the current account; keep unknown historical accounts separate.
- Display a single current-cycle curve with actual timestamps and dashed projections, ending at depletion or reset.
- Move historical comparison charts into Advanced analysis; explain unavailable predictions instead of inventing a result.

## 0.20.3 — Inline details and useful quota history

- Show context details directly below one compact budget editor on both platforms; Apply remains explicit and dragging never saves.
- Remove redundant main-panel actions while retaining backend safety checks.
- Automatically select useful observation history, preserve manual source choices, and hide unsupported 5h metrics and charts.
- Normalize reset countdown jitter and support labelled same-cycle net changes across recording gaps, without fabricating hourly usage.

## 0.20.2 — Quota projection under rounded readings

- Base the central quota projection on consumption per observed hour, with hourly aggregation for slower/faster scenarios.
- Prevent long stretches of unchanged integer percentages from producing a flat forecast despite ongoing usage.
- Retain 0.20.1 worker lifecycle fixes and the shared cross-platform analytics UI.

## 0.20.1 — Reliable analytics worker restarts

- Close the quota ledger before retiring its worker and wait for that worker to exit before opening another one.
- Apply SQLite lock waiting before switching journal mode, preventing transient Windows startup failures.
- Exercise repeated idle/restart cycles and inspect privacy only after the ledger is closed.

## 0.20.0 — Cross-platform quota analytics

- Align Mac with the current Windows sidebar, Credits indicator, settings entry and details toolbar.
- Add six primary quota charts and advanced trends, model/cache comparisons, distributions, projections, anomalies and token rankings from one shared analytics report.
- Backfill numeric observations from local history, deduplicate response usage, and resume bounded incremental scans in a worker with a persistent ledger.
- Separate account observations, missing cycles, resets and gaps; present token/percentage relationships as local correlations rather than official exchange rates.
- Share and preserve Credits baseline preferences, including compatible Windows legacy baselines.

## 0.19.20 — Credits balance and context details

相较于 0.19.18，本版本改进 Windows 侧栏与上下文详情：

- **Credits 余额**：设置入口移至侧栏顶部版本号左侧；底部新增两行圆形余额入口。大额使用 K/M 等缩写，悬停显示完整数额，点击进入账户额度详情。标签为灰色小字，数字为白色，并留足圈内空间。
- **Credits 进度**：复用额度胶囊的边框粗细、顶部中点顺时针起始、端点圆点与告警颜色。首次读到余额和每次观察到余额增加时，以当前数额建立新基准；消费后按当前余额占基准的比例显示，基准在本机保存。此进度为本机观察值，不代表官方提供的总额度。
- **手动重置基准**：设置的账户额度页新增「重置 Credits 基准」，可将当前余额设为新的 100%；余额为零时保持空圈。未知余额不当作零，读取失败或缓存过期时需先刷新。
- **上下文详情布局**：返回预算和刷新按钮使用一致的带框样式；标题放到按钮行下方，增加留白，并移除聊天名称副标题。

本次界面改动面向 Windows；macOS 保持现有界面，两端继续使用同一产品版本。更新保留预算、缓存与偏好。

Compared with 0.19.18, this release refines the Windows sidebar and context details:

- Move Settings beside the version in the sidebar header. Add a two-line circular Credits balance with K/M abbreviations, an exact-value tooltip and a shortcut to account quota details.
- Match the Credits ring to quota outlines, clockwise progress from top center, endpoint dots and warning colors. The first balance and each observed increase establish a locally saved baseline; spending reduces the displayed ratio. This is a local observation, not an official total-credit allowance.
- Add **Reset Credits baseline** in account quota settings to use the current balance as the new 100%. Zero stays empty; missing balances remain unknown, and stale observations must be refreshed before resetting.
- Give Back to budget and Refresh matching bordered buttons, move the context-details title below the toolbar, and remove its chat-name subtitle.

These UI changes target Windows. macOS retains its existing interface and shares the same product version. Updates preserve budgets, caches and preferences.

## 0.19.18 — Projects, quota and update prompts

相较于 0.19.6，本版本统一包含以下更新：

- **项目与最近聊天**：新增可展开的项目侧栏；最近聊天包含项目内和独立聊天，按最新活动实时排序。聊天副标题显示项目名与接入状态。
- **额度显示**：新增侧栏额度、重置时间和实时倒计时；仅显示账户实际返回的周期。剩余低于 20% 显示黄色，低于 5% 显示红色，并兼容仅每周额度及积分账户。
- **Windows 界面**：等宽额度胶囊以顺时针边框和端点圆点显示剩余比例；调整侧栏比例、字体、设置按钮和聊天背景，列表底部使用柔和渐隐。
- **上下文详情**：详情回到主窗口右侧，切换聊天时直接查看对应统计。Windows 保留滚动位置和未保存的预算输入。
- **统计事件**：悬浮卡和选中详情显示模型、思考深度的前后变化，以及 ⚡ Fast / ⚡⚡ Ultrafast 标记。
- **Windows 快捷键**：窗口被其他窗口遮挡时，按一次即可置前；只有已聚焦时才隐藏。
- **Windows 更新提示**：启动发现新版本时可选择更新、本次跳过或关闭自动检查；设置中可重新开启或手动检查。macOS 保留原有后台检查和手动更新流程。

预算、缓存和偏好会在更新时保留；只有选择更新后才下载安装。

Compared with 0.19.6:

- Expandable projects and a live Recent list covering all chats, with project names and connection status.
- Sidebar quota with actual reset cycles, reset times and live countdowns; yellow below 20%, red below 5%, including weekly-only and credit-only accounts.
- Refined Windows sidebar, equal-width quota capsules with clockwise outlines and endpoint dots, clearer chat cards and soft list fades.
- Context details in the main pane; Windows preserves per-chat scroll positions and unsaved budget input.
- Model/reasoning transitions and ⚡ Fast / ⚡⚡ Ultrafast markers in chart details.
- A Windows shortcut that raises a covered window in one press and hides it only when focused.
- A Windows startup update prompt with Update, Skip this time and Disable automatic checks, plus settings controls. macOS retains background checks and manual installation.

Updates preserve budgets, caches and preferences. Downloads and installation require choosing Update.

## 0.19.6 — Shared core and cross-platform maintenance

- Integrate main 0.18.3 update recovery and approved Mac quota/control-panel design with the Windows 0.19.5 port.
- Separate pure budget/state/update rules, control API contracts, presentation and OS adapters; both interfaces submit visible budgets to the same authority.
- Generate native API routes from one specification and check JS/Swift budget parity with shared fixtures.
- Preserve future state fields and reject corrupt state instead of silently resetting it; replace stale same-version services and reclaim verified unused Windows installations.
- Require Linux core checks, native Mac build/package validation, and Windows build, installation, same-version rebuild, cross-version upgrade and OTA checks.
- Publish both platforms together with platform-specific update manifests while preserving the 0.18.x Mac update feed.

## 0.19.5 — Synchronized slider and progressive motion

- Remove fill-width transitions so the blue fill, headroom and handles follow the same drag frame.
- Accelerate particles progressively toward the right with the existing 80/20 budget weighting, keeping randomized drift and pacing.
- Adjust playback speed without restarting phases, and batch animation reads instead of rewriting every particle during drag.

## 0.19.4 — Continuous trends and inline chart values

- Join available chart measurements across missing intervals with straight lines on Windows and macOS.
- Add left-axis values, compact color legends and a pointer-following Windows data card so interval values can be read without scrolling down.
- Keep missing values, interval statistics, EMA resets and raw-record details unchanged; preserve native Apple chart rendering within measured intervals.

## 0.19.3 — One-command Windows EXE build

- Make build:win compile and compress the payload into a self-contained Setup.exe by default.
- Keep directory-only builds and explicit update-ZIP packaging available as separate commands.
- Upload the Windows installer and update archive as separate Actions artifacts to avoid downloading two copies for installation.

## 0.19.2 — Compact Windows budget layout

- Put context details beside the saved budget summary and remove the redundant instruction below the slider.
- Use equal-sized main action buttons, with Apply to this chat to the right of Stop auto apply.
- Reduce main-page spacing at the default window height so budget actions are easier to reach.
- Slow slider particles with independent randomized speed, position, size and gentle drift; preserve 80/20 budget weighting and animation continuity across refreshes.

## 0.19.1 — Apple-led cross-platform interaction

- Align Windows budget control order, percentage/window preset rows, model readiness, minimums and strict readback confirmation with the native Apple interface.
- Open context details in a modal sheet with preserved budget drafts, matching summary/chart/category ordering, smoothing controls and record selection.
- Match hover-versus-pin behavior, stale-request handling and inline tray save/cancel feedback; keep floating settings and the larger chat sidebar.
- Preserve all Apple native view sources, materials and Liquid Glass; retain the shared core and dual-platform build workflow.

## 0.19.0 — Unified Windows and macOS codebase

- Merge upstream 0.18 quota support with the Windows adaptation and keep both platform shells on one shared core and product version.
- Standardize floating settings into General, Global defaults, Account quota, Codex integration and Shortcut sections, opened by a bottom-left gear.
- Keep native SwiftUI/AppKit controls and materials on macOS, including Liquid Glass on supported SDKs and systems.
- Add Windows quota bars and percentage, remaining amounts, reset times, multiple quota pools, stale states and manual refresh.
- Package nested platform modules in the macOS installer and provide one workflow that builds Windows x64 and macOS arm64 from the same commit.

## 0.17.4 — Window toggle, slider motion and Windows history paths

- Toggle the main window with the configured global shortcut, including Ctrl+Shift+M by default.
- Increase slider particle count and speed with 80% compaction-threshold and 20% context-window weighting, updating live while dragging.
- Resolve Windows extended-length rollout paths through the native filesystem API and normalize drive/UNC namespaces for local-history containment checks.
- Enable integration by default after its startup check; retain explicit user choices and preserve native startup if automatic activation fails.
- Explain the disabled legacy early-compaction patch while retaining native automatic compaction and configurable thresholds.

## 0.17.3 — Windows sidebar and launch diagnostics

- Display native chat names in the sidebar, budget view, statistics and tray instead of falling back to IDs.
- Move sidebar controls into a floating Settings dialog opened by a bottom-left gear, with general, defaults, integration and shortcut tabs.
- Flush each native stdio write so short initialization messages reach Node before EOF; add rotating stage/timing/byte-count logs and an Open integration logs action.

- Install only the tray and interface by default; make desktop integration an explicit Settings action, with a startup probe before registration and restoration on disable.
- Give the installer, tray and service stable working directories so launched processes do not hold the extracted payload directory open.
- Prevent a late service attachment from keeping an already-closed runtime wrapper alive.

- Align trend cursors, selected points, event markers and pointer hit testing with one padded horizontal scale.
- Add configurable global show-window shortcut, defaulting to Ctrl+Shift+M, with recording, conflict handling and saved preferences.
- Unify control corners at 10px and prevent the information button from stretching with the heading.
- Make the three-chat synthetic preview explicit and add an entry to open real local chats.
- Package Windows as a self-contained Setup.exe with an embedded, checksum-verified payload and automatic temporary-file cleanup, reusing the existing installation and upgrade flow.


## 0.18.3 — Resilient update checks

- Prefer the public release manifest instead of depending on anonymous GitHub REST API requests; retain API fallback for older releases.
- Distinguish rate limiting, access refusal, network failure, and invalid metadata. Honor per-source retry/reset times and coalesce/throttle repeated checks.
- Offer retry timing and a manual release-page download link without asking users for tokens.
- Bind downloads to the manifest checksum as well as the existing sidecar and installer payload checks.


## 0.18.2 — Compact menu item and concrete credits

- Reduce the menu item width from 56 to 44 points and trim unused image canvas, without shrinking the bolt or percentage text.
- Replace the generic extra-credit availability message with the reported numeric credit balance. Hide the line when no finite balance is provided.


## 0.18.1 — Striped lightning quota indicator

- Apply the approved B design: vertical stripes form a lightning bolt, progressively emptying as remaining quota decreases.
- Bring the transparent percentage label 2.5 points closer to the bolt, keeping its lower-right placement.
- Preserve the shared dropdown, floating control panel, budgets, preferences, and caches.


## 0.18.0 — Quota indicator and floating control panel

- Consolidate sidebar settings in a bottom-left floating control panel, including inline navigation to global defaults.
- Replace the old menu-bar logo with stepped bars and a remaining-percentage label. Bars progressively become hollow as quota decreases.
- Integrate remaining quota and reset times into the existing chat menu; no extra quota window or ring.
- Show extra-credit availability separately from periodic quota percentages.
- Support multiple usage pools without inventing missing values; unavailable and stale observations are labeled.
- Read quotas through the official runtime without opening chats or generating model output. Cache for five minutes and offer manual refresh.


## 0.17.2 — Complete OTA cleanup

- Retry delayed macOS disk-image detach operations before deleting downloaded files.
- Record interrupted cleanup and retry after startup; never recursively remove a mounted installer volume.
- Includes 0.17.1 upgrade inheritance, single configuration snapshot, and obsolete runtime cleanup.


## 0.17.1 — Upgrade inheritance and runtime cleanup

- Preserve existing and unknown settings fields across upgrades; keep one lightweight pre-upgrade configuration snapshot without copying runtimes or chat caches. Same-version reinstalls do not duplicate snapshots.
- Preserve newer state schema versions instead of silently downgrading their version marker.
- Replace app/code as before; now remove unused older bundled Node binaries and their obsolete licenses after a successful install.
- Remove the disabled legacy patched core when no process is using it.
- Defer in-use runtime cleanup until processes exit; retry at startup and every five minutes.
- Preserve budgets, language, chat caches, user backups, unknown files, and symlink targets.


## 0.17.0 — Local chat cache and click-to-install updates

- Discover local chats at startup without the 30-chat discovery limit; restore last usage from a persistent, bounded-tail cache.
- Skip unchanged files and read appended records only; refresh in the background or with Sync local chats.
- Show cached chats separately from live connections; preserve live readback and compaction safeguards.
- Check GitHub for updates automatically every six hours. Download and install only after an explicit click, verifying checksums and native installer payload integrity.
- Preserve budgets, language, and caches during updates. Keep the official Codex runtime and 920K support.


## 0.16.2 — Forward-compatible 920K and lightweight distribution

- Remove app-name and runtime-version allowlists; retain runtime identity checks and per-chat window readback.
- Enable 920K with the native 0.163.0-alpha.10.2 runtime; verify compaction guards, native/extended transitions, defaults, and forks using local integration fixtures.
- Recognize prerelease runtime versions without selecting a patched runtime.
- Disable the optional early-compaction runtime fix, including previously enabled preferences. The early-compaction fix is disabled because it replaces the Codex core with a modified binary lacking the official Codex signing identity, which can prevent Computer Use from working. The 920K extension only changes configuration and keeps the official runtime.
- Ship a DMG with only the o200k tokenizer dictionary, preserving standalone installation.

## 0.16.0 — 2026-10-17

- Add English and Chinese UI across the menu bar, main settings, context details, charts, runtime notices, hooks, and installer.
- Add a saved Automatic / Chinese / English preference; automatic selection uses named China, Hong Kong, Macao, and Taiwan time zones, with English elsewhere. Manual selection takes precedence.
- Refresh native menus and chart presentation after language or timezone changes without changing budgets or user-authored names.
- Add linked English and Chinese READMEs, English usage/development guides, and shared localization documentation.
- Adopt the MIT license as selected by the owner; retain third-party licenses and notices.

## 0.15.6 — 2026-10-17

- Keep a statistics-only event projection in the bounded parser cache; omit duplicated tool-completion bodies, encrypted reasoning payloads and image data while preserving accounting fields and event ordinals.
- Budget the parser cache by retained projected data, allowing large active histories to stay incremental without increasing its limit.
- Add equivalence tests across timing, pricing, compaction, steering, images, rollback and fork boundaries.
- Add a repeatable isolated append benchmark and 160-request multi-chat cache rotation/recovery test.
- Retry a helper version-probe timeout once during installation; distinguish persistent timeouts from incompatible versions.

## 0.15.5 — 2026-10-17

- Prevent malformed IPC envelopes from terminating the service and bound frames before a newline arrives.
- Fix event-only chart aggregation creating empty buckets and crashing on uneven record counts.
- Select native metadata databases by numeric schema version.
- Reuse statistics after parsed-history cache eviction by checking source file and index dependencies.
- Avoid cloning unchanged worker results and reserializing unchanged HTTP statistics.
- Retry transient runtime version checks instead of permanently caching an unavailable runtime.
- Pause the MAX gradient when its main panel is inactive or its control is disabled.
- Add regression coverage for corrupt frames, uneven event counts, cache eviction and repeated abrupt service restarts.

## 0.15.4 — 2026-10-17

- Apply the new app icon to the app bundle and installer; match the menu-bar glyph to its ring and three bars while preserving live usage.
- Give app icon resources content-based names to avoid stale icon cache entries.
- Reject packaging a prebuilt panel from a different version.
- Explicitly isolate the details view to the UI actor for the macOS CI toolchain.
- Consolidate download, installation, update and release-status documentation.

## 0.15.3 — 2026-10-16

- Fix horizontal-axis hover being ignored and stale highlights remaining after pointer exit.
- Cache chart scale mapping, coalesce pointer bursts to display-rate updates, and render crosshairs independently from detail selection.
- Preformat bucket summaries off the UI thread; construct raw-record rows only when expanded.
- Give chart interaction priority over automatic data refresh and apply deferred results after pointer exit.

## 0.15.1 — 2026-10-16

- Sort chats by real activity rather than the time a bridge snapshot was received; running chats lead, then recent starts/completions.
- Backfill activity from native recency and turn timestamps without reading message bodies; record lifecycle timestamps on new bridge connections.
- Keep recently completed user chats in the menu after unload or disconnect, while excluding temporary and managed sessions.
- Preserve stable tie ordering and existing hover/drag row freezing.

## 0.15.0 — 2026-10-16

- Schedule UI refreshes according to visibility and activity, with immediate wake-up when opened and bounded service-recovery attempts.
- Coalesce observation persistence while retaining synchronous budget/config writes; improve statistics worker affinity and release idle workers earlier.
- Add an Apple Silicon GUI installer with a pinned, checksummed Node runtime and precompiled panel; no end-user developer tools required.
- Install runtime binaries under immutable paths and replace application/code directories only after complete staging.
- Add package-integrity and empty-PATH installation tests, private artifact workflow, and signing/notarization documentation.

## 0.14.1 — 2026-10-16

- Fix extension off/on permanently shrinking 920K budgets to 828.4K. Restore pre-disable values unless explicitly edited while native mode was active.
- Refresh untouched menu drafts after restored policies arrive; distinguish draft targets from actual/last observed windows.
- Preserve legacy native-budget percentages on first extension activation and tolerate malformed RPC/input shapes without crashing the bridge.
- Add offline load, mode-fuzz, backpressure, recovery, native UI and chart interaction stress coverage.

## 0.14.0 — 2026-10-16

- Add an independent context-extension toggle with off, waiting-for-Codex, pending-restart and active states, plus in-app explanation and repository documentation.
- Remove the misleading 920K activation banner when no Codex connection exists.
- Restore per-model native slider limits when disabled, including global defaults; preserve smaller budgets and clamp oversized ones without changing the running engine in place.
- Keep global defaults and fork inheritance working in native mode; fresh installs default off and upgrades preserve the previously enabled extension.

## 0.13.0 — 2026-10-16

- Add global defaults for newly created user chats with K-precision sliders and a copy-from-current-chat action.
- Read and inject a frozen default budget before thread creation, then persist it independently for that chat.
- Keep forks on parent inheritance, existing chats on their saved budgets, and temporary/managed sessions outside global-default application.
- Report when a running desktop bridge still needs the one-time upgrade restart; subsequent default changes apply without restarting.

## 0.12.1 — 2026-10-16

- Fix desktop startup config precedence: consolidate caller overrides after the app-server subcommand, then append the 920K catalog settings.
- Reproduce the real desktop argument shape in native integration tests and verify resolved configuration plus the 920K token-usage event.
- Identify older connections that missed the catalog, require restart before budget changes, and preserve converted budget display for unloaded chats.

## 0.12.0 — 2026-10-16

- Add a 920K local input ceiling across models through a separate startup catalog; preserve existing visible budgets during migration.
- Limit total-mode auto-compaction to 904K, compact at turn completion, and guard large next inputs before forwarding. Failed or insufficient compaction holds the request.
- Show a purple animated progress bar in MAX CONTEXT mode, with a hard slider endpoint and reduced-motion support; keep window and card backgrounds unchanged.
- Keep old runtime connections on their original metadata until restart; do not claim the extension is already active.
- Wait for automatic startup registration to finish before returning, so its delayed job cannot overwrite a subsequent external setting.

## 0.11.0 — 2026-10-16

- Open the menu below the status icon toward the right, with screen-edge clamping and outside-click/Escape dismissal.
- Replace a hovered chat row with the shared dual-handle budget slider and explicit Apply/Cancel controls.
- Preserve draft revisions and advanced reserves, freeze row ordering during editing, and report queued or blocked application states.

## 0.10.0 — 2026-10-16

- Rename the visible app to Context Manager and replace the menu-bar text with a robot inside a live usage ring.
- Show running chats first in a compact menu, with usage rings and numbers on the right, followed by recent chats.
- Open a chat’s settings directly from its menu row; retain unknown/stale usage states and use observed capacity for percentages.

## 0.9.1 — 2026-10-16

- Recover saved parent budgets for native desktop forks that bypass the bridge fork RPC; queue application automatically at a safe turn boundary.
- Preserve explicit child settings and disabled policies; use the actual fork parent, not the history-storage ancestor.
- Keep native window controls clear of sidebar chrome; replace the sidebar heading with a compact connection light.
- Refresh untouched slider drafts when an inherited policy arrives.

## 0.9.0 — 2026-10-16

- Add an optional, disabled-by-default early-compaction fix switch in the native sidebar.
- Select an independently installed, pinned Codex 0.160.0 runtime on the next launch, with integrity checks and version-mismatch fallback.
- Distinguish saved preference from active runtime; disabling takes effect on the next launch.
- Provide reproducible Apple Silicon builds and offline validation for the community reasoning-accounting patch.

## 0.8.1 — 2026-10-16

- Use Standard base rates for all panel cost estimates, with no Fast surcharge or price comparison.
- Preserve actual response configurations and display names as `GPT-6 Astra · High · Fast`.
- Keep window and compaction details in the expanded response metadata.

## 0.4.0 — 2026-10-16

- Automatically show a menu-bar entry when Codex connects, with connection status and a settings shortcut.
- Keep the entry available after closing the settings window; background attachment does not open or focus a window.
- Detect an existing entry by its canonical executable path and avoid reopening it on reconnect.
- Recover window confirmation when a model switch clears the bridge expectation but a fresh matching report is available.
- Add an isolated native UI test for automatic appearance and reconnect behavior.

## 0.3.0 — 2026-10-16

- Enter usable context capacity directly; automatically invert the model's usable percentage.
- Set compaction as a percentage of usable capacity, with linked previews and 80/85/90% presets.
- Keep ratio selection when changing window presets; move reserve and retained-floor inputs to advanced settings.
- Show usable targets and compression ratios in Hook stats; retain legacy raw-policy compatibility.
- Verify exact runtime readback, native/controller arithmetic parity, integer limits and service reconnection during generation.

## 0.2.0 — 2026-10-15

- Register automatic desktop attachment so the original Codex icon remains the daily entry point.
- Start control services on demand without opening the settings panel or a dedicated launcher.
- Preserve the normal macOS application launch chain and retire the Node-based desktop launcher.
- Restore owned startup settings on removal and preserve external edits.
- Test ordinary Launch Services environment inheritance with an isolated, permission-free probe app.
- Show the saved window budget, effective percentage and expected capacity together.
- Label previous runtime readbacks as pending until the new budget is confirmed.
- Clarify that compaction settings specify a usage threshold rather than window capacity.

## 0.1.0 — 2026-10-15

- Native macOS control panel and dedicated Codex launcher.
- Per-chat window and total-scope compaction settings.
- Idle-boundary single-thread reload with transparent RPC forwarding.
- Runtime-window confirmation, explicit unknown and stale states.
- Local metadata-only persistence and authenticated loopback controls.
- Stop hook output that coexists with existing hooks.
- Reversible installation and verified runtime compatibility gates.
