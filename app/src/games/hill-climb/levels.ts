/*
 * Campaign data for hill-climb. Levels 1-100 are the legacy handcrafted
 * tuning table from Gaming/hill-climb.js (verbatim); 101+ is the legacy
 * deterministic endless generator (seeded by level number, never Math.random()).
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_LEVELS, type HillLevel, type Weather } from "./logic";

export { CAMPAIGN_LEVELS };

/* Ported verbatim from Gaming/hill-climb.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly HillLevel[] = [
  {"id":1,"name":"Green Hills 1","seed":2654435761,"len":2855,"seg":92,"slope":0.364,"targetTime":16,"bot":0.683,"weather":"clear","coinEvery":80,"canEvery":618},
  {"id":2,"name":"Dusty Slope 1","seed":1013904226,"len":2910,"seg":92,"slope":0.368,"targetTime":16,"bot":0.686,"weather":"cloudy","coinEvery":80,"canEvery":616},
  {"id":3,"name":"Sunny Ridge 1","seed":3668339987,"len":2965,"seg":92,"slope":0.372,"targetTime":16,"bot":0.688,"weather":"dusk","coinEvery":80,"canEvery":614},
  {"id":4,"name":"Pine Pass 1","seed":2027808452,"len":3020,"seg":92,"slope":0.376,"targetTime":16,"bot":0.691,"weather":"windy","coinEvery":80,"canEvery":612},
  {"id":5,"name":"Rocky Road 1","seed":387276917,"len":3075,"seg":92,"slope":0.38,"targetTime":16,"bot":0.694,"weather":"rain","coinEvery":79,"canEvery":609},
  {"id":6,"name":"Canyon Run 1","seed":3041712678,"len":3130,"seg":92,"slope":0.384,"targetTime":16,"bot":0.697,"weather":"clear","coinEvery":79,"canEvery":607},
  {"id":7,"name":"Windy Crest 1","seed":1401181143,"len":3185,"seg":92,"slope":0.388,"targetTime":17,"bot":0.7,"weather":"cloudy","coinEvery":79,"canEvery":605},
  {"id":8,"name":"River Bend 1","seed":4055616904,"len":3240,"seg":92,"slope":0.392,"targetTime":17,"bot":0.702,"weather":"dusk","coinEvery":79,"canEvery":603},
  {"id":9,"name":"Dry Gulch 1","seed":2415085369,"len":3295,"seg":92,"slope":0.396,"targetTime":17,"bot":0.705,"weather":"windy","coinEvery":79,"canEvery":601},
  {"id":10,"name":"Sunset Hill 1","seed":774553834,"len":3350,"seg":92,"slope":0.4,"targetTime":17,"bot":0.708,"weather":"rain","coinEvery":78,"canEvery":598},
  {"id":11,"name":"Misty Mesa 1","seed":3428989595,"len":3405,"seg":92,"slope":0.404,"targetTime":17,"bot":0.711,"weather":"clear","coinEvery":78,"canEvery":596},
  {"id":12,"name":"Red Dunes 1","seed":1788458060,"len":3460,"seg":90,"slope":0.408,"targetTime":17,"bot":0.714,"weather":"cloudy","coinEvery":78,"canEvery":594},
  {"id":13,"name":"Storm Track 1","seed":147926525,"len":3515,"seg":90,"slope":0.412,"targetTime":18,"bot":0.716,"weather":"dusk","coinEvery":78,"canEvery":592},
  {"id":14,"name":"High Pass 1","seed":2802362286,"len":3570,"seg":90,"slope":0.416,"targetTime":18,"bot":0.719,"weather":"windy","coinEvery":78,"canEvery":590},
  {"id":15,"name":"Boulder Way 1","seed":1161830751,"len":3625,"seg":90,"slope":0.42,"targetTime":18,"bot":0.722,"weather":"rain","coinEvery":77,"canEvery":587},
  {"id":16,"name":"Timber Trail 1","seed":3816266512,"len":3680,"seg":90,"slope":0.424,"targetTime":18,"bot":0.725,"weather":"clear","coinEvery":77,"canEvery":585},
  {"id":17,"name":"Sandy Ridge 1","seed":2175734977,"len":3735,"seg":90,"slope":0.428,"targetTime":18,"bot":0.728,"weather":"cloudy","coinEvery":77,"canEvery":583},
  {"id":18,"name":"Cloud Peak 1","seed":535203442,"len":3790,"seg":90,"slope":0.432,"targetTime":18,"bot":0.73,"weather":"dusk","coinEvery":77,"canEvery":581},
  {"id":19,"name":"Iron Hills 1","seed":3189639203,"len":3845,"seg":90,"slope":0.436,"targetTime":19,"bot":0.733,"weather":"windy","coinEvery":77,"canEvery":579},
  {"id":20,"name":"Golden Run 1","seed":1549107668,"len":3900,"seg":90,"slope":0.44,"targetTime":19,"bot":0.736,"weather":"rain","coinEvery":76,"canEvery":576},
  {"id":21,"name":"Green Hills 2","seed":4203543429,"len":3955,"seg":90,"slope":0.444,"targetTime":19,"bot":0.739,"weather":"clear","coinEvery":76,"canEvery":574},
  {"id":22,"name":"Dusty Slope 2","seed":2563011894,"len":4010,"seg":90,"slope":0.448,"targetTime":19,"bot":0.742,"weather":"cloudy","coinEvery":76,"canEvery":572},
  {"id":23,"name":"Sunny Ridge 2","seed":922480359,"len":4065,"seg":90,"slope":0.452,"targetTime":19,"bot":0.744,"weather":"dusk","coinEvery":76,"canEvery":570},
  {"id":24,"name":"Pine Pass 2","seed":3576916120,"len":4120,"seg":88,"slope":0.456,"targetTime":19,"bot":0.747,"weather":"windy","coinEvery":76,"canEvery":568},
  {"id":25,"name":"Rocky Road 2","seed":1936384585,"len":4175,"seg":88,"slope":0.46,"targetTime":19,"bot":0.75,"weather":"rain","coinEvery":75,"canEvery":565},
  {"id":26,"name":"Canyon Run 2","seed":295853050,"len":4230,"seg":88,"slope":0.464,"targetTime":19,"bot":0.753,"weather":"clear","coinEvery":75,"canEvery":563},
  {"id":27,"name":"Windy Crest 2","seed":2950288811,"len":4285,"seg":88,"slope":0.468,"targetTime":20,"bot":0.756,"weather":"cloudy","coinEvery":75,"canEvery":561},
  {"id":28,"name":"River Bend 2","seed":1309757276,"len":4340,"seg":88,"slope":0.472,"targetTime":20,"bot":0.758,"weather":"dusk","coinEvery":75,"canEvery":559},
  {"id":29,"name":"Dry Gulch 2","seed":3964193037,"len":4395,"seg":88,"slope":0.476,"targetTime":20,"bot":0.761,"weather":"windy","coinEvery":75,"canEvery":557},
  {"id":30,"name":"Sunset Hill 2","seed":2323661502,"len":4450,"seg":88,"slope":0.48,"targetTime":20,"bot":0.764,"weather":"rain","coinEvery":74,"canEvery":554},
  {"id":31,"name":"Misty Mesa 2","seed":683129967,"len":4505,"seg":88,"slope":0.484,"targetTime":20,"bot":0.767,"weather":"clear","coinEvery":74,"canEvery":552},
  {"id":32,"name":"Red Dunes 2","seed":3337565728,"len":4560,"seg":88,"slope":0.488,"targetTime":20,"bot":0.77,"weather":"cloudy","coinEvery":74,"canEvery":550},
  {"id":33,"name":"Storm Track 2","seed":1697034193,"len":4615,"seg":88,"slope":0.492,"targetTime":20,"bot":0.772,"weather":"dusk","coinEvery":74,"canEvery":548},
  {"id":34,"name":"High Pass 2","seed":56502658,"len":4670,"seg":88,"slope":0.496,"targetTime":20,"bot":0.775,"weather":"windy","coinEvery":74,"canEvery":546},
  {"id":35,"name":"Boulder Way 2","seed":2710938419,"len":4725,"seg":88,"slope":0.5,"targetTime":21,"bot":0.778,"weather":"rain","coinEvery":73,"canEvery":543},
  {"id":36,"name":"Timber Trail 2","seed":1070406884,"len":4780,"seg":86,"slope":0.504,"targetTime":21,"bot":0.781,"weather":"clear","coinEvery":73,"canEvery":541},
  {"id":37,"name":"Sandy Ridge 2","seed":3724842645,"len":4835,"seg":86,"slope":0.508,"targetTime":21,"bot":0.784,"weather":"cloudy","coinEvery":73,"canEvery":539},
  {"id":38,"name":"Cloud Peak 2","seed":2084311110,"len":4890,"seg":86,"slope":0.512,"targetTime":21,"bot":0.786,"weather":"dusk","coinEvery":73,"canEvery":537},
  {"id":39,"name":"Iron Hills 2","seed":443779575,"len":4945,"seg":86,"slope":0.516,"targetTime":21,"bot":0.789,"weather":"windy","coinEvery":73,"canEvery":535},
  {"id":40,"name":"Golden Run 2","seed":3098215336,"len":5000,"seg":86,"slope":0.52,"targetTime":21,"bot":0.792,"weather":"rain","coinEvery":72,"canEvery":532},
  {"id":41,"name":"Green Hills 3","seed":1457683801,"len":5055,"seg":86,"slope":0.524,"targetTime":21,"bot":0.795,"weather":"clear","coinEvery":72,"canEvery":530},
  {"id":42,"name":"Dusty Slope 3","seed":4112119562,"len":5110,"seg":86,"slope":0.528,"targetTime":21,"bot":0.798,"weather":"cloudy","coinEvery":72,"canEvery":528},
  {"id":43,"name":"Sunny Ridge 3","seed":2471588027,"len":5165,"seg":86,"slope":0.532,"targetTime":21,"bot":0.8,"weather":"dusk","coinEvery":72,"canEvery":526},
  {"id":44,"name":"Pine Pass 3","seed":831056492,"len":5220,"seg":86,"slope":0.536,"targetTime":21,"bot":0.803,"weather":"windy","coinEvery":72,"canEvery":524},
  {"id":45,"name":"Rocky Road 3","seed":3485492253,"len":5275,"seg":86,"slope":0.54,"targetTime":22,"bot":0.806,"weather":"rain","coinEvery":71,"canEvery":521},
  {"id":46,"name":"Canyon Run 3","seed":1844960718,"len":5330,"seg":86,"slope":0.544,"targetTime":22,"bot":0.809,"weather":"clear","coinEvery":71,"canEvery":519},
  {"id":47,"name":"Windy Crest 3","seed":204429183,"len":5385,"seg":86,"slope":0.548,"targetTime":22,"bot":0.812,"weather":"cloudy","coinEvery":71,"canEvery":517},
  {"id":48,"name":"River Bend 3","seed":2858864944,"len":5440,"seg":84,"slope":0.552,"targetTime":22,"bot":0.814,"weather":"dusk","coinEvery":71,"canEvery":515},
  {"id":49,"name":"Dry Gulch 3","seed":1218333409,"len":5495,"seg":84,"slope":0.556,"targetTime":22,"bot":0.817,"weather":"windy","coinEvery":71,"canEvery":513},
  {"id":50,"name":"Sunset Hill 3","seed":3872769170,"len":5550,"seg":84,"slope":0.56,"targetTime":22,"bot":0.82,"weather":"rain","coinEvery":70,"canEvery":510},
  {"id":51,"name":"Misty Mesa 3","seed":2232237635,"len":5605,"seg":84,"slope":0.564,"targetTime":22,"bot":0.823,"weather":"clear","coinEvery":70,"canEvery":508},
  {"id":52,"name":"Red Dunes 3","seed":591706100,"len":5660,"seg":84,"slope":0.568,"targetTime":22,"bot":0.826,"weather":"cloudy","coinEvery":70,"canEvery":506},
  {"id":53,"name":"Storm Track 3","seed":3246141861,"len":5715,"seg":84,"slope":0.572,"targetTime":22,"bot":0.828,"weather":"dusk","coinEvery":70,"canEvery":504},
  {"id":54,"name":"High Pass 3","seed":1605610326,"len":5770,"seg":84,"slope":0.576,"targetTime":22,"bot":0.831,"weather":"windy","coinEvery":70,"canEvery":502},
  {"id":55,"name":"Boulder Way 3","seed":4260046087,"len":5825,"seg":84,"slope":0.58,"targetTime":23,"bot":0.834,"weather":"rain","coinEvery":69,"canEvery":499},
  {"id":56,"name":"Timber Trail 3","seed":2619514552,"len":5880,"seg":84,"slope":0.584,"targetTime":23,"bot":0.837,"weather":"clear","coinEvery":69,"canEvery":497},
  {"id":57,"name":"Sandy Ridge 3","seed":978983017,"len":5935,"seg":84,"slope":0.588,"targetTime":23,"bot":0.84,"weather":"cloudy","coinEvery":69,"canEvery":495},
  {"id":58,"name":"Cloud Peak 3","seed":3633418778,"len":5990,"seg":84,"slope":0.592,"targetTime":23,"bot":0.842,"weather":"dusk","coinEvery":69,"canEvery":493},
  {"id":59,"name":"Iron Hills 3","seed":1992887243,"len":6045,"seg":84,"slope":0.596,"targetTime":23,"bot":0.845,"weather":"windy","coinEvery":69,"canEvery":491},
  {"id":60,"name":"Golden Run 3","seed":352355708,"len":6100,"seg":82,"slope":0.6,"targetTime":23,"bot":0.848,"weather":"rain","coinEvery":68,"canEvery":488},
  {"id":61,"name":"Green Hills 4","seed":3006791469,"len":6155,"seg":82,"slope":0.604,"targetTime":23,"bot":0.851,"weather":"clear","coinEvery":68,"canEvery":486},
  {"id":62,"name":"Dusty Slope 4","seed":1366259934,"len":6210,"seg":82,"slope":0.608,"targetTime":23,"bot":0.854,"weather":"cloudy","coinEvery":68,"canEvery":484},
  {"id":63,"name":"Sunny Ridge 4","seed":4020695695,"len":6265,"seg":82,"slope":0.612,"targetTime":24,"bot":0.856,"weather":"dusk","coinEvery":68,"canEvery":482},
  {"id":64,"name":"Pine Pass 4","seed":2380164160,"len":6320,"seg":82,"slope":0.616,"targetTime":24,"bot":0.859,"weather":"windy","coinEvery":68,"canEvery":480},
  {"id":65,"name":"Rocky Road 4","seed":739632625,"len":6375,"seg":82,"slope":0.62,"targetTime":24,"bot":0.862,"weather":"rain","coinEvery":67,"canEvery":477},
  {"id":66,"name":"Canyon Run 4","seed":3394068386,"len":6430,"seg":82,"slope":0.624,"targetTime":24,"bot":0.865,"weather":"clear","coinEvery":67,"canEvery":475},
  {"id":67,"name":"Windy Crest 4","seed":1753536851,"len":6485,"seg":82,"slope":0.628,"targetTime":24,"bot":0.868,"weather":"cloudy","coinEvery":67,"canEvery":473},
  {"id":68,"name":"River Bend 4","seed":113005316,"len":6540,"seg":82,"slope":0.632,"targetTime":24,"bot":0.87,"weather":"dusk","coinEvery":67,"canEvery":471},
  {"id":69,"name":"Dry Gulch 4","seed":2767441077,"len":6595,"seg":82,"slope":0.636,"targetTime":24,"bot":0.873,"weather":"windy","coinEvery":67,"canEvery":469},
  {"id":70,"name":"Sunset Hill 4","seed":1126909542,"len":6650,"seg":82,"slope":0.64,"targetTime":24,"bot":0.876,"weather":"rain","coinEvery":66,"canEvery":466},
  {"id":71,"name":"Misty Mesa 4","seed":3781345303,"len":6705,"seg":82,"slope":0.644,"targetTime":24,"bot":0.879,"weather":"clear","coinEvery":66,"canEvery":464},
  {"id":72,"name":"Red Dunes 4","seed":2140813768,"len":6760,"seg":82,"slope":0.648,"targetTime":25,"bot":0.882,"weather":"cloudy","coinEvery":66,"canEvery":462},
  {"id":73,"name":"Storm Track 4","seed":500282233,"len":6815,"seg":82,"slope":0.652,"targetTime":25,"bot":0.884,"weather":"dusk","coinEvery":66,"canEvery":460},
  {"id":74,"name":"High Pass 4","seed":3154717994,"len":6870,"seg":82,"slope":0.656,"targetTime":25,"bot":0.887,"weather":"windy","coinEvery":66,"canEvery":458},
  {"id":75,"name":"Boulder Way 4","seed":1514186459,"len":6925,"seg":82,"slope":0.66,"targetTime":25,"bot":0.89,"weather":"rain","coinEvery":65,"canEvery":455},
  {"id":76,"name":"Timber Trail 4","seed":4168622220,"len":6980,"seg":82,"slope":0.664,"targetTime":25,"bot":0.893,"weather":"clear","coinEvery":65,"canEvery":453},
  {"id":77,"name":"Sandy Ridge 4","seed":2528090685,"len":7035,"seg":82,"slope":0.668,"targetTime":25,"bot":0.896,"weather":"cloudy","coinEvery":65,"canEvery":451},
  {"id":78,"name":"Cloud Peak 4","seed":887559150,"len":7090,"seg":82,"slope":0.672,"targetTime":25,"bot":0.898,"weather":"dusk","coinEvery":65,"canEvery":449},
  {"id":79,"name":"Iron Hills 4","seed":3541994911,"len":7145,"seg":82,"slope":0.676,"targetTime":25,"bot":0.901,"weather":"windy","coinEvery":65,"canEvery":447},
  {"id":80,"name":"Golden Run 4","seed":1901463376,"len":7200,"seg":82,"slope":0.68,"targetTime":25,"bot":0.904,"weather":"rain","coinEvery":64,"canEvery":444},
  {"id":81,"name":"Green Hills 5","seed":260931841,"len":7255,"seg":82,"slope":0.682,"targetTime":25,"bot":0.907,"weather":"clear","coinEvery":64,"canEvery":442},
  {"id":82,"name":"Dusty Slope 5","seed":2915367602,"len":7310,"seg":82,"slope":0.684,"targetTime":26,"bot":0.91,"weather":"cloudy","coinEvery":64,"canEvery":440},
  {"id":83,"name":"Sunny Ridge 5","seed":1274836067,"len":7365,"seg":82,"slope":0.686,"targetTime":26,"bot":0.912,"weather":"dusk","coinEvery":64,"canEvery":438},
  {"id":84,"name":"Pine Pass 5","seed":3929271828,"len":7420,"seg":82,"slope":0.688,"targetTime":26,"bot":0.915,"weather":"windy","coinEvery":64,"canEvery":436},
  {"id":85,"name":"Rocky Road 5","seed":2288740293,"len":7475,"seg":82,"slope":0.69,"targetTime":26,"bot":0.918,"weather":"rain","coinEvery":63,"canEvery":433},
  {"id":86,"name":"Canyon Run 5","seed":648208758,"len":7530,"seg":82,"slope":0.692,"targetTime":26,"bot":0.921,"weather":"clear","coinEvery":63,"canEvery":431},
  {"id":87,"name":"Windy Crest 5","seed":3302644519,"len":7585,"seg":82,"slope":0.694,"targetTime":26,"bot":0.924,"weather":"cloudy","coinEvery":63,"canEvery":429},
  {"id":88,"name":"River Bend 5","seed":1662112984,"len":7640,"seg":82,"slope":0.696,"targetTime":26,"bot":0.926,"weather":"dusk","coinEvery":63,"canEvery":427},
  {"id":89,"name":"Dry Gulch 5","seed":21581449,"len":7695,"seg":82,"slope":0.698,"targetTime":26,"bot":0.929,"weather":"windy","coinEvery":63,"canEvery":425},
  {"id":90,"name":"Sunset Hill 5","seed":2676017210,"len":7750,"seg":82,"slope":0.7,"targetTime":26,"bot":0.932,"weather":"rain","coinEvery":62,"canEvery":422},
  {"id":91,"name":"Misty Mesa 5","seed":1035485675,"len":7805,"seg":82,"slope":0.702,"targetTime":26,"bot":0.935,"weather":"clear","coinEvery":62,"canEvery":420},
  {"id":92,"name":"Red Dunes 5","seed":3689921436,"len":7860,"seg":82,"slope":0.704,"targetTime":27,"bot":0.938,"weather":"cloudy","coinEvery":62,"canEvery":418},
  {"id":93,"name":"Storm Track 5","seed":2049389901,"len":7915,"seg":82,"slope":0.706,"targetTime":27,"bot":0.941,"weather":"dusk","coinEvery":62,"canEvery":416},
  {"id":94,"name":"High Pass 5","seed":408858366,"len":7970,"seg":82,"slope":0.708,"targetTime":27,"bot":0.944,"weather":"windy","coinEvery":62,"canEvery":414},
  {"id":95,"name":"Boulder Way 5","seed":3063294127,"len":8025,"seg":82,"slope":0.71,"targetTime":27,"bot":0.947,"weather":"rain","coinEvery":61,"canEvery":411},
  {"id":96,"name":"Timber Trail 5","seed":1422762592,"len":8080,"seg":82,"slope":0.712,"targetTime":27,"bot":0.95,"weather":"clear","coinEvery":61,"canEvery":409},
  {"id":97,"name":"Sandy Ridge 5","seed":4077198353,"len":8135,"seg":82,"slope":0.714,"targetTime":27,"bot":0.953,"weather":"cloudy","coinEvery":61,"canEvery":407},
  {"id":98,"name":"Cloud Peak 5","seed":2436666818,"len":8190,"seg":82,"slope":0.716,"targetTime":27,"bot":0.956,"weather":"dusk","coinEvery":61,"canEvery":405},
  {"id":99,"name":"Iron Hills 5","seed":796135283,"len":8245,"seg":82,"slope":0.718,"targetTime":27,"bot":0.959,"weather":"windy","coinEvery":61,"canEvery":403},
  {"id":100,"name":"Golden Run 5","seed":3450571044,"len":8300,"seg":82,"slope":0.72,"targetTime":27,"bot":0.962,"weather":"rain","coinEvery":60,"canEvery":400},
];

const WEATHER_CYCLE: readonly Weather[] = ["clear", "cloudy", "dusk", "windy", "rain"];

/* ---- Endless generator 101+: deterministic by level number ----
   Ported from the legacy generateEndlessLevel: difficulty ramps for 120
   levels and then plateaus, while every parameter stays in the validated
   ranges. */
export function generateEndlessLevel(levelNum: number): HillLevel {
  const i = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const seed = ((i * 2654435761) ^ 0x9e3779b9) >>> 0;
  const len = Math.min(12000, 8300 + (i - 100) * 45);
  const seg = 80;
  const slope = Math.min(0.82, 0.72 + (i - 100) * 0.0015);
  const targetTime = Math.round((len / (320 + Math.min(i - 100, 80) * 0.8)) * 1.05);
  const bot = Math.min(0.995, 0.962 + (i - 100) * 0.0006);
  const weather = WEATHER_CYCLE[(i - 1) % WEATHER_CYCLE.length] ?? "clear";
  return {
    id: i,
    name: `Endless ${i - 100}`,
    seed,
    len,
    seg,
    slope,
    targetTime,
    bot,
    weather,
    coinEvery: 55,
    canEvery: 380,
    endless: true,
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const hillClimbCampaign: LevelCampaign<HillLevel> = defineCampaign({
  gameId: "hill-climb",
  levels: staticLevels("hill-climb", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const i = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(index));
    return {
      id: `hill-climb-${String(i).padStart(3, "0")}`,
      index: i,
      difficulty: 10,
      data: generateEndlessLevel(i),
    };
  },
});

export function levelConfig(index: number): HillLevel {
  return getLevel(hillClimbCampaign, Math.max(1, Math.floor(index))).data;
}
