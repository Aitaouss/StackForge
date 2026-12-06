const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");
const { after, before, test } = require("node:test");

const { chromium } = require("playwright");
const origin = "https://stack-forge.aitaouss.me";
const port = process.env.STACKFORGE_TEST_PORT || "4383";
const base = `http://127.0.0.1:${port}`;
let server;
let browser;

before(async () => {
  server = spawn(process.execPath, [
    require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", port,
  ], { cwd: path.resolve(__dirname, ".."), stdio: "inherit" });

  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error("Next.js exited before it started");
    if ((await fetch(base + "/robots.txt", { signal: AbortSignal.timeout(1000) }).catch(() => null))?.ok) {
      const channel = process.env.STACKFORGE_BROWSER_CHANNEL;
      browser = await chromium.launch(channel ? { channel } : {});
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error("Next.js did not become ready");
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
  }
});

async function newPage(t) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
    serviceWorkers: "block",
  });
  t.after(() => context.close());
  await context.route("**/*", route => {
    return new URL(route.request().url()).origin === base ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  return { page, context, errors };
}

const licensedEvents = new Set(["click_npm", "click_github", "install_command_copied", "command_builder_opened", "preset_selected", "builder_command_copied"]);

test("Scaffold Builder interactions and six analytics events", async t => {
  const { page, context, errors } = await newPage(t);
  const events = async name => (await page.evaluate(() => (window.dataLayer ?? []).map(item => Array.from(item)).filter(item => item[0]==="event").map(([,name,params])=>({name,params})))).filter(event => name ? event.name === name : licensedEvents.has(event.name));
  await context.addInitScript(() => {
    document.addEventListener("click", event => {
      if (event.target.closest("a[target='_blank']")) event.preventDefault();
    }, true);
  });
  await page.goto(base+"/build");
  await page.waitForFunction(() => (window.dataLayer ?? []).some(item=>item[0]==="event" && item[1]==="command_builder_opened"), null, {timeout:8000}).catch(error => { throw new Error("Builder open event absent. Build with the synthetic CI analytics ID.", { cause: error }); });
  assert.equal((await events("command_builder_opened")).length,1,"one opening on first render");
  assert.equal((await events("preset_selected")).length,0,"no initial preset event");
  const config = page.getByRole("region",{name:"Configuration"});
  const output = page.getByRole("region",{name:"Generated command"});
  const steps = page.getByRole("region",{name:"After scaffolding"});
  const preset = config.getByRole("group",{name:"Preset"});
  const mode = config.getByRole("group",{name:"Scaffold mode"});
  const exact = (scope,label) => scope.getByText(label,{exact:true});
  const count = async (name,expected) => assert.equal((await events(name)).length,expected,name);
  const command = async expected => assert.equal(await output.locator("code").textContent(), expected);
  const clipboard = async expected => assert.equal(await page.evaluate(() => navigator.clipboard.readText()),expected);
  const copy = output.getByRole("button",{name:"Copy",exact:true});
  const actualOrder = await config.locator(".sf-config-content").evaluate(el => [...el.children].map(item=>item.querySelector(".sf-field-label, button")?.textContent?.trim()));
  assert.deepEqual(actualOrder,["Scaffold mode","Project name","Preset","Database","Development tooling","Execution","Advanced options"]);
  assert.equal(await preset.count(),1);
  assert.equal(await mode.count(),1);
  assert.ok(await exact(mode,"Pass the configuration as CLI flags and skip prompts.").isVisible());
  assert.ok(await exact(mode,"Answer project questions in your terminal.").isVisible());
  await command("npx create-stackforge-app@1.7.0 my-app -y");
  assert.ok(await exact(steps,"docker compose up -d postgres").isVisible());

  await exact(preset,"Minimal").click();
  await exact(preset,"Minimal").click();
  await exact(preset,"API only").click();
  assert.deepEqual((await events("preset_selected")).map(e=>e.params),[{preset:"minimal"},{preset:"api"}]);
  await exact(config,"SQLite").click();
  await exact(config,"Include Docker files").click();
  await exact(config,"Install dependencies automatically").click();
  await config.getByRole("button",{name:"Advanced options"}).click();
  await config.getByRole("textbox",{name:"Project name"}).fill("sample-private-name");
  await config.getByRole("textbox",{name:/Output directory/}).fill("./sample private path");
  const flags = "npx create-stackforge-app@1.7.0 sample-private-name -y -p api -d sqlite --no-docker --no-install -c './sample private path'";
  await command(flags);
  assert.ok(await exact(steps,"pnpm install").isVisible());
  assert.equal(await exact(steps,"docker compose up -d postgres").count(),0);
  await copy.click();
  await output.getByText("Copied",{exact:true}).first().waitFor();
  await clipboard(flags);
  assert.deepEqual((await events("builder_command_copied")).at(-1).params,{
    mode:"flags",preset:"api",runner:"npx",version_type:"pinned",database:"sqlite",docker:false,install:false,
  });

  await exact(mode,"Interactive wizard").click();
  for (const label of ["Preset","Database","Development tooling"]) assert.equal(await config.getByRole("group",{name:label}).count(),0);
  assert.equal(await config.getByRole("button",{name:"Advanced options"}).count(),0);
  assert.equal(await config.getByRole("group",{name:"Runner"}).count(),1);
  const wizard = "npx create-stackforge-app@1.7.0 sample-private-name";
  await command(wizard);
  assert.ok(await exact(steps,"pnpm run db:setup").isVisible());
  assert.ok(await exact(steps,"pnpm dev").isVisible());
  assert.equal(await exact(steps,"docker compose up -d postgres").count(),0);
  await copy.click();
  await page.waitForFunction(()=>(window.dataLayer ?? []).some(item=>item[1]==="builder_command_copied" && item[2]?.mode==="wizard"));
  await clipboard(wizard);
  assert.deepEqual((await events("builder_command_copied")).at(-1).params,{
    mode:"wizard",preset:"dashboard",runner:"npx",version_type:"pinned",
  });
  assert.doesNotMatch(JSON.stringify(await events()), /sample-private-name|sample private path|npx create-stackforge-app/);

  await exact(mode,"Fast flags").click();
  await command(flags);
  await config.getByRole("button",{name:"Reset to defaults"}).click();
  await command("npx create-stackforge-app@1.7.0 my-app -y");
  assert.ok(await preset.getByRole("radio",{name:/Dashboard/}).isChecked());
  await count("preset_selected",2);
  await count("command_builder_opened",1);

  await page.evaluate(() => {
    window.savedWriter = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = async () => { throw new Error("test clipboard denied"); };
  });
  await copy.click();
  await output.getByText("Copy failed",{exact:true}).first().waitFor();
  await count("builder_command_copied",2);

  await page.evaluate(() => {
    navigator.clipboard.writeText = window.savedWriter;
    window.dataLayer.push = () => { throw new Error("test analytics queue failed"); };
  });
  await exact(preset,"Minimal").click();
  assert.ok(await preset.getByRole("radio",{name:/Minimal/}).isChecked());
  await copy.click();
  await output.getByText("Copied",{exact:true}).first().waitFor();
  await clipboard("npx create-stackforge-app@1.7.0 my-app -y -p minimal");

  await page.goto(base);
  const hero = page.locator(".sf-hero");
  const footerCTA = page.locator(".sf-cta");
  for (const selector of [".sf-nav-version", ".sf-hero .sf-release", ".sf-terminal .sf-inline-meta", ".sf-footer .sf-inline-meta"]) {
    assert.match(await page.locator(selector).first().textContent(),/1\.7\.0/);
  }
  const heroCopy = hero.getByRole("button",{name:"Copy",exact:true});
  await page.evaluate(() => {
    window.savedWriter = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = async () => { throw new Error("test clipboard denied"); };
  });
  await heroCopy.click();
  await hero.getByText("Copy failed",{exact:true}).first().waitFor();
  await count("install_command_copied",0);
  await page.evaluate(()=>{navigator.clipboard.writeText=window.savedWriter;});
  await heroCopy.click();
  await hero.getByText("Copied",{exact:true}).first().waitFor();
  await clipboard("npx create-stackforge-app@latest");
  await footerCTA.getByRole("button",{name:"Copy",exact:true}).click();
  await footerCTA.getByText("Copied",{exact:true}).first().waitFor();
  assert.deepEqual((await events("install_command_copied")).map(e=>e.params),[{source:"hero"},{source:"footer"}]);
  await page.getByRole("link",{name:"npm",exact:true}).first().click();
  await page.getByRole("link",{name:/^GitHub/}).first().click();
  assert.deepEqual((await events("click_npm")).map(e=>e.params),[{link_source:"navbar"}]);
  assert.deepEqual((await events("click_github")).map(e=>e.params),[{link_source:"navbar"}]);
  await page.getByRole("link",{name:"Build your project"}).click();
  await page.waitForURL("**/build");
  await page.waitForFunction(()=>(window.dataLayer ?? []).some(item=>item[1]==="command_builder_opened"));
  await count("command_builder_opened",1);
  const runner = config.getByRole("group",{name:"Runner"});
  await runner.getByText("pnpm dlx",{exact:true}).click();
  await command("pnpm dlx create-stackforge-app@1.7.0 my-app -y");
  await config.getByText("Latest",{exact:true}).click();
  await command("pnpm dlx create-stackforge-app@latest my-app -y");
  await page.getByRole("link",{name:"Generate a resource",exact:true}).click();
  await page.waitForURL("**/docs#resource-generation");
  const resource=page.locator("#resource-generation");
  assert.ok(await resource.getByRole("heading",{name:"Generate a resource"}).isVisible());
  const resourceCommand=resource.locator("code").first();
  assert.match(await resourceCommand.textContent(), /--field price:decimal:required/);
  await resource.getByRole("button",{name:"Copy",exact:true}).first().click();
  await resource.getByText("Copied",{exact:true}).first().waitFor();
  await clipboard(await resourceCommand.textContent());
  await count("install_command_copied",2);
  await count("builder_command_copied",0);
  assert.deepEqual(errors, []);
});

const initial = ['pnpm exec stackforge g resource product','  --field name:string:required','  --field price:decimal:required','  --with-ui'].join(' \\'+'\n');

test("Resource Builder interactions, analytics, and discovery", async t => {
  const { page, errors } = await newPage(t);
  await page.goto(base+'/build');
  await page.getByRole('navigation',{name:'Builder mode'}).getByRole('link',{name:'Generate Resource'}).click();
  await page.waitForURL('**/build/resource');
  await page.goto(base+'/build/resource');
  const cfg=page.getByRole('region',{name:'Configuration'});
  const command=page.getByRole('region',{name:'Generated command'});
  const name=cfg.getByRole('textbox',{name:'Resource name'});
  const copy=command.getByRole('button',{name:'Copy command',exact:true});
  const ui=cfg.getByRole('checkbox',{name:'Generate CRUD interface'});
  const dry=cfg.getByRole('checkbox',{name:'Preview without writing'});
  const reset=cfg.getByRole('button',{name:'Reset to defaults'});
  const field=n=>cfg.getByRole('textbox',{name:'Field '+n+' name'});
  const remove=n=>cfg.getByRole('button',{name:'Remove field '+n});
  const isFocused=async locator=>assert.equal(await locator.evaluate(el=>el===document.activeElement),true);
  const getCommand=()=>command.locator('code').textContent();
  await page.waitForFunction(()=>Array.isArray(window.dataLayer));
  const eventsFor=async event=>await page.evaluate(event=>(window.dataLayer??[]).filter(x=>x[0]==='event' && (!event || x[1]===event)).map(x=>[x[1],x[2]]),event);
  await page.waitForFunction(()=>(window.dataLayer??[]).some(x=>x[1]==='resource_builder_opened'));
  assert.deepEqual(await eventsFor('resource_builder_opened'),[['resource_builder_opened',{}]]);
  assert.equal(await getCommand(),initial);
  assert.equal(await ui.isChecked(),true);
  assert.equal(await dry.isChecked(),false);
  assert.equal(await page.getByRole('navigation',{name:'Builder mode'}).getByRole('link',{name:'Generate Resource'}).getAttribute('aria-current'),'page');
  await copy.click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),initial);
  assert.ok(await command.getByRole('status').getByText('Copied',{exact:true}).isVisible());
  await page.evaluate(()=>{window.originalClipboardWrite=navigator.clipboard.writeText.bind(navigator.clipboard);navigator.clipboard.writeText=()=>Promise.reject(Error('Denied'));});
  await copy.click();
  await command.getByText('Copy failed',{exact:true}).first().waitFor();
  await page.evaluate(()=>{navigator.clipboard.writeText=window.originalClipboardWrite;});
  await cfg.getByRole('button',{name:'Add field'}).press('Enter');
  await isFocused(field(3));
  await field(3).fill('name');
  assert.equal(await field(1).getAttribute('aria-invalid'),'true');
  assert.equal(await field(3).getAttribute('aria-invalid'),'true');
  assert.ok(await copy.isDisabled());
  assert.equal(await command.locator('code').count(),0);
  assert.equal(await page.getByRole('region',{name:'Expected outputs'}).count(),0);
  assert.equal(await page.getByRole('region',{name:'After generation'}).count(),0);
  await field(3).fill('quantity');
  await cfg.getByRole('combobox',{name:'Field 3 type'}).selectOption('int');
  assert.match(await getCommand(),/--field quantity:int:required/);
  await remove(2).press('Enter');
  await isFocused(field(2));
  assert.equal(await field(2).inputValue(),'quantity');
  await name.fill(' Product ');
  assert.equal(await name.inputValue(),' Product ');
  assert.equal(await name.getAttribute('aria-invalid'),'true');
  assert.ok(await copy.isDisabled());
  await reset.click();
  await remove(2).click();
  await remove(1).click();
  await isFocused(cfg.getByRole('button',{name:'Add field'}));
  assert.ok(await cfg.getByText('Add at least one required field.').isVisible());
  await name.fill('post');
  assert.ok(await cfg.getByText(/CLI defaults: title \(string\), content \(string\)/).isVisible());
  assert.doesNotMatch(await getCommand(),/--field/);
  await reset.click();
  await cfg.getByRole('radio',{name:/API-only/}).press('Space');
  assert.ok(await ui.isDisabled());
  assert.equal(await ui.isChecked(),false);
  assert.doesNotMatch(await getCommand(),/--with-ui|--preset/);
  assert.equal(await page.getByText('Dashboard route',{exact:true}).count(),0);
  await cfg.getByRole('radio',{name:/Minimal/}).press('Space');
  assert.equal(await ui.isDisabled(),false);
  assert.equal(await ui.isChecked(),false);
  await ui.check();
  await dry.press('Space');
  assert.match(await getCommand(),/--with-ui[^]*--dry-run/);
  assert.ok(await page.getByRole('region',{name:'After previewing'}).isVisible());
  assert.equal(await page.getByText(/exec prisma migrate dev/).count(),0);
  await copy.click();
  const advanced=cfg.getByRole('button',{name:'Advanced options'});
  assert.equal(await advanced.getAttribute('aria-expanded'),'false');
  await advanced.press('Enter');
  const cwd=cfg.getByRole('textbox',{name:'Working directory'});
  await cwd.fill("-folder 'one'");
  assert.ok((await getCommand()).includes("'--cwd=-folder '\\''one'\\'''"));
  await dry.uncheck();
  assert.match((await page.getByRole('region',{name:'After generation'}).locator('code').allTextContents())[0], /^cd '.\/-folder/);
  await copy.click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),await getCommand());
  await page.getByRole('region',{name:'After generation'}).getByRole('button',{name:'Copy command'}).first().click();
  await reset.click();
  assert.equal(await getCommand(),initial);
  assert.equal(await advanced.getAttribute('aria-expanded'),'false');
  for(const width of [390,768,1152,1440]){
   await page.setViewportSize({width,height:1000});
   for(const theme of ['dark','light']){
    if((await page.locator('html').getAttribute('data-theme')==='light')!==(theme==='light')){
     await page.getByRole('button',{name:'Light mode',exact:true}).click();
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    if(width===390){
     const jump=page.getByRole('link',{name:'See command'});
     await jump.press('Enter');
     await page.waitForFunction(()=>location.hash==='#resource-command');
    }
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(animation => animation.finished)));
    const aligned=await page.locator('.sf-resource-field-row').evaluateAll(rows=>rows.every(row=>{
      const boxes=Array.from(row.querySelectorAll('input,select,button')).map(el=>el.getBoundingClientRect());
      return boxes.every(box=>Math.abs(box.top-boxes[0].top)<1 && Math.abs(box.height-boxes[0].height)<1);
    }));
    assert.ok(aligned,width+' '+theme+' dropdown alignment');
   }
  }
  await page.setViewportSize({width:320,height:844});
  await name.fill('resource'+'x'.repeat(180));
  assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('main *')).filter(el=>el.getBoundingClientRect().right>innerWidth).slice(0,10).map(el=>[el.tagName,el.className,el.getBoundingClientRect().right])),[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await reset.click();
  await remove(2).click();
  await copy.click();
  await remove(1).click();
  await name.fill('post');
  await copy.click();
  await name.fill('privateproduct');
  for(let i=1;i<=5;i++){
    await cfg.getByRole('button',{name:'Add field'}).click();
    await field(i).fill('privatefield'+i);
  }
  await advanced.click();
  await cwd.fill('/private/example');
  await copy.click();
  await page.waitForFunction(()=>(window.dataLayer??[]).filter(x=>x[1]==='resource_command_copied').length===6);
  const events=await page.evaluate(()=>(window.dataLayer??[]).filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
  const copies=events.filter(([name])=>name==='resource_command_copied');
  assert.deepEqual(copies.map(([,values])=>values.field_count_bucket),['2-4','2-4','2-4','1','0','5+']);
  assert.deepEqual(copies[1][1],{preset:'minimal',with_ui:true,dry_run:true,field_count_bucket:'2-4'});
  assert.deepEqual(copies[0][1],{preset:'dashboard',with_ui:true,dry_run:false,field_count_bucket:'2-4'});
  assert.equal(events.filter(([name])=>name==='resource_builder_opened').length,1);
  assert.ok(events.every(([name])=>['resource_builder_opened','resource_command_copied'].includes(name)));
  assert.doesNotMatch(JSON.stringify(events),/privateproduct|privatefield|private\/example|pnpm exec/);
  const priorDocument=await page.evaluate(()=>performance.timeOrigin);
  await page.getByRole('navigation',{name:'Builder mode'}).getByRole('link',{name:'Scaffold Project'}).click();
  await page.waitForURL('**/build');
  await page.getByRole('heading',{name:'Configure your project.'}).waitFor();
  await page.waitForFunction(()=>(window.dataLayer??[]).some(x=>x[1]==='command_builder_opened'));
  await page.goBack();
  await page.waitForURL('**/build/resource*');
  const expectedVisits=await page.evaluate(prior=>performance.timeOrigin===prior?2:1,priorDocument);
  await page.waitForFunction(expected=>(window.dataLayer??[]).filter(x=>x[1]==='resource_builder_opened').length===expected,expectedVisits,{timeout:5000}).catch(async error=>{
    throw Error(JSON.stringify(await page.evaluate(prior=>({sameDocument:performance.timeOrigin===prior,visits:(window.dataLayer??[]).filter(x=>x[1]==='resource_builder_opened').length,url:location.href}),priorDocument)),{cause:error});
  });
  await page.setViewportSize({width:1440,height:1000});
  for(const [path,scope,label] of [
    ['/','.sf-nav-main','Resource Builder'], ['/','#resource-showcase','Open Resource Builder'],
    ['/','.sf-footer','Resource Builder'], ['/docs','#resource-generation','Open Resource Builder'],
    ['/build','nav[aria-label="Builder mode"]','Generate Resource']
  ]){
    await page.goto(base+path);
    await page.locator(scope).getByRole('link',{name:label,exact:true}).click();
    await page.waitForURL('**/build/resource');
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Open navigation'}).click();
  assert.equal(await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Resource Builder'}).getAttribute('aria-current'),'page');
  assert.deepEqual(errors, []);
});

test("public routes, canonical metadata and sitemap", async t => {
  const { page, errors } = await newPage(t);
  const routes = ["/", "/docs", "/build", "/build/resource", "/contributing"];
  const titles = new Set();
  const descriptions = new Set();
  for (const route of routes) {
    const response = await page.goto(base + route);
    assert.equal(response.status(), 200, route);
    const canonical = new URL(route, origin).href;
    const href = await page.locator('link[rel="canonical"]').getAttribute("href");
    assert.ok(href, route);
    assert.equal(new URL(href).href, canonical);
    const title = await page.title();
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    assert.ok(title && description, route);
    titles.add(title);
    descriptions.add(description);
    assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), title);
    assert.equal(await page.locator('meta[name="twitter:description"]').getAttribute("content"), description);
    for (const value of await page.locator('meta[name="robots"]').evaluateAll(nodes => nodes.map(node => node.content))) {
      assert.doesNotMatch(value, /noindex/i, route);
    }
  }
  assert.equal(titles.size, routes.length);
  assert.equal(descriptions.size, routes.length);
  const sitemap = await fetch(base + "/sitemap.xml");
  assert.equal(sitemap.status, 200);
  const entries = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(entries.sort(), routes.map(route => new URL(route, origin).href).sort());
  assert.deepEqual(errors, []);
});
