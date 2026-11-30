import { z } from "zod";
import { infrai, InfraiEmailError } from "./infrai_email.ts";

export const matterIntake = z.object({
  matterId: z.string().min(1),
  clientEmail: z.string().email(),
  clientName: z.string().min(1),
  documentName: z.string().min(1),
  followUpDate: z.string().date(),
});

export type MatterIntake = z.infer<typeof matterIntake>;
export type DeliveryDecision = "send_signed_document" | "suppressed";

export async function deliverSignedDocument(input: unknown): Promise<{ decision: DeliveryDecision; messageId?: string }> {
  const matter = matterIntake.parse(input);
  const suppression = await infrai.email.suppression.check(matter.clientEmail);
  if (suppression.suppressed) return { decision: "suppressed" };
  const result = await infrai.email.send({
    to: matter.clientEmail,
    subject: `Signature requested for ${matter.documentName}`,
    html: `<p>Hi ${matter.clientName},</p><p>Please review and sign ${matter.documentName} for matter ${matter.matterId}.</p><p>We will follow up on ${matter.followUpDate}.</p>`,
  }, `matter-${matter.matterId}-signed-document`);
  return { decision: "send_signed_document", messageId: result.message_id };
}

export function clientResponse(error: unknown): { status: number; body: { error: string } } {
  if (error instanceof z.ZodError) return { status: 400, body: { error: "invalid matter intake" } };
  if (error instanceof InfraiEmailError && error.status >= 400 && error.status < 500) return { status: error.status, body: { error: error.message } };
  return { status: 502, body: { error: "email service unavailable" } };
}

if (process.argv[1]?.endsWith("matter_intake.ts")) {
  const sample = { matterId: "matter-104", clientEmail: process.env.DEMO_EMAIL_TO, clientName: "Jordan Lee", documentName: "engagement letter", followUpDate: "2026-11-03" };
  if (!sample.clientEmail) throw new Error("DEMO_EMAIL_TO is required");
  deliverSignedDocument(sample).then((result) => console.log(JSON.stringify(result))).catch((error) => console.error(clientResponse(error)));
}
