/* Future-Proof Founder seat counter. Change this one number when a seat
   is taken; every seat counter on the site follows it. */
const SEATS_TAKEN = 0;
const SEATS_TOTAL = 5;

document.querySelectorAll('.seat-row').forEach((row) => {
  const boxes = row.querySelectorAll('span');
  boxes.forEach((b, i) => b.classList.toggle('taken', i < SEATS_TAKEN));
  const open = Math.max(0, SEATS_TOTAL - SEATS_TAKEN);
  const label = open === 0 ? 'All five seats are taken' : `${open} of ${SEATS_TOTAL} seats open`;
  const em = row.querySelector('em');
  if (em) em.textContent = label;
  row.setAttribute('aria-label', label);
});
