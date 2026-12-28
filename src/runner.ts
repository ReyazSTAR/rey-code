// An opaque origin keeps edited code separate from the IDE and its IndexedDB.
export function execute(
  source: string,
  name: string,
  inputs: unknown[],
  arity = 1,
): Promise<{ actual: unknown[]; logs: string[] }> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.sandbox.add("allow-scripts");
    const body = `"use strict";
 const logs=[], output=[], console={log:(...args)=>{if(output.length<512)output.push(args[0]);if(logs.length<100) logs.push(args.join(" ").slice(0,2048))}};
 try {
 const fn=(()=>{
 ${source}
 return ${name};
 })();
 const actual=${JSON.stringify(inputs)}.map(x=>{output.length=0;const v=fn(...(${arity}===0?[]:${arity}===1?[x]:x));return v===undefined?(output.length===1?output[0]:output.slice()):v});
 self.postMessage({actual,logs})
 }catch(e){self.postMessage({error:String(e)})}`;
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'">
 <script>
 onmessage=({data})=>{
 const w=new Worker(URL.createObjectURL(new Blob([data],{type:'text/javascript'})));
 w.onmessage=e=>{w.terminate();parent.postMessage(e.data,'*')};
 w.onerror=e=>parent.postMessage({error:e.message||'Execution failed'},'*')
 }
 </script>`;
    function finish(e?: MessageEvent) {
      if (e && e.source !== frame.contentWindow) return;
      clearTimeout(timer);
      window.removeEventListener("message", finish);
      frame.remove();
      if (!e || e.data?.error || !Array.isArray(e.data?.actual))
        reject(
          Error(e?.data?.error || "Execution timed out or invalid result"),
        );
      else resolve(e.data);
    }
    const timer = setTimeout(() => finish(), 1800);
    window.addEventListener("message", finish);
    frame.onload = () => frame.contentWindow?.postMessage(body, "*");
    document.body.append(frame);
  });
}
