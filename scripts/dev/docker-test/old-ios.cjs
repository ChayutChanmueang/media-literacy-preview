const { chromium } = require('@playwright/test');
(async()=>{
 const b=await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}); 
 const ctx=await b.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1',viewport:{width:390,height:844}});
 const p=await ctx.newPage(); p.on('request',r=>{if(r.url().includes('client-issues'))console.log('BEACON',r.postData())});
 await p.goto('' + (process.env.BASE_URL || 'http://127.0.0.1:18080') + '/'); await p.waitForTimeout(2500);
 console.log('notice text:',(await p.evaluate(()=>document.body.innerText)).slice(0,200).replace(/\n/g,' | '));
 await p.screenshot({path:'' + (process.env.SHOT || 'ios15.png') + ''}); await b.close();})();
