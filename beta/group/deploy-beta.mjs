import {execFileSync,spawnSync} from "node:child_process";
import {randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
import {dirname} from "node:path";
const cwd=dirname(fileURLToPath(import.meta.url));
if(execFileSync("git",["branch","--show-current"],{cwd,encoding:"utf8"}).trim()!=="beta/four-player"){
  console.error("Switch your checkout to beta/four-player before deploying.");process.exit(1);
}
const npm=(command,input)=>spawnSync(process.platform==="win32"?"npx.cmd":"npx",
  ["--yes","wrangler",...command],{cwd,stdio:input?["pipe","inherit","inherit"]:"inherit",input,shell:process.platform==="win32"}).status;
if(npm(["whoami"])!==0&&npm(["login"])!==0)process.exit(1);
const result=spawnSync(process.execPath,["build-hosted-assets.mjs"],{cwd,stdio:"inherit"});
if(result.status!==0)process.exit(result.status??1);
if(npm(["deploy","--config","wrangler.beta.toml"])!==0)process.exit(1);
const key=randomBytes(24).toString("base64url");
if(npm(["secret","put","GROUP_INVITE_KEY","--config","wrangler.beta.toml"],key)!==0)process.exit(1);
console.log("\nLink for your test group (private; don't post it publicly):\nhttps://beta.wuffbeat.org/?test-invite="+key);
