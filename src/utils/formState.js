// Save-button state (Ahmed, 2026-12-20): a save/submit button stays
// grey and disabled until the form is ready — for a create form that
// means its required fields are filled, for an edit form that means
// something differs from the values it opened with. The button turns
// orange when enabled (see .btn.primary:disabled in index.css) and
// returns to grey after saving (the modal closes, the inline form
// resets, or its saved snapshot is refreshed).
//
// "Filled" is deliberately not full validity: a filled-but-invalid
// value (short phone, mismatched password confirmation, …) still
// enables the button so pressing it shows the real error message.

// True when every given value is present and non-blank. Numbers such
// as 0 count as filled; files/booleans should be passed as-is only
// when truthiness is the requirement (use Boolean(file) style checks
// at the call site instead).
export function filled(...values) {
  return values.every((v) => v !== null && v !== undefined && String(v).trim() !== '');
}

// True when any field of `current` differs from the `initial`
// snapshot the form opened with. Compared as strings so a select
// returning "3" for an initial numeric 3 is not a phantom change.
export function changed(initial, current) {
  return Object.keys(initial).some(
    (k) => String(initial[k] ?? '') !== String(current?.[k] ?? ''),
  );
}
