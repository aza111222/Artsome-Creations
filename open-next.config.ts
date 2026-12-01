import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Trial setup: no extra cache storage (R2/KV). Pages are rendered per request.
export default defineCloudflareConfig();
