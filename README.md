# Decision Desk

[**Open Decision Desk**](https://shivamkpr.github.io/decision-desk/#welcome) · [Connect Microsoft 365](#connect-microsoft-365) · [Run locally](#run-it-locally) · [Product comparison](#where-decision-desk-fits) · [Reproduce the results](#reproduce-the-results)

**Decision Desk is a local-first workspace for a PM or founder.** Check what changed since a meeting, who owes a reply and how a delay affects the next handoff. Turn decisions into owned tasks, then compare the actual outcome with the goal. The static app works without an account or uploads. An optional local connector adds Outlook, Teams and manual OneDrive sync.

![Two initiatives with a blocked commitment, a missing next action and a goal with observed pickup times](portfolio.png)

## Run a recurring meeting

Choose **Explore the portfolio → Weekend pickup pilot → Prepare meeting**. If you already have an older Kiln Club desk, try this in a private window to leave it untouched. The fictional studio's last pickup reading was eight days. A new weekday sample shows six. The goal is four, but the weekend log is missing. Is there enough evidence to extend the pilot?

1. **Prepare.** Check the changed deadline, blocked handoff and unresolved question. **Capture meeting** carries the questions forward. Remove answered ones and add new ones for next time.
2. **Capture.** Try the lines below, then **Draft from marked lines**. Edit the drafts, link the action to the decision and check the next meeting date. **Review capture** shows possible repeated actions unchecked. **Save meeting** records everything together.
3. **Come back.** Change the task owner, reschedule the deadline or log another goal reading. Open **Meetings → Prepare**. The comparison uses the commitments at that conversation, not a date cutoff. A different meeting on the same initiative doesn't reset it.

```text
Decision: Extend the pickup pilot by one weekend | The weekday sample misses Saturday | Lee
Action: Confirm who can share the weekend log | Sam
Question: Did weekend pickups improve too?
```

**Save draft** saves unfinished fields without creating tasks, decisions or reminders. Resume or discard under **Meetings**. Saving a resumed meeting consumes the draft; undoing that save restores it. Unmarked text stays in the original notes. You can also add decisions and actions by hand. A decision line needs a choice and reason, separated by `|`. The optional third field is its owner. An action accepts `task | owner | YYYY-MM-DD` or a `[ ]` checklist line. Missing owner and date default to your desk owner and today. Check any skipped lines before saving.

**Meetings → New format** saves your own agenda prompts and the number of calendar days to the next conversation. Zero means one time. A series is identified by initiative and conversation name, ignoring case. **Capture next** locks those two fields so questions stay in the right conversation. If you type an existing name into a new capture, choose whether to continue that series or rename the meeting. Only the newest session supplies the next reminder; clear the date to stop. Older sessions keep their original format. A next date is not a calendar booking.

**Follow-up brief** covers a session's decisions, current actions and open questions. **Portfolio brief** covers one initiative or all active initiatives. Choose **Leadership** for goals, risks and next commitments, **Team** for rationale and all open work, or **Personal** for initiative context. Only personal meeting prep includes raw meeting notes. Preview, copy or download Markdown; nothing is sent.

## Track the outcome, not just the task list

**Portfolio → New initiative** creates a home for the brief, owner, meetings, decisions and tasks. Link multiple initiatives to one measurable goal. Record dated readings separately from completed work. The target, unit, direction and deadline lock after the first reading. Archive rather than rewrite a goal. Archiving an initiative pauses meeting reminders, new repeat occurrences and automatic picks. Existing commitments, outcome reviews and shared goals remain live.

**Decisions → Record decision** works without an inbox. Record the reason, owner, optional alternative, first task and review target. Ranked decisions still require confirmed feedback. Use **Link initiative** on either kind to bring its existing tasks along. Deleting a decision removes its task links, not the tasks or the initiative.

**Customize desk** controls default owner, focus count, daily minutes, allowance for unknown estimates, default brief audience, review interval, and thresholds for aged blockers, unanswered requests, quiet initiatives and stale readings. Quiet means no completion, decision, measured decision result or meeting since the indicated date. These are prompts for review, not an inferred health score.

## Run the day

**Today** separates tasks from outcome reviews. In the fictional example, a missing weekend log has blocked the pilot for four days. Completing the task clears the blocker. It does **not** mean the pilot hit its four-day pickup target.

![Today connects a blocked handoff to the next check-in and keeps the outcome review separate](today.png)

**What needs me?** pairs a next step with the reason to take it. In Kiln Club, the request to Sam for the weekend log is nine days old. **Draft escalation** opens a message you can edit. **Prepare** shows what changed since the studio check-in. The outcome review stays due until you record a result or change its date.

**Ask the desk** works even with no ideas or feedback. It looks for aging blockers, reviews without a result, a decision marked Reconsider without an open follow-up, missing or stale readings, movement away from a target, quiet initiatives, work outside the daily limits and increases in confirmed reach after deferral. A meeting can flag an open commitment from its last session. Choose **What fits before my next meeting?** and select a window from 15 to 90 minutes. Each option fits individually, for the default owner, with today's planned work first. This doesn't read a calendar or schedule anything.

Use **Add task** or **Alt+N** outside an editor. The initial defaults are Me and today. Change the date, owner or status, and optionally link the task to an initiative or exact decision. Open a task by its title, complete it with the circle or reopen it from **Done**. By default, blockers older than three calendar days get a standup reminder. Owners are labels, not accounts.

**Tasks → Waiting on** lists open work with other owners, plus requests you're tracking. Assigning a name doesn't mean you sent a request. Log when you asked and the next check-in. Filter by owner, follow-ups due, missed deadlines or escalations. Edit and copy a follow-up or escalation, then separately log a nudge, escalation or reply. The desk never sends the message or saves the draft text.

A check-in becomes an escalation when it's due, the request is **more than seven calendar days** old by default, and you haven't logged a reply or escalation. Change the threshold in **Customize desk**. Logging a reply stops prompts without closing the task. A new request replaces the previous one. A change of owner clears tracking. Paused repeats and archived initiatives don't prompt for replies.

**Repeat** sets a daily, weekday, weekly, biweekly, monthly, quarterly, yearly or custom schedule. The first deadline anchors it. January 31 becomes February 28 or 29, then March 31. Changing the deadline resets the anchor. After completion the next date is strictly after both completion and the deadline. Return after several missed cycles and only the latest eligible task appears. An unfinished or blocked occurrence never spawns a backlog.

**Tasks → Repeating** shows every schedule, even after completion. Pause or resume by editing the latest task. Choose **Stop repeating** to keep the task without future occurrences. Deleting that task stops the schedule too. Restoring a paused schedule catches up once. Earlier completed tasks remain independent. New occurrences inherit owner, priority, estimate and decision/initiative links, not the original meeting, blocker or work date. Generated review tasks follow their own review rounds instead.

**Paste tasks** accepts up to 500 open tasks. Paste one title per line, a Markdown checklist, or spreadsheet columns in this order: `title`, `owner`, `YYYY-MM-DD` (tab-separated). Keep each cell on one line with no embedded tabs. Blank owner and date cells use the defaults in the preview. Checked items are skipped. Repeats of an open task or earlier row with the same title, owner and date are excluded unless you opt in. Choose an initiative for the batch and fix any flagged line before saving.

**Plan my day** shows the selected owner's open work regardless of other filters. It keeps existing picks and suggests work up to the focus limit (default three). Set a daily time budget to skip suggestions that don't fit. Unknown estimates reserve 30 minutes by default. A zero budget removes the time limit. Deliberate picks can exceed either limit. Check a due review to add a linked task. Saving moves work dates, never deadlines. Unchecking a task planned for today clears its work date.

**Must finish first** on a task records one prerequisite. A task waiting on an open prerequisite isn't suggested for today. You can still set work dates manually. Loops are rejected. Deleting a prerequisite releases the tasks that waited for it.

**Customize desk → Plan my day automatically** is off by default. When enabled, the desk plans once per local day on save, open or return, after catching up repeats. It uses the default owner, not the active filter. Overdue work and priority come first. A linked meeting or review through tomorrow can bring a task forward. Open work with an existing work date is never moved. Blocked work, paused schedules and already-reviewed rounds aren't selected. The routine never creates a review task, logs a result or changes a deadline.

Use **Adjust** or the capacity warning's **Adjust plan** to start from saved work dates only. **Undo picks** clears today's remaining automatic dates, even after reload. Neither action restarts automation today. Use **Plan my day** for fresh suggestions if work changes.

**Search & commands** (**Ctrl+K** or **Cmd+K**) finds initiatives, goals, meetings, tasks, feedback, ideas, decisions and saved views on this desk. Use the arrow keys and Enter. On Today, open **Sort, priority & saved views** to save up to 20 named filters. Today and Next 7 days include overdue deadlines and missed work dates. In Done, the weekly filter becomes **Last 7 days** and uses completion dates.

**Prepare follow-ups** on Today or Decisions turns due reviews into tasks with the review owner, date and exact decision link. Renaming, completing or rescheduling a generated task doesn't create another for the same round. A non-repeating task titled `Review: <decision title>` with the same decision link and due date also counts. It stays with that round if you move the review date or log a result. Scheduling another review after a result starts a new round. Repeating tasks keep their own schedules.

**Day brief** previews a copyable Markdown handoff for all owners. It includes completed work, blockers, outstanding tasks, decisions, results, upcoming reviews and the pending note count, without the source quotes. It doesn't move deadlines or send anything. Dates use your local calendar.

**Weekly review → Week brief** covers today and the previous six days. It lists completed work, decisions and measured outcomes separately, then flags open blockers, overdue tasks and reviews due.

**Weekly review → Leadership update** answers a different question: what changed since the last update I shared? Choose one initiative or the whole desk. The first update covers seven calendar days. It separates measured outcomes from targets, lists completed work, decisions and requests for help, and includes current risks and the next seven days of commitments. It omits raw notes, quotes, private task notes, manager fields, rationale and blocker descriptions. Review the included titles, owners and dates before sharing.

Copy or download Markdown without changing the comparison. After sharing a whole-desk update, choose **Mark update as shared**. That saves a comparison point for owner, deadline, status, decision, result and goal-reading changes, including changes later the same day. Bringing in older completions doesn't turn them into new wins. This isn't a full edit log; removed work isn't counted as completed.

### Model a delay or handoff

Open **Portfolio → What if?** or open an unfinished task. Try delaying a task by two weekdays, assigning it to someone else or changing its prerequisite. Adjust daily capacity, or assume a blocker clears. Compare projected finish dates and late work against the current plan. Download the comparison without changing the desk.

Each owner works in parallel, sharing one weekday budget across their tasks. The model uses the desk's daily minutes (360 for an unlimited desk) and the configured allowance for missing estimates. A task starts no earlier than today or its saved work date. The earliest available work comes first, then deadline, priority and ID. A handoff starts the weekday after its prerequisite finishes. Held work and its dependents have no projected finish. Holidays, time off and calendar bookings aren't modeled.

**Review work dates → Apply selected** saves only checked changes to work dates, owners and prerequisites. Saved dates are protected unless you explicitly allow changes. Deadlines, blockers and desk capacity never change here. A partial plan can finish differently from the projection. Use **Undo change** to reverse the batch.

### Get reminders

Open [**Today**](https://shivamkpr.github.io/decision-desk/#today) **→ Reminders** and choose a local time. Each desk covers all owners, regardless of the current task filter. A reminder groups due and overdue tasks, outcome reviews, unmet or unmeasured goals, meeting and request check-ins and blockers past your threshold. An overdue blocker past the threshold appears once as a standup flag. Owners don't receive messages.

**With the desk open:** choose **Turn on browser alerts** and allow notifications. Alerts are off by default. A supported browser checks about once a minute and on return. It shows counts only and records one successful alert per desk per day. Failed displays can retry. A sleeping tab can delay an alert. Change the time or turn it off in the same dialog. These settings are local to this browser, aren't in backups and reset on a desk reset or local file restore. Using a OneDrive snapshot preserves the current device’s alert settings.

**Background checks:** install the app from a supported browser over HTTPS, allow alerts, then select **Also check in the background**. The [browser controls periodic sync](https://developer.chrome.com/docs/capabilities/periodic-background-sync). It can delay, skip or refuse checks. A local worker reads dates, counts and alert settings, not task titles or meeting notes. It doesn't generate tasks or make a plan while you're away. Save alerts again to retry registration, or uncheck the option for open-tab alerts only. Background checks aren't available when opening local files directly.

The desk checks for alerts already shown by the worker before sending one itself. If it can't read that history, you can still save your work. Reopen **Reminders** and save the settings again to refresh the schedule. **Turn off** affects only the selected desk. In a temporary storage session you can try to turn off previously saved alerts, but you can't enable or send new ones. If the browser couldn't save the change, free up storage and retry: alerts may resume.

**Fixed-time calendar alarm:** choose a schedule, download the .ics file and import it. A daily or weekday check-in repeats even with an empty desk and never includes work details. The snapshot option covers known deadlines, including the next occurrence of completed repeating tasks, and can optionally include titles. Each event lasts five minutes, is marked free and has a display alarm at the start. If today's time has passed, the first event moves forward without changing any deadlines. Check your calendar's imported alerts: some apps ignore alarms. These files aren't subscriptions. Remove old events before replacing them. Making a calendar file requires no account.

## Try a decision, then challenge it

Choose **Explore the demo · Feedback to roadmap**. Kiln Club is an invented pottery studio with empty seats after late cancellations, even when classes have a waitlist. All members, quotes, estimates and outcomes in this walkthrough are fictional.

[![Guided demo comparing five ideas, the waitlist score and its supporting quotes](backlog.png)](https://shivamkpr.github.io/decision-desk/#welcome)

1. **Compare.** Six members want to reschedule. Four want waitlist texts. Switch from **Value / day** to **Reach** and the winner changes. Switch back. In **Ask the desk**, try **What if effort doubles?** With the original evidence, changing texts from two days to four would move them to second place. Your estimates stay unchanged.
2. **Plan capacity.** With five workdays, waitlist texts and clay availability score 18 points together in four days. Rescheduling scores 18 in five. Set confidence in texts to 80% and rescheduling wins. Download the assumptions without changing the backlog. The budget and overrides stay with this desk in the current tab until you reset the scenario or reload.
3. **Check the evidence.** Choose **Review feedback** and open **Why?** on a suggestion. Inspect the nearest quote. Set aside the request for better stools, then use **Choose an idea** to return to the backlog.
4. **Make a call.** Select **Text the waitlist → Record decision**. Explain why a pilot is worth trying. Add the first task and a separate review target. For example, aim to fill **at least 60%** of late cancellations. Enter `60` and `%`, assign an owner and choose today's date.
5. **Revisit.** Under **Today**, review **Text the waitlist**. Try a result of **42%**, select **Reconsider** and record a lesson. The desk shows the 18 percentage point gap and brings the choice back to Today. Change the effort estimate under **Edit inputs** to see how the ranking changed since the decision.

**Decisions → Download brief** exports the original ranking, rationale, best alternative and quotes, plus current tasks, the review plan and results, as Markdown. The original evidence stays fixed. Reviews append to the history. A result never changes an estimate or makes a new decision for you. Deleting a decision leaves its tasks on Today as standalone work.

**Plan capacity → Review roadmap** previews a Build decision and a linked delivery task for each checked idea. Inspect the evidence, choose an optional initiative, edit the shared reason, owner and start date, and uncheck anything you don't want to commit. Dates recalculate in order, Monday to Friday, counting the first weekday as day one. Holidays, existing workload and parallel teams aren't modeled. A current Build can't be committed twice. Other previous calls require an explicit check. Only **Record Builds** saves the roadmap. It doesn't invent review targets or results.

**How the capacity calculation works:** maximize the sum of distinct supporters per idea × impact × your confidence, subject to 1–365 whole workdays. Each idea can be picked once. Ties favor fewer days, then the first combination found in value/day order. Someone can benefit from two ideas, but the audience count deduplicates them. These are relative points, not forecasts. The 100/80/50% weights adapt [Intercom's original RICE scale](https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers) (2018, historical method, not a current benchmark). They are not model confidence. Only ideas with evidence participate. Deferred, declined, stopped and already active, shipped or paused work start excluded; you can opt them in. The calculation assumes additive value and effort, not staffing, dependencies or parallel execution.

## Run it locally

1. [Download the ZIP](https://github.com/shivamkpr/decision-desk/archive/refs/heads/main.zip) and extract it, or clone with `git clone https://github.com/shivamkpr/decision-desk.git`.
2. Open [docs/index.html](docs/index.html) from the extracted folder in a modern browser. There is no build or package installation. If your browser restricts local files, serve the `docs` folder over localhost instead. With Python 3, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository root and open [localhost:8000](http://127.0.0.1:8000/).
3. Pick **Explore the portfolio**, the feedback demo or **Start my desk**. Use the workspace menu to switch later. The two desks have separate records, formats, preferences and suggestion cutoffs. Opening the demo again does not reset your work. The sample portfolio is seeded on a fresh desk only. To see it on an older installation, back up Kiln Club before choosing **Reset sample**.

## Connect Microsoft 365

The public site and the standalone files do not sign in or call Microsoft Graph. To use the optional connector, run it on each device with **Node.js 22 or newer**. It serves the desk and its local API on the same address. You don't need a client secret.

1. Use an approved [Microsoft Entra public client registration](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app). Under **Authentication → Mobile and desktop applications**, register the redirect URI `http://localhost:43127/m365/callback`. Choose work or school accounts. For a single-tenant app, specify its directory ID.
2. Configure and obtain consent for the **delegated** Microsoft Graph permissions you need. Your organization may require administrator approval.
3. From the repository root, run the commands below. Open [http://localhost:43127/](http://localhost:43127/), then **My desk → Connect Microsoft 365**. Enter the application ID, optionally the directory ID, and select features. Alternatively, set `DD_CLIENT_ID` and `DD_TENANT_ID` in the terminal before starting. The default tenant is `organizations`.

```powershell
cd connector
npm ci
npm start
```

| Feature | Delegated permission | What you can do |
| --- | --- | --- |
| Outlook inbox | `Mail.ReadBasic` | Preview up to 20 recent subjects, senders and dates. No mail bodies. |
| Upcoming meetings | `Calendars.ReadBasic` | Review up to 20 events in the next 14 days. Suggested preparation deadlines use your browser's local date. |
| Teams chats | `Chat.Read` | Choose from up to 15 recent chats, then preview up to 20 messages from that chat. |
| OneDrive | `Files.ReadWrite.AppFolder` | Compare, publish and retrieve whole-desk backups in the [app folder](https://learn.microsoft.com/en-us/graph/onedrive-sharepoint-appfolder). |

Sign-in alone imports and publishes nothing. All connected tasks start unchecked. Edit titles, select an initiative and verify deadlines. Only selected task fields and a source fingerprint are saved. Email and meeting subjects can become titles. Senders, attendee lists and chat excerpts aren't added as private notes. Nothing sends a message, invitation or assignment.

**Different addresses have separate browser storage.** To bring work from the public site, download a My desk backup there and restore it at localhost. Back up any existing localhost desk first. Credentials stay in the local connector's memory, not in workspace backups. The local session lasts up to one hour. **Disconnect** ends that session, not your Microsoft browser sign-in, and leaves imported work and OneDrive files intact. Stop the connector with **Ctrl+C**.

### Sync two devices

On the first device, choose **Compare OneDrive → Publish this device** and confirm the account. This uploads a full My desk JSON backup, including private notes, quotes, preferences, schedules and Deleted items. It excludes Kiln Club, notification permissions, credentials and local sync metadata. Each publish creates a new numbered file, up to 32 MB. Older files remain until you remove them in OneDrive.

On the second device, use the same app registration and account. Compare, inspect differences, then **Use this snapshot**. If the device already has work, download the current desk before replacing it. The desk checks for changes before applying. **Undo change** reverses a local replacement, not a publish.

Sync is manual. If both copies changed, download both and choose which one to keep working from. Concurrent publishes retain both files. Review the history selector for versions with the same number or to retrieve an older copy if the newest is unreadable. The connector does not merge records. If a publish is interrupted, compare again before retrying. Move old snapshots out of the app folder if the listing exceeds 25 pages.

## Bring your own feedback

Start with a blank **My desk** or choose **Inbox → Import notes**. Paste three spreadsheet columns or load a UTF-8 CSV. You don't need existing ideas or labels. Try these invented comments:

```csv
person,source,text
M1,Survey,Text me when a seat opens in class.
M2,Support,A text about an open seat would save me a trip.
M3,Interview,Can I reschedule on my phone?
M4,Support,I need to reschedule a class without calling.
M1,Interview,Do you have larger stools?
```

Use anonymous member IDs (up to 24 characters), a source (Interview, Survey, Support or Other) and comments up to 600 characters. The header is optional. Preview up to 500 rows, correct any reported line and confirm. No rows are added until the whole batch is valid. The preview skips likely duplicates by default: the same member and normalized wording in this batch or on the desk. You can keep them. Different people reporting the same issue count separately.

**Discover.** All notes start in **Pending**. Open a possible theme, choose the supporting quotes and edit the proposed title, impact, effort and outcome measure. Create an idea or link to one you already have. A single unmatched quote can also start an idea. Only confirmed links affect priority.

**Find a batch.** Search the current tab by member, note number, wording or linked idea, and filter by source. Only 15 review forms render at once. Picks and manual destinations follow notes across pages. Select all includes every match, even off the page. Changing the search or source clears picks. The confirmation lists every destination before anything changes.

**Review groups** uses the first 500 matching pending notes, or just your picks with **Group selected**. Manual routes, exact repeats of confirmed wording and strong repeated requests from distinct members can start selected. A similarity guess alone never does. Inspect the original quotes, exclude individual notes, change a destination or edit a draft's title, estimates and measure. If wording differs, **Draft from matches only** can separate a matching majority from exceptions. If a request won't fit in 72 characters, write a title before creating the idea. All unconfirmed notes stay pending.

**Undo change** reverses a single batch, including a grouped review, roadmap, Microsoft 365 import, delivery plan or local OneDrive replacement. Automatic planning and repeat catch-up alone don't cancel it. Editing the desk, switching desks, dismissing the receipt or reloading does. Undo won't overwrite another tab's edits. For recovery after a reload, use [Deleted items or a backup](#storage-and-backups).

**Review and correct.** Confirm, reroute or set aside a suggestion. For several notes, select them and review each destination before confirming the batch. Revisit **Linked** or **Set aside** to change a label or return it to Pending. Editing the member, source or wording clears that note's review history and returns it to Pending. Deleting an idea also returns its notes to Pending. Neither action rewrites a past decision.

## What the desk automates

| Question | How it works | Where it stops |
| --- | --- | --- |
| What changed since the last check-in? | [Meeting prep](docs/portfolio.js) compares owners, dates, blockers, completions, decisions, review results and readings against a saved baseline. | Only recorded changes count. A decision or task that leaves the initiative is reported as no longer linked, not as completed. |
| What should I raise? | Portfolio highlights aging blockers, overdue commitments, missing actions, goal gaps and reviews. One set of records produces separate personal, team and leadership briefs. | A quiet initiative might be intentional. The desk doesn't infer health or contact anyone. |
| What fits today? | [Guidance](docs/guidance.js) connects meetings, review dates, workload and estimates. The optional [daily routine](docs/routine.js) adds due repeats before filling available capacity. | Rules use only this desk. A time estimate isn't an appointment. Manual choices take precedence. |
| What keeps coming up? | [Discovery](docs/insights.js) looks for shared, weighted terms in up to 500 pending notes. It verifies each group has a common term and retries unmatched notes once at a lower threshold. | Shared words can hide different needs or miss paraphrases. No automatic links. |
| Did my correction matter? | Confirmed examples teach the local classifier. A normalized repeat of a no-fit comment is held. Conflicting labels for identical wording also cause a hold. | This veto is specific to that wording, not a general understanding of intent. |
| Why did this idea win? | **Ask the desk** uses quotes, estimates and saved results to explain a rank, find evidence gaps, double effort in a scenario or compare with the last decision. | Four backlog questions plus two desk-wide questions about follow-through and available time. Answers use local rules, not a generative chatbot. |
| Was the decision right? | [Follow-up](docs/followup.js) compares actuals with a fixed target in either direction. Choose **Keep**, **Reconsider** or **Stop** and optionally schedule another review. | The comparison measures a gap, not causation. You decide what happens next. |

**How ranking works:** reach is the number of distinct member IDs with confirmed evidence per idea. Repeated IDs count once, ignoring case and surrounding spaces. Value per day is reach × estimated impact (1–3) ÷ estimated work days. Ties favor more reach, then fewer days, then ID. The score helps compare assumptions. It does not predict revenue, and the same member may contribute to multiple ideas.

**How I'd test the product decision:** compare the share of late cancellations filled before class against similar classes without texts. Watch opt-outs and staff time. If seats still go empty, interview people who declined and revisit rescheduling. This is a proposed experiment, not a reported result.

## When to withhold a suggestion

**Today → Check suggestions · Label first** lets you label up to five pending notes without showing guesses in the form. It needs at least one linked example. Compare before saving. Cancel leaves everything pending. Saving applies your labels, including no-fit judgments, not the suggestions. **Model lab → Desk reviews → Label-first checks only** replays against those original labels even after a correction. This is the first eligible group in inbox order, not a random or blind test: you might have seen these notes before, and can discard a check after seeing results.

**Model lab → Desk reviews** replays the first prediction saved before you reviewed each note against its current label. A batch uses the same pre-review examples throughout, so the first acceptance cannot teach the model how to score the next row. Preview a cutoff to see errors avoided, new errors and correct suggestions lost relative to the original suggestions. **Apply to this desk** changes future suggestions only. Pending notes, starter labels and old links without a saved prediction are excluded. This is agreement with your judgments, not independent accuracy.

**[Model lab](https://shivamkpr.github.io/decision-desk/#evaluation) → Fictional cases** uses the original classifier trained on 22 fixed notes and compares cutoffs on 18 separate **tuning** comments, including three with no matching idea. Neither the examples nor the labels change with your edits. Here the slider controls Kiln Club's suggestions when it's active and is preview-only on My desk. The offline evaluation below uses this fixed classifier, not your reviews or the exact-wording veto.

| Cutoff | Correct | Wrong | No suggestion | Precision | Coverage |
| ---: | ---: | ---: | ---: | ---: | ---: |
| Any overlap | 11 | 5 | 2 | 11/16 | 16/18 |
| 30% (default) | 9 | 1 | 8 | 9/10 | 10/18 |
| 35% | 7 | 0 | 11 | 7/7 | 7/18 |

**The miss:** a request for a receipt matches a request to split a payment. Both contain "workshop fee". At a 34% cutoff, the wrong match (34.25%) still gets through while a relevant question about stoneware (33.71%) is held. Similarity is not a probability. Reviewers can see the nearest quote before accepting the label.

![Model lab showing the misclassified receipt request and the evidence behind the suggestion](model-lab.png)

The [classifier](docs/engine.js) uses one nearest neighbor and cosine similarity on binary term frequencies, weighted by smoothed inverse document frequency. It ignores common English words and repeated terms. It returns no suggestion for zero overlap. The first matching note wins ties. No external model or API is involved.

Precision is correct suggestions divided by all suggestions. Coverage is suggestions divided by all cases. A suggestion for a no-fit case counts as wrong. With no suggestions, precision is undefined. These are illustrative results on a tiny synthetic set used to explore cutoffs, not a blind estimate of performance on new customers.

## Storage and backups

**Recover one item.** Open the workspace menu → **Deleted items**. A saved desk keeps up to **50** deleted tasks, notes, ideas, decisions, saved views, meeting formats and discarded drafts across reloads. At the limit, deletion stops until you restore an item or confirm **Delete forever**. Nothing is silently evicted. Clearing the desk or replacing it from a backup also replaces its deletion history.

Restore related items in either order. The desk reconnects matching notes and review history, task links and prerequisites where possible. New assignments, changed notes and existing prerequisites take precedence. Links that would create a loop are skipped. Restoring a repeating task also restores its schedule. **Delete forever** removes the recovery entry, not historical copies in decisions, meeting records, downloaded files or OneDrive.

**Move or restore a whole desk.** Use **Download backup** before changing browsers, addresses or devices. Version 7 JSON includes that desk's initiatives, goals, readings, meetings, drafts, formats, preferences, tasks, schedules, last automatic plan, prerequisites, request history, saved views, ideas, feedback, decisions, review history, import fingerprints, leadership comparison point and Deleted items. It excludes the other desk, browser alerts, ranking mode, current cutoff, Microsoft credentials and device-specific sync information.

**Restore backup** validates versions 1–7 (up to 32 MB) and previews counts before replacing the matching desk. This is not a merge and can't be undone. Download the current desk first. Older backups clear collections they don't contain. Schedules catch up using the restored settings. Restoring a file turns off that desk's saved alerts. Restoring My desk from a file also clears its sync comparison point. [OneDrive replacement](#sync-two-devices) has its own confirmation and keeps local alerts.

**Storage and privacy.** Both editions save in browser local storage. The static app has no analytics, remote dependencies or uploads. Only the [optional connector](#connect-microsoft-365) accesses Microsoft 365. Publishing to OneDrive includes private notes, source quotes and deleted items. The app doesn't encrypt browser data or JSON files. Use nonsensitive material. Decisions retain original quotes. Meeting records can retain titles, owners, dates and blockers even after you delete the source.

If storage is unavailable at startup, a banner flags a temporary session. Download a backup before leaving: changes in that tab disappear on reload. If storage fills up later, the desk reports the failed save rather than silently switching modes. Clearing site data removes local recovery history too.

Readings must be dated today or earlier to restore a backup. If your device date changes and a saved reading now appears to be in the future, the desk ignores it for progress and alerts. Check the clock or use **Correct reading date** on the goal.

Tabs on the same origin refresh when saved data changes. With Web Locks, writes take turns and re-read the current desk before applying an edit. If another tab changed the item you're editing, copy your draft, close the dialog and review the newer version. Without Web Locks, use one tab at a time; simultaneous writes are not serialized.

## Where Decision Desk fits

**Use it for one person's decisions, not as the shared delivery system.** In [v2](https://github.com/shivamkpr/decision-desk/tree/075c882), every decision started from customer feedback. A target had an owner but the individual commitments did not. A full CSV produced 500 review forms and there was no inbox search.

The more useful comparison is a recurring review. If a deadline moved, a blocker appeared and a goal improved, can you tell what changed since *that conversation*, identify who needs help and produce a leadership update without sharing your private notes? The desk now does that from one set of local records. It still depends on you to capture the meeting and enter actual results.

| Job and reference product | What was missing in v2 | What works here now | When the other tool is a better fit |
| --- | --- | --- | --- |
| [Linear Customer Requests](https://linear.app/docs/customer-requests) connects requests with issues and projects. | Evidence stopped at the idea. | Follow a task to the exact decision, rationale and quotes. Track delivery separately from results. | Support integrations, subscriber notifications or shared issues. |
| [Jira Product Discovery](https://www.atlassian.com/software/jira/product-discovery/features) provides custom formulas, views and delivery links. | A ranked list could not answer what fits in a sprint. | Commit a roadmap under a workday limit. Model a delay, prerequisite or owner change before moving dates. | Configurable roadmaps, multi-team dependencies or live progress from Jira tickets. |
| [Productboard](https://support.productboard.com/hc/en-us/articles/26907498937235-Quick-start-guide-Feedback) filters feedback and links it to the product hierarchy. | Finding and routing an interview cohort required scrolling the whole inbox. | Search, source filters, cross-page selection and grouped review with quote-level exceptions. | Shared intake, team routing or a feature hierarchy. |
| [Todoist](https://www.todoist.com/help/todoist/get-started/todoist-glossary-cA60laWMH) offers Quick Add, Today and distinct planning dates and deadlines. | No standalone tasks, due dates for delivery or blocked-work view. | Recurring tasks, work dates separate from deadlines, delegated requests, local alerts and manual OneDrive sync. | Continuous sync, push notifications or shared assignments. |
| [Sunsama weekly planning](https://help.sunsama.com/docs/usage-guides/weekly-objectives/weekly-planning/) connects objectives, tasks and review. | No daily commitment or weekly reflection surface. | Shared goals, optional daily plans within configurable limits and a rolling review that separates completion from measured outcomes. | Calendar timeboxing, time tracking or recurring weekly objectives. |

The daily interface also borrows the distinction between [Linear's workspace search](https://linear.app/docs/search) and in-view filtering. **Ctrl/Cmd+K** searches the active desk; Today filters only tasks. [Named views](https://linear.app/docs/custom-views) and [Todoist-style saved filters](https://www.todoist.com/help/todoist/features/introduction-to-filters-V98wIH) make recurring task slices reusable. Search results are bounded to eight per type and show the total match count; narrow the query to find more. A desktop navigation rail separates daily work, product decisions and model diagnostics. On smaller screens it becomes a compact navigation grid. Notifications stay until dismissed.

**Remaining weaknesses:** this is one person's workspace. Owners are labels, not shared assignments. The connector previews mail, calendar and Teams items on demand. It doesn't monitor replies, send messages or book meetings. OneDrive transfers whole snapshots, not live edits or automatic merges. Browser background alerts aren't guaranteed. Delivery scenarios use one prerequisite per task and a common weekday capacity, not individual calendars or a full resource schedule. Advice follows recorded links and rules, not semantic interpretation.

**How to judge it against your current setup:** use one initiative for a week. Compare meeting prep time, missed commitments and corrections to the weekly update against a similar week with the tools you use now. Record every time you still need to reopen them and why. The historical input counts below are not a measure of time saved in that trial.

**Quality targets:** use [WCAG 2.2](https://www.w3.org/TR/WCAG22/) keyboard access, visible/unobscured focus, text contrast (4.5:1 for normal text) and target size (24 CSS pixels, subject to its exceptions) as acceptance criteria. [Core Web Vitals](https://web.dev/articles/vitals) targets are LCP at most 2.5 seconds, INP at most 200 milliseconds and CLS at most 0.1 at the 75th percentile. Local browser observations cannot establish field compliance, accessibility conformance, or a tenfold productivity advantage over competitors.

These are workflow comparisons, not head-to-head speed tests. Public documentation and pricing checked **26 December 2026**. Examples of adoption are vendor case studies, not market share: [Linear / OpenAI](https://linear.app/customers) ([free and paid seats](https://linear.app/pricing)), [Jira Product Discovery / Booksy](https://www.atlassian.com/software/jira/product-discovery) ([free for three creators, then creator pricing](https://www.atlassian.com/software/jira/product-discovery/pricing)), [Productboard / Salesforce](https://www.productboard.com/customers/) ([maker pricing](https://www.productboard.com/pricing/)), [Todoist / Nasdaq](https://www.todoist.com/) ([free and paid plans](https://www.todoist.com/pricing)). The static desk needs no hosted account. The optional connector requires your own Microsoft 365 access and an approved application registration.

### How much input did the workflows need?

Compared the [previous release](https://github.com/shivamkpr/decision-desk/tree/f93a809) with the [portfolio release](https://github.com/shivamkpr/decision-desk/tree/51166d6) in Chromium 145 at 1280 × 800. Each click, field fill, paste or selection counts once. The browser started on the same page with the same synthetic records for each pair. The baseline used the existing theme discovery, capacity planner and linked-task controls, not one form per quote.

| Matched job | Previous inputs | New inputs | Previous / new |
| --- | ---: | ---: | ---: |
| Inbox: confirm 100 notes on 20 repeated requests | 59 | 2 | 29.5× |
| Backlog: record 10 Builds and 10 linked tasks in a 20-day plan | 81 | 4 | 20.25× |
| Today: capture 20 prewritten task titles | 60 | 3 | 20× |
| Decisions: add linked tasks for 10 reviews due today | 30 | 2 | 15× |
| **Four separate jobs** | **230** | **11** | **20.9×** |

**One complete workflow with exceptions:** starting on an empty Today, paste 104 rows, link 100 notes to 20 ideas, leave four exceptions pending, and schedule ten Builds for one named owner. Return to Today. This took **158 → 14 inputs** and **31 → 3 workspace writes**. Both paths saved the same routes, ranks, rationale, evidence, task links, owner and weekday deadlines. This run is separate from the table.

**What this does not measure:** reading, thinking, scrolling, preparing source material or time spent correcting a bad draft. The task list was ready to paste. The individual scenarios accepted default estimates, reason and owner. The second Inbox run varied only the request openings. Neither the input counts nor automated browser timings establish a 10× improvement in human completion time.

<details>
<summary>Repeat the mixed workflow or time it with a person</summary>

Use separate fresh profiles for each version. Start on My desk → Today on a Monday. To generate the same fictional spreadsheet, run this in a browser console and paste the resulting text into **Import notes**:

```js
const topics = ['Weekend glazing lessons', 'Apron rental', 'Ventilation fans', 'Quiet mornings',
  'Water refills', 'Student discounts', 'Accessible parking', 'Enamel workshops', 'Lockers upstairs',
  'Evening sessions', 'Gift wrapping', 'Wheel cleaning', 'Online receipts', 'Summer camps',
  'Bicycle racks', 'Bilingual instructions', 'Tool sharpening', 'Slip casting', 'Family memberships', 'Larger sinks'];
const comments = ['Please offer', 'I would like', 'I need', 'Could we have', 'How about']
  .flatMap(prefix => topics.map(topic => prefix + ' ' + topic))
  .concat('Please remove Weekend glazing lessons', 'Please offer Quiet mornings after 11',
    'New towels by the sink', 'Card machines are offline');
console.log(comments.map((text, i) => ['C' + (i + 1), i % 2 ? 'Interview' : 'Survey', text].join('\t')).join('\n'));
```

1. Preview and confirm the import. On the previous version, open each theme and exclude the two dissenting or qualified rows where they occur. On this version, use **Review groups**, choose the five matches only for each mixed group, then confirm. Keep rows 101–104 pending.
2. Plan 20 workdays at full confidence, impact 2 and two days per idea. Record a Build and a delivery task for each of the ten picks, assigned to Ari. On the previous release use **Record decision → Add the first task** ten times; here use **Review roadmap**. End on Today.
3. Check five distinct members per idea and ten tasks linked to their own decision snapshots. The deadlines should fall on workdays 2, 4, …, 20. For a timed study, alternate version order on matched but unfamiliar batches. Include reading and corrections, record mistakes and compare median time to a correct handoff.

</details>

### What changed in the browser

Paired local run, 26 December 2026. Same Chromium 145, 1280 × 800, reduced motion, same fictional data. Each number below is the median of 11 synchronous Inbox renders including forced layout after two warm-ups. Rendered review forms fell from **500 to 15**. All 500 notes remain selectable.

| 500 pending notes | v2 (`075c882`) | 26 Dec release | Ratio |
| --- | ---: | ---: | ---: |
| 5 ideas, 22 linked notes | 240.5 ms | 14.5 ms | 16.6× |
| 50 ideas, 500 linked notes | 717.6 ms | 28.9 ms | 24.8× |

These measure rendering, **not time saved by a person**. Device load, text lengths and idea counts matter. The 50-idea lab reload observed largest contentful paint of 884 → 96 ms and unexpected layout shift of 0.148 → 0. The header and footer now wait for the workspace before appearing. A reload is not a field study.

<details>
<summary>Reproduce the render comparison</summary>

Open the **Kiln Club → Inbox → Pending** page in a fresh browser profile on each revision. Use a 1280 × 800 viewport, reduced motion and no CPU throttling. Run this in the browser console. It temporarily substitutes in-memory sample data and restores the view without saving. Each pass includes discovery, suggestions, HTML creation and layout. It excludes file loading, storage and paint.

```js
(() => {
  if (app.active !== 'sample' || view !== 'inbox' || filter !== 'open') throw Error('Open the demo pending inbox first.');
  const original = app.sample;
  const prompts = [
    'Text me when a waitlist seat opens in class', 'I want to reschedule my class without calling',
    'Can I collect my pots after the firing', 'Can we split a workshop fee between cards',
    'Show me the clay supply before my trip'
  ];
  try {
    for (const size of [5, 50]) {
      const desk = sampleStudio();
      desk.notes = desk.notes.filter(n => n.idea);
      for (let i = 5; i < size; i++) {
        desk.ideas.push({ ...desk.ideas[0], id: 'idea-' + (1000 + i), title: 'Pilot ' + i });
      }
      if (size > 5) for (let i = desk.notes.length; i < 500; i++) desk.notes.push({
        id: i + 1, person: 'R' + i, source: 'Support', idea: desk.ideas[i % size].id,
        text: 'I tried to book a different workshop on the waitlist for group ' + i
      });
      Workspace.addNotes(desk, Array.from({ length: 500 }, (_, i) => ({
        person: 'P' + (100 + i), source: i % 2 ? 'Interview' : 'Survey', text: prompts[i % 5] + ' ' + i
      })));
      app.sample = Workspace.validate(desk, 'Kiln Club');
      const ms = [];
      for (let i = 0; i < 13; i++) {
        const start = performance.now();
        render();
        void document.body.offsetHeight;
        if (i >= 2) ms.push(performance.now() - start);
      }
      console.log(size, 'ideas, median ms:', ms.sort((a, b) => a - b)[5].toFixed(1));
    }
  } finally {
    app.sample = original;
    render();
  }
})();
```

</details>

| Reference | Decision Desk check and limits |
| --- | --- |
| [Core Web Vitals](https://web.dev/articles/vitals) | Good at the 75th percentile: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, separately on mobile and desktop. No field analytics or population-level INP. The render timings above are **not** INP. |
| WCAG 2.2: [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [visible focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html), [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) | Checked six views down to 320 CSS px, keyboard focus and form controls. Input boundaries on the card background improved from 1.77:1 to 3.78:1 against a 3:1 threshold. These checks are not a conformance claim. |
| [Google ML evaluation guidance](https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets) | Representative, separate test data is still missing. The label-first option addresses a different risk: preselected answers can influence review. [Buçinca et al. (2021)](https://arxiv.org/abs/2102.09692) found that forcing deliberation reduced overreliance but was less popular in their study. That older evidence motivates an **optional** check, not a claim of improvement here. |

**Recommendation:** keep confirmed evidence and human decisions as the source of priority. Measure time per correctly routed note and accepted mistakes on independent examples before automating any routing. If shared assignments become essential, connect a delivery tracker rather than treating a local owner label as a notification.

## Reproduce the results

With Node.js 22 or newer, from the repository root. The connector tests use simulated sign-in and Graph responses, not a live tenant. They need no Microsoft registration and don't publish real data.

```sh
node --test
node evaluate.js
node evaluate.js tune policy.local.json
node evaluate.js test policy.local.json smoke.json
```

The first evaluation command reproduces the table. **Tune** tries whole-percent cutoffs from 0 to 100 and maximizes coverage subject to at least 90% precision and at least one suggestion. Coverage can only fall as the cutoff rises, so the first qualifying cutoff wins ties. On these 18 cases it selects **30%**. The 90% floor is an illustrative design choice, not a guarantee.

**Test** applies the frozen cutoff once to a different file. The report includes counts, precision, coverage and per-row outcomes. A checksum catches accidental policy edits or a changed model. Tuning won't overwrite a policy file. The six author-written rows in [smoke.json](smoke.json) exercise the commands; **they are not independent evidence of accuracy**.

### Run a held-out evaluation

1. Keep the same five idea labels (`wait`, `move`, `stock`, `ready`, `split`) or `null` for no fit. Use a JSON array of `{"text":"…","expected":"wait"}` objects. Have someone who hasn't seen the suggestions collect and label 150–200 fresh, nonsensitive comments, including ambiguous and no-fit cases. Resolve disagreements before scoring. Keep paraphrases and comments from one member in the same split.
2. Set aside the test file. Use the demo tuning set or supply a separate tuning file: `node evaluate.js tune run1.local.json tuning.local.json`. Save the policy and code revision before opening the test set.
3. Run `node evaluate.js test run1.local.json test.local.json`. The command rejects unknown labels, duplicate comments and normalized text overlap with the studio notes, demo tuning set or chosen tuning file. It can't detect paraphrases or prove independent labeling. If you revise the model or selection rule after seeing results, use a new test set.

**Human completion time is still unmeasured.** Track time per correctly routed note, accepted mistakes and changes to the top-ranked idea alongside the [workflow input counts](#how-much-input-did-the-workflows-need). Faster triage that adds more incorrect evidence would not justify automatic linking.

[Sample data and labels](docs/sample.js) · [Scoring](docs/engine.js) · [Evaluation CLI](evaluate.js) · [Behavior tests](test)

This is a personal portfolio prototype. An AI coding assistant helped design and implement it. The demo does not represent a deployed customer program.
