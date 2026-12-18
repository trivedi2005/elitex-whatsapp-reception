# eliteX WhatsApp Reception

The chat demo uses a Vercel serverless function and Groq to generate answers to open-ended questions. Opening `index.html` directly as a `file://` URL will not provide the API route.
Edit `company-profile.json` to add or update verified customer-facing company information; the assistant treats it as the source of truth and will not invent missing company details.

## Run locally

1. Add your Groq key after `GROQ_API_KEY=` in the project's `.env.local` file. The local API function reads this file only in Vercel development.
2. From the project folder, start Vercel:

   ```sh
   npx vercel dev
   ```

3. Open the local URL printed by Vercel.

For a deployed site, add `GROQ_API_KEY` under **Project Settings → Environment Variables** in Vercel, then redeploy. The key is read only by `api/chat.js`; do not put it in browser code or commit it to the repository.

Groq API usage may incur charges. Chat messages sent through this demo are processed by Groq to generate replies.
