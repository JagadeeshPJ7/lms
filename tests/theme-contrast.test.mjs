import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
const css=readFileSync(new URL("../app/globals.css",import.meta.url),"utf8");
const entries=block=>Object.fromEntries([...block.matchAll(/^\s*(--[\w-]+):\s*(#[\da-f]{6});/gim)].map(m=>[m[1],m[2]]));
const tokens=entries(css.match(/:root\s*\{([^}]+)\}/)[1]);
const variants={royal:tokens,...Object.fromEntries([...css.matchAll(/html\[data-preview-theme="([^"]+)"\]\s*\{([^}]+)\}/g)].map(m=>[m[1],{...tokens,...entries(m[2])}]))};
function luminance(hex){
  const channels=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
}
const pairs=[
  [
    "--ink",
    "--bg",
    4.5
  ],
  [
    "--muted",
    "--bg",
    4.5
  ],
  [
    "--muted",
    "--surface",
    4.5
  ],
  [
    "--primary",
    "--bg",
    4.5
  ],
  [
    "--primary",
    "--surface",
    4.5
  ],
  [
    "--on-primary",
    "--primary",
    4.5
  ],
  [
    "--on-primary",
    "--primary-gradient-end",
    4.5
  ],
  [
    "--on-primary",
    "--primary-hover",
    4.5
  ],
  [
    "--primary-ink",
    "--primary-soft",
    4.5
  ],
  [
    "--secondary-ink",
    "--secondary",
    4.5
  ],
  [
    "--secondary-ink",
    "--secondary-hover",
    4.5
  ],
  [
    "--secondary-ink",
    "--secondary-soft",
    4.5
  ],
  [
    "--sidebar-text",
    "--sidebar",
    4.5
  ],
  [
    "--sidebar-muted",
    "--sidebar",
    4.5
  ],
  [
    "--sidebar-active-ink",
    "--sidebar-active",
    4.5
  ],
  [
    "--sidebar-active-ink",
    "--sidebar-hover",
    4.5
  ],
  [
    "--sidebar-text",
    "--sidebar-hover",
    4.5
  ],
  [
    "--sidebar-focus",
    "--sidebar",
    3
  ],
  [
    "--danger",
    "--danger-bg",
    4.5
  ],
  [
    "--notice-ink",
    "--notice-bg",
    4.5
  ],
  [
    "--success",
    "--surface",
    4.5
  ],
  [
    "--warning",
    "--surface",
    4.5
  ],
  [
    "--metric-blue-ink",
    "--metric-blue",
    4.5
  ],
  [
    "--input-border",
    "--surface",
    3
  ],
  [
    "--sidebar-active-ink",
    "--sidebar",
    4.5
  ],
  [
    "--sidebar-mark-ink",
    "--sidebar-mark",
    4.5
  ],
  [
    "--sidebar-indicator",
    "--sidebar-active",
    3
  ]
];
assert.deepEqual(Object.keys(variants),["royal","navy","emerald","skillarc"]);
test("Royal Blue & Teal is the production default",()=>{
  assert.equal(tokens["--primary"],"#2357AB");
  assert.equal(tokens["--secondary"],"#90DDCC");
  assert.equal(tokens["--sidebar"],"#122E51");
  assert.equal(tokens["--bg"],"#F4F7FB");
});
for(const [name,theme] of Object.entries(variants)){
  for(const [foreground,background,minimum] of pairs){
    test(name+": "+foreground+" on "+background+" contrast",()=>{
      assert.ok(theme[foreground]&&theme[background],"Missing color token");
      const a=luminance(theme[foreground]),b=luminance(theme[background]);
      const contrast=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
      assert.ok(contrast>=minimum,`Contrast ${contrast.toFixed(2)}:1 is below ${minimum}:1`);
    });
  }
}
