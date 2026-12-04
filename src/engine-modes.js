export const DEFAULT_CHART_MODE='layered';
export const LEGACY_FULL_VERSION='pulse-four-audited-holds-55';
export const CHART_MODES=Object.freeze({
 layered:Object.freeze({version:'pulse-four-layered-holds-568',label:'Stable · Full',holds:true,description:'Taps and long notes shaped around each difficulty'}),
 exp3:Object.freeze({version:'pulse-four-transient-3',label:'Beta · Tap only',holds:false,description:'Taps, no long notes'})
});
export function chartMode(value){
 return Object.hasOwn(CHART_MODES,value)?value:DEFAULT_CHART_MODE;
}

export function chartTitle(base,version){
 const suffix=version===CHART_MODES.exp3.version?' · Tap only':'';
 return suffix&&!base.endsWith(suffix)?base+suffix:base;
}

export function legacyChartTitle(title,version){
 if(version===CHART_MODES.exp3.version)return chartTitle(title.replace(/ · Beta · Tap only$/,''),version);
 if(version===LEGACY_FULL_VERSION)return title.replace(/ · (?:Stable · Full|Full(?: \(guide\))?)$/,'');
 return title;
}
