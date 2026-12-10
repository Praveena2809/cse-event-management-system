/**
 * onKeyDown for proposal forms: Enter in a field must not submit the form
 * (a half-finished proposal would be sent). Enter still makes a new line in
 * a textarea and still presses a focused button; submitting needs a click
 * (or Enter/Space on the submit button itself).
 */
export const blockEnterSubmit = (e) => {
  if (e.key !== "Enter") return;
  const el = e.target;
  const tag = el?.tagName;
  if (tag === "TEXTAREA" || tag === "BUTTON" || tag === "A") return;
  if (tag === "INPUT" && ["submit", "button", "reset"].includes(el.type)) return;
  e.preventDefault();
};
