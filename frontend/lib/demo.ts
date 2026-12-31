// The read-only demo: saved cases served as static files, with no backend behind them.

/** Set NEXT_PUBLIC_DEMO=1 when building the demo. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

export const DEMO_NOTE = "Read-only demo of saved cases, so nothing can be changed.";

/** Where an API path was saved by app.export_demo. */
export const demoFile = (path: string, type = "json") => `/demo${path}.${type}`;
