# Decision Desk

[**Open Decision Desk**](https://shivamkpr.github.io/decision-desk/#welcome) · [Inspect a model mistake](https://shivamkpr.github.io/decision-desk/#evaluation) · [Run locally](#run-it-locally) · [Product comparison](#where-decision-desk-fits) · [Reproduce the results](#reproduce-the-results)

**Decision Desk is a local-first workspace for a PM or founder.** Turn customer feedback into a plan that fits the time you have. Record why you chose it, give the work an owner and check whether the result justified the decision.

The model suggests a match. **You decide whether it counts.** In the fictional demo, raising the cutoff from 30% to 35% prevents one bad suggestion but hides two good ones. You can see the trade-off, inspect the source quotes and try a different cutoff on your own reviews. No account, API key or model download.

[![Guided demo comparing five ideas, the waitlist score and its supporting quotes](backlog.png)](https://shivamkpr.github.io/decision-desk/#welcome)

## Run the day

**Today** separates tasks from outcome reviews. In the fictional example, a missing weekend log has blocked the pilot for four days. Completing the task clears the blocker. It does **not** mean the pilot hit its four-day pickup target.

![Today with a blocked handoff, upcoming work, and a separate outcome review](today.png)

Use **Add task** or **Alt+N** outside an editor. The defaults are Me and today. Change the date, owner or status, and optionally link the task to an exact decision. Open a task by its title, complete it with the circle or reopen it from **Done**. Blockers older than three calendar days get a standup reminder. Owners are labels, not accounts.

**Day brief** previews a copyable Markdown handoff for all owners. It includes completed work, blockers, outstanding tasks, decisions, results, upcoming reviews and the pending note count, without the source quotes. It doesn't move deadlines or send anything. Dates use your local calendar.

### Get reminders

Open [**Today**](https://shivamkpr.github.io/decision-desk/#today) **→ Reminders** and choose a local time. Each desk covers all owners, regardless of the current task filter. A reminder groups open tasks and outcome reviews due that day, overdue work and blockers entering their fourth day. An overdue blocker appears once, as a standup flag. Owners don't receive messages.

**With the desk open:** choose **Turn on browser alerts** and allow notifications. Alerts are off by default. A supported browser checks about once a minute and on return, and shows counts only, at most once per desk each day. A sleeping tab can delay an alert. Change the time or turn it off in the same dialog. These settings are local to this browser, aren't in backups and reset when you replace a desk.

**With the desk closed:** choose **Download calendar (.ics)** and import the file into your calendar. Each scheduled day gets one five-minute event marked free, with an alert at the start. If today's time has passed, outstanding work rolls into the next available day without moving any deadline. The file omits titles unless you opt in and never includes quotes, owner names or blocker details. Check your calendar's imported alerts: some apps ignore alarms. This is a snapshot, not a subscription. Remove outdated events before importing a replacement. No calendar account is connected.

## Try a decision, then challenge it

Choose **Explore the demo**. Kiln Club is an invented pottery studio with empty seats after late cancellations, even when classes have a waitlist. All members, quotes, estimates and outcomes in this walkthrough are fictional.

1. **Compare.** Six members want to reschedule. Four want waitlist texts. Switch from **Value / day** to **Reach** and the winner changes. Switch back. In **Ask the desk**, try **What if effort doubles?** With the original evidence, changing texts from two days to four would move them to second place. Your estimates stay unchanged.
2. **Plan capacity.** With five workdays, waitlist texts and clay availability score 18 points together in four days. Rescheduling scores 18 in five. Set confidence in texts to 80% and rescheduling wins. Download the assumptions without changing the backlog. The budget and overrides stay with this desk in the current tab until you reset the scenario or reload.
3. **Check the evidence.** Choose **Review feedback** and open **Why?** on a suggestion. Inspect the nearest quote. Set aside the request for better stools, then use **Choose an idea** to return to the backlog.
4. **Make a call.** Select **Text the waitlist → Record decision**. Explain why a pilot is worth trying. Add the first task and a separate review target. For example, aim to fill **at least 60%** of late cancellations. Enter `60` and `%`, assign an owner and choose today's date.
5. **Revisit.** Under **Today**, review **Text the waitlist**. Try a result of **42%**, select **Reconsider** and record a lesson. The desk shows the 18 percentage point gap and brings the choice back to Today. Change the effort estimate under **Edit inputs** to see how the ranking changed since the decision.

**Decisions → Download brief** exports the original ranking, rationale, best alternative and quotes, plus current tasks, the review plan and results, as Markdown. The original evidence stays fixed. Reviews append to the history. A result never changes an estimate or makes a new decision for you. Deleting a decision leaves its tasks on Today as standalone work.

**How the capacity calculation works:** maximize the sum of distinct supporters per idea × impact × your confidence, subject to 1–365 whole workdays. Each idea can be picked once. Ties favor fewer days, then the first combination found in value/day order. Someone can benefit from two ideas, but the audience count deduplicates them. These are relative points, not forecasts. The 100/80/50% weights adapt [Intercom's original RICE scale](https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers) (2018, historical method, not a current benchmark). They are not model confidence. Only ideas with evidence participate. Deferred, declined, stopped and already active, shipped or paused work start excluded; you can opt them in. The calculation assumes additive value and effort, not staffing, dependencies or parallel execution.

## Run it locally

1. [Download the ZIP](https://github.com/shivamkpr/decision-desk/archive/refs/heads/main.zip) and extract it, or clone with `git clone https://github.com/shivamkpr/decision-desk.git`.
2. Open [docs/index.html](docs/index.html) from the extracted folder in a modern browser. There is no build or package installation. If your browser restricts local files, serve the `docs` folder over localhost instead. With Python 3, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository root and open [localhost:8000](http://127.0.0.1:8000/).
3. Pick **Explore the demo** or **Start my desk**. Use the workspace menu to switch later. The two desks have separate tasks, notes, ideas, decisions and suggestion cutoffs. Opening the demo again does not reset your work. The sample pilot is seeded on a fresh desk only. To see it on an older installation, back up Kiln Club before choosing **Reset sample**.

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

**Review and correct.** Confirm, reroute or set aside a suggestion. For several notes, select them and review each destination before confirming the batch. Revisit **Linked** or **Set aside** to change a label or return it to Pending. Editing the member, source or wording clears that note's review history and returns it to Pending. Deleting an idea also returns its notes to Pending. Neither action rewrites a past decision.

## What the desk automates

| Question | How it works | Where it stops |
| --- | --- | --- |
| What keeps coming up? | [Discovery](docs/insights.js) looks for shared, weighted terms in up to 500 pending notes. It verifies each group has a common term and retries unmatched notes once at a lower threshold. | Shared words can hide different needs or miss paraphrases. No automatic links. |
| Did my correction matter? | Confirmed examples teach the local classifier. A normalized repeat of a no-fit comment is held. Conflicting labels for identical wording also cause a hold. | This veto is specific to that wording, not a general understanding of intent. |
| Why did this idea win? | **Ask the desk** uses quotes, estimates and saved results to explain a rank, find evidence gaps, double effort in a scenario or compare with the last decision. | Four predefined questions and deterministic calculations, not a generative chatbot. |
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

Use **Download backup** in the workspace menu before changing devices, browsers or site addresses. Version 3 JSON contains that desk's tasks and links, ideas, feedback, review history, decisions and outcomes, not the other desk, ranking mode or active cutoff. **Restore backup** validates versions 1–3 and previews counts before replacing the matching workspace. This is a replacement, not a merge. Restoring an older backup without tasks clears current tasks. Back up the current desk first.

The app has no analytics, remote dependencies or feedback upload. It uses browser local storage. If storage is unavailable at startup, a banner flags a temporary session with any readable data. Download a backup before leaving: changes in that tab disappear on reload. If storage fills up later, the app reports the failed save rather than silently switching modes. Site data can be cleared, and neither browser data nor downloaded files are encrypted by the app. Use only nonsensitive material. Briefs and backups can include quotes you have since removed from the inbox.

Tabs on the same origin refresh when saved data changes. With Web Locks, writes take turns and re-read the current desk before applying an edit. If another tab changed the item you're editing, copy your draft, close the dialog and review the newer version. Without Web Locks, use one tab at a time; simultaneous writes are not serialized.

## Where Decision Desk fits

**Use it for one person's decisions, not as the shared delivery system.** The biggest gap in [v2](https://github.com/shivamkpr/decision-desk/tree/075c882) was the work between a decision and its review. A target had an owner but the individual commitments did not. The next problem was scale: a full CSV produced 500 review forms and there was no inbox search.

| Job and reference product | What was missing in v2 | What works here now | When the other tool is a better fit |
| --- | --- | --- | --- |
| [Linear Customer Requests](https://linear.app/docs/customer-requests) connects requests with issues and projects. | Evidence stopped at the idea. | Follow a task to the exact decision, rationale and quotes. Track delivery separately from results. | Support integrations, subscriber notifications or shared issues. |
| [Jira Product Discovery](https://www.atlassian.com/software/jira/product-discovery/features) provides custom formulas, views and delivery links. | A ranked list could not answer what fits in a sprint. | Compare confidence-weighted combinations under a workday limit. Export assumptions without editing priorities. | Configurable roadmaps, dependencies or live progress from Jira tickets. |
| [Productboard](https://support.productboard.com/hc/en-us/articles/26907498937235-Quick-start-guide-Feedback) filters feedback and links it to the product hierarchy. | Finding and routing an interview cohort required scrolling the whole inbox. | Search, source filters, cross-page selection and individual overrides with a full preview. | Shared intake, team routing or a feature hierarchy. |
| [Todoist](https://www.todoist.com/help/todoist/get-started/todoist-glossary-cA60laWMH) offers Quick Add, Today and distinct planning dates and deadlines. | No standalone tasks, due dates for delivery or blocked-work view. | Quick capture, blocker age, daily handoffs, opt-in browser reminders and calendar snapshots. | Multi-device sync, background notifications or separate work dates and deadlines. |

These are workflow comparisons, not head-to-head speed tests. Public documentation and pricing checked **26 December 2026**. Examples of adoption are vendor case studies, not market share: [Linear / OpenAI](https://linear.app/customers) ([free and paid seats](https://linear.app/pricing)), [Jira Product Discovery / Booksy](https://www.atlassian.com/software/jira/product-discovery) ([free for three creators, then creator pricing](https://www.atlassian.com/software/jira/product-discovery/pricing)), [Productboard / Salesforce](https://www.productboard.com/customers/) ([maker pricing](https://www.productboard.com/pricing/)), [Todoist / Nasdaq](https://www.todoist.com/) ([free and paid plans](https://www.todoist.com/pricing)). Decision Desk runs as static files. There is no hosted team account or background sync.

### What changed in the browser

Paired local run, 26 December 2026. Same Chromium 145, 1280 × 800, reduced motion, same fictional data. Each number below is the median of 11 synchronous Inbox renders including forced layout after two warm-ups. Rendered review forms fell from **500 to 15**. All 500 notes remain selectable.

| 500 pending notes | v2 (`075c882`) | Current | Ratio |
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

With Node.js 22 or newer, from the repository root:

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

**Productivity is still unmeasured.** Compare manual and assisted triage on matched batches, alternating which comes first. Track time per correctly routed note, accepted mistakes and changes to the top-ranked idea. Faster triage that adds more incorrect evidence would not justify automatic linking.

[Sample data and labels](docs/sample.js) · [Scoring](docs/engine.js) · [Evaluation CLI](evaluate.js) · [Behavior tests](test)

This is a personal portfolio prototype. An AI coding assistant helped design and implement it. The demo does not represent a deployed customer program.
