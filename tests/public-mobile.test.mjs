import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

test("Public legal links and mobile layout", {timeout: 90000}, async () => {
  const dir = await mkdtemp(join(tmpdir(), "inavap-qa-"));
  const proc = spawn("google-chrome", ["--headless=new","--no-first-run","--disable-dev-shm-usage","--remote-debugging-port=0","--user-data-dir="+dir,"about:blank"]);
  let socket;
  try {
    const port = await new Promise((resolve,reject)=>{
      proc.on("error",reject);
      proc.on("exit",()=>reject(Error("Chrome exited")));
      proc.stderr.on("data",chunk=>{
        const match=String(chunk).match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
        if(match)resolve(match[1]);
      });
    });
    const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
    socket=new WebSocket(pages.find(p=>p.type==="page").webSocketDebuggerUrl);
    await once(socket,"open");
    let id=0;
    const pending=new Map();
    socket.onmessage=({data})=>{
      const msg=JSON.parse(data);
      if(pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id);}
    };
    async function call(method,params={}){
      const msg=await new Promise(resolve=>{
        pending.set(++id,resolve);
        socket.send(JSON.stringify({id,method,params}));
      });
      assert.ok(!msg.error,JSON.stringify(msg.error));
      return msg.result;
    }
    const read=async expression=>(await call("Runtime.evaluate",{expression,returnByValue:true})).result.value;
    for(const width of [320,375,390,430,1280]){
      await call("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:width<500});
      for(const path of ["/","/login","/terms","/privacy"]){
        const url="https://inavap.vercel.app"+path;
        await call("Page.navigate",{url});
        let ok=false;
        for(let i=0;i<80;i++){
          await delay(100);
          if(await read('location.href==='+JSON.stringify(url)+' && document.readyState==="complete" && !!document.querySelector("main")')){ok=true;break;}
        }
        assert.ok(ok,url);
        const state=await read('({width:innerWidth,scroll:document.documentElement.scrollWidth,links:[...document.links].filter(a=>a.getClientRects().length).map(a=>a.getAttribute("href")),draft:document.body.innerText.includes("Draft for review")})');
        assert.equal(state.width,width,path);
        assert.ok(state.scroll<=width,JSON.stringify({path,width,state}));
        assert.equal(state.draft,false);
        for(const link of ["/terms","/privacy"])if(link!==path)assert.ok(state.links.includes(link),path+" missing "+link);
        if(path==="/terms"||path==="/privacy")assert.ok(state.links.includes("mailto:INAVAP.solutions@gmail.com"));
        console.log("PASS",width,path);
      }
    }
  } finally {
    socket?.close();
    if(proc.pid && proc.exitCode===null){proc.kill();await once(proc,"exit");}
    await rm(dir,{recursive:true,force:true,maxRetries:3});
  }
});
