# AI integration

No AI provider, model call, AI endpoint, or AI-generated content is implemented. The ordinary search and browse experience does not depend on AI.

If added in a later phase, AI must remain optional, use an authorized server-side Cloudflare Worker endpoint, retrieve only relevant public Supabase records before generation, return links to those records, and never invent local facts or contact details. Keep credentials server-side, validate structured output, limit input/output and request rates, cache safely, treat retrieved/user content as untrusted, and provide deterministic fallback behavior. AI moderation may flag content for human review but must not take irreversible actions.
