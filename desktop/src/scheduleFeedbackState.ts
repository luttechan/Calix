import { skeletonDelay } from "./scheduleRules";

// Typed as a browser timeout instead of a Node Timeout. Cancelling also
// invalidates delayed callbacks after a successful read or navigation.
export function whenSlow(publish:()=>void) {
  const id = setTimeout(publish, skeletonDelay);
  return () => clearTimeout(id);
}

export type Notice = {
  id:number;
  message:string;
  error:boolean;
  qa?:boolean;
  hiddenKey?:string;
  restoring?:boolean;
  retry?:boolean;
};

export function enqueueNotice(queue: Notice[], notice: Notice): Notice[] {
  if (notice.hiddenKey) {
    if(queue.some(other=>other.hiddenKey===notice.hiddenKey))return queue;
    const place=queue.findIndex(other=>!other.hiddenKey);
    return place<0 ? [...queue,notice] : [...queue.slice(0,place),notice,...queue.slice(place)];
  }
  const keep=queue.filter(other=>other.hiddenKey || other.qa || other.error);
  if(keep.some(other=>!other.hiddenKey && other.error===notice.error &&
    !!other.qa===!!notice.qa && other.message===notice.message))return queue;
  return [...keep,notice];
}

export function noticeClock(timeout:number,expire:()=>void) {
  const holds=new Set<string>();
  let token:ReturnType<typeof setTimeout> | undefined;
  let left=timeout, since=0, disposed=false;
  const pause=()=>{
    if(token===undefined)return;
    clearTimeout(token);
    token=undefined;
    left=Math.max(0,left-Math.max(0,performance.now()-since));
  };
  const run=()=>{
    if(disposed || holds.size || token!==undefined)return;
    since=performance.now();
    token=setTimeout(()=>{
      disposed=true;
      token=undefined;
      expire();
    },left);
  };
  run();
  return {
    hold(kind:string,enabled:boolean){
      if(enabled){holds.add(kind);pause();}
      else{holds.delete(kind);run();}
    },
    cancel(){disposed=true;pause();},
  };
}
