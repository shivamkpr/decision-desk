# Decision Desk

[**Try the live demo**](https://shivamkpr.github.io/decision-desk/) · [See the classifier make a mistake](https://shivamkpr.github.io/decision-desk/#evaluation) · [Run the evaluation](#reproduce-the-results)

Which customer request should get the next two days of development? Decision Desk ranks ideas, shows the quotes behind each score and saves the reason for choosing one over another.

**The model suggests a match. A person decides whether it counts.** In the fictional example, raising the similarity cutoff from 30% to 35% prevents one bad suggestion but also hides two good ones. That's why the app keeps human review even at a higher cutoff.

[![Decision Desk showing the waitlist idea, the score breakdown and two linked quotes](backlog.png)](https://shivamkpr.github.io/decision-desk/)

## Try a product decision

Kiln Club is an invented pottery studio. Its problem: empty seats after late cancellations, even when classes have a waitlist. The members, quotes, delivery estimates and evaluation examples are all fictional.

1. Switch from **Value / day** to **Reach**. Six people ask to reschedule. Four want waitlist texts. Rescheduling wins on reach; texts win on value per day because they take two estimated days instead of five.
2. Switch back. Use **Edit inputs** to change the waitlist estimate from two days to four. Rescheduling now wins on both measures. The original choice depended on the estimate.
3. In **Inbox**, inspect the shared words behind a suggestion. Confirm it, choose a different idea, or set it aside. Each confirmed link becomes an example for the next suggestion.
4. **Record decision**, explain your choice, then download the Markdown brief. It keeps the quotes, alternative, score and outcome measure from decision time, even if you change the backlog later.

## Bring your own feedback

Choose **Kiln Club → Open my desk** for a blank workspace. Add an idea, then go to **Inbox → Import notes**. Paste three spreadsheet columns or load a UTF-8 CSV like this:

```csv
person,source,text
M1,Survey,"Show which classes have open seats, please."
M2,Support,I need to change my booking.
M1,Interview,A text when a spot opens would help.
```

Use anonymous member IDs (up to 24 characters), a source (Interview, Survey, Support or Other) and comments up to 600 characters. The header is optional. Preview up to 500 rows, correct any reported line and confirm the batch. No rows are added until the whole batch is valid. Repeated IDs are welcome; importing the same file twice adds the notes twice.

All imported notes start in **Pending**. Link the first one manually. The classifier can then suggest matches for the others. **Edit note** returns changed feedback to Pending; deleting an idea under **Edit inputs** does the same for its linked notes. Neither action rewrites a past decision. Delete a decision separately to remove its snapshot and quotes.

**Backups:** open the workspace menu and choose **Download backup**. The JSON contains only that desk's ideas, feedback and decisions, not the other desk, ranking mode or cutoff. **Restore backup** validates the file and shows the counts before replacing the matching workspace. This is a replacement, not a merge. Download a copy of the current desk first.

## The product bet

**Who it's for:** a PM deciding between a few small improvements with more feedback than time to read it twice. A long support thread should not outweigh several people reporting the same problem.

**How ranking works:** reach is the number of distinct member IDs with confirmed evidence per idea. Repeated IDs count once, ignoring case and surrounding spaces. Value per day is reach × estimated impact (1–3) ÷ estimated work days. Ties favor more reach, then fewer days, then ID. The score helps compare assumptions. It does not predict revenue, and the same member may contribute to multiple ideas.

**What to try first:** run a small waitlist pilot before committing to a new booking flow. Compare the share of late cancellations filled before class against similar classes without texts. Watch opt-outs and staff time. If seats still go empty, interview people who declined and revisit rescheduling. This is a proposed experiment, not a reported result.

## When to withhold a suggestion

The [model lab](https://shivamkpr.github.io/decision-desk/#evaluation) trains on 22 linked notes and compares cutoffs on 18 separate **tuning** comments, including three with no matching idea. Both sets are fictional and stay fixed when you change either workspace. The slider sets the cutoff for new suggestions in both inboxes.

| Cutoff | Correct | Wrong | No suggestion | Precision | Coverage |
| ---: | ---: | ---: | ---: | ---: | ---: |
| Any overlap | 11 | 5 | 2 | 11/16 | 16/18 |
| 30% (default) | 9 | 1 | 8 | 9/10 | 10/18 |
| 35% | 7 | 0 | 11 | 7/7 | 7/18 |

**The miss:** a request for a receipt matches a request to split a payment. Both contain "workshop fee". At a 34% cutoff, the wrong match (34.25%) still gets through while a relevant question about stoneware (33.71%) is held. Similarity is not a probability. Reviewers can see the nearest quote before accepting the label.

![Model lab showing the misclassified receipt request and the evidence behind the suggestion](model-lab.png)

The [classifier](docs/engine.js) uses one nearest neighbor and cosine similarity on binary term frequencies, weighted by smoothed inverse document frequency. It ignores common English words and repeated terms. It returns no suggestion for zero overlap. The first matching note wins ties. No external model or API is involved.

Precision is correct suggestions divided by all suggestions. Coverage is suggestions divided by all cases. A suggestion for a no-fit case counts as wrong. With no suggestions, precision is undefined. These are illustrative results on a tiny synthetic set used to explore cutoffs, not a blind estimate of performance on new customers.

## Run it locally

Download the repository and open [docs/index.html](docs/index.html) in a modern browser. No installation, account, server or API key is required. Use a local HTTP server if your browser restricts storage for local files.

The app has no analytics, remote dependencies or feedback upload. It uses browser local storage. If storage is unavailable at startup, a banner flags a temporary session with any readable data. Download a backup before leaving: changes in that tab disappear on reload. If storage fills up later, the app reports the failed save rather than silently switching modes. Site data can be cleared, and neither browser data nor downloaded files are encrypted by the app. Use only nonsensitive material. Briefs and backups can include quotes you have since removed from the inbox.

Tabs on the same origin refresh when saved data changes. With Web Locks, writes take turns and re-read the current desk before applying an edit. If another tab changed the item you're editing, copy your draft, close the dialog and review the newer version. Without Web Locks, use one tab at a time; simultaneous writes are not serialized.

### Reproduce the results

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
