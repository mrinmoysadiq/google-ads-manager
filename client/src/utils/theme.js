// Pages that use the Notion-style light theme (Meta, Google, Tracking — incl. the Google audit checklist).
export const isLightPath = (p = '') => /^\/(google|facebook|tracking|checklist|complete)(\/|$)/.test(p)
