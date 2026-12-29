"use strict";

const SEND_TIMEOUT_MS = 40000;
const SAVED_REPLY_KEY = "poojan-jeel-rsvp";
const CONTACT_TEXT = "please call 98250 22909 or 94268 67123.";

const byId = id => document.getElementById(id);
const rsvpForm = byId("rsvp-form");
const thanksPanel = byId("rsvp-thanks");

function readReply() {
  const formData = new FormData(rsvpForm);
  const isAttending = formData.get("attending") === "Yes";
  return {
    name: formData.get("name").trim(),
    phone: formData.get("phone").trim(),
    attending: isAttending ? "Yes" : "No",
    guests: isAttending ? Number(formData.get("guests")) : 0,
    events: isAttending ? formData.getAll("events") : [],
    note: formData.get("note").trim(),
    website: formData.get("website"),
  };
}

function findProblems(reply) {
  const isAttending = reply.attending === "Yes";
  const phoneDigits = reply.phone.replace(/\D/g, "").length;
  return {
    "guest-name": !reply.name,
    "guest-phone": phoneDigits < 10 || phoneDigits > 15,
    "guest-count": isAttending && !(Number.isInteger(reply.guests) && reply.guests >= 1 && reply.guests <= 20),
    "events": isAttending && reply.events.length === 0,
  };
}

function showProblems(problems) {
  let firstProblemField = null;
  for (const [fieldId, hasProblem] of Object.entries(problems)) {
    const field = byId(fieldId) || byId("event-mehendi");
    byId(`${fieldId}-error`).hidden = !hasProblem;
    field.setAttribute("aria-invalid", String(hasProblem));
    field.setAttribute("aria-describedby", `${fieldId}-error`);
    if (hasProblem && !firstProblemField) firstProblemField = field;
  }
  if (firstProblemField) firstProblemField.focus();
  return Boolean(firstProblemField);
}

// Sent as plain text so the browser needs no preflight request, which Apps Script cannot answer.
async function sendReply(reply) {
  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetch(window.RSVP_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(reply),
      signal: timeoutController.signal,
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || "Not saved");
  } finally {
    clearTimeout(timer);
  }
}

function showThanks(reply) {
  const isAttending = reply.attending === "Yes";
  const guestText = reply.guests === 1 ? "1 guest" : `${reply.guests} guests`;
  const eventText = reply.events.length === 1 ? "1 celebration" : `${reply.events.length} celebrations`;
  byId("thanks-title").textContent = `Thank you, ${reply.name}`;
  byId("thanks-text").textContent = isAttending
    ? `Your RSVP is saved: ${guestText} for ${eventText}. We look forward to seeing you.`
    : "Your reply is saved. You will be missed at the celebrations.";
  rsvpForm.hidden = true;
  thanksPanel.hidden = false;
}

function rememberReply(reply) {
  try { localStorage.setItem(SAVED_REPLY_KEY, JSON.stringify(reply)); } catch { /* private browsing */ }
}

function restoreReply() {
  let reply = null;
  try { reply = JSON.parse(localStorage.getItem(SAVED_REPLY_KEY)); } catch { /* nothing saved */ }
  if (!reply) return;
  byId("guest-name").value = reply.name;
  byId("guest-phone").value = reply.phone;
  byId("guest-note").value = reply.note;
  byId("guest-count").value = reply.guests || 1;
  byId(reply.attending === "Yes" ? "attending-yes" : "attending-no").checked = true;
  for (const box of rsvpForm.querySelectorAll('[name="events"]')) box.checked = reply.events.includes(box.value);
  updateAttendingDetails();
  showThanks(reply);
}

function updateAttendingDetails() {
  byId("attending-details").hidden = byId("attending-no").checked;
}

function changeGuestCount(step) {
  const countInput = byId("guest-count");
  countInput.value = Math.min(20, Math.max(1, (Number(countInput.value) || 1) + step));
}

function showSendError(message) {
  byId("send-error").textContent = message;
  byId("send-error").hidden = !message;
}

async function handleSubmit(submitEvent) {
  submitEvent.preventDefault();
  showSendError("");
  const reply = readReply();
  if (showProblems(findProblems(reply))) return;
  if (!window.RSVP_ENDPOINT) return showSendError(`Online RSVP is not open yet. Until then, ${CONTACT_TEXT}`);

  const submitButton = byId("rsvp-submit");
  submitButton.disabled = true;
  submitButton.textContent = "Sending…";
  try {
    await sendReply(reply);
    rememberReply(reply);
    showThanks(reply);
    thanksPanel.focus();
  } catch {
    showSendError(`Your RSVP could not be confirmed. Please try again, or ${CONTACT_TEXT}`);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Send RSVP";
  }
}

rsvpForm.addEventListener("submit", handleSubmit);
rsvpForm.addEventListener("change", updateAttendingDetails);
byId("guest-minus").addEventListener("click", () => changeGuestCount(-1));
byId("guest-plus").addEventListener("click", () => changeGuestCount(1));
byId("change-reply").addEventListener("click", () => {
  thanksPanel.hidden = true;
  rsvpForm.hidden = false;
  byId("guest-name").focus();
});
restoreReply();
