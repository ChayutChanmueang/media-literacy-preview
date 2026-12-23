/**
 * elderly_research_v1 and research_v2 only (hasTextSizeControl in researchTrack.ts): the text size of the app (US-CF-53), in two parts that share one number.
 *
 * 1. Undo the phone's font-size setting so every phone starts from the designed size.
 *
 * Android in-app browsers (LINE) multiply every font-size and line-height by the phone's setting
 * (text zoom), but not boxes, so large text overflows. `text-size-adjust: 100%` does not stop it.
 * The multiplier can be read exactly: a 100px font reports 130px when the phone asks for 1.3×.
 *
 * 2. Apply the default size (US-CF-64) or the one the player picked with the ☰ menu buttons (TextSizePanel), saved on this device.
 *
 * TEXT_FIT_SCRIPT sets `--text-fit` = size ÷ multiplier on <html>; the text styles in globals.css multiply
 * by it. It runs inline in <head> before first paint so text never visibly changes size, and again when
 * the page is parsed or shown again. Layout renders it only on that track: without it `--text-fit` is
 * unset and every size is as designed. An implausible reading counts as no phone multiplier.
 *
 * `--text-fit-base` is the phone correction alone, for fixed-size buttons that must not grow (.text-fit-cap).
 *
 * <html>'s own font-size (the rem base for spacing) is deliberately NOT corrected: boxes are not zoomed.
 */

export const MIN_TEXT_ZOOM = 0.5;
export const MAX_TEXT_ZOOM = 4;

/** Sizes the ☰ menu steps through, in percent of the designed size. */
export const TEXT_SIZES = [50, 60, 70, 80, 90, 100, 110, 120, 130] as const;
/** Below the designed size, to make up for phones that enlarge the whole page (Display size), which cannot be measured (US-CF-64). */
export const DEFAULT_TEXT_SIZE = 90;
/** Percent as a plain number, in localStorage and as a cookie (LINE clears storage). */
export const TEXT_SIZE_KEY = "naplab_ml_text_size";

export const TEXT_FIT_SCRIPT = String.raw`(function(){
var d=document,h=d.documentElement;
function size(){
var v=null;
try{v=localStorage.getItem("${TEXT_SIZE_KEY}")}catch(e){}
if(!v){var m=d.cookie.match(/(?:^|; )${TEXT_SIZE_KEY}=(\d+)/);v=m&&m[1]}
v=Number(v);
return [${TEXT_SIZES.join(",")}].indexOf(v)<0?${DEFAULT_TEXT_SIZE}:v;
}
function fit(){
try{
var p=d.createElement("div");
p.style.cssText="position:absolute;visibility:hidden;font-size:100px";
h.appendChild(p);
var z=parseFloat(getComputedStyle(p).fontSize)/100;
h.removeChild(p);
if(!(z>=${MIN_TEXT_ZOOM}&&z<=${MAX_TEXT_ZOOM}))z=1;
window.__naplabTextZoom=z;
var k=size()/100/z;
h.style.setProperty("--text-fit-base",String(1/z));
if(Math.abs(k-1)<0.005)h.style.removeProperty("--text-fit");
else h.style.setProperty("--text-fit",String(k));
}catch(e){}
}
window.__naplabFitText=fit;
fit();
d.addEventListener("DOMContentLoaded",fit);
d.addEventListener("visibilitychange",function(){if(!d.hidden)fit()});
})()`;

/** The phone's text multiplier measured by TEXT_FIT_SCRIPT (1 = none); null elsewhere. */
export function getMeasuredTextZoom(): number | null {
  if (typeof window === "undefined") return null;
  const zoom = (window as unknown as { __naplabTextZoom?: number }).__naplabTextZoom;
  return typeof zoom === "number" ? Math.round(zoom * 100) / 100 : null;
}

const CHANGE_EVENT = "naplabTextSizeChange";

/** The size picked on this device, in percent. Unknown values count as the default. */
export function getTextSize(): number {
  if (typeof window === "undefined") return DEFAULT_TEXT_SIZE;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(TEXT_SIZE_KEY);
  } catch {}
  stored ??= document.cookie.match(new RegExp(`(?:^|; )${TEXT_SIZE_KEY}=(\\d+)`))?.[1] ?? null;
  return TEXT_SIZES.find((size) => size === Number(stored)) ?? DEFAULT_TEXT_SIZE;
}

/** Saves and applies a size from TEXT_SIZES; the default is stored as "nothing picked". */
export function setTextSize(size: number) {
  const isDefault = size === DEFAULT_TEXT_SIZE;
  try {
    if (isDefault) localStorage.removeItem(TEXT_SIZE_KEY);
    else localStorage.setItem(TEXT_SIZE_KEY, String(size));
  } catch {}
  document.cookie = `${TEXT_SIZE_KEY}=${isDefault ? "" : size}; path=/; max-age=${isDefault ? 0 : 31536000}; SameSite=Lax`;
  (window as unknown as { __naplabFitText?: () => void }).__naplabFitText?.();
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeTextSize(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}
