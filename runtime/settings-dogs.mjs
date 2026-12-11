import {practiceSpecialty, DOG_SPECIALTY} from '../beta/group/match/practice-patterns.mjs?v=billie-shields';

const examples={
  rolls:'Quick notes on lanes 1 → 2 → 3 → 4, or the reverse.',
  lnLayering:'Hold lane 1 while tapping notes in lanes 2 and 3.',
  handstreams:'Tap lane 2, hit lanes 1 + 3 + 4 together, then tap lane 2 again.',
  trills:'Alternate two lanes quickly, like 2 → 3 → 2 → 3.',
  jacks:'Tap lane 2 three or more times in a row.',
  anchors:'Return to lane 2 repeatedly while the other notes change lanes.',
  shields:'Tap, hold, release, then quickly tap again on the same lane.',
  jumpstreams:'Alternate single taps with pairs like lanes 1 + 3.',
  chordjacks:'Play 1 + 3, then 1 + 4, then 1 + 2 in quick succession.'
};

export function dogSpecialtyCards(roster){
  return roster.map(([id,name,breed])=>{
    const [specialty,description]=practiceSpecialty(id)??[];
    return {id,name,breed,specialty,description,example:examples[DOG_SPECIALTY[id]]};
  }).filter(card=>card.specialty);
}

export function dogSpecialtyGridMarkup(roster,{heading="h5"}={}){
  return `   <ul class="settings-dog-grid" aria-label="Nine WuffMania rival dogs">${dogSpecialtyCards(roster).map(({id,name,breed,specialty,description,example})=>`
    <li class="settings-dog-card">
     <header><span class="campaign-dog-art" data-companion-art="${id}" aria-hidden="true"></span><div><${heading}>${name}</${heading}><p>${breed}</p></div></header>
     <strong>${specialty}</strong><p>${description}</p>${example===description?'':`<small>Example: ${example}</small>`}
    </li>`).join('')}</ul>`;
}

export function dogsSettingsMarkup(roster){
  return `<header class="mode-controls-heading"><h4>Meet the WuffMania rivals</h4>
    <p>Each bot plays one type of pattern more reliably. A specialty helps the rival with that pattern; it does not change your controls or scoring.</p></header>
   ${dogSpecialtyGridMarkup(roster)}`;
}
