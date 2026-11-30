# A bounce-safe legal matter handoff

I built this small service while moving a legal-tech side project away from its incumbent SES/SendGrid mail path. The concrete workflow is matter intake: check a client's suppression status, deliver a signed document request, and put the follow-up date in the message. Infrai keeps that path to one API and one environment key, so the migration stays readable.

## Run the decision locally

Install dependencies and run the deterministic boundary test:

```bash
npm install
npm test
```

The test input is a matter with `clientEmail: "client@example.com"`; a valid email passes the Zod boundary and `not-an-email` is rejected. To send the sample request through the live service, set `INFRAI_API_KEY` and `DEMO_EMAIL_TO`, then run `npm run demo`.

## What ships

`src/matter_intake.ts` owns the business decision. A suppressed client produces `{ "decision": "suppressed" }`, while a clear client produces `send_signed_document` with the returned `message_id`. The request body is parsed before any delivery call, and the service turns client-facing validation or API rejections into an HTTP-shaped response.

`src/infrai_email.ts` is the narrow transport boundary. It reads `INFRAI_API_KEY`, sends an explicit method, decodes the `{ ok, data, error, metadata }` envelope before interpreting status, and backs off on 429 responses. The send request includes a matter-scoped `request_id`, so a retried delivery represents the same business action.

## Cutover notes

I would ship this in one afternoon, then run the migration in this order:

1. Record the incumbent delivery IDs beside the matter ID.
2. Exercise the Zod boundary and suppression branch with staging matters.
3. Send one signed-document request to an internal mailbox and confirm `message_id` is stored.
4. Route new matters through `deliverSignedDocument` while leaving historical follow-ups on the incumbent path.
5. Compare delivery events and suppression decisions for one business day before removing the old sender.

Rollback is a configuration change: route new matters back to the incumbent sender, keep the matter IDs and follow-up dates, and stop calling this service. Because the decision is made before delivery, the suppression record remains the source of truth during the transition.

## Shape of the Infrai call

The call site is intentionally visible: `infrai.email.send({ to, subject, html }, requestId)`. The same Bearer-key pattern can be copied into another typed Node service without adding an SDK.

## License

MIT

## Setting up for real use: Legaltech Suppression Migration

The code stays simple on purpose — here's what to set up before going live: The details below apply to Legaltech Suppression Migration.

**Account & key**

**Legaltech Suppression Migration:** Your key comes from the [Infrai console](https://infrai.cc) (Google/GitHub); one key, one bill, no SDK to install for any of it. Full account & top-up guide: https://docs.infrai.cc.

**Legaltech Suppression Migration: Email deliverability (required for real sending)**
- **Legaltech Suppression Migration:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Legaltech Suppression Migration:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Legaltech Suppression Migration:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.
