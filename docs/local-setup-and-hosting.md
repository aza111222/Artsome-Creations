# Local setup aur free hosting

Official docs 28 November 2026 ko check kiye gaye. Neeche setup ke qadam approval ke baad ke liye hain.

## Local Windows setup

1. Node.js v24.13.0, npx v11.6.2 aur Git machine par maujood hain. Supabase CLI ko npm ya npx ke saath Node.js 20+ chahiye. Docker Desktop installed hai, lekin check ke waqt Docker engine se connection nahi bana. Supabase start karne se pehle Docker Desktop khol kar engine ready hona verify karein. [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)
2. Approval ke baad project ka Git repo aur Next.js app set up karein. Local Supabase ke liye CLI se project init karein, Docker par Supabase start karein, aur local URL aur publishable key use karein. Local aur hosted settings alag rakhein. Local email testing ke liye Supabase ka local inbox use ho sakta hai. [Next.js setup](https://nextjs.org/docs/app/getting-started/installation) · [Supabase local setup](https://supabase.com/docs/guides/local-development/cli/getting-started)

## Hosted pilot

1. Hosted Supabase Free project banayein. Local migrations verify hone ke baad deploy karein. Supabase Auth mein Worker ka public URL, redirect URLs aur Google OAuth credentials set karein. Privileged keys sirf server secrets mein rakhein. [Supabase deployment](https://supabase.com/docs/guides/local-development/cli/getting-started#connect-to-a-hosted-project) · [Google login](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
2. Dynamic Next.js app ko Cloudflare Workers par preview karein. Cloudflare ab vinext recommend karta hai, jo beta hai. Official OpenNext adapter bhi documented hai aur Next.js build ko use karta hai. Dono deployment options ki compatibility Auth, server routes aur PDF ke saath verify karke adapter final karein. Domain ke baghair pilot `workers.dev` par chal sakta hai. [Cloudflare Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) · [OpenNext](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/) · [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)
3. Real clients ko Auth emails bhejne ke liye custom SMTP set karein. App notifications ke emails ka provider aur sender bhi configure karein. Supabase ka built-in SMTP sirf project team ke addresses aur do messages per hour tak limited hai. Provider ki quota aur sender ki requirements provider select karne ke baad check hongi. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

## Free plan ki aham limits

| Service | Aham limits |
| --- | --- |
| Cloudflare Workers | 100,000 Worker requests rozana, 10 ms CPU per request, 128 MB memory aur 25 MiB per static asset. PDF generation jaisi heavy cheezon ko Worker preview mein measure karna hoga. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Supabase | Do active projects tak, 500 MB database per project, 50,000 monthly active users, 1 GB Storage, 50 MB per file, 5 GB egress aur 5 GB cached egress. Ek hafta inactivity par project pause hota hai. Automatic backups Free mein shamil nahin. [Supabase pricing](https://supabase.com/pricing) |
| Google Drive | Standard Google account mein 15 GB tak storage, jo Drive, Gmail aur Photos mein share hoti hai. Private source files ke access ko Drive sharing settings mein bhi enforce karna hoga. [Google storage](https://support.google.com/drive/answer/9312312) · [Drive sharing](https://support.google.com/drive/answer/2494822) |
