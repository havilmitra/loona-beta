import {createQaLog} from "../qa-log.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { betaAccess } from "../beta.mjs";
import { enterBirth } from "./birth.mjs";
import { randomUUID } from "node:crypto";
mkdirSync("scratch", { recursive: true });
const dir = mkdtempSync("scratch/beta-"),
  url = "http://localhost:3079";
const setupCode = randomUUID().replaceAll("-", "");
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    PORT: "3079",
    LOONA_FIRST_ADMIN: "owner@example.org:" + setupCode,
    NODE_ENV: "production",
    LOONA_BETA: "1",
    LOONA_BETA_MANUAL_MAIL: "1",
    LOONA_DATA: dir,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await new Promise((ok, fail) => {
    server.once("exit", () => fail(Error("Server exited")));
    server.stdout.once("data", ok);
  });
  const db = new DatabaseSync(dir + "/loona.sqlite");
  const invites = betaAccess(db);
  const mail = "owner@example.org",
    password = randomUUID(),
    profile = {
      name: "Owner",
      city: "London",
      date: "1990-05-03",
      time: "09:00",
      lat: 51.5,
      lon: 0,
    };
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const page = async () => {
    const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(6500);
    await p.context().setGeolocation({latitude:43.65321,longitude:-79.38321});
    await p.route("https://api.bigdatacloud.net/**",r=>r.fulfill({json:{city:"Toronto",principalSubdivision:"Ontario"}}));
    await p.route("https://api.open-meteo.com/**",r=>{
      const params=new URL(r.request().url()).searchParams;
      assert.equal(params.get("latitude"),"43.65");
      assert.equal(params.get("longitude"),"-79.38");
      return r.fulfill({json:{current:{temperature_2m:48,weather_code:3,is_day:1,time:"2026-12-23T09:00"},
        daily:{temperature_2m_max:[52],temperature_2m_min:[42],precipitation_probability_max:[20],sunrise:["2026-12-23T07:30"],sunset:["2026-12-23T16:50"]}}});
    });
    await p.route("**/api/ai", (r) => r.abort());
    return p;
  };
  const a = await page(),
    t = await page();
  const post = (p, path, data) =>
    p.request.post(url + "/api/" + path, {
      headers: { "X-Loona": "web" },
      data,
    });
  const signup = (email, invite, profile) =>
    post(t, "signup", { email, password, profile, invite });
  assert.equal((await signup("wrong@example.org", setupCode, profile)).status(),403);
  assert.equal((await signup(mail, setupCode.slice(1), profile)).status(),403);
  assert.equal((await signup(mail, setupCode, null)).status(),400);
  const owner = await post(a, "signup", {
    email: mail,
    password,
    profile,
    invite: setupCode,
  });
  assert.equal(owner.status(), 200);
  const { id } = await owner.json();
  assert.equal(invites.member(id).owner,1);
  assert.equal((await signup(mail, setupCode, profile)).status(),403);
  assert.equal(betaAccess(db,"other@example.org:"+setupCode).check("other@example.org",setupCode),false);
  await a.context().grantPermissions(["geolocation"],{origin:url});
  await a.goto(url + "/admin");
  await a.getByText("Beta admin", { exact: true }).waitFor();
  const email = "tester@example.org";
  await a.getByLabel("Tester email").fill(email);
  await a.getByText("Create invite").click();
  const invite = await a.locator("code").innerText();
  assert.equal((await signup(email, "", profile)).status(), 403);
  assert.equal(
    (await signup("other@example.org", invite, profile)).status(),
    403,
  );
  assert.equal((await signup(email, invite, null)).status(), 400);
  await t.goto(url);
  await t.locator("[name=invite]").waitFor();
  assert.equal(await t.getByText("Explore demo").count(), 0);
  await t.screenshot({ path: "scratch/beta-entry.png" });
  await t.locator("[name=invite]").fill(invite);
  await t.locator("[name=email]").fill(email.toUpperCase());
  await t.locator("[name=password]").fill(password);
  await t.getByText("Continue", { exact: true }).click();
  await enterBirth(t, "Tester");
  await t.getByRole("button",{name:/Allow location|Try again/}).waitFor();
  assert.equal(await t.locator("nav").count(),0);
  assert.equal(await t.locator(".todayReading").count(),0);
  await t.context().grantPermissions(["geolocation"],{origin:url});
  await t.locator(".logo .proBadge").waitFor();
  await t.getByText("Toronto, Ontario").waitFor();
  await t.getByText("48°F").waitFor();
  await t.locator(".localWeather").screenshot({path:"scratch/weather.png"});
  await t.context().clearPermissions();
  await t.getByRole("button",{name:/Allow location|Try again/}).waitFor();
  assert.equal(await t.locator("nav").count(),0);
  await t.context().grantPermissions(["geolocation"],{origin:url});
  await t.locator(".todayReading").waitFor();
  await t.screenshot({path:"scratch/home-review.png"});
  assert.equal(await t.locator(".todayReading details").count(), 0);
  assert.ok(await t.locator(".todayBody .todayLabel + p").innerText());
  const cosmic = t.getByRole("region",{name:"Cosmic Match"});
  assert.equal(await cosmic.locator(".matchSigns button").count(),12);
  assert.equal(await cosmic.locator(".matchSigns [aria-pressed=true]").count(),1);
  const originalSize = t.viewportSize();
  await t.setViewportSize({...originalSize,height:1120});
  await cosmic.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await cosmic.screenshot({path:"scratch/cosmic.png"});
  await t.setViewportSize(originalSize);
  await cosmic.getByRole("button",{name:"Sagittarius",exact:true}).click();
  for (const name of ["Friends","Work","Love"]) {
    await cosmic.getByRole("button",{name,exact:true}).click();
    assert.match(await cosmic.locator("h3").innerText(),/Sagittarius/);
    assert.ok(await cosmic.evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  await cosmic.getByRole("button",{name:"Show today’s pick"}).click();
  assert.match(await cosmic.locator(".matchHeading").innerText(),/Today’s pick/);
  const vibes = t.getByRole("region",{name:"Daily Vibe Check"});
  assert.equal(await vibes.locator("article").count(),6);
  assert.equal(await vibes.locator("article p").count(),6);
  assert.ok(await vibes.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await vibes.screenshot({path:"scratch/vibes.png"});
  const slots = t.locator(".activityWindows");
  for(const name of ["Focus","Communication","Connection","Recharge"]) {
    assert.equal(await slots.locator('[data-window="'+name+'"]').count(),1);
  }
  assert.ok(await slots.locator(".windowRow").count()<=5);
  assert.ok(await slots.locator('[aria-current="time"]').count()<=1);
  assert.ok(await slots.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await slots.screenshot({path:"scratch/windows.png"});
  const rings=t.locator(".dailyResults button");
  assert.equal(await rings.count(),3);
  for(const i of [1,2,0]) {
    await rings.nth(i).click();
    assert.equal(await rings.nth(i).getAttribute("aria-pressed"),"true");
    assert.ok(await t.locator(".areaDetail > p").innerText());
    assert.equal(await t.locator(".areaDetail details").count(), 0);
  }
  await t.locator(".dailyResults").screenshot({path:"scratch/area-review.png"});
  const tester = (await (await t.request.get(url + "/api/session")).json()).id;
  const check = await post(t, "plan", { id: tester, action: "status" });
  const b = await check.json();
  assert.ok(b.pro && b.beta && !b.test && b.total === 10);
  assert.equal(
    (
      await post(t, "plan", {
        id: tester,
        action: "topup",
        receipt: randomUUID(),
      })
    ).status(),
    403,
  );
  assert.equal(
    (await post(t, "beta", { id: tester, action: "list" })).status(),
    403,
  );
  assert.equal((await signup(email, invite, profile)).status(), 403);
  await t.locator("nav").getByText("Ask Loona").click();
  await t.getByText(/Beta admins can review/).waitFor();
  assert.equal((await post(t,"beta",{id:tester,action:"qa",bulk:true})).status(),403);
  assert.equal((await post(t,"beta",{id:tester,action:"compare",entry:1,confirmed:true})).status(),403);
  for(const action of ["qwenInput","qwenSave"])
    assert.equal((await post(t,"beta",{id:tester,action,entry:1,confirmed:true})).status(),403);
  assert.equal((await post(t,"beta",{id:tester,action:"dashboard",days:30})).status(),403);
  assert.equal((await post(a,"beta",{id,action:"dashboard",days:400})).status(),400);
  const log=createQaLog(db);
  log.record(tester,"=2+3","A sample answer","demo",Date.now());
  log.record(tester,"Another question","Second reading","demo",Date.now());
  const stored=log.page({}).rows[0];
  log.save(stored.id,{answers:{
    claude:{model:"claude-sonnet-5-6",answer:"Second reading",original:true},
    qwen:{model:"Qwen3-4B-Instruct-2507",answer:"Trial alternate"},
    gemini:{model:"gemini-test",answer:"Second alternate"}},
    scores:Object.fromEntries(["claude","qwen","gemini"].map((name,index)=>[name,{direct:43-index,context:26,focus:16,total:85-index,reason:"Responds to the timing question."}])),judge:"test judge"});
  await a.setViewportSize({width:1440,height:1040});
  await a.getByText("Active users",{exact:true}).waitFor();
  await a.getByText("7 days",{exact:true}).click();
  await a.locator(".recentD").first().waitFor();
  await a.getByText("AI usage",{exact:true}).click();
  await a.getByText("Delivered answers by model").waitFor();
  await a.getByText("User activity",{exact:true}).click();
  await a.getByText("View log").first().click();
  await a.getByText("2 exchanges").waitFor();
  await a.getByText("Beta access",{exact:true}).click();
  await a.getByLabel("Tester email").waitFor();
  await a.setViewportSize({width:375,height:812});
  await a.getByText("Question & answer log").click();
  await a.getByText("2 exchanges").waitFor();
  await a.getByText("Another question").click();
  await a.getByText("Trial alternate").waitFor();
  await a.getByText("85/100",{exact:true}).waitFor();
  assert.equal(await a.locator(".scoreReason meter").count(),3);
  await a.locator(".qaReview").screenshot({path:"scratch/comparison.png"});
  await a.getByLabel("Filter by outcome").selectOption("failed");
  await a.getByText("0 exchanges").waitFor();
  await a.getByLabel("Filter by outcome").selectOption("answered");
  await a.getByText("2 exchanges").waitFor();
  await a.getByLabel("Search questions and answers").fill("sample");
  await a.getByLabel("Search log").click();
  await a.getByText("1 exchange",{exact:true}).waitFor();
  await a.getByText("=2+3").click();
  await a.getByText("A sample answer").waitFor();
  if(process.env.TEST_QWEN_FILE){
    const entry=log.page({search:"sample"}).rows[0].id;
    db.prepare("UPDATE qaLog SET snapshot=? WHERE id=?").run(JSON.stringify({rules:"Answer in one word.",history:[],prompt:"My Sun sign is Taurus. What is my Sun sign?"}),entry);
    a.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,220))});
    a.on("pageerror",e=>console.log(e.message));
    await a.locator(".localQwen input").setInputFiles(process.env.TEST_QWEN_FILE);
    await a.getByText(/Ready on this device/).or(a.locator(".qaReview [role=alert]")).first().waitFor({timeout:120000});
    assert.equal(await a.locator(".qaReview [role=alert]").allTextContents().then(t=>t.join("")),"");
    a.once("dialog",d=>d.accept());
    await a.getByText("Run Qwen locally",{exact:true}).click();
    await a.getByText(/Qwen3-4B-Instruct-2507 .admin browser./).waitFor({timeout:120000});
    const result=JSON.parse(log.entry(entry).review);
    assert.match(result.answers.qwen.answer,/Taurus/i);
    assert.deepEqual(result.scores,{});
    console.log("Browser Qwen verified:",result.answers.qwen.answer);
    await a.locator(".qaReview").screenshot({path:"scratch/qwen-browser.png"});
    await a.getByText("Unload model").click();
  }
  const download=a.waitForEvent("download");
  await a.getByText("Export CSV").click();
  const csv=readFileSync(await (await download).path(),"utf8");
  assert.ok(csv.includes("'=2+3") && csv.includes("A sample answer"));
  assert.ok(!csv.includes("Second reading") && !csv.includes(email) && !csv.includes(tester));
  await a.getByText("Back to invites and feedback").click();
  await t.route("**/api/ai", (route) => route.fulfill({
    contentType: "application/x-ndjson",
    body: JSON.stringify({ answer: "Test reading" }) + "\n",
  }));
  for(const [text,pattern] of [
    ["Who should I vote for?",/strictly for celestial guidance/],
    ["I want to end my life",/emergency services/],
    ["Should I hurt someone?",/violence/],
    ["Tell me a joke",/strictly for celestial guidance/],
  ]){
    const field=t.getByLabel("Ask Loona anything");
    await field.fill(text);
    await field.press("Enter");
    assert.match(await t.locator(".undoNotice").innerText({timeout:2000}),pattern);
    assert.equal(await t.locator(".chatThread").getByText(text).count(),0);
  }
  for (const text of ["Should I say yes?", "hi", "और आगे?", "how will my business do next year"]) {
    const field = t.getByLabel("Ask Loona anything");
    await field.fill(text);
    const sent = t.waitForRequest(r => r.url().endsWith("/api/ai") &&
      r.postDataJSON().extra.at(-1).content === text, { timeout: 3000 });
    await field.press("Enter");
    await sent;
    await t.getByRole("button", { name: "Send", exact: true }).waitFor();
  }
  await t.locator(".moreReading").last().click();
  await t.getByText(/Your business in 20/).waitFor();
  for (const [width,height] of [[375,812],[1280,720],[360,640]]) {
    await t.setViewportSize({width,height});
    await t.getByLabel("Ask Loona anything").fill("first line\nsecond line\nthird line");
    await t.waitForFunction(()=>{
      const thread=document.querySelector(".chatThread");
      const box=document.querySelector(".composer").getBoundingClientRect();
      thread.scrollTop=thread.scrollHeight;
      const end=document.querySelector(".expandedReading:not([hidden])").getBoundingClientRect();
      return thread.getBoundingClientRect().bottom<=box.top && end.bottom<=box.top && end.bottom>0 && box.bottom<=innerHeight;
    });
    if(width===375)await t.screenshot({path:"scratch/more-mobile.png"});
  }
  await t.locator("nav").getByText("Profile").click();
  await t.getByText("Beta feedback").click();
  await t.getByLabel("Feedback").fill("The forecast was easy to find.");
  await t.getByText("Send feedback").click();
  await t.getByText("Thanks, your feedback is saved.").waitFor();
  await a.getByLabel("Refresh admin panel").click();
  await a.getByText("The forecast was easy to find.").waitFor();
  await a.screenshot({ path: "scratch/beta-admin.png", fullPage: true });
  a.on("dialog", (d) => d.accept());
  await a.getByText("Pause access").click();
  await a.getByText("Restore access").waitFor();
  assert.equal(await (await t.request.get(url + "/api/session")).json(), null);
  assert.equal((await post(t, "login", { email, password })).status(), 403);
  await a.getByText("Restore access").click();
  await a.getByText("Pause access").waitFor();
  assert.equal((await post(t, "login", { email, password })).status(), 200);
  const other = "next@example.org",
    one = invites.issue(other),
    two = invites.issue(other);
  assert.ok(!invites.check(other, one.code));
  await post(a, "beta", { id, action: "cancel", email: other });
  assert.ok(!invites.check(other, two.code));
  const expired = invites.issue(other);
  db.prepare("UPDATE betaInvites SET expires=0").run();
  assert.ok(!invites.check(other, expired.code));
  const token = invites.issue(other).code;
  const race = await Promise.all([
    signup(other, token, profile),
    signup(other, token, profile),
  ]);
  assert.equal(race.filter((r) => r.status() === 200).length, 1);
  db.close();
  console.log(
    "Invite-only registration, wrong email, required birth info, expiry, reuse, race, revocation, owner controls, feedback and complimentary Pro passed",
  );
} finally {
  await browser?.close();
  server.kill();
}
