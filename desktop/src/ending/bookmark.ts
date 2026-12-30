import type { Resident } from "../companion/policy";
import type { Playhead } from "./script";

export type Binding = Readonly<{context:string; day:string; resident:Resident}>;
export type Place = {head:Playhead|null};

function samePosition(a:Place["head"], b:Place["head"]) {
  return a === b || (a !== null && b !== null &&
    a.line === b.line && a.elapsed === b.elapsed && a.round === b.round &&
    a.face === b.face && a.coda === b.coda &&
    a.answers.length === b.answers.length && a.answers.every((answer,i)=>answer === b.answers[i]));
}

// One writer per profile, graduation date and resident. An old request cannot overtake a
// newer one. A failed write stays pending until retry; no profile data in browser storage.
export function bookmarkQueue(binding: Binding, send:(record: Binding & Place)=>Promise<unknown>, saved:Place["head"] = null) {
  let abandoned = false;
  let pending: Place | undefined;
  let flight: Promise<void> | undefined;
  const drain = async () => {
    while (pending) {
      const entry = pending;
      if (!samePosition(saved,entry.head)) {
        await send({...binding,...entry});
        saved = entry.head;
      }
      if (pending === entry) pending = undefined;
    }
  };
  function flush(): Promise<void> {
    if (flight) return flight.then(()=>pending?flush():undefined);
    if (!pending) return Promise.resolve();
    flight = drain().finally(()=>{flight = undefined});
    return flight;
  }
  return {
    mark(head:Playhead|null) { if (!abandoned) pending = {head}; },
    discard() {
      abandoned = true;
      pending = undefined;
      return saved;
    },
    flush,
    dirty: ()=>!!pending,
  };
}
