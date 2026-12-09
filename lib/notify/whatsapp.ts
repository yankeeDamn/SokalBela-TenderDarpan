/** Meta WhatsApp Cloud API — approved template messages only. */
export const whatsappConfigured = () =>
  Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

/** Meta rejects template parameters containing newlines, tabs or runs of spaces. */
export const cleanParam = (s: string, max = 600) => {
  const one = s.replace(/\s+/g, " ").trim() || "-";
  return one.length <= max ? one : `${one.slice(0, max - 1)}…`;
};

async function send(to: string, template: string, components: unknown[]): Promise<void> {
  if (!whatsappConfigured()) throw new Error("WhatsApp is not configured");
  const base = process.env.WHATSAPP_API_BASE || "https://graph.facebook.com";
  const version = process.env.WHATSAPP_API_VERSION || "v23.0";
  const res = await fetch(`${base}/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: { name: template, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" }, components },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

const body = (params: string[]) => ({
  type: "body",
  parameters: params.map((text) => ({ type: "text", text: cleanParam(text) })),
});

export const sendTemplate = (to: string, template: string, params: string[]) => send(to, template, [body(params)]);

/** Authentication-category templates also need the code repeated on the copy-code button. */
export const sendOtpTemplate = (to: string, code: string) =>
  send(to, process.env.WHATSAPP_OTP_TEMPLATE || "tenderdarpan_otp", [
    body([code]),
    { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
  ]);
