# Decision Desk

[**Open Decision Desk**](https://shivamkpr.github.io/decision-desk/#welcome) · [Inspect a model mistake](https://shivamkpr.github.io/decision-desk/#evaluation) · [Run locally](#run-it-locally) · [Reproduce the results](#reproduce-the-results)

**Decision Desk is a local-first app for product managers and founders deciding what to build from customer feedback.** Paste interview or support notes, review suggested themes, compare ideas and record what would count as success. When a review is due, compare the result with the original decision.

The model suggests a match. **You decide whether it counts.** In the fictional demo, raising the cutoff from 30% to 35% prevents one bad suggestion but hides two good ones. You can see the trade-off, inspect the source quotes and try a different cutoff on your own reviews. No account, API key or model download.

[![Guided demo comparing five ideas, the waitlist score and its supporting quotes](backlog.png)](https://shivamkpr.github.io/decision-desk/#welcome)

## Try a decision, then challenge it

Choose **Explore the demo**. Kiln Club is an invented pottery studio with empty seats after late cancellations, even when classes have a waitlist. All members, quotes, estimates and outcomes in this walkthrough are fictional.

1. **Compare.** Six members want to reschedule. Four want waitlist texts. Switch from **Value / day** to **Reach** and the winner changes. Switch back. In **Ask the desk**, try **What if effort doubles?** With the original evidence, changing texts from two days to four would move them to second place. Your estimates stay unchanged.
2. **Check the evidence.** Choose **Review feedback** and open **Why?** on a suggestion. Look at the nearest quote. Try setting aside the request for better stools, then use **Choose an idea** to return to the backlog.
3. **Make a call.** Select **Text the waitlist → Record decision**. Explain why a pilot is worth trying. Check **Set a target and schedule a review**. For example, aim to fill **at least 60%** of late cancellations. Enter `60` and `%`, assign an owner and choose today's date.
4. **Revisit.** Open **Today → Review**. Try a result of **42%**, select **Reconsider** and record a lesson. The desk shows the 18 percentage point gap and brings the choice back to Today. Change the effort estimate under **Edit inputs** to see how the ranking changed since the decision.

**Decisions → Download brief** exports the original ranking, rationale, best alternative and quotes, plus the review plan and results, as Markdown. The original evidence stays fixed. Later reviews append to the history. A result never changes an estimate or makes a new decision for you.

![Today showing a fictional pilot that missed its target and an estimate that changed the ranking](today.png)

**Today** also lists upcoming and overdue reviews, missing plans and changes in evidence or estimates. Dates use your local calendar. Reminders appear in the app when you open or return to it and as the date changes. Nothing runs while the app is closed.

## Run it locally

1. [Download the ZIP](https://github.com/shivamkpr/decision-desk/archive/refs/heads/main.zip) and extract it, or clone with `git clone https://github.com/shivamkpr/decision-desk.git`.
2. Open [docs/index.html](docs/index.html) from the extracted folder in a modern browser. There is no build or package installation. If your browser restricts local files, serve the `docs` folder over localhost instead. With Python 3, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository root and open [localhost:8000](http://127.0.0.1:8000/).
3. Pick **Explore the demo** or **Start with my feedback**. Use the workspace menu to switch later. The two desks have separate notes, ideas, decisions and suggestion cutoffs. Opening the demo again does not reset your work.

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

Use **Download backup** in the workspace menu before changing devices, browsers or site addresses. The JSON contains that desk's ideas, feedback, review history, decisions and outcomes, not the other desk, ranking mode or active cutoff. **Restore backup** validates version 1 or 2 files and previews counts before replacing the matching workspace. This is a replacement, not a merge. Back up the current desk first.

The app has no analytics, remote dependencies or feedback upload. It uses browser local storage. If storage is unavailable at startup, a banner flags a temporary session with any readable data. Download a backup before leaving: changes in that tab disappear on reload. If storage fills up later, the app reports the failed save rather than silently switching modes. Site data can be cleared, and neither browser data nor downloaded files are encrypted by the app. Use only nonsensitive material. Briefs and backups can include quotes you have since removed from the inbox.

Tabs on the same origin refresh when saved data changes. With Web Locks, writes take turns and re-read the current desk before applying an edit. If another tab changed the item you're editing, copy your draft, close the dialog and review the newer version. Without Web Locks, use one tab at a time; simultaneous writes are not serialized.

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
