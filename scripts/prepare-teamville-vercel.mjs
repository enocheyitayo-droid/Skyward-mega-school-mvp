import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const destination = join(root, "artifacts", `teamville-vercel-website-${Date.now()}`);
mkdirSync(destination, { recursive: true });
const copy = path => {
  const target = join(destination, path);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(root, path), target, { recursive: true });
};

// Explicit allowlist: include the hosted school portal, never local SQLite apps or private source data.
for (const route of ["about", "learning", "activities", "admissions", "gallery", "contact", "head-of-school", "school-portal", "cookies"]) copy(`src/app/${route}/page.tsx`);
for (const file of ["page.tsx", "layout.tsx", "globals.css", "loading.tsx", "not-found.tsx", "error.tsx", "robots.ts", "sitemap.ts"]) copy(`src/app/${file}`);
copy("src/app/api/health/route.ts");
copy("src/app/api/enquiries/route.ts");
copy("src/app/school");
copy("src/lib/teamville-school");
copy("src/components/school-pupil-register.tsx");
copy("src/components/school-submit.tsx");
for(const name of ["school-report-picker","school-attendance","school-link","school-form-feedback"])copy(`src/components/${name}.tsx`);
copy("src/components/school-account-form.tsx");
copy("src/components/school-workspace.tsx");
copy("src/components/school-search.tsx");
copy("src/components/school-pupil-search.tsx");
copy("src/components/school-student-picker.tsx");
copy("src/components/school-print-button.tsx");
copy("src/components/school-hero.tsx");
writeFileSync(join(destination,"src/proxy.ts"), 'import type { NextRequest } from "next/server";\nimport { schoolProxy } from "@/lib/teamville-school/refresh";\nexport async function proxy(request:NextRequest){return schoolProxy(request);}\nexport const config={matcher:["/school/:path*"]};\n');
for (const file of ["school-website.tsx", "school-website.module.css", "school-values.tsx", "head-of-school.tsx", "teamville-loading.tsx", "cookie-preferences.tsx", "cookie-preferences.module.css", "website-transition.tsx", "website-transition.module.css", "school-enquiry-form.tsx", "school-enquiry-form.module.css"]) copy(`src/components/${file}`);
for (const file of ["teamville-head.ts", "teamville-media.ts", "teamville-portals.ts", "site-settings.ts", "website-seo.ts", "website-enquiry.ts", "website-enquiry-server.ts"]) copy(`src/lib/${file}`);
copy("public/school");
copy("public/brand/teamville-logo.png");
copy("public/googlefe0125b90a3ab112.html");
copy("postcss.config.mjs");

function version(name) { return JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8")).version; }
const dependencies = Object.fromEntries(["next", "react", "react-dom", "lucide-react", "@supabase/ssr", "@supabase/supabase-js", "server-only", "sharp"].map(name => [name, version(name)]));
const devDependencies = Object.fromEntries(["typescript", "@types/node", "@types/react", "@types/react-dom", "tailwindcss", "@tailwindcss/postcss"].map(name => [name, version(name)]));
writeFileSync(join(destination, "package.json"), JSON.stringify({ name: "teamville-school-website", private: true, version: "1.0.0", type: "module", scripts: { dev: "next dev", build: "next build", start: "next start", typecheck: "tsc --noEmit" }, dependencies, devDependencies }, null, 2) + "\n");
writeFileSync(join(destination, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", lib: ["dom", "dom.iterable", "esnext"], skipLibCheck: true, strict: true, noEmit: true, esModuleInterop: true, module: "esnext", moduleResolution: "bundler", resolveJsonModule: true, isolatedModules: true, jsx: "react-jsx", plugins: [{ name: "next" }], paths: { "@/*": ["./src/*"] } }, include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"], exclude: ["node_modules"] }, null, 2) + "\n");
writeFileSync(join(destination, "next.config.mjs"), `export default {
  poweredByHeader:false,
  experimental:{serverActions:{bodySizeLimit:'4mb'}},
  async headers(){return [{source:"/(.*)",headers:[
    {key:"X-Content-Type-Options",value:"nosniff"},
    {key:"X-Frame-Options",value:"DENY"},
    {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
    {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=()"}
  ]}]}
};\n`);
writeFileSync(join(destination, "vercel.json"), JSON.stringify({ framework: "nextjs", regions: ["cdg1"] }, null, 2) + "\n");
writeFileSync(join(destination, ".gitignore"), "node_modules/\n.next/\n.vercel/\n.env*\n!.env.example\n*.tsbuildinfo\n");
writeFileSync(join(destination, ".vercelignore"), ".git\n.env*\n!.env.example\nnode_modules\n.next\n*.tsbuildinfo\n");
writeFileSync(join(destination, ".env.example"), "NEXT_PUBLIC_SITE_URL=https://teamvillemontessorischool.com\n# Optional: configure accounts before enabling these.\nNEXT_PUBLIC_GA_MEASUREMENT_ID=\nGOOGLE_SITE_VERIFICATION=\n# Server-only school integration. Never prefix secrets with NEXT_PUBLIC_.\nTEAMVILLE_SUPABASE_URL=\nTEAMVILLE_SUPABASE_PUBLISHABLE_KEY=\nTEAMVILLE_SUPABASE_SECRET_KEY=\nTEAMVILLE_ENQUIRY_RATE_SECRET=\n");
writeFileSync(join(destination, "README.md"), `# Teamville school website

This contains the public school website and the private pupil-dashboard pilot at /school. It does not include raw pupil result files, account credentials, local SQLite databases or the Skyward/BABC applications. Private pupil records are retrieved from Supabase only after authentication and database access checks.

## Run

Install dependencies with npm install, then run npm run dev. npm run build checks the production build.

## Deploy on Vercel

Push this folder's contents to a separate Teamville repository. In Vercel choose Add New Project and import that repository. Use the Next.js framework preset, repository root as Root Directory, and the default build/output settings. The contact/admissions form needs TEAMVILLE_SUPABASE_URL, TEAMVILLE_SUPABASE_SECRET_KEY and TEAMVILLE_ENQUIRY_RATE_SECRET. Portal sign-in also needs TEAMVILLE_SUPABASE_PUBLISHABLE_KEY. Configure these on the server and apply the reviewed enquiry and school-record migrations separately. Never include private import files in the deployment.

Set NEXT_PUBLIC_SITE_URL=https://teamvillemontessorischool.com. Analytics and Search Console values are optional and can be configured later. Google Analytics requires consent and the official hostname; disable Enhanced Measurement before enabling the provided measurement ID.

Keep the initial deployment on its Vercel preview address for review. Add the custom domain in Vercel after it works, then use the DNS values Vercel provides. Preserve the Namecheap mail records used by Roundcube; changing website hosting must not remove email routing or authentication records.

The School Portal page currently opens the supplied external Schoolcube links. The replacement Teamville portal will be a separate deployment later. /api/health checks this website's application runtime only.
`);
writeFileSync(join(root, "artifacts/teamville-vercel-website-path.txt"), destination);
console.log(`Prepared website-only Vercel source: ${destination}`);
