// Pages that use the Notion-style module look (Meta, Google, Tracking — incl. the Google audit checklist).
// Every page is dark (Notion dark palette); these also get serif titles, blue focus rings and larger small text.
export const isNotionPath = (p = '') => /^\/(google|facebook|tracking|checklist|complete)(\/|$)/.test(p)
