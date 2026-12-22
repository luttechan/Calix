// Only portable preferences. Device authorizations, web sessions and local paths stay here.
const keys = ["calix:compact-nav","calix.checklist.columns","calix:focus-sound","calix-orchard-assistant",
  "calix:daily-focus-goal", "calix:exam-sound", ...["profile","orchard","card","stars","claimed-seals","frame",
  "title","nameplate","alarms","game","scenery"].map(name=>"calix-focus-"+name)];

const localKey = (key:string, audio:string) => key === "calix:exam-sound" ? key+":"+audio : key;

export function readDisplay(audio:string) {
  const result:Record<string,string>={};
  for (const key of keys) {
    const value=localStorage.getItem(localKey(key,audio));
    if (value !== null) result[key]=value;
  }
  return result;
}

export function restoreDisplay(value: Record<string,string>, audio:string) {
  const before=readDisplay(audio);
  const write=(display:Record<string,string>)=>{
    for (const key of keys) {
      const destination=localKey(key,audio);
      if (Object.prototype.hasOwnProperty.call(display,key)) localStorage.setItem(destination,display[key]);
      else localStorage.removeItem(destination);
    }
  };
  try {write(value);} catch(error) {write(before);throw error;}
  window.dispatchEvent(new Event("calix:display-restored"));
  window.dispatchEvent(new Event("calix:mobile-wardrobe"));
  window.dispatchEvent(new Event("calix:focus-rewards-changed"));
}
