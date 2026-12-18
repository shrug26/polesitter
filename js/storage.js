'use strict';
/* =============================== 7. STORAGE ============================== */
/* Per-device only: the current lap id (so a reload resumes it) and your own stats. */
let memory = null;                           // fallback when localStorage is unavailable
const blank = () => ({ lap:null, countedLap:null, stats:{ played:0, streak:0, last:null, best:null, ranks:{} } });
function load(){
  try {
    const s = JSON.parse(localStorage.getItem(CONFIG.storageKey));
    if (s && s.stats && s.stats.ranks) return { ...blank(), ...s };
  } catch {}
  try { if (memory) return { ...blank(), ...JSON.parse(memory) }; } catch {}
  return blank();
}
function save(){
  memory = JSON.stringify(stored);
  try { localStorage.setItem(CONFIG.storageKey, memory); } catch {}
}
