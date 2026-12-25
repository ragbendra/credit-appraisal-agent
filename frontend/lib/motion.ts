// Every animation timing in the app is here. Times are in seconds.

export const timing = {
  page: 0.2, // content fading and sliding in on a page or tab change
  press: 0.08, // a button reacting
  stamp: 0.32, // the stamp landing
  dialog: 0.18, // sheets and dialogs opening
  moneyTrailBar: 0.25, // one bar of the money trail
  debitMark: 0.06, // between two recurring debit marks
  highlight: 0.45, // the evidence line and the highlighter sweep
};

export const pageSlide = 6; // pixels

export const ease = [0.2, 0, 0, 1] as const;

/** The same timings for stylesheets. */
export const cssTimings = {
  "--t-page": `${timing.page}s`,
  "--t-press": `${timing.press}s`,
  "--t-dialog": `${timing.dialog}s`,
  "--page-slide": `${pageSlide}px`,
  "--ease": `cubic-bezier(${ease.join(",")})`,
};
