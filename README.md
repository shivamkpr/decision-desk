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

To start with no sample data, choose **Kiln Club → Open my desk**. Add an idea and a comment, then link them manually. One confirmed example is enough for the classifier to start suggesting matches.

## The product bet

**Who it's for:** a PM deciding between a few small improvements with more feedback than time to read it twice. A long support thread should not outweigh several people reporting the same problem.

**How ranking works:** reach is the number of distinct member IDs with confirmed evidence per idea. Repeated IDs count once, ignoring case and surrounding spaces. Value per day is reach × estimated impact (1–3) ÷ estimated work days. Ties favor more reach, then fewer days, then ID. The score helps compare assumptions. It does not predict revenue, and the same member may contribute to multiple ideas.

**What to try first:** run a small waitlist pilot before committing to a new booking flow. Compare the share of late cancellations filled before class against similar classes without texts. Watch opt-outs and staff time. If seats still go empty, interview people who declined and revisit rescheduling. This is a proposed experiment, not a reported result.

## When to withhold a suggestion

The [model lab](https://shivamkpr.github.io/decision-desk/#evaluation) uses 22 linked notes and 18 distinct evaluation comments, including three with no matching idea. It stays fixed when you change either workspace. Its slider also sets the cutoff for new suggestions in both inboxes.

| Cutoff | Correct | Wrong | No suggestion | Precision | Coverage |
| ---: | ---: | ---: | ---: | ---: | ---: |
| Any overlap | 11 | 5 | 2 | 11/16 | 16/18 |
| 30% (default) | 9 | 1 | 8 | 9/10 | 10/18 |
| 35% | 7 | 0 | 11 | 7/7 | 7/18 |

**The miss:** a request for a receipt matches a request to split a payment. Both contain "workshop fee". Neither a shared phrase nor a similarity score proves shared intent. Reviewers can see the nearest quote before accepting the label.

![Model lab showing the misclassified receipt request and the evidence behind the suggestion](model-lab.png)

The [classifier](docs/engine.js) uses one nearest neighbor and cosine similarity on binary term frequencies, weighted by smoothed inverse document frequency. It ignores common English words and repeated terms. It returns no suggestion for zero overlap. The first matching note wins ties. No external model or API is involved.

Precision is correct suggestions divided by all suggestions. Coverage is suggestions divided by all cases. A suggestion for a no-fit case counts as wrong. With no suggestions, precision is undefined. These are illustrative results on a tiny synthetic set used to explore cutoffs, not a blind estimate of performance on new customers.

**Next evaluation:** compare manual triage with assisted triage on previously unseen, independently labeled examples. Measure time to a correctly linked note, accepted mistakes and changes to the top-ranked idea. A speedup that puts more incorrect evidence into the backlog would not justify automatic linking.

## Run it locally

Download the repository and open [docs/index.html](docs/index.html) in a modern browser. No installation, account, server or API key is required. Use a local HTTP server if your browser restricts storage for local files.

The app has no analytics, remote dependencies or feedback upload. It uses browser local storage, not an encrypted vault or a backup. Site data can be cleared; blocked storage means changes last only in the current tab. Use anonymous IDs and nonsensitive notes. Downloaded briefs include the linked quotes.

### Reproduce the results

With Node.js 22 or newer, from the repository root:

```sh
node --test
node evaluate.js
```

[Sample data and labels](docs/sample.js) · [Scoring and evaluation](docs/engine.js) · [Behavior tests](test/desk.test.js)

This is a personal portfolio prototype. An AI coding assistant helped design and implement it. The demo does not represent a deployed customer program.
