// Keep the optional hosted research credential in the parent only.
// Use an independent copy so the parent can still authenticate its own requests.
const HOSTED_SECRET_NAMES = new Set(['BADGR_OPENAI_API_KEY','OPENAI_API_KEY','BADGR_OPENAI_KEY_FILE']);
export function childEnvironment(source=process.env) {
 return Object.fromEntries(Object.entries(source).filter(([name])=>!HOSTED_SECRET_NAMES.has(name.toUpperCase())));
}
