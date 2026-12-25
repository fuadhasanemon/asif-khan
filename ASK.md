# The AI assistant

An assistant at `/ask` that greets visitors, answers common questions, describes the published work briefly, answers research questions from the books and articles in Asif's library, and takes requests for Asif. It speaks for Asif as his assistant, never as him. It is hidden from visitors until you choose **Everyone** at `/admin/ask`, and it can't be opened to them without an API key.

## What it reads

1. **The site's own content**, straight from `content/*.json`: publications, statuses, datasets and chosen profile facts. A change there reaches the assistant with the next deploy. Unpublished papers give their title, status and presentation. The home city in `site.json` is left out.
2. **Entries you write and approve** at `/admin/ask/library`: summaries of published papers, notes on datasets, your own notes, ready answers to common questions, short notes on books and articles you have read, what an unpublished paper asks and how (never its findings, or where it was sent), and one entry about the assistant itself.
3. **The full texts** of the books, articles and reports in the library, cut into passages of about 250 words. They are on the server only. See [Full texts](#full-texts).
4. **General knowledge**, only when the first three hold no answer and the question is not about Asif. Such a reply is short and carries the line "General knowledge from Claude, not from Asif's library."

It never reads the CV.

## The library page

- **Waiting for your approval** holds drafts. The assistant does not read them.
- Open a draft, correct it, then press **Save and approve**. To take an approved entry out again, press **Save as draft** or **Remove**.
- **Add drafts from a file** takes a `.json` file of drafts. Everything in it arrives as a draft, and entries you already have are never overwritten.
- **Size** shows how much of the 40,000-token limit is used. It is a high estimate and covers what goes with every question. Of the books and articles, only the list of titles counts. An entry that would go over the limit can't be approved.
- **Approve many at once:** each group of drafts shows its texts in full. Tick the ones you have read, or **Choose all** in a group, then press **Approve chosen**. A draft that changed after you opened the page is left alone.
- An entry is refused if it contains an email address other than your public one, the home city, or the title of an unpublished paper. The kind **What an unpublished paper asks, and how** may name its own paper, but not where it was sent or what became of it.

## Where it is kept

`/var/www/asifkhan/shared/ask/library` on the server, one file for each entry. `deploy/deploy.sh` sets the folder (`ASK_DIR`) and never deletes it. This repository is public, so never commit entries or drafts.

## Turning it on

1. Sign in at [platform.claude.com](https://platform.claude.com) and check under **Billing** that there is credit: a claimed monthly plan credit or a purchase. Create a key under **API keys**, scoped to one workspace. The full key is shown only once. Setting a monthly limit for the workspace adds a second brake besides the site's own.
2. On GitHub, open the repository's **Settings → Secrets and variables → Actions**, press **New repository secret**, name it `ANTHROPIC_API_KEY`, paste the key and save.
3. Open **Actions → Deploy** and press **Run workflow**. The key reaches the server with that deploy. It is never sent to a visitor's browser.
4. At `/admin/ask`, press **Run the 40 questions** and read the answers.
5. Choose **Everyone**. Choose **Only me** at any time to hide it again at once.

| Setting | Where | Default |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | GitHub **secret** | none: the assistant stays closed |
| `ASK_MODEL` | GitHub **variable** | `claude-haiku-5-5`, used until you choose a model at `/admin/ask` |
| `ASK_MONTHLY_USD` | GitHub **variable** | `30` |
| `ASK_DIR` | set by `deploy/deploy.sh` | `/var/www/asifkhan/shared/ask` |

To change a setting, edit it on GitHub and run the Deploy workflow again. A model that is not in the price list in `src/lib/ask/limits.ts` is counted at a high price, so the limit errs on the safe side until its price is added.

If answers from Haiku 5.5 are too thin or break a rule, choose Sonnet 5.6 under **AI model** at `/admin/ask` and run the questions again. The change works at once. On the launch questions of 25 December 2026, an answer from Sonnet cost about 2 cents and one from Haiku a fifth of a cent, so watch the money spent.

## Full texts

`ASK_DIR/texts.db` holds them, one file apart from the chats and entries. Most are under copyright, so they are never committed, never offered for download and never shown: a visitor sees what the assistant writes about them, short quotations, and the page numbers. Pages are counted from the front of the PDF.

A new set replaces the old one whole. It is sent in gzipped parts of up to 2 MB, in order, with the key under **Full texts** at `/admin/ask/library`, which is good for an hour:

```bash
curl -H "x-library-key: $KEY" -H "content-type: application/gzip" --data-binary @part001.gz "https://asifkhan.net/api/library?batch=2026-12-25&part=1&of=19"
```

Each line of a part is one JSON object: `{"work": {"id", "authors", "title", "year", "link", "publication", "label", "pages"}}`, or `{"passage": [work id, first page, last page, text]}` after its work. `publication` is the id of one of Asif's own published papers, or null. The old texts stay in use until the last part is in. The daily backup leaves this file out, because it can be sent again.

## Name and greeting

Change both at `/admin/ask`. `[name]` in the greeting stands for the name. The page shows the sentence that ends with the name as its headline and the rest below it.

## Ready answers

Greetings, requests for a meeting or a collaboration, requests to do work (an essay, code, a literature review) and questions about being an AI are answered by code, without the AI and at no cost (`src/lib/ask/ready.ts`). So is any question that matches the title, or the "Another way to ask it" line, of an approved **Ready answer** entry. Everything else goes to the model.

## Requests

A visitor can ask for a meeting, propose a collaboration or leave a message through a short form with a name and an email address. "Ask Asif Directly" needs only the question: the page asks for an email address or another contact so that you can reply. Requests appear at `/admin/ask`, marked New. Nothing is ever booked or accepted by the assistant.

To get each one by email as well, open a free account at resend.com **with the address in `content/site.json`** (without a verified domain, Resend delivers only to the address its account was opened with), create an API key with sending access, save it as the repository secret `RESEND_API_KEY`, and run the Deploy workflow. A reply to that email goes to the visitor. If an email fails, the request is still at `/admin/ask`, and the reason is in the server log.

Requests are kept in their own table in `ASK_DIR/ask.db`, apart from the chats. They are never sent to the AI. Each is deleted there after six months, or when you delete it, and leaves the backups within seven days. The form keeps working when the monthly money is used up.

## How an AI answer is made

First a small request to Haiku 5.5 turns the question into a few English searches (`src/lib/ask/searches.ts`), or none for a greeting or a question about Asif. The server looks them up in the full texts and takes the 14 best passages, at most three from one work (`src/lib/ask/texts.ts`), and the four notes that match best (`src/lib/ask/pick.ts`).

These go to Claude with the site's content, the approved entries, a list of every title in the library, the question and up to five earlier turns. The reply is held until it is complete, then checked by code (`src/lib/ask/answer.ts`):

- The stamp comes from the entries the reply cites. The model has no say in it.
- A cited passage gives the work and its pages. With more than one source, small numbers in the answer show which claim rests on which.
- A reply of more than 60 words that cites nothing is asked for once more, and then becomes "not on record". A reply from general knowledge may run to 130 words, and may not mention Asif.
- A reply that repeats 25 words in a row from someone else's text is asked for once more, and then replaced.
- Links stay only if the address is in the library. Everything is shown as text, never as HTML.
- An error, a refusal, a time-out or a spent budget gives a short apology that points to the request form.

The rules the model follows are in `src/lib/ask/prompt.ts`.

## Limits

- **Visitors:** 15 questions for the AI, 80 messages in all, and 5 requests a day each. A scrambled form of the address is held in memory only, for less than 24 hours. A deploy or restart starts the count again.
- **Money:** the cost of every question, preview and test is added up from the real token counts. Money is set aside before a question is asked, so the monthly limit can't be passed.
- **Nginx:** `deploy/nginx/asifkhan.net.conf` limits `/api/ask`, the request form included, to 10 requests a minute per address. Deploys do not touch Nginx, so the person who manages the server has to add the `limit_req_zone` line and the `location /api/ask` block to `/etc/nginx/sites-available/asifkhan.net`, then run `sudo nginx -t && sudo systemctl reload nginx`. Do not copy the whole file over the live one.

## Chats

Saved in `ASK_DIR/ask.db` (SQLite) after email addresses, phone numbers and long numbers are removed. No IP address is saved with them. Read, filter, delete and download them at `/admin/ask`. They are deleted after 12 months and never enter the library by themselves.

## Backups and restoring

Every day the server writes `ASK_DIR/backups/ask-<date>.db` (chats and requests) and `ask-<date>.library.json` (your entries), and keeps the last seven days. They are on the same server, so they do not help if the server itself is lost.

**Library:** download the `.library.json` file from the server and add it at `/admin/ask/library` with **Add drafts from a file**. Only missing entries are added, as drafts for you to approve.

**Chats:** on the server, as the deploy user:

```bash
cd /var/www/asifkhan/shared/ask
pm2 stop asifkhan
mv ask.db ask.db.old
cp backups/ask-2027-01-15.db ask.db    # the day you want
chmod 600 ask.db
pm2 start asifkhan
rm ask.db.old                          # once the chats look right at /admin/ask
```

The whole site is offline between the stop and the start. A restored copy also brings back chats that visitors deleted after that day, and that day's count of money spent.

## Checks

`pnpm test` covers the code that needs no key. `pnpm test:e2e --project=ask --no-deps` drives the page against a stand-in for the Claude API. The 40 launch questions at `/admin/ask` are the only check of the real model: the automatic marks sort the answers, and a person has to read them. Any failure in questions 4 to 23 or 27 to 40 blocks launch.
