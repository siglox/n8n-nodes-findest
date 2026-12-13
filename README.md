# n8n-nodes-findest

n8n community nodes for [Findest](https://findest.site), which files your email
attachments and documents in Google Drive, OneDrive or Dropbox.

## Installation

In n8n: **Settings → Community Nodes → Install** and enter `n8n-nodes-findest`.
See n8n's [community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

Create a Findest account, then an API key in [the app](https://app.findest.site)
under **Integrations → API keys**. It starts with `fk_live_`. Add it in n8n as a
**Findest API** credential.

## Nodes

### Findest

| Resource | Operation | What it does |
|---|---|---|
| Document | Archive File | Sends a binary file (up to 25 MB) to be classified, renamed and filed |
| Document | Get | Returns one document by ID |
| Document | Get Many | Returns your latest documents, optionally by status |
| Rule | Get Many | Returns your active rules |

### Findest Trigger

Polls Findest and starts the workflow on:

- **Document Archived**: a document was filed in your cloud.
- **Document Needs Attention**: no rule matched, it failed, it hit the plan limit
  or it waits for review.

## Example workflows

**File attachments from a second mailbox.** Email Trigger (IMAP) with
*Download Attachments* on → **Findest**, *Archive File*, input binary field
`attachment_0`. Leave the rule empty to let Findest choose it.

**Get told when something needs you.** **Findest Trigger**, *Document Needs
Attention* → Slack, *Send Message*, with `{{ $json.id }}` and
`{{ $json.status }}`.

## Resources

- [Findest API](https://findest.site/api)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)

## License

[MIT](LICENSE)
