/**
 * Policy (2026-12-09): iPhone/iPad below iOS 16.4 are NOT supported, for security reasons (no current security
 * updates, so scams and malicious links are riskier there). They get the notice instead of a stuck loading screen.
 *
 * Tells people when their phone or browser cannot run the app, instead of leaving them on the
 * "กำลังโหลด..." screen (docs/software/15-client-support-notice.md).
 *
 * CLIENT_SUPPORT_SCRIPT is plain ES5 and runs inline in <head> before any bundle, so it still works on
 * browsers that cannot parse the app's JavaScript. It does three things:
 *  1. checks the features the bundle and CSS need; if one is missing it shows a full-screen Thai notice
 *     that names the cause and what to do;
 *  2. waits for the app to mark itself ready (window.__naplabReady, set by AppLayout); if that does not
 *     happen in LOAD_TIMEOUT_MS it shows a "still loading / try again" notice (slow network or old device);
 *  3. warns (without blocking) on low-memory or data-saver devices.
 * Each case is reported once per browser tab to /api/client-issues as a reason code plus OS/browser
 * family and screen size. No session id and no user data.
 */

export const LOAD_TIMEOUT_MS = 20000;

export const ISSUE_REASONS = [
  "unsupported-browser",
  "storage-blocked",
  "script-error",
  "load-timeout",
  "low-hardware",
] as const;
export type IssueReason = (typeof ISSUE_REASONS)[number];

export const CLIENT_SUPPORT_SCRIPT = String.raw`(function(){
try{
var w=window,d=document,n=navigator,u=n.userAgent||"";
var TIMEOUT=${LOAD_TIMEOUT_MS};
var shown=null,timer=null;

function osInfo(){
 var m=u.match(/(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/);
 if(m)return "iOS "+m[1]+"."+m[2];
 m=u.match(/Android (\d+(?:\.\d+)?)/);
 if(m)return "Android "+m[1];
 return "";
}
function browserInfo(){
 var m;
 if((m=u.match(/(?:CriOS|Chrome)\/(\d+)/)))return "Chrome "+m[1];
 if((m=u.match(/(?:FxiOS|Firefox)\/(\d+)/)))return "Firefox "+m[1];
 if((m=u.match(/(?:EdgiOS|Edg|EdgA)\/(\d+)/)))return "Edge "+m[1];
 if((m=u.match(/Version\/(\d+(?:\.\d+)?).*Safari/)))return "Safari "+m[1];
 return "";
}
function report(reason,detail){
 try{
  var key="naplab_support_"+reason;
  if(w.sessionStorage&&w.sessionStorage.getItem(key))return;
  if(w.sessionStorage)w.sessionStorage.setItem(key,"1");
 }catch(e){}
 try{
  var body=JSON.stringify({reason:reason,os:osInfo(),browser:browserInfo(),detail:String(detail||"").slice(0,80),w:w.screen&&w.screen.width,h:w.screen&&w.screen.height});
  if(n.sendBeacon){n.sendBeacon("/api/client-issues",new Blob([body],{type:"application/json"}));}
  else if(w.fetch){w.fetch("/api/client-issues",{method:"POST",headers:{"Content-Type":"application/json"},body:body,keepalive:true});}
 }catch(e){}
}

function iosTooOld(){
 var m=u.match(/(?:iPhone|iPod|iPad).*? OS (\d+)[_.](\d+)/);
 if(!m)return "";
 var a=parseInt(m[1],10),b=parseInt(m[2],10);
 return (a<16||(a===16&&b<4))?"iOS "+a+"."+b+" ต่ำกว่า 16.4":"";
}
function missingFeatures(){
 var miss=[];
 var old=iosTooOld();
 if(old)miss.push(old);
 function t(name,fn){try{if(!fn())miss.push(name);}catch(e){miss.push(name);}}
 t("CSS @property",function(){return typeof w.CSS!=="undefined"&&typeof w.CSS.registerProperty==="function";});
 t("CSS color-mix",function(){return !!(w.CSS&&w.CSS.supports&&w.CSS.supports("color","color-mix(in srgb, red, blue)"));});
 t("Array.at",function(){return typeof Array.prototype.at==="function";});
 t("structuredClone",function(){return typeof w.structuredClone==="function";});
 t("Object.hasOwn",function(){return typeof Object.hasOwn==="function";});
 t("Promise.allSettled",function(){return typeof Promise!=="undefined"&&typeof Promise.allSettled==="function";});
 t("fetch",function(){return typeof w.fetch==="function";});
 return miss;
}
function storageBlocked(){
 try{var k="__naplab_probe";w.localStorage.setItem(k,"1");w.localStorage.removeItem(k);}catch(e){return true;}
 return n.cookieEnabled===false;
}

function el(tag,css,text){
 var e=d.createElement(tag);
 if(css)e.style.cssText=css;
 if(text)e.appendChild(d.createTextNode(text));
 return e;
}
function btn(label,primary,onclick){
 var b=el("button","min-height:56px;padding:12px 24px;margin:8px 8px 0 0;font:600 20px/1.4 sans-serif;border-radius:12px;cursor:pointer;border:2px solid #0d9488;"+(primary?"background:#0d9488;color:#fff;":"background:#fff;color:#0f5f57;"),label);
 b.type="button";
 b.onclick=onclick;
 return b;
}
function removeNotice(){
 if(shown&&shown.parentNode)shown.parentNode.removeChild(shown);
 shown=null;
}
function showNotice(kind,title,lines,info,actions,image){
 removeNotice();
 var run=function(){
  if(kind!=="warn"&&w.__naplabReady&&kind==="timeout")return;
  var box=el("div","position:fixed;left:0;right:0;"+(kind==="warn"?"top:0;":"top:0;bottom:0;overflow-y:auto;")+"z-index:2147483647;background:"+(kind==="warn"?"#fff7e0":"#ffffff")+";color:#1f2937;font:400 20px/1.6 sans-serif;padding:"+(kind==="warn"?"12px 16px":"24px 20px")+";box-sizing:border-box;");
  box.setAttribute("role",kind==="warn"?"status":"alertdialog");
  box.setAttribute("data-naplab-notice",kind);
  box.lang="th";
  if(kind!=="warn"){box.setAttribute("aria-modal","true");}
  var inner=el("div","max-width:520px;margin:0 auto;");
  if(image){
   var pic=el("img","display:block;width:100%;max-width:170px;height:auto;margin:0 auto 12px;border-radius:16px;");
   pic.src=image.src;pic.alt=image.alt;pic.onerror=function(){if(pic.parentNode)pic.parentNode.removeChild(pic);};
   inner.appendChild(pic);
  }
  inner.appendChild(el("p","margin:0 0 12px;font:700 26px/1.4 sans-serif;color:#7f1d1d;",title));
  for(var i=0;i<lines.length;i++)inner.appendChild(el("p","margin:0 0 10px;",lines[i]));
  if(info)inner.appendChild(el("p","margin:12px 0 0;font-size:18px;color:#4b5563;","ข้อมูลสำหรับเจ้าหน้าที่: "+info));
  var row=el("div","margin-top:8px;");
  for(var j=0;j<actions.length;j++)row.appendChild(actions[j]);
  inner.appendChild(row);
  box.appendChild(inner);
  (d.body||d.documentElement).appendChild(box);
  shown=box;
 };
 if(d.body)run();else d.addEventListener("DOMContentLoaded",run);
}
function deviceInfo(extra){
 var parts=[osInfo(),browserInfo(),extra].filter(function(x){return !!x;});
 return parts.join(" · ");
}
var SCAM_IMAGE={src:"/assets/icons/g6-line-sim.jpg",alt:"ภาพประกอบ: ข้อความจากคนแปลกหน้าในแอปแชต ควรระวังมิจฉาชีพ"};

function unsupported(miss){
 if(shown&&shown.getAttribute("data-naplab-notice")==="unsupported")return;
 report("unsupported-browser",miss.join(","));
 showNotice("unsupported","เครื่องนี้เก่าเกินไปแล้วน้า...",["เปิดแอปนี้ไม่ได้","ระวังเรื่องความปลอดภัยและมิจฉาชีพด้วยนะ เครื่องเก่าอาจไม่ได้รับการอัปเดตความปลอดภัยแล้ว"],deviceInfo("สาเหตุ: "+miss.join(", ")),[],SCAM_IMAGE);
}
function blocked(){
 report("storage-blocked","");
 showNotice("storage","เปิดแอปไม่ได้",["เบราว์เซอร์ปิดการเก็บข้อมูล (โหมดส่วนตัว?)"],deviceInfo(""),[btn("ลองใหม่",true,function(){w.location.reload();})]);
}
function slow(why){
 if(w.__naplabReady||(shown&&shown.getAttribute("data-naplab-notice")==="unsupported"))return;
 report(why==="error"?"script-error":"load-timeout","");
 showNotice("timeout","ยังโหลดไม่เสร็จ",["สัญญาณอาจช้า หรือเครื่องอาจเก่าเกินไป"],deviceInfo(""),[btn("ลองใหม่",true,function(){w.location.reload();}),btn("รอต่อ",false,function(){removeNotice();})]);
}

var miss=missingFeatures();
if(miss.length)unsupported(miss);
else if(storageBlocked())blocked();

// the app marks itself ready after it has hydrated; poll so a slow-but-successful load clears the notice
var poll=w.setInterval(function(){
 if(w.__naplabReady){
  w.clearInterval(poll);
  if(timer)w.clearTimeout(timer);
  if(shown&&shown.getAttribute("data-naplab-notice")==="timeout")removeNotice();
 }
},500);
timer=w.setTimeout(function(){slow("timeout");},TIMEOUT);

// bundle that cannot even be parsed or fetched: tell the user sooner than the timeout
w.addEventListener("error",function(e){
 try{
  var t=e&&e.target;
  var isScript=t&&t.tagName==="SCRIPT"&&/_next\//.test(t.src||"");
  var isSyntax=e&&e.message&&/SyntaxError|Unexpected token|Unexpected identifier/.test(e.message);
  if((isScript||isSyntax)&&!w.__naplabReady)slow("error");
 }catch(x){}
},true);

// weak hardware / data saver: a gentle heads-up, never blocking
try{
 var conn=n.connection||n.mozConnection||n.webkitConnection;
 var lowMem=typeof n.deviceMemory==="number"&&n.deviceMemory<=1;
 var lowNet=!!conn&&(conn.saveData===true||/(^|-)2g$/.test(conn.effectiveType||""));
 if(!miss.length&&(lowMem||lowNet)){
  report("low-hardware",(lowMem?"mem":"")+(lowNet?"net":""));
  showNotice("warn","แอปอาจช้า",[lowMem?"เครื่องมีหน่วยความจำน้อย":"สัญญาณอินเทอร์เน็ตช้า"],"",[btn("ตกลง",false,function(){removeNotice();})]);
 }
}catch(e){}
}catch(e){}
})();`;
