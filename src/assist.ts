import { department, type Category } from './cases';

const examples: Record<Category, string[]> = {
  Roads: ['pothole deep holes in asphalt', 'damaged road broken pavement', 'crater on street unsafe for bikes', 'road surface sinking uneven speed breaker', 'footpath cracked sidewalk dangerous', 'road has loose gravel after repair', 'ಗುಂಡಿ ರಸ್ತೆ ಹಾಳಾಗಿದೆ', 'ರಸ್ತೆ ಕುಸಿತ ಗುಂಡಿಗಳು'],
  Streetlights: ['streetlight not working', 'street light broken dark at night', 'streetlight flickering lamp', 'light pole damaged and dark', 'no working lamps nearby', 'ಬೀದಿ ದೀಪ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ', 'ದೀಪ ಕೆಟ್ಟಿದೆ'],
  Drainage: ['storm drain clogged blocked overflowing', 'flooded street waterlogging after rain', 'stormwater drain overflowing', 'standing rainwater on road', 'missing drain cover open gutter', 'ಚರಂಡಿ ಮುಚ್ಚಿದೆ ಮಳೆ ನೀರು', 'ಮಳೆನೀರು ನಿಂತಿದೆ'],
  Waste: ['garbage pile rubbish litter', 'trash dumped waste pickup missed', 'overflowing garbage bin', 'rubbish collection missed', 'illegal dumping waste bags', 'ಕಸ ತುಂಬಿದೆ ತ್ಯಾಜ್ಯ', 'ಕಸ ಸಂಗ್ರಹ ಆಗಿಲ್ಲ'],
  Water: ['water pipe burst leaking drinking water', 'sewer blockage sewage backing up', 'water supply leak from pipe', 'broken water main gushing', 'sewage overflowing manhole', 'ಕುಡಿಯುವ ನೀರು ಪೈಪ್ ಸೋರಿಕೆ', 'ಒಳಚರಂಡಿ ಕೊಳಚೆ'],
  Other: ['overgrown tree branch park play equipment', 'damaged sign traffic signal', 'stray animal noise construction', 'illegal parking on a crossing', 'damaged public toilet', 'ಮರ ಕೊಂಬೆ ಉದ್ಯಾನ'],
};
const stop = new Set(['on','the','is','a','at','near','of','and','to','in','has','was','are','after','there','with']);
const tokens = (value: string) => (value.toLocaleLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter((token) => !stop.has(token));
const trained = Object.entries(examples).map(([category, phrases]) => {
  const cells = phrases.flatMap(tokens);
  const counts = new Map<string,number>();
  for (const word of cells) counts.set(word,(counts.get(word) ?? 0) + 1);
  return {category:category as Category,total:cells.length,counts};
});
const vocabSize = new Set(trained.flatMap(({counts}) => [...counts.keys()])).size;

const titles: Record<Category,string> = {
  Roads: 'Damaged road surface',Streetlights:'Streetlight fault',Drainage:'Drainage obstruction or flooding',
  Waste:'Waste collection or dumping issue',Water:'Water or sewerage issue',Other:'Civic issue',
};

export function suggestText(description: string) {
  const matches = tokens(description).filter((token) => trained.some(({counts}) => counts.has(token)));
  const scores = trained.map(({counts,category,total}) => ({
    category, score:matches.reduce((score,token) => score + Math.log(((counts.get(token) ?? 0) + .45) / (total + .45 * vocabSize)),0),
  })).sort((a,b) => b.score - a.score);
  const category = matches.length && scores[0].score - scores[1].score > .21 ? scores[0].category : 'Other';
  return {
    category,
    department:department[category],
    title:/pothol|ಗುಂಡಿ/i.test(description) ? 'Pothole on the road' : titles[category],
    hazard:/exposed (?:wire|cable)|open manhole|immediate danger|caused (?:an )?accident|live wire|deep pothole/i.test(description),
  };
}

const photoLabels = [
  { label:'a pothole or badly damaged asphalt on a public road', category:'Roads', title:'Possible road surface damage' },
  { label:'a damaged public streetlight or a broken lamp post', category:'Streetlights', title:'Possible damaged streetlight' },
  { label:'a clogged storm drain or rainwater flooding a road', category:'Drainage', title:'Possible drainage issue' },
  { label:'a pile of garbage or overflowing waste bins on a street', category:'Waste', title:'Possible waste issue' },
  { label:'a broken water pipe leaking water or a sewage overflow', category:'Water', title:'Possible leak or sewer overflow' },
  { label:'an ordinary city street or a photo without a clear civic problem', category:'Other', title:'Civic issue photo' },
] as const;
type PhotoModel = (image:string, labels:string[]) => Promise<{label:string;score:number}[]>;
type Transformers = {pipeline: (task:string, model:string, options:object) => Promise<PhotoModel>; env: {backends: {onnx: {wasm?: {numThreads:number}}}}};
let model: Promise<PhotoModel> | undefined;

async function loadPhotoModel() {
  const runtimeUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.web.js';
  const runtime = await import(/* @vite-ignore */ runtimeUrl) as Transformers;
  if (runtime.env.backends.onnx.wasm) runtime.env.backends.onnx.wasm.numThreads = 1;
  return runtime.pipeline('zero-shot-image-classification','Xenova/clip-vit-base-patch32',{device:'wasm',dtype:'q8'});
}

export async function suggestPhoto(photo: File) {
  model ??= loadPhotoModel().catch((error) => { model = undefined; throw error; });
  const classifier = await model;
  const url = URL.createObjectURL(photo);
  try {
    const predictions = await classifier(url,photoLabels.map(({label}) => label));
    const [first, second] = predictions;
    if (!first || first.score < .37 || second && first.score - second.score < .13) return undefined;
    const match = photoLabels.find(({label}) => label === first.label);
    if (!match || match.category === 'Other') return undefined;
    return {category:match.category,title:match.title,description:`The attached photo appears to show ${match.label}.`};
  } finally {
    URL.revokeObjectURL(url);
  }
}
