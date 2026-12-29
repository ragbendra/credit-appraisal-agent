// Every animation timing in the app is here. Times are in seconds.

export const timing = {
  page: 0.2, // content fading and sliding in on a page or tab change
  press: 0.1, // a button or row reacting to hover and press
  reveal: 0.35, // a block appearing when first scrolled into view
  stagger: 0.05, // between neighbours in a list
  count: 0.9, // a figure counting up
  stamp: 0.38, // the stamp landing
  dialog: 0.2, // forms and notes opening
  moneyTrailBar: 0.3, // one bar of the money trail
  debitMark: 0.06, // between two recurring debit marks
  highlight: 0.45, // the evidence line and the highlighter sweep
};

export const pageSlide = 6; // pixels

export const ease = [0.2, 0, 0, 1] as const;

/** For things that settle with a little give, such as the tab marker. */
export const spring = { type: "spring", stiffness: 500, damping: 38 } as const;

/** Buttons lift a little under the pointer and press into the paper. */
export const press = {
  whileHover: { y: -1, boxShadow: "2px 2px 0 #C1C7CC" },
  whileTap: { y: 1, boxShadow: "0px 0px 0 #C1C7CC" },
  transition: { duration: timing.press },
};

/** The same for text links, which have no edge to cast a shadow. */
export const lift = {
  whileHover: { y: -1 },
  whileTap: { y: 1 },
  transition: { duration: timing.press },
};

/** The same timings for stylesheets. */
export const cssTimings = {
  "--t-page": `${timing.page}s`,
  "--page-slide": `${pageSlide}px`,
  "--ease": `cubic-bezier(${ease.join(",")})`,
};
