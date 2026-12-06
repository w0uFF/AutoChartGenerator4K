import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {test} from "node:test";
import {personalizeInvitePage} from "./metadata.mjs";
const html=await readFile(new URL("../../invite/index.html",import.meta.url),"utf8");
test("personalizes all preview titles and keeps generic art",()=>{
 const page=personalizeInvitePage(html,"Brahtan");
 assert.equal(page.split("Join Brahtan’s lobby | WuffBeat").length-1,3);
 assert.match(page,/og:image" content="https:\/\/wuffbeat\.org\/assets\/wuffbeat\/social\/wuffbeat-invite-v1\.jpg"/);
});
test("escapes untrusted nickname text and leaves default on empty",()=>{
 const page=personalizeInvitePage(html,'<script> & "yo"');
 assert.doesNotMatch(page,/<title>Join <script>/);
 assert.match(page,/&lt;script&gt; &amp; &quot;yo&quot;/);
 assert.equal(personalizeInvitePage(html,"\u202e"),html);
});
