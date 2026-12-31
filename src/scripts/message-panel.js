// The "Your message is ready" panel, shared by the bag and the custom order form.
import { $, say, icon, el } from "./dom.js";

const dialog = $("#message-panel");
const text = $("[data-message-text]", dialog);
const status = $("[data-message-status]", dialog);
const email = $("[data-email-link]", dialog);
const sent = $("[data-sent]", dialog);
let subject = "";
let whenSent = null;

const updateEmail = () => {
  if (email) email.href = `mailto:${email.dataset.emailLink}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.value.replace(/\r?\n/g, "\r\n"))}`;
};

export function openMessagePanel(options) {
  subject = options.subject;
  whenSent = options.onSent ?? null;
  sent.hidden = !whenSent;
  text.value = options.text;
  status.replaceChildren();
  updateEmail();
  dialog.showModal();
  text.scrollTop = 0;
}

text.addEventListener("input", updateEmail);

$("[data-copy]", dialog).addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(text.value);
    say(status, icon("check"), el("span", {}, "Copied. Now paste it in the chat."));
  } catch {
    text.focus();
    text.select();
    say(status, icon("alert"), el("span", {}, "Press and hold to copy."));
  }
});

$("[data-close]", dialog).addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

sent.addEventListener("click", () => {
  const done = whenSent;
  dialog.close();
  done?.();
});
