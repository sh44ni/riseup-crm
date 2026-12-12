// Fresh-browser navigation regression check. All APIs are isolated fixtures.
const { chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({headless:true});
  const findings=[];
  const base=process.env.CRM_QA_URL || 'http://127.0.0.1:5173';
  for (const scenario of ['cold','failed-hover-preload','session-recovery','direct']) for (const path of ['/marketing','/analytics']) {
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    const page=await context.newPage();
    const navigations=[];
    const errors=[];
    let first401=true;
    let abortChunk=scenario==='failed-hover-preload';
    let documents=0;
    page.on('request',request=>{if(request.resourceType()==='document')documents++;});
    page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations.push(frame.url());});
    page.on('pageerror',error=>errors.push(error.message));
    await page.route(/\/api\//,route=>{
      const url=new URL(route.request().url());
      if (!url.pathname.startsWith('/api/')) return route.continue();
      if(url.pathname.includes('/auth'))return route.fulfill({json:{ok:true,user:{id:1,name:'QA Owner',email:'qa@example.test',role:'owner',permissions:{'*':'all'}}}});
      if(scenario==='session-recovery' && first401 && (url.pathname.includes('/marketing/analytics') || url.pathname==='/api/admin/activity')){first401=false;return route.fulfill({status:401,json:{detail:'QA session recovery'}});}
      if(url.pathname.includes('/marketing/analytics'))return route.fulfill({status:503,json:{detail:'Isolated navigation fixture'}});
      if(url.pathname.includes('/activity'))return route.fulfill({status:503,json:{detail:'Isolated navigation fixture'}});
      return route.fulfill({json:{ok:true,settings:{},data:[],tasks:[],events:[],slots:{},customizations:[],items:[],leads:[],total:0,granular_stages:{},counts:{}}});
    });
    const chunkName=path==='/marketing'?'MarketingPage':'AnalyticsPage';
    await page.route(new RegExp('/assets/'+chunkName+'-.*\\.js'),route=>{if(abortChunk){abortChunk=false;return route.abort();}return route.continue();});
    await page.goto(base+(scenario==='direct'?path:'/'));
    if(scenario==='direct'){
      await page.waitForURL(new RegExp(path+'(?:/activity)?$'));
      await page.locator('[data-testid="crm-sidebar"]').waitFor();
      findings.push({scenario,path,finalPath:new URL(page.url()).pathname,documents,errors});
      assert(new URL(page.url()).pathname.startsWith(path));await context.close();continue;
    }
    const link=page.locator(`a[href="${path}"]`).first();
    await link.waitFor({timeout:15000}).catch(async error=>{console.error(JSON.stringify({url:page.url(),errors,body:(await page.locator('body').innerText()).slice(0,2000)}));throw error;});
    if(scenario==='failed-hover-preload'){
      const before=documents;await link.hover();await page.waitForTimeout(500);
      assert.equal(documents,before,'A speculative hover failure must not reload Dashboard');
    }
    // Click without waiting for hover preload to finish.
    await link.click();
    await page.waitForURL(new RegExp(path+'(?:/activity)?$'),{timeout:15000});
    await page.waitForTimeout(1000);
    const finalPath=new URL(page.url()).pathname;
    findings.push({scenario,path,finalPath,navigations,documents,errors});
    assert(finalPath.startsWith(path));
    await context.close();
  }
  console.log(JSON.stringify(findings,null,2));
  await browser.close();
})().catch(error=>{console.error(error);process.exit(1);});
