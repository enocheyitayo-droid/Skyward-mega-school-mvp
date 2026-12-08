import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stage = join(root, "artifacts", `teamville-export-${Date.now()}`);
mkdirSync(stage, { recursive: true });
function copy(path) {
  const target = join(stage, path);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(root, path), target, { recursive: true });
}

// Only public website sources enter this build. No env files or portal code.
for (const route of ["about", "learning", "activities", "admissions", "gallery", "contact", "head-of-school", "school-portal", "cookies"]) {
  copy(`src/app/${route}/page.tsx`);
}
for (const name of ["school-website.tsx", "school-website.module.css", "school-values.tsx", "head-of-school.tsx", "teamville-loading.tsx", "cookie-preferences.tsx", "cookie-preferences.module.css"]) copy(`src/components/${name}`);
for (const name of ["teamville-head.ts", "teamville-media.ts", "teamville-portals.ts", "site-settings.ts", "website-seo.ts"]) copy(`src/lib/${name}`);
for (const name of ["globals.css", "loading.tsx", "not-found.tsx", "error.tsx", "layout.tsx", "robots.ts", "sitemap.ts"]) copy(`src/app/${name}`);
copy("public/school");
copy("public/brand/teamville-logo.png");
copy("postcss.config.mjs");

const home = readFileSync(join(root, "src/app/page.tsx"), "utf8")
  .replace(/^  metadataBase:.*\r?\n/m, "")
  .replace(/^    images:.*\r?\n/m, "");
writeFileSync(join(stage, "src/app/page.tsx"), home);
writeFileSync(join(stage, "next.config.mjs"), `export default {output:"export",trailingSlash:true,images:{unoptimized:true},poweredByHeader:false,devIndicators:false};\n`);
writeFileSync(join(stage, "tsconfig.json"), JSON.stringify({compilerOptions:{target:"ES2022",lib:["dom","dom.iterable","esnext"],skipLibCheck:true,strict:true,noEmit:true,esModuleInterop:true,module:"esnext",moduleResolution:"bundler",resolveJsonModule:true,isolatedModules:true,jsx:"react-jsx",plugins:[{name:"next"}],paths:{"@/*":["./src/*"]}},include:["next-env.d.ts","**/*.ts","**/*.tsx",".next/types/**/*.ts"],exclude:["node_modules"]},null,2));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
writeFileSync(join(stage, "package.json"), JSON.stringify({name:"teamville-public-preview",private:true,type:"module",dependencies:Object.fromEntries(["next","react","react-dom","lucide-react"].map(name=>[name,pkg.dependencies[name]]))},null,2));
writeFileSync(join(stage, "public/_headers"), `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
`);
console.log(`Building public website in ${stage}`);
const build = spawnSync(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "build", "--webpack"], {cwd:stage,stdio:"inherit",env:{...process.env,NEXT_TELEMETRY_DISABLED:"1"}});
if (build.status !== 0) process.exit(build.status || 1);
writeFileSync(join(root, "artifacts/teamville-export-path.txt"), join(stage, "out"));
console.log(`NETLIFY_UPLOAD_FOLDER=${join(stage,"out")}`);
