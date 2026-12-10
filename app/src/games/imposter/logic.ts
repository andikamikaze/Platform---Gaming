/*
 * Pure Imposter rules ported from Gaming/imposter.js. No Phaser, no DOM:
 * shared by the Phaser scene, the level validator and unit tests.
 *
 * One match: the crew share a secret word, the imposter(s) only know the
 * category. Everyone gives a short clue, the table discusses, votes, and a
 * caught imposter gets one last guess at the word.
 */

export type Random = () => number;

/** Handcrafted campaign size; level 101+ is the endless generator. */
export const CAMPAIGN_LEVELS = 100;

export const BOT_NAMES = [
  "Maya",
  "Bimo",
  "Nadia",
  "Rafi",
  "Sinta",
  "Dewa",
  "Laras",
  "Yoga",
  "Citra",
] as const;

export interface WordEntry {
  w: string;
  d: number;
  c: string[];
}

/* ---------------- word bank (11 categories, 30 words each, difficulty 1-3) ---------------- */
export const WORD_BANK: Record<string, WordEntry[]> = {
  Animals: [
    { w: "Lion", d: 1, c: ["mane and a roar", "king of the savanna"] },
    { w: "Elephant", d: 1, c: ["big ears and a trunk", "never forgets"] },
    { w: "Penguin", d: 1, c: ["tuxedo of the bird world", "waddles on ice"] },
    { w: "Dolphin", d: 1, c: ["clever ocean mammal", "clicks and leaps"] },
    { w: "Giraffe", d: 1, c: ["long neck, spotted coat", "tallest in the savanna"] },
    { w: "Tiger", d: 1, c: ["orange with black stripes", "big cat that swims"] },
    { w: "Monkey", d: 1, c: ["climbs and chatters", "loves bananas"] },
    { w: "Whale", d: 1, c: ["giant of the sea", "spouts water"] },
    { w: "Kangaroo", d: 1, c: ["pockets and big hops", "Australian jumper"] },
    { w: "Owl", d: 1, c: ["wide eyes at night", "hoots in the trees"] },
    { w: "Crocodile", d: 2, c: ["armored river reptile", "powerful jaw"] },
    { w: "Butterfly", d: 1, c: ["wings from a cocoon", "flutters flower to flower"] },
    { w: "Horse", d: 1, c: ["gallops and neighs", "ridden with a saddle"] },
    { w: "Shark", d: 2, c: ["fin above the water", "ocean predator"] },
    { w: "Panda", d: 1, c: ["black and white bamboo eater", "cuddly from China"] },
    { w: "Wolf", d: 2, c: ["howls in a pack", "wild cousin of the dog"] },
    { w: "Turtle", d: 1, c: ["carries its shell", "slow and steady"] },
    { w: "Eagle", d: 2, c: ["sharp eyes from above", "national bird of the USA"] },
    { w: "Frog", d: 1, c: ["jumps from lily pads", "croaks in ponds"] },
    { w: "Octopus", d: 2, c: ["eight arms in the sea", "squirts ink"] },
    { w: "Cheetah", d: 2, c: ["fastest land animal", "spotted sprinter"] },
    { w: "Hippo", d: 2, c: ["huge river grazer", "big mouth in the water"] },
    { w: "Parrot", d: 2, c: ["bright feathers, repeats words", "tropical talker"] },
    { w: "Snake", d: 1, c: ["slithers without legs", "some are venomous"] },
    { w: "Bee", d: 1, c: ["buzzes and pollinates", "makes honey"] },
    { w: "Fox", d: 2, c: ["sly and orange", "bushy tail"] },
    { w: "Koala", d: 2, c: ["sleeps in eucalyptus", "Australian pouch animal"] },
    { w: "Peacock", d: 2, c: ["fans a colorful tail", "proud display"] },
    { w: "Rhino", d: 2, c: ["horn on its nose", "thick gray hide"] },
    { w: "Jellyfish", d: 3, c: ["wobbly sea blob", "some sting"] },
  ],
  Countries: [
    { w: "Japan", d: 1, c: ["land of the rising sun", "sushi and cherry blossoms"] },
    { w: "Brazil", d: 1, c: ["Amazon and carnival", "Portuguese-speaking giant"] },
    { w: "Canada", d: 1, c: ["maple leaf", "polite northern neighbor"] },
    { w: "Egypt", d: 1, c: ["pyramids and the Nile", "pharaohs"] },
    { w: "India", d: 1, c: ["Taj Mahal", "spice and Bollywood"] },
    { w: "France", d: 1, c: ["Eiffel Tower", "wine and cheese"] },
    { w: "Australia", d: 1, c: ["kangaroos and the outback", "island continent"] },
    { w: "Mexico", d: 1, c: ["tacos and pyramids", "north of Central America"] },
    { w: "Italy", d: 1, c: ["boot-shaped country", "pasta and pizza"] },
    { w: "Kenya", d: 1, c: ["safari and the Great Rift", "Nairobi"] },
    { w: "Norway", d: 2, c: ["fjords and midnight sun", "Oslo"] },
    { w: "Thailand", d: 2, c: ["tuk-tuks and temples", "Bangkok"] },
    { w: "Argentina", d: 2, c: ["tango and pampas", "Buenos Aires"] },
    { w: "Spain", d: 2, c: ["flamenco and tapas", "Madrid"] },
    { w: "Turkey", d: 2, c: ["bridge between two continents", "Istanbul"] },
    { w: "Vietnam", d: 2, c: ["pho and lanterns", "Hanoi"] },
    { w: "Morocco", d: 2, c: ["souks and the Sahara", "Marrakesh"] },
    { w: "Chile", d: 2, c: ["long and thin on the map", "Santiago"] },
    { w: "Greece", d: 2, c: ["islands and ancient ruins", "Athens"] },
    { w: "Iceland", d: 2, c: ["geysers and glaciers", "Reykjavik"] },
    { w: "South Korea", d: 2, c: ["K-pop and kimchi", "Seoul"] },
    { w: "Nigeria", d: 2, c: ["Africa's most populous", "Lagos"] },
    { w: "Peru", d: 2, c: ["Machu Picchu", "Lima"] },
    { w: "Portugal", d: 2, c: ["explorers and port wine", "Lisbon"] },
    { w: "Philippines", d: 2, c: ["7,000+ islands", "Manila"] },
    { w: "Saudi Arabia", d: 3, c: ["desert and Mecca", "Riyadh"] },
    { w: "Sweden", d: 3, c: ["Vikings and flat-pack furniture", "Stockholm"] },
    { w: "Switzerland", d: 2, c: ["alps and neutrality", "Bern"] },
    { w: "Colombia", d: 3, c: ["coffee and emeralds", "Bogota"] },
    { w: "New Zealand", d: 3, c: ["kiwis and fjords", "Wellington"] },
  ],
  Cities: [
    { w: "Tokyo", d: 1, c: ["sushi and neon", "Japan's capital"] },
    { w: "Paris", d: 1, c: ["tower and croissants", "city of light"] },
    { w: "London", d: 1, c: ["Big Ben and tea", "capital of the UK"] },
    { w: "New York", d: 1, c: ["statue and skyscrapers", "city that never sleeps"] },
    { w: "Rome", d: 1, c: ["colosseum and pasta", "all roads lead here"] },
    { w: "Sydney", d: 1, c: ["opera house and harbor", "Australian city"] },
    { w: "Cairo", d: 1, c: ["pyramids nearby", "Egypt's capital"] },
    { w: "Rio de Janeiro", d: 1, c: ["carnival and beaches", "Christ statue"] },
    { w: "Istanbul", d: 2, c: ["bridge of two continents", "bazaars"] },
    { w: "Bangkok", d: 2, c: ["temples and tuk-tuks", "Thailand's capital"] },
    { w: "Barcelona", d: 2, c: ["Gaudi and beaches", "Catalan city"] },
    { w: "Berlin", d: 2, c: ["wall history", "Germany's capital"] },
    { w: "Dubai", d: 2, c: ["tall towers and desert", "UAE glitter"] },
    { w: "Hong Kong", d: 2, c: ["harbor skyline", "dim sum"] },
    { w: "Los Angeles", d: 2, c: ["movies and sunshine", "Hollywood"] },
    { w: "Madrid", d: 2, c: ["tapas and museums", "Spain's capital"] },
    { w: "Mexico City", d: 2, c: ["Aztec history", "capital of Mexico"] },
    { w: "Moscow", d: 2, c: ["Red Square", "Russia's capital"] },
    { w: "Mumbai", d: 2, c: ["Bollywood and street food", "India's financial hub"] },
    { w: "Nairobi", d: 2, c: ["safari gateway", "Kenya's capital"] },
    { w: "Seoul", d: 2, c: ["K-pop and palaces", "South Korea's capital"] },
    { w: "Singapore", d: 2, c: ["island city-state", "hawker centers"] },
    { w: "Toronto", d: 2, c: ["CN tower", "Canadian metropolis"] },
    { w: "Venice", d: 2, c: ["canals and gondolas", "sinking city"] },
    { w: "Amsterdam", d: 2, c: ["canals and bicycles", "Dutch capital"] },
    { w: "Chicago", d: 2, c: ["deep dish pizza", "windy city"] },
    { w: "Lisbon", d: 2, c: ["trams and tiles", "Portugal's capital"] },
    { w: "Prague", d: 2, c: ["castle and old square", "Czech capital"] },
    { w: "San Francisco", d: 2, c: ["golden gate", "tech hub"] },
    { w: "Cape Town", d: 3, c: ["table mountain", "South African port"] },
  ],
  "Famous People": [
    { w: "Albert Einstein", d: 1, c: ["theory of relativity", "wild white hair"] },
    { w: "Cleopatra", d: 2, c: ["last pharaoh of Egypt", "Nile queen"] },
    { w: "Leonardo da Vinci", d: 1, c: ["painted the Mona Lisa", "renaissance polymath"] },
    { w: "Marie Curie", d: 2, c: ["pioneered radioactivity research", "Nobel Prize in two sciences"] },
    { w: "Nelson Mandela", d: 2, c: ["ended apartheid", "South African president"] },
    { w: "William Shakespeare", d: 1, c: ["wrote Hamlet", "bard of Avon"] },
    { w: "Wolfgang Amadeus Mozart", d: 2, c: ["child prodigy composer", "wrote The Magic Flute"] },
    { w: "Napoleon Bonaparte", d: 2, c: ["French emperor", "Waterloo"] },
    { w: "Mahatma Gandhi", d: 2, c: ["nonviolent resistance", "led India's independence"] },
    { w: "Amelia Earhart", d: 2, c: ["aviation pioneer", "vanished over the Pacific"] },
    { w: "Steve Jobs", d: 1, c: ["co-founded Apple", "black turtleneck"] },
    { w: "Frida Kahlo", d: 2, c: ["self-portraits with flowers", "Mexican painter"] },
    { w: "Julius Caesar", d: 2, c: ["Roman general", "crossed the Rubicon"] },
    { w: "Ada Lovelace", d: 3, c: ["early computing visionary", "wrote the first algorithm"] },
    { w: "Martin Luther King Jr", d: 2, c: ["civil rights leader", "had a dream"] },
    { w: "Vincent van Gogh", d: 2, c: ["painted Starry Night", "cut off his ear"] },
    { w: "Confucius", d: 3, c: ["ancient Chinese philosopher", "teachings on harmony"] },
    { w: "Joan of Arc", d: 2, c: ["French maiden in battle", "burned at the stake"] },
    { w: "Nikola Tesla", d: 3, c: ["AC electricity pioneer", "rival of Edison"] },
    { w: "Queen Elizabeth II", d: 2, c: ["longest-reigning British monarch", "corgis"] },
    { w: "Bruce Lee", d: 2, c: ["martial arts icon", "Enter the Dragon"] },
    { w: "Malala Yousafzai", d: 3, c: ["youngest Nobel laureate", "advocates for girls' education"] },
    { w: "Genghis Khan", d: 3, c: ["founded a vast Asian empire", "Mongol leader"] },
    { w: "Charles Darwin", d: 2, c: ["evolution by natural selection", "voyage of the Beagle"] },
    { w: "Serena Williams", d: 2, c: ["tennis champion", "23 Grand Slam singles titles"] },
    { w: "Lionel Messi", d: 1, c: ["Argentine footballer", "World Cup winner"] },
    { w: "Oprah Winfrey", d: 2, c: ["talk show queen", "media mogul"] },
    { w: "Plato", d: 3, c: ["student of Socrates", "founded the Academy"] },
    { w: "Christopher Columbus", d: 2, c: ["sailed west in 1492", "Italian explorer"] },
    { w: "Rosa Parks", d: 3, c: ["refused to give up a bus seat", "civil rights icon"] },
  ],
  Movies: [
    { w: "Titanic", d: 1, c: ["shipwreck romance", "king of the world"] },
    { w: "The Lion King", d: 1, c: ["Simba's journey", "Hakuna Matata"] },
    { w: "Harry Potter", d: 1, c: ["boy wizard", "Hogwarts"] },
    { w: "Star Wars", d: 1, c: ["galaxy far away", "lightsabers"] },
    { w: "Jurassic Park", d: 1, c: ["dinosaurs run wild", "spared no expense"] },
    { w: "The Godfather", d: 2, c: ["Mafia family saga", "an offer he can't refuse"] },
    { w: "Toy Story", d: 1, c: ["toys come alive", "Woody and Buzz"] },
    { w: "Avatar", d: 1, c: ["blue aliens on Pandora", "giant box office"] },
    { w: "Frozen", d: 1, c: ["Let It Go", "sisters in Arendelle"] },
    { w: "The Matrix", d: 2, c: ["red pill or blue pill", "chosen hacker"] },
    { w: "Spider-Man", d: 1, c: ["web-slinger", "friendly neighborhood hero"] },
    { w: "Finding Nemo", d: 1, c: ["lost clownfish", "just keep swimming"] },
    { w: "The Wizard of Oz", d: 2, c: ["yellow brick road", "there's no place like home"] },
    { w: "Inception", d: 2, c: ["dream within a dream", "spinning top"] },
    { w: "Shrek", d: 1, c: ["ogre in a swamp", "fairy tale spoof"] },
    { w: "Black Panther", d: 2, c: ["Wakanda forever", "vibranium hero"] },
    { w: "Back to the Future", d: 2, c: ["DeLorean time machine", "88 miles per hour"] },
    { w: "The Dark Knight", d: 2, c: ["Joker's chaos", "Gotham caped crusader"] },
    { w: "Forrest Gump", d: 2, c: ["box of chocolates", "ran across America"] },
    { w: "Gladiator", d: 2, c: ["Roman arena revenge", "are you not entertained"] },
    { w: "Interstellar", d: 3, c: ["space travel and time", "love across dimensions"] },
    { w: "Jaws", d: 1, c: ["shark in the water", "bigger boat"] },
    { w: "Kung Fu Panda", d: 1, c: ["noodle-loving warrior", "skadoosh"] },
    { w: "La La Land", d: 3, c: ["jazz and dreams", "city of stars"] },
    { w: "Madagascar", d: 1, c: ["zoo escapees in Africa", "move it move it"] },
    { w: "Pirates of the Caribbean", d: 2, c: ["Jack Sparrow", "curse of the black pearl"] },
    { w: "Rocky", d: 2, c: ["boxing underdog", "training montage"] },
    { w: "The Avengers", d: 1, c: ["assembled heroes", "infinity stones"] },
    { w: "The Truman Show", d: 3, c: ["life on camera", "good morning, good evening"] },
    { w: "Up", d: 1, c: ["balloons lift a house", "old man and a scout"] },
  ],
  Music: [
    { w: "The Beatles", d: 1, c: ["British invasion", "Hey Jude"] },
    { w: "Michael Jackson", d: 1, c: ["moonwalk", "king of pop"] },
    { w: "Beyonce", d: 1, c: ["Queen Bey", "Destiny's Child"] },
    { w: "Wolfgang Amadeus Mozart", d: 2, c: ["classical prodigy", "Eine kleine Nachtmusik"] },
    { w: "Bob Marley", d: 2, c: ["reggae legend", "One Love"] },
    { w: "Taylor Swift", d: 1, c: ["eras tour", "writes breakup anthems"] },
    { w: "Ludwig van Beethoven", d: 2, c: ["deaf composer", "Ode to Joy"] },
    { w: "Elvis Presley", d: 1, c: ["king of rock and roll", "Graceland"] },
    { w: "Madonna", d: 2, c: ["material girl", "pop chameleon"] },
    { w: "Queen", d: 1, c: ["Bohemian Rhapsody", "Freddie Mercury"] },
    { w: "Nirvana", d: 2, c: ["grunge breakthrough", "Smells Like Teen Spirit"] },
    { w: "Adele", d: 1, c: ["British balladeer", "Hello"] },
    { w: "Ed Sheeran", d: 1, c: ["ginger songwriter", "Shape of You"] },
    { w: "Lady Gaga", d: 2, c: ["poker face", "meat dress"] },
    { w: "Johnny Cash", d: 2, c: ["man in black", "Folsom Prison"] },
    { w: "Daft Punk", d: 3, c: ["robot helmets", "Get Lucky"] },
    { w: "Rihanna", d: 2, c: ["Barbados pop star", "Umbrella"] },
    { w: "David Bowie", d: 2, c: ["Ziggy Stardust", "chameleon of rock"] },
    { w: "Aretha Franklin", d: 2, c: ["queen of soul", "Respect"] },
    { w: "Drake", d: 1, c: ["Toronto rapper", "Hotline Bling"] },
    { w: "Billie Eilish", d: 2, c: ["whispered pop", "Bad Guy"] },
    { w: "Louis Armstrong", d: 2, c: ["jazz trumpet", "What a Wonderful World"] },
    { w: "Pink Floyd", d: 2, c: ["psychedelic rock", "The Wall"] },
    { w: "Shakira", d: 2, c: ["hips don't lie", "Colombian singer"] },
    { w: "Bruno Mars", d: 2, c: ["Uptown Funk", "24K Magic"] },
    { w: "Whitney Houston", d: 2, c: ["powerhouse voice", "I Will Always Love You"] },
    { w: "Coldplay", d: 2, c: ["Yellow and Fix You", "British band"] },
    { w: "Eminem", d: 2, c: ["Rap God", "8 Mile"] },
    { w: "ABBA", d: 2, c: ["Dancing Queen", "Swedish supergroup"] },
    { w: "Kendrick Lamar", d: 3, c: ["Pulitzer-winning rapper", "To Pimp a Butterfly"] },
  ],
  Professions: [
    { w: "Doctor", d: 1, c: ["treats the sick", "white coat"] },
    { w: "Teacher", d: 1, c: ["runs a classroom", "grades papers"] },
    { w: "Chef", d: 1, c: ["rules the kitchen", "plates the food"] },
    { w: "Pilot", d: 1, c: ["flies the plane", "cockpit"] },
    { w: "Firefighter", d: 1, c: ["puts out flames", "red truck"] },
    { w: "Police Officer", d: 1, c: ["keeps the peace", "badge"] },
    { w: "Dentist", d: 1, c: ["checks teeth", "drill and mirror"] },
    { w: "Lawyer", d: 1, c: ["argues in court", "legal briefs"] },
    { w: "Engineer", d: 1, c: ["designs and builds", "calculations"] },
    { w: "Architect", d: 1, c: ["draws buildings", "blueprints"] },
    { w: "Farmer", d: 1, c: ["works the fields", "harvests crops"] },
    { w: "Photographer", d: 1, c: ["captures moments", "lens and light"] },
    { w: "Journalist", d: 1, c: ["chases the story", "byline"] },
    { w: "Nurse", d: 1, c: ["cares for patients", "hospital shifts"] },
    { w: "Electrician", d: 2, c: ["wires buildings", "deals with currents"] },
    { w: "Plumber", d: 2, c: ["fixes pipes", "wrench and drain"] },
    { w: "Astronaut", d: 1, c: ["travels beyond Earth", "space suit"] },
    { w: "Musician", d: 1, c: ["performs on stage", "plays an instrument"] },
    { w: "Actor", d: 1, c: ["performs a role", "on set"] },
    { w: "Scientist", d: 1, c: ["runs experiments", "lab coat"] },
    { w: "Barber", d: 1, c: ["cuts hair", "clippers and chair"] },
    { w: "Carpenter", d: 2, c: ["works with wood", "hammer and saw"] },
    { w: "Gardener", d: 1, c: ["tends plants", "green thumb"] },
    { w: "Lifeguard", d: 2, c: ["watches the pool", "whistle"] },
    { w: "Mechanic", d: 1, c: ["fixes engines", "under the hood"] },
    { w: "Pharmacist", d: 2, c: ["dispenses medicine", "counts pills"] },
    { w: "Judge", d: 2, c: ["hears the case", "gavel"] },
    { w: "Translator", d: 2, c: ["bridges languages", "converts meaning"] },
    { w: "Veterinarian", d: 2, c: ["treats animals", "clinic for pets"] },
    { w: "Waiter", d: 1, c: ["takes orders", "carries the tray"] },
  ],
  Sports: [
    { w: "Soccer", d: 1, c: ["world's game", "eleven a side"] },
    { w: "Basketball", d: 1, c: ["hoops and dribbles", "slam dunk"] },
    { w: "Tennis", d: 1, c: ["rackets and nets", "Wimbledon"] },
    { w: "Swimming", d: 1, c: ["strokes in water", "Olympic lanes"] },
    { w: "Cricket", d: 1, c: ["wickets and overs", "bat and ball"] },
    { w: "Baseball", d: 1, c: ["home runs", "diamond field"] },
    { w: "Golf", d: 1, c: ["clubs and greens", "hole in one"] },
    { w: "Boxing", d: 1, c: ["gloves in a ring", "knockout"] },
    { w: "Volleyball", d: 1, c: ["net and spikes", "beach version"] },
    { w: "Rugby", d: 1, c: ["oval ball and tackles", "scrum"] },
    { w: "Badminton", d: 1, c: ["shuttlecock", "light rackets"] },
    { w: "Table Tennis", d: 1, c: ["paddles and tiny ball", "ping pong"] },
    { w: "Marathon", d: 1, c: ["26.2 miles", "endurance race"] },
    { w: "Gymnastics", d: 2, c: ["flips and balance beams", "Olympic grace"] },
    { w: "Surfing", d: 1, c: ["rides waves", "board and ocean"] },
    { w: "Skiing", d: 1, c: ["down the slopes", "poles and snow"] },
    { w: "Ice Hockey", d: 1, c: ["skates and a puck", "Stanley Cup"] },
    { w: "Formula 1", d: 2, c: ["fastest cars on a circuit", "Grand Prix"] },
    { w: "Cycling", d: 1, c: ["two wheels and pedals", "Tour de France"] },
    { w: "Archery", d: 2, c: ["bows and targets", "bullseye"] },
    { w: "Fencing", d: 2, c: ["swords and masks", "parry and thrust"] },
    { w: "Rowing", d: 2, c: ["oars in sync", "eight-person shell"] },
    { w: "Wrestling", d: 2, c: ["grappling on a mat", "takedowns"] },
    { w: "Skateboarding", d: 1, c: ["board and tricks", "ollie"] },
    { w: "Climbing", d: 2, c: ["ropes and walls", "summit"] },
    { w: "Darts", d: 2, c: ["flight and board", "checkout"] },
    { w: "Bowling", d: 1, c: ["lanes and pins", "strike"] },
    { w: "Karate", d: 2, c: ["martial arts strikes", "belt ranks"] },
    { w: "Sailing", d: 2, c: ["wind in the sails", "regatta"] },
    { w: "Polo", d: 3, c: ["horses and mallets", "field sport"] },
  ],
  Vehicles: [
    { w: "Car", d: 1, c: ["four wheels and a wheel", "garage and highway"] },
    { w: "Bicycle", d: 1, c: ["two wheels and pedals", "no engine needed"] },
    { w: "Airplane", d: 1, c: ["wings in the sky", "airport and runway"] },
    { w: "Train", d: 1, c: ["rails and cars", "station platform"] },
    { w: "Boat", d: 1, c: ["floats on water", "dock and waves"] },
    { w: "Motorcycle", d: 1, c: ["two wheels, engine roar", "leather jacket"] },
    { w: "Bus", d: 1, c: ["many passengers", "stops and schedule"] },
    { w: "Helicopter", d: 1, c: ["spinning blades", "hovers"] },
    { w: "Submarine", d: 2, c: ["dives underwater", "periscope"] },
    { w: "Truck", d: 1, c: ["carries cargo", "big rig"] },
    { w: "Taxi", d: 1, c: ["metered ride", "yellow cab"] },
    { w: "Tram", d: 2, c: ["street rails", "electric city car"] },
    { w: "Scooter", d: 1, c: ["small and zippy", "kick or electric"] },
    { w: "Rocket", d: 1, c: ["leaves the atmosphere", "launch pad"] },
    { w: "Hot air balloon", d: 2, c: ["basket under a bubble", "drifts with wind"] },
    { w: "Yacht", d: 2, c: ["luxury on water", "marina"] },
    { w: "Skateboard", d: 1, c: ["deck and trucks", "kickflip"] },
    { w: "Ambulance", d: 1, c: ["siren and stretcher", "emergency"] },
    { w: "Fire truck", d: 1, c: ["ladder and hose", "red and loud"] },
    { w: "Tractor", d: 1, c: ["plows a field", "big rear wheels"] },
    { w: "Bulldozer", d: 2, c: ["pushes earth", "heavy blade"] },
    { w: "Jet ski", d: 2, c: ["fast on water", "handlebars"] },
    { w: "Ferry", d: 2, c: ["crosses the harbor", "car decks"] },
    { w: "Glider", d: 3, c: ["rides thermals", "towed to the sky"] },
    { w: "Hovercraft", d: 3, c: ["rides on air", "skirt and fan"] },
    { w: "Limousine", d: 2, c: ["long luxury ride", "prom night"] },
    { w: "Snowmobile", d: 2, c: ["tracks in snow", "skis and engine"] },
    { w: "Tank", d: 2, c: ["armored and tracked", "military"] },
    { w: "Canoe", d: 2, c: ["paddle-powered", "narrow hull"] },
    { w: "Space shuttle", d: 2, c: ["orbits and lands", "NASA"] },
  ],
  Fruits: [
    { w: "Apple", d: 1, c: ["crisp and red", "keeps the doctor away"] },
    { w: "Banana", d: 1, c: ["peels and curves", "monkey favorite"] },
    { w: "Orange", d: 1, c: ["citrus and round", "juice at breakfast"] },
    { w: "Strawberry", d: 1, c: ["seeds on the outside", "red and sweet"] },
    { w: "Mango", d: 1, c: ["tropical and golden", "sticky sweet"] },
    { w: "Pineapple", d: 1, c: ["spiky crown", "tropical tart"] },
    { w: "Watermelon", d: 1, c: ["green rind, red inside", "summer picnic"] },
    { w: "Grapes", d: 1, c: ["bunch on a vine", "wine source"] },
    { w: "Cherry", d: 1, c: ["pair on a stem", "bright red"] },
    { w: "Lemon", d: 1, c: ["sour and yellow", "goes in tea"] },
    { w: "Peach", d: 2, c: ["fuzzy skin", "stone inside"] },
    { w: "Pear", d: 1, c: ["bell-shaped", "green and juicy"] },
    { w: "Kiwi", d: 2, c: ["fuzzy brown skin", "green with tiny seeds"] },
    { w: "Coconut", d: 1, c: ["hard shell", "tropical water inside"] },
    { w: "Blueberry", d: 2, c: ["tiny and blue", "muffin favorite"] },
    { w: "Raspberry", d: 2, c: ["bumpy red clusters", "tart and sweet"] },
    { w: "Papaya", d: 2, c: ["orange flesh", "tropical seeds"] },
    { w: "Pomegranate", d: 2, c: ["jeweled seeds", "deep red"] },
    { w: "Avocado", d: 1, c: ["creamy green", "toast topping"] },
    { w: "Fig", d: 3, c: ["soft and seedy", "Mediterranean"] },
    { w: "Plum", d: 2, c: ["smooth purple", "stone fruit"] },
    { w: "Apricot", d: 2, c: ["small and golden", "dried version"] },
    { w: "Lime", d: 2, c: ["green citrus", "cocktail garnish"] },
    { w: "Grapefruit", d: 2, c: ["big citrus", "pink and bitter"] },
    { w: "Lychee", d: 3, c: ["rough shell", "sweet translucent flesh"] },
    { w: "Dragon fruit", d: 3, c: ["pink spiky skin", "white speckled inside"] },
    { w: "Passion fruit", d: 3, c: ["wrinkled purple", "tart seeds"] },
    { w: "Guava", d: 3, c: ["tropical and seedy", "pink inside"] },
    { w: "Cantaloupe", d: 2, c: ["orange melon", "netted rind"] },
    { w: "Cranberry", d: 2, c: ["tart little red", "Thanksgiving sauce"] },
  ],
  Vegetables: [
    { w: "Carrot", d: 1, c: ["orange and crunchy", "rabbit favorite"] },
    { w: "Broccoli", d: 1, c: ["green florets", "tree-like"] },
    { w: "Potato", d: 1, c: ["starchy tuber", "fries and mash"] },
    { w: "Onion", d: 1, c: ["layers and tears", "savory base"] },
    { w: "Tomato", d: 1, c: ["red and juicy", "salad staple"] },
    { w: "Cucumber", d: 1, c: ["green and crisp", "pickle source"] },
    { w: "Spinach", d: 1, c: ["leafy green", "Popeye's fuel"] },
    { w: "Pumpkin", d: 1, c: ["orange and round", "carved in autumn"] },
    { w: "Cauliflower", d: 2, c: ["white florets", "rice substitute"] },
    { w: "Bell pepper", d: 2, c: ["crunchy and colorful", "stuffed favorite"] },
    { w: "Cabbage", d: 2, c: ["layered leaves", "coleslaw base"] },
    { w: "Peas", d: 2, c: ["little green spheres", "pod family"] },
    { w: "Corn", d: 1, c: ["kernels on a cob", "popcorn source"] },
    { w: "Eggplant", d: 2, c: ["purple and glossy", "parmesan favorite"] },
    { w: "Lettuce", d: 1, c: ["leafy salad base", "crisp head"] },
    { w: "Mushroom", d: 2, c: ["fungus among us", "pizza topping"] },
    { w: "Beetroot", d: 2, c: ["deep red root", "turns everything pink"] },
    { w: "Radish", d: 2, c: ["small and peppery", "red and white"] },
    { w: "Asparagus", d: 2, c: ["spears in a bundle", "spring vegetable"] },
    { w: "Celery", d: 2, c: ["crunchy stalks", "peanut butter log"] },
    { w: "Garlic", d: 2, c: ["pungent cloves", "vampire repellent"] },
    { w: "Ginger", d: 2, c: ["knobby root", "spicy and warm"] },
    { w: "Zucchini", d: 2, c: ["green summer squash", "bread favorite"] },
    { w: "Sweet potato", d: 2, c: ["orange tuber", "marshmallow casserole"] },
    { w: "Green beans", d: 2, c: ["long and snappy", "casserole classic"] },
    { w: "Kale", d: 3, c: ["curly dark leaves", "smoothie green"] },
    { w: "Leek", d: 3, c: ["tall onion cousin", "soup base"] },
    { w: "Turnip", d: 3, c: ["purple and white root", "root cellar"] },
    { w: "Artichoke", d: 3, c: ["layered leaves", "dip favorite"] },
    { w: "Brussels sprout", d: 3, c: ["tiny cabbage lookalikes", "roasted favorite"] },
  ],
};

export const CATEGORIES: readonly string[] = Object.keys(WORD_BANK);

/* Generic category bluffs. Imposters only know the category, so their clues
   sound like the category without proving they know the exact word. */
export const CATEGORY_BLUFF: Record<string, string[]> = {
    Animals: ["it's an animal", "something in nature", "you might see it at a zoo", "it moves around", "a living creature", "common in the wild", "it has a habitat", "one of the classics"],
    Countries: ["it's a place", "somewhere on a map", "a nation", "people live there", "you might travel there", "it has a capital", "a well-known country", "far from here"],
    Cities: ["it's a city", "a busy place", "you could visit", "lots of people", "on a map somewhere", "a famous spot", "streets and buildings", "a travel stop"],
    "Famous People": ["a famous person", "known around the world", "in the history books", "people admire them", "a household name", "from another era", "they did something big", "you have heard of them"],
    Movies: ["a movie", "you have probably seen it", "a big screen classic", "popcorn material", "a famous scene", "from Hollywood", "a well-known title", "people quote it"],
    Music: ["music", "you have heard them", "a famous sound", "on the radio", "a stage performer", "a well-known act", "people sing along", "a classic playlist"],
    Professions: ["a job", "someone who works", "you might meet one", "a profession", "they help people", "trained for it", "a workplace role", "a common career"],
    Sports: ["a sport", "played for fun", "you might watch it", "there is a winner", "athletes compete", "rules and a field", "a popular game", "people cheer"],
    Vehicles: ["a vehicle", "it moves you", "you might ride in it", "wheels or wings", "on the road or sky", "a way to travel", "it has a driver", "common transport"],
    Fruits: ["a fruit", "something sweet", "you might eat it", "grows on a plant", "a healthy snack", "often in a bowl", "juicy and fresh", "a market favorite"],
    Vegetables: ["a vegetable", "something healthy", "you might eat it", "grows in a garden", "often cooked", "a dinner side", "fresh from the market", "a plant part"],
};

/* Safe bluffs: category-flavored but not tied to the hidden word. A clever
   imposter uses these to sound plausible without echoing a generic excuse. */
export const SAFE_BLUFF: Record<string, string[]> = {
    Animals: ["four legs maybe", "varies by region", "ask a child"],
    Countries: ["has a border", "different hemisphere", "check the globe"],
    Cities: ["worth a walk", "has neighborhoods", "bring a camera"],
    "Famous People": ["left a mark", "from a different time", "worth a statue"],
    Movies: ["worth a rewatch", "grab snacks", "has a poster"],
    Music: ["has a beat", "one good chorus", "turn it up"],
    Professions: ["uses tools", "early mornings", "needs training"],
    Sports: ["needs practice", "there's a score", "bring a friend"],
    Vehicles: ["gets you there", "needs fuel", "has a seat"],
    Fruits: ["good in season", "you'd peel it maybe", "try one chilled"],
    Vegetables: ["try it roasted", "needs seasoning", "good in soup"],
};

/* ------------------------------- campaign -------------------------------- */

export type Mod = "humanImposter" | "noDiscussion" | "sharpBots" | "sloppyBots";

/** One handcrafted match setup (also the shape of generated endless levels). */
export interface CampaignLevel {
  id: number;
  name: string;
  botCount: number;
  botSkill: number;
  imposterCount: number;
  categoryPool: string[];
  clueRounds: number;
  discussionSec: number;
  mods: Mod[];
  endless?: boolean;
}

export function cloneLevel(level: CampaignLevel): CampaignLevel {
  return { ...level, categoryPool: level.categoryPool.slice(), mods: level.mods.slice() };
}

/* ---------------------------- seeded helpers ----------------------------- */

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Legacy mulberry32 generator: deterministic bot and setup choices. */
export function mulberry32(seed: number): Random {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], rng: Random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

export function pickFrom<T>(rng: Random, items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

export function seedFor(n: number): number {
  return (Math.imul(n >>> 0, 2654435761) ^ 0x9e3779b9) >>> 0;
}

/* ------------------------------- match types ----------------------------- */

export interface ImposterPlayer {
  id: number;
  name: string;
  human: boolean;
  imposter: boolean;
  alive: boolean;
}

export type ClueKind = "specific" | "generic" | "neutral";

export interface Clue {
  playerId: number;
  kind: ClueKind;
  text: string;
  round: number;
}

export interface ClueInput {
  playerId: number;
  kind: ClueKind;
  text: string;
  round?: number;
}

export interface VoteHistoryEntry {
  round: number;
  ejected: number;
  imposter: boolean;
}

export type Outcome = "crew" | "imposters";

export interface ImposterGame {
  level: CampaignLevel;
  seed: number;
  rng: Random;
  category: string;
  word: string;
  wordClues: string[];
  players: ImposterPlayer[];
  imposterCount: number;
  humanImposter: boolean;
  round: number;
  clueRound: number;
  clues: Clue[];
  usedTexts: string[];
  ejected: number[];
  voteHistory: VoteHistoryEntry[];
  outcome: Outcome | null;
  winReason: string;
  pendingGuess: number;
  cheated: boolean;
}

export function humanPlayer(game: ImposterGame): ImposterPlayer {
  const player = game.players[0];
  if (!player) throw new Error("Imposter game has no human player");
  return player;
}

export function playerName(game: ImposterGame, id: number): string {
  return game.players[id]?.name ?? "?";
}

export function latestClue(game: ImposterGame, id: number): string {
  const list = game.clues.filter((clue) => clue.playerId === id);
  const last = list[list.length - 1];
  return last ? last.text : "";
}

/* ------------------------------ level words ------------------------------ */

export function wordTierForLevel(level: CampaignLevel): number {
  const n = level.id || 1;
  const scaled = n <= CAMPAIGN_LEVELS ? n : CAMPAIGN_LEVELS + Math.min(60, n - CAMPAIGN_LEVELS);
  return Math.min(3, 1 + Math.floor((scaled - 1) / 34));
}

export function wordsForTier(category: string, tier: number): readonly WordEntry[] {
  const all = WORD_BANK[category] ?? [];
  const exact = all.filter((entry) => entry.d === tier);
  if (exact.length >= 6) return exact;
  const below = all.filter((entry) => entry.d <= tier);
  return below.length ? below : all;
}

/* -------------------------------- engine --------------------------------- */

export function createGame(level: CampaignLevel, seed: number = level.id): ImposterGame {
  const rng = mulberry32(seedFor(seed));
  const pool = level.categoryPool.length ? level.categoryPool : CATEGORIES;
  const category = pickFrom(rng, pool) ?? CATEGORIES[0] ?? "Animals";
  const entries = wordsForTier(category, wordTierForLevel(level));
  const wordEntry = pickFrom(rng, entries) ?? entries[0] ?? { w: "Mystery", d: 1, c: [] };

  const players: ImposterPlayer[] = [
    { id: 0, name: "You", human: true, imposter: false, alive: true },
  ];
  const names = seededShuffle(BOT_NAMES, rng).slice(0, Math.max(0, level.botCount));
  names.forEach((name, index) => {
    players.push({ id: index + 1, name, human: false, imposter: false, alive: true });
  });

  const imposterCount = Math.min(level.imposterCount, Math.max(1, Math.floor((players.length - 1) / 3)));
  const humanImposter = level.mods.includes("humanImposter") && imposterCount > 0;
  const human = players[0];
  if (humanImposter && human) human.imposter = true;

  const botOrder = seededShuffle(players.slice(1), rng);
  for (let index = 0; index < imposterCount - (humanImposter ? 1 : 0); index += 1) {
    const bot = botOrder[index];
    if (bot) bot.imposter = true;
  }

  return {
    level,
    seed,
    rng,
    category,
    word: wordEntry.w,
    wordClues: wordEntry.c.slice(),
    players,
    imposterCount,
    humanImposter,
    round: 1,
    clueRound: 1,
    clues: [],
    usedTexts: [],
    ejected: [],
    voteHistory: [],
    outcome: null,
    winReason: "",
    pendingGuess: 0,
    cheated: false,
  };
}

export function remainingImposters(game: ImposterGame): number {
  return game.players.filter((player) => player.alive && player.imposter).length;
}

export function categoryBluff(game: ImposterGame): string {
  const pool = CATEGORY_BLUFF[game.category] ?? [];
  const unused = pool.filter((text) => !game.usedTexts.includes(text));
  return pickFrom(game.rng, unused.length ? unused : pool) ?? "";
}

export function makeBotClue(game: ImposterGame, player: ImposterPlayer): Clue {
  if (player.imposter) {
    return { playerId: player.id, kind: "generic", text: categoryBluff(game), round: game.clueRound };
  }
  const specificProb = clamp(0.62 + 0.035 * game.level.botSkill, 0.5, 0.97);
  if (game.rng() < specificProb) {
    const length = Math.max(1, game.wordClues.length);
    const index = (game.clueRound - 1) % length;
    let text = game.wordClues[index] ?? game.wordClues[0] ?? "";
    if (game.usedTexts.includes(text)) text = game.wordClues[(index + 1) % length] ?? text;
    return { playerId: player.id, kind: "specific", text, round: game.clueRound };
  }
  return { playerId: player.id, kind: "generic", text: categoryBluff(game), round: game.clueRound };
}

export function addClue(game: ImposterGame, clue: ClueInput): Clue {
  const entry: Clue = { ...clue, round: clue.round ?? game.clueRound };
  game.clues.push(entry);
  if (!game.usedTexts.includes(entry.text)) game.usedTexts.push(entry.text);
  return entry;
}

export function fillBotClues(game: ImposterGame): void {
  for (const player of game.players) {
    if (player.alive && !player.human) addClue(game, makeBotClue(game, player));
  }
}

/* Human clues are free text: compare their words with the stored word clues
   and the generic category bluffs to decide whether the table reads them as
   specific, generic or neutral. */
const STOPWORDS = new Set([
  "the",
  "and",
  "with",
  "from",
  "that",
  "this",
  "its",
  "for",
  "you",
  "your",
  "are",
  "was",
  "has",
  "have",
  "a",
  "an",
  "of",
  "in",
  "on",
  "at",
  "to",
  "or",
  "is",
  "it",
]);

export function tokensOf(text: string): string[] {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

export function classifyClue(text: string, game: ImposterGame): ClueKind {
  const tokens = tokensOf(text);
  const wordTokens = new Set(tokensOf([game.word, ...game.wordClues].join(" ")));
  const genericTokens = new Set(tokensOf((CATEGORY_BLUFF[game.category] ?? []).join(" ")));
  let wordHits = 0;
  let genericHits = 0;
  for (const token of tokens) {
    if (wordTokens.has(token)) wordHits += 1;
    if (genericTokens.has(token)) genericHits += 1;
  }
  if (wordHits > genericHits) return "specific";
  if (genericHits > wordHits) return "generic";
  return "neutral";
}

export function clueWordCount(text: string): number {
  return String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function clueProblem(text: string, game: ImposterGame): string {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "Write a clue first.";
  if (clueWordCount(trimmed) > 3) return "Keep it to 3 words or fewer.";
  const human = humanPlayer(game);
  if (!human.imposter) {
    const clueTokens = trimmed.toLowerCase().split(/\s+/);
    const wordParts = game.word
      .toLowerCase()
      .split(/\s+/)
      .filter((part) => part.length >= 2);
    if (wordParts.some((part) => clueTokens.includes(part))) {
      return "Do not use the secret word or part of it.";
    }
  }
  if (game.usedTexts.some((used) => used.toLowerCase() === trimmed.toLowerCase())) {
    return "That clue was already used.";
  }
  return "";
}

export function suspicionScores(game: ImposterGame): Record<number, number> {
  const scores: Record<number, number> = {};
  for (const player of game.players) if (player.alive) scores[player.id] = 0;
  const seen = new Set<string>();
  for (const clue of game.clues) {
    const base = clue.kind === "generic" ? 2 : clue.kind === "specific" ? -0.6 : 0.6;
    scores[clue.playerId] = (scores[clue.playerId] ?? 0) + base;
    if (seen.has(clue.text.toLowerCase())) scores[clue.playerId] = (scores[clue.playerId] ?? 0) + 1.5;
    seen.add(clue.text.toLowerCase());
  }
  return scores;
}

export function topByScore(
  game: ImposterGame,
  scores: Record<number, number>,
  excludeId: number,
): ImposterPlayer | null {
  const candidates = game.players.filter((player) => player.alive && player.id !== excludeId);
  if (!candidates.length) return null;
  const max = Math.max(...candidates.map((player) => scores[player.id] ?? 0));
  return pickFrom(game.rng, candidates.filter((player) => (scores[player.id] ?? 0) === max)) ?? null;
}

export function topImposterByScore(
  game: ImposterGame,
  scores: Record<number, number>,
): ImposterPlayer | null {
  const imposters = game.players.filter((player) => player.alive && player.imposter);
  if (!imposters.length) return null;
  const max = Math.max(...imposters.map((player) => scores[player.id] ?? 0));
  return pickFrom(game.rng, imposters.filter((player) => (scores[player.id] ?? 0) === max)) ?? null;
}

export function botSkillValue(game: ImposterGame): number {
  let skill = game.level.botSkill;
  if (game.level.mods.includes("sharpBots")) skill += 1;
  if (game.level.mods.includes("sloppyBots")) skill -= 1;
  return clamp(skill, 1, 10);
}

export function botVote(
  game: ImposterGame,
  player: ImposterPlayer,
  scores: Record<number, number>,
): number | null {
  const alive = game.players.filter((entry) => entry.alive);
  if (player.imposter) {
    const crew = alive
      .filter((entry) => !entry.imposter && entry.id !== player.id)
      .sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
    const target = crew[0] ?? alive.find((entry) => entry.id !== player.id);
    return target ? target.id : null;
  }
  const skill = botSkillValue(game);
  const accuracy = clamp(0.2 + 0.085 * skill, 0.22, 0.97);
  const imposter = topImposterByScore(game, scores);
  const top = topByScore(game, scores, player.id);
  if (imposter && game.rng() < accuracy) return imposter.id;
  if (top) return top.id;
  const others = alive.filter((entry) => entry.id !== player.id);
  const fallback = pickFrom(game.rng, others);
  return fallback ? fallback.id : null;
}

export function collectBotVotes(
  game: ImposterGame,
  scores: Record<number, number>,
): Record<number, number | null> {
  const votes: Record<number, number | null> = {};
  for (const player of game.players) {
    if (player.alive && !player.human) votes[player.id] = botVote(game, player, scores);
  }
  return votes;
}

export interface VoteTally {
  counts: Record<number, number>;
  max: number;
  tied: number[];
}

export function tallyVotes(
  votes: Record<number, number | null>,
  alive: readonly ImposterPlayer[],
): VoteTally {
  const counts: Record<number, number> = {};
  for (const player of alive) counts[player.id] = 0;
  for (const target of Object.values(votes)) {
    if (target != null && counts[target] !== undefined) counts[target] += 1;
  }
  const max = Math.max(0, ...Object.values(counts));
  const tied = Object.keys(counts)
    .filter((id) => counts[Number(id)] === max)
    .map(Number);
  return { counts, max, tied };
}

export function botRunoffVote(
  game: ImposterGame,
  player: ImposterPlayer,
  candidates: readonly number[],
  scores: Record<number, number>,
): number | null {
  const options = candidates.filter((id) => id !== player.id);
  if (!options.length) return candidates[0] ?? null;
  if (player.imposter) {
    const crew = options.find((id) => !game.players[id]?.imposter);
    return crew ?? options[0] ?? null;
  }
  const skill = botSkillValue(game);
  const imposterOptions = options.filter((id) => game.players[id]?.imposter);
  const top = options.slice().sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0))[0];
  if (imposterOptions.length && game.rng() < clamp(0.18 + 0.07 * skill, 0.2, 0.95)) {
    return imposterOptions[0] ?? null;
  }
  return top ?? null;
}

export function runoffVotes(
  game: ImposterGame,
  candidates: readonly number[],
  humanTarget: number | null,
  scores: Record<number, number>,
): Record<number, number | null> {
  const votes: Record<number, number | null> = {};
  for (const player of game.players) {
    if (player.alive && !player.human) votes[player.id] = botRunoffVote(game, player, candidates, scores);
  }
  if (game.players[0]?.alive && humanTarget != null) votes[0] = humanTarget;
  return votes;
}

export function ejectPlayer(game: ImposterGame, id: number): ImposterPlayer | null {
  const player = game.players[id];
  if (!player) return null;
  player.alive = false;
  game.ejected.push(id);
  return player;
}

export interface BotGuessResult {
  correct: boolean;
  guess: string;
}

export function resolveBotGuess(game: ImposterGame): BotGuessResult {
  const chance = clamp(0.02 + 0.012 * game.level.botSkill, 0.02, 0.16);
  const correct = game.rng() < chance;
  if (correct) {
    game.outcome = "imposters";
    game.winReason = "lastGuess";
  } else if (remainingImposters(game) === 0) {
    game.outcome = "crew";
    game.winReason = "caught";
  } else {
    nextRound(game);
  }
  return { correct, guess: game.word };
}

export interface EjectionResult {
  ejected: ImposterPlayer;
  needsGuess: boolean;
  guess?: BotGuessResult;
}

export function resolveEjection(game: ImposterGame, id: number): EjectionResult | null {
  const player = ejectPlayer(game, id);
  if (!player) return null;
  game.voteHistory.push({ round: game.round, ejected: id, imposter: player.imposter });
  if (!player.imposter) {
    game.outcome = "imposters";
    game.winReason = "innocent";
    return { ejected: player, needsGuess: false };
  }
  if (player.human) {
    game.pendingGuess = id;
    return { ejected: player, needsGuess: true };
  }
  return { ejected: player, needsGuess: false, guess: resolveBotGuess(game) };
}

export function nextRound(game: ImposterGame): void {
  game.round += 1;
  game.clueRound = 1;
  game.clues = [];
}

export function normalizeGuess(text: string): string {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function submitHumanGuess(game: ImposterGame, text: string): boolean {
  const correct = normalizeGuess(text) === normalizeGuess(game.word);
  game.pendingGuess = 0;
  if (correct) {
    game.outcome = "imposters";
    game.winReason = "lastGuess";
  } else if (remainingImposters(game) === 0) {
    game.outcome = "crew";
    game.winReason = "caught";
  } else {
    nextRound(game);
  }
  return correct;
}

export function humanCrewTarget(game: ImposterGame, scores: Record<number, number>): number | null {
  const top = topByScore(game, scores, 0);
  if (top) return top.id;
  const others = game.players.filter((player) => player.alive && !player.human);
  return others.length ? (others[0]?.id ?? null) : null;
}

export function humanImposterTarget(game: ImposterGame, scores: Record<number, number>): number | null {
  const crew = game.players
    .filter((player) => player.alive && !player.imposter && !player.human)
    .sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  if (crew.length) return crew[0]?.id ?? null;
  const others = game.players.filter((player) => player.alive && !player.human);
  return others.length ? (others[0]?.id ?? null) : null;
}

export function chooseHumanRunoff(
  game: ImposterGame,
  candidates: readonly number[],
  scores: Record<number, number>,
): number | null {
  const options = candidates.filter((id) => id !== 0);
  if (!options.length) return null;
  const human = humanPlayer(game);
  if (!human.imposter) {
    const imposter = options.find((id) => game.players[id]?.imposter);
    if (imposter !== undefined) return imposter;
  } else {
    const crew = options.find((id) => !game.players[id]?.imposter);
    if (crew !== undefined) return crew;
  }
  return options.slice().sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0))[0] ?? null;
}

export function humanWon(game: ImposterGame): boolean {
  if (!game.outcome) return false;
  return humanPlayer(game).imposter ? game.outcome === "imposters" : game.outcome === "crew";
}

/* ------------------------------ discussions ------------------------------ */

export interface DiscussionLine {
  name: string;
  text: string;
}

/** Bot table talk derived from suspicion, ported from the legacy discussion. */
export function discussionLines(game: ImposterGame): DiscussionLine[] {
  const scores = suspicionScores(game);
  let top: ImposterPlayer | null = null;
  let best = Number.NEGATIVE_INFINITY;
  for (const player of game.players) {
    if (!player.alive) continue;
    const score = scores[player.id] ?? 0;
    if (score > best) {
      best = score;
      top = player;
    }
  }

  const lines: DiscussionLine[] = [];
  const bots = game.players.filter((player) => player.alive && !player.human).slice(0, 6);
  for (const bot of bots) {
    if (bot.imposter) {
      const crew = game.players.filter((player) => player.alive && !player.imposter && player.id !== bot.id);
      const target = crew[bot.id % Math.max(1, crew.length)];
      const jab = target
        ? target.human
          ? "You sounded very sure of yourself."
          : `${target.name} sounded very sure of themselves.`
        : "I have nothing yet.";
      lines.push({ name: bot.name, text: jab });
    } else if (top) {
      const read = top.human ? "Your clue felt a little thin." : `${top.name}'s clue felt a little thin.`;
      lines.push({ name: bot.name, text: top.id === bot.id ? "I stand by my clue." : read });
    }
  }
  if (!lines.length) lines.push({ name: "", text: "The table is quiet..." });
  return lines;
}

/* -------------------------------- hints ---------------------------------- */

export interface ClueOption {
  text: string;
  kind: ClueKind;
}

export function genericSuggestion(game: ImposterGame): string {
  const pool = CATEGORY_BLUFF[game.category] ?? [];
  return pool.find((text) => !game.usedTexts.includes(text)) ?? pool[0] ?? "";
}

/** Suggested clues for the human, ported from the legacy clue options. */
export function clueOptions(game: ImposterGame): ClueOption[] {
  const me = humanPlayer(game);
  const options: ClueOption[] = [];
  if (me.imposter) {
    const safe = SAFE_BLUFF[game.category] ?? ["depends on the day"];
    const first = safe[(game.clueRound - 1) % safe.length] ?? "";
    const second = safe[game.clueRound % safe.length] ?? "";
    options.push({ text: first, kind: classifyClue(first, game) });
    options.push({ text: second, kind: classifyClue(second, game) });
    options.push({ text: genericSuggestion(game), kind: "generic" });
  } else {
    const length = Math.max(1, game.wordClues.length);
    const index = (game.clueRound - 1) % length;
    options.push({ text: game.wordClues[index] ?? "", kind: "specific" });
    options.push({ text: game.wordClues[(index + 1) % length] ?? "", kind: "specific" });
    options.push({ text: genericSuggestion(game), kind: "generic" });
  }
  return options.filter(
    (option, index, list) =>
      Boolean(option.text) &&
      !game.usedTexts.includes(option.text) &&
      list.findIndex((other) => other.text === option.text) === index,
  );
}

/* --------------------------- reference simulation ------------------------- */

export interface SimulationResult {
  outcome: Outcome;
  humanWon: boolean;
  rounds: number;
  reason: string;
}

/**
 * Reference simulation used by the campaign fairness check. The human plays
 * the best available deduction: crew votes the most suspicious player,
 * imposters frame the most suspicious crew, and a caught human imposter
 * guesses from the number of specific clues heard.
 */
export function simulateReferenceMatch(level: CampaignLevel, seed: number = level.id): SimulationResult {
  const game = createGame(cloneLevel(level), seed);
  const human = humanPlayer(game);
  let guard = 0;

  while (!game.outcome && guard < 8) {
    guard += 1;
    game.clues = [];
    for (let clueRound = 1; clueRound <= game.level.clueRounds; clueRound += 1) {
      game.clueRound = clueRound;
      fillBotClues(game);
      if (human.alive) {
        const safe = SAFE_BLUFF[game.category] ?? ["depends on the day"];
        const bluff = pickFrom(game.rng, safe) ?? "depends on the day";
        const wordClue =
          game.wordClues[(clueRound - 1) % Math.max(1, game.wordClues.length)] ?? bluff;
        const text = human.imposter ? bluff : wordClue;
        addClue(game, {
          playerId: 0,
          kind: human.imposter ? classifyClue(text, game) : "specific",
          text,
        });
      }
    }

    const scores = suspicionScores(game);
    const target = human.alive
      ? human.imposter
        ? humanImposterTarget(game, scores)
        : humanCrewTarget(game, scores)
      : null;
    const votes = collectBotVotes(game, scores);
    if (target != null) votes[0] = target;

    const alive = game.players.filter((player) => player.alive);
    const first = tallyVotes(votes, alive);
    let ejectedId: number | null = first.tied.length === 1 ? (first.tied[0] ?? null) : null;
    if (ejectedId == null) {
      const humanRunoff = human.alive ? chooseHumanRunoff(game, first.tied, scores) : null;
      const second = tallyVotes(runoffVotes(game, first.tied, humanRunoff, scores), alive);
      if (second.tied.length === 1) ejectedId = second.tied[0] ?? null;
      else {
        game.outcome = "imposters";
        game.winReason = "doubleTie";
        break;
      }
    }
    if (ejectedId == null) {
      game.outcome = "imposters";
      game.winReason = "doubleTie";
      break;
    }

    const result = resolveEjection(game, ejectedId);
    if (result?.needsGuess) {
      const specific = game.clues.filter((clue) => clue.kind === "specific").length;
      const chance = clamp(0.2 + 0.1 * specific, 0.2, 0.85);
      if (game.rng() < chance) {
        game.outcome = "imposters";
        game.winReason = "lastGuess";
      } else if (remainingImposters(game) === 0) {
        game.outcome = "crew";
        game.winReason = "caught";
      } else {
        nextRound(game);
      }
      game.pendingGuess = 0;
    }
  }

  if (!game.outcome) game.outcome = "imposters";
  const won = human.imposter ? game.outcome === "imposters" : game.outcome === "crew";
  return { outcome: game.outcome, humanWon: won, rounds: game.round, reason: game.winReason };
}

/** Bot-only continuation when the human is already out of the match. */
export function autoPlayBots(game: ImposterGame): void {
  let guard = 0;
  while (!game.outcome && guard < 8) {
    guard += 1;
    game.clues = [];
    for (let clueRound = 1; clueRound <= game.level.clueRounds; clueRound += 1) {
      game.clueRound = clueRound;
      fillBotClues(game);
    }
    const scores = suspicionScores(game);
    const votes = collectBotVotes(game, scores);
    const alive = game.players.filter((player) => player.alive);
    const first = tallyVotes(votes, alive);
    let ejectedId: number | null = first.tied.length === 1 ? (first.tied[0] ?? null) : null;
    if (ejectedId == null) {
      const second = tallyVotes(runoffVotes(game, first.tied, null, scores), alive);
      if (second.tied.length === 1) ejectedId = second.tied[0] ?? null;
      else {
        game.outcome = "imposters";
        game.winReason = "doubleTie";
        break;
      }
    }
    if (ejectedId == null) {
      game.outcome = "imposters";
      game.winReason = "doubleTie";
      break;
    }
    resolveEjection(game, ejectedId);
  }
  if (!game.outcome) game.outcome = "imposters";
}
