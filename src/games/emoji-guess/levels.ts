/*
 * Campaign data for emoji-guess. Levels 1-100 are the handcrafted cards ported
 * verbatim from Gaming/emoji-guess.js; 101+ is the legacy deterministic endless
 * generator (seeded shuffle of the solvable card pool with shuffled options).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type EmojiGuessCard, isSolvable, shuffleSeeded } from "./logic";

export type EmojiGuessLevel = EmojiGuessCard;

interface LegacyLevel extends EmojiGuessCard {
  id: number;
}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/emoji-guess.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, word: "sunflower", pics: ["sun","flower"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunflower","rainflower","sunlight","moonflower"], answer: "sunflower", explanation: "A sunflower is a tall plant with a large yellow flower head that turns toward the sun." },
  { id: 2, word: "snowman", pics: ["snowflake","person"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowman","rainman","snowfall","iceman"], answer: "snowman", explanation: "A snowman is a figure made of packed snow, usually shaped like a person." },
  { id: 3, word: "rainbow", pics: ["raincloud","arc"], cat: "Nature", question: "What word do these pictograms form?", options: ["rainbow","rainfall","raincoat","sunbow"], answer: "rainbow", explanation: "A rainbow is a colorful arc that appears in the sky when sunlight passes through rain." },
  { id: 4, word: "cupcake", pics: ["cup","cake"], cat: "Food", question: "What word do these pictograms form?", options: ["cupcake","pancake","teacake","cupboard"], answer: "cupcake", explanation: "A cupcake is a small cake baked in a cup-shaped container." },
  { id: 5, word: "starfish", pics: ["star","fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["starfish","sunfish","swordfish","goldfish"], answer: "starfish", explanation: "A starfish is a sea animal with a star-shaped body." },
  { id: 6, word: "doorbell", pics: ["door","bell"], cat: "Things", question: "What word do these pictograms form?", options: ["doorbell","doorknob","doorstop","handbell"], answer: "doorbell", explanation: "A doorbell is a bell or buzzer at a door that visitors press to signal their arrival." },
  { id: 7, word: "keyhole", pics: ["key","hole"], cat: "Things", question: "What word do these pictograms form?", options: ["keyhole","keyring","lockbox","keynote"], answer: "keyhole", explanation: "A keyhole is the hole in a lock where a key is inserted." },
  { id: 8, word: "firefly", pics: ["flame","bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["firefly","housefly","bedbug","firebug"], answer: "firefly", explanation: "A firefly is a beetle that produces light from its body at night." },
  { id: 9, word: "bookworm", pics: ["book","worm"], cat: "Things", question: "What word do these pictograms form?", options: ["bookworm","earthworm","bookcase","hookworm"], answer: "bookworm", explanation: "A bookworm is a person who loves reading books." },
  { id: 10, word: "raincoat", pics: ["raincloud","coat"], cat: "Things", question: "What word do these pictograms form?", options: ["raincoat","rainbow","overcoat","rainfall"], answer: "raincoat", explanation: "A raincoat is a waterproof coat worn to stay dry in the rain." },
  { id: 11, word: "birdhouse", pics: ["bird","house"], cat: "Places", question: "What word do these pictograms form?", options: ["birdhouse","treehouse","lighthouse","firehouse"], answer: "birdhouse", explanation: "A birdhouse is a small shelter made for birds to nest in." },
  { id: 12, word: "pancake", pics: ["pan","cake"], cat: "Food", question: "What word do these pictograms form?", options: ["pancake","cupcake","mooncake","hotcake"], answer: "pancake", explanation: "A pancake is a flat cake made from batter and cooked in a pan." },
  { id: 13, word: "snowball", pics: ["snowflake","ball"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowball","fireball","football","snowfall"], answer: "snowball", explanation: "A snowball is a ball made of packed snow, often thrown in play." },
  { id: 14, word: "bedbug", pics: ["bed","bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["bedbug","firefly","housefly","ladybug"], answer: "bedbug", explanation: "A bedbug is a small insect that can live in beds and bite people." },
  { id: 15, word: "sailboat", pics: ["sail","boat"], cat: "Things", question: "What word do these pictograms form?", options: ["sailboat","houseboat","rowboat","speedboat"], answer: "sailboat", explanation: "A sailboat is a boat propelled by sails using wind power." },
  { id: 16, word: "sunlight", pics: ["sun","bulb"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunlight","moonlight","starlight","sunrise"], answer: "sunlight", explanation: "Sunlight is the natural light that comes from the sun." },
  { id: 17, word: "keyring", pics: ["key","ring"], cat: "Things", question: "What word do these pictograms form?", options: ["keyring","keyhole","earring","ringtone"], answer: "keyring", explanation: "A keyring is a ring that holds keys together." },
  { id: 18, word: "housefly", pics: ["house","bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["housefly","firefly","butterfly","bedbug"], answer: "housefly", explanation: "A housefly is a common fly often found in and around houses." },
  { id: 19, word: "fishbowl", pics: ["fish","bowl"], cat: "Things", question: "What word do these pictograms form?", options: ["fishbowl","dustbowl","fruitbowl","fishpond"], answer: "fishbowl", explanation: "A fishbowl is a round glass bowl used for keeping pet fish." },
  { id: 20, word: "moonlight", pics: ["moon","bulb"], cat: "Nature", question: "What word do these pictograms form?", options: ["moonlight","sunlight","starlight","flashlight"], answer: "moonlight", explanation: "Moonlight is the light reflected from the moon." },
  { id: 21, word: "campfire", pics: ["tent","flame"], cat: "Nature", question: "What word do these pictograms form?", options: ["campfire","bonfire","wildfire","firehouse"], answer: "campfire", explanation: "A campfire is an outdoor fire made at a campsite for warmth or cooking." },
  { id: 22, word: "raindrop", pics: ["raincloud","drop"], cat: "Nature", question: "What word do these pictograms form?", options: ["raindrop","snowdrop","teardrop","dewdrop"], answer: "raindrop", explanation: "A raindrop is a single drop of rain." },
  { id: 23, word: "treehouse", pics: ["pine","house"], cat: "Places", question: "What word do these pictograms form?", options: ["treehouse","birdhouse","lighthouse","houseboat"], answer: "treehouse", explanation: "A treehouse is a small house built among the branches of a tree." },
  { id: 24, word: "pineapple", pics: ["pine","apple"], cat: "Food", question: "What word do these pictograms form?", options: ["pineapple","crabapple","applepie","pinecone"], answer: "pineapple", explanation: "A pineapple is a tropical fruit with sweet yellow flesh and a spiky skin." },
  { id: 25, word: "starlight", pics: ["star","bulb"], cat: "Nature", question: "What word do these pictograms form?", options: ["starlight","sunlight","moonlight","spotlight"], answer: "starlight", explanation: "Starlight is the light that comes from stars." },
  { id: 26, word: "fireball", pics: ["flame","ball"], cat: "Nature", question: "What word do these pictograms form?", options: ["fireball","snowball","football","eyeball"], answer: "fireball", explanation: "A fireball is a ball of fire or a very bright meteor." },
  { id: 27, word: "keyboard", pics: ["key","board"], cat: "Things", question: "What word do these pictograms form?", options: ["keyboard","surfboard","cardboard","clipboard"], answer: "keyboard", explanation: "A keyboard is a set of keys used to type on a computer or typewriter." },
  { id: 28, word: "sunglasses", pics: ["sun","glasses"], cat: "Things", question: "What word do these pictograms form?", options: ["sunglasses","eyeglasses","hourglass","wineglass"], answer: "sunglasses", explanation: "Sunglasses are glasses with dark lenses that protect eyes from sunlight." },
  { id: 29, word: "watermelon", pics: ["drop","melon"], cat: "Food", question: "What word do these pictograms form?", options: ["watermelon","muskmelon","waterfall","waterwheel"], answer: "watermelon", explanation: "A watermelon is a large fruit with green rind, red flesh, and black seeds." },
  { id: 30, word: "lighthouse", pics: ["bulb","house"], cat: "Places", question: "What word do these pictograms form?", options: ["lighthouse","birdhouse","firehouse","treehouse"], answer: "lighthouse", explanation: "A lighthouse is a tower with a bright light that guides ships at sea." },
  { id: 31, word: "earthworm", pics: ["earth","worm"], cat: "Nature", question: "What word do these pictograms form?", options: ["earthworm","bookworm","silkworm","glowworm"], answer: "earthworm", explanation: "An earthworm is a worm that lives in soil and helps improve it." },
  { id: 32, word: "sandcastle", pics: ["dunes","castle"], cat: "Places", question: "What word do these pictograms form?", options: ["sandcastle","sandstone","castle","sandpaper"], answer: "sandcastle", explanation: "A sandcastle is a model castle built out of sand, usually at the beach." },
  { id: 33, word: "snowfall", pics: ["snowflake","falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowfall","rainfall","nightfall","waterfall"], answer: "snowfall", explanation: "Snowfall is the fall of snow from the sky." },
  { id: 34, word: "rainfall", pics: ["raincloud","falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["rainfall","snowfall","waterfall","nightfall"], answer: "rainfall", explanation: "Rainfall is the amount of rain that falls in a place over time." },
  { id: 35, word: "flashlight", pics: ["lightning","bulb"], cat: "Things", question: "What word do these pictograms form?", options: ["flashlight","sunlight","moonlight","spotlight"], answer: "flashlight", explanation: "A flashlight is a small portable electric light held in the hand." },
  { id: 36, word: "swordfish", pics: ["sword","fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["swordfish","starfish","shellfish","sunfish"], answer: "swordfish", explanation: "A swordfish is a large ocean fish with a long, sword-like bill." },
  { id: 37, word: "houseboat", pics: ["house","boat"], cat: "Places", question: "What word do these pictograms form?", options: ["houseboat","sailboat","rowboat","steamboat"], answer: "houseboat", explanation: "A houseboat is a boat designed or adapted to be lived in." },
  { id: 38, word: "pinecone", pics: ["pine","cone"], cat: "Nature", question: "What word do these pictograms form?", options: ["pinecone","pineapple","icecream","snowcone"], answer: "pinecone", explanation: "A pinecone is the woody cone that contains the seeds of a pine tree." },
  { id: 39, word: "waterfall", pics: ["drop","falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["waterfall","rainfall","snowfall","nightfall"], answer: "waterfall", explanation: "A waterfall is water falling from a height, such as over a cliff." },
  { id: 40, word: "flowerbed", pics: ["flower","bed"], cat: "Nature", question: "What word do these pictograms form?", options: ["flowerbed","flowerpot","riverbed","seedbed"], answer: "flowerbed", explanation: "A flowerbed is an area of ground where flowers are grown." },
  { id: 41, word: "surfboard", pics: ["wave","board"], cat: "Things", question: "What word do these pictograms form?", options: ["surfboard","keyboard","cardboard","snowboard"], answer: "surfboard", explanation: "A surfboard is a long board used for riding ocean waves." },
  { id: 42, word: "mooncake", pics: ["moon","cake"], cat: "Food", question: "What word do these pictograms form?", options: ["mooncake","cupcake","pancake","fruitcake"], answer: "mooncake", explanation: "A mooncake is a traditional pastry eaten during the Mid-Autumn Festival." },
  { id: 43, word: "firehouse", pics: ["flame","house"], cat: "Places", question: "What word do these pictograms form?", options: ["firehouse","lighthouse","treehouse","birdhouse"], answer: "firehouse", explanation: "A firehouse is a station where firefighters and fire trucks are based." },
  { id: 44, word: "sunfish", pics: ["sun","fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunfish","starfish","swordfish","shellfish"], answer: "sunfish", explanation: "A sunfish is a large ocean fish known for its round, flat body." },
  { id: 45, word: "bonfire", pics: ["bone","flame"], cat: "Nature", question: "What word do these pictograms form?", options: ["bonfire","campfire","wildfire","gunfire"], answer: "bonfire", explanation: "A bonfire is a large outdoor fire, often for celebration or burning waste." },
  { id: 46, word: "sandpaper", pics: ["dunes","paper"], cat: "Things", question: "What word do these pictograms form?", options: ["sandpaper","newspaper","wallpaper","notepaper"], answer: "sandpaper", explanation: "Sandpaper is paper with a rough surface used for smoothing materials." },
  { id: 47, word: "shellfish", pics: ["shell","fish"], cat: "Nature", question: "What word do these pictograms form?", options: ["shellfish","starfish","swordfish","jellyfish"], answer: "shellfish", explanation: "Shellfish are sea animals with shells, such as clams, crabs, or shrimp." },
  { id: 48, word: "waterwheel", pics: ["drop","wheel"], cat: "Things", question: "What word do these pictograms form?", options: ["waterwheel","pinwheel","cartwheel","steering"], answer: "waterwheel", explanation: "A waterwheel is a large wheel turned by flowing water to power machinery." },
  { id: 49, word: "nightfall", pics: ["moon","falldown"], cat: "Nature", question: "What word do these pictograms form?", options: ["nightfall","waterfall","snowfall","rainfall"], answer: "nightfall", explanation: "Nightfall is the time in the evening when it becomes dark." },
  { id: 50, word: "rockstar", pics: ["stone","star"], cat: "Things", question: "What word do these pictograms form?", options: ["rockstar","superstar","popstar","rockband"], answer: "rockstar", explanation: "A rockstar is a famous rock musician or someone very admired." },
  { id: 51, word: "moonstone", pics: ["moon","stone"], cat: "Things", question: "What word do these pictograms form?", options: ["moonstone","sandstone","gemstone","keystone"], answer: "moonstone", explanation: "Moonstone is a gem that shows a soft, moon-like glow." },
  { id: 52, word: "sandstone", pics: ["dunes","stone"], cat: "Nature", question: "What word do these pictograms form?", options: ["sandstone","moonstone","limestone","gravestone"], answer: "sandstone", explanation: "Sandstone is a rock made of sand grains pressed together over time." },
  { id: 53, word: "snowdrop", pics: ["snowflake","drop"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowdrop","raindrop","teardrop","dewdrop"], answer: "snowdrop", explanation: "A snowdrop is a small white flower that blooms early in spring." },
  { id: 54, word: "earthquake", pics: ["earth","crack"], cat: "Nature", question: "What word do these pictograms form?", options: ["earthquake","heartbreak","landslide","aftershock"], answer: "earthquake", explanation: "An earthquake is a sudden shaking of the ground caused by movement in Earth's crust." },
  { id: 55, word: "horseshoe", pics: ["horse","shoe"], cat: "Things", question: "What word do these pictograms form?", options: ["horseshoe","horseback","snowshoe","shoelace"], answer: "horseshoe", explanation: "A horseshoe is a U-shaped metal plate nailed to a horse's hoof for protection." },
  { id: 56, word: "handbag", pics: ["hand","bag"], cat: "Things", question: "What word do these pictograms form?", options: ["handbag","backpack","sandbag","mailbag"], answer: "handbag", explanation: "A handbag is a small bag carried by hand or on the shoulder." },
  { id: 57, word: "eyeball", pics: ["eye","ball"], cat: "Things", question: "What word do these pictograms form?", options: ["eyeball","fireball","snowball","football"], answer: "eyeball", explanation: "An eyeball is the round part of the eye inside the eye socket." },
  { id: 58, word: "clockwork", pics: ["clock","wheel"], cat: "Things", question: "What word do these pictograms form?", options: ["clockwork","homework","teamwork","network"], answer: "clockwork", explanation: "Clockwork refers to the mechanism of gears and springs inside a clock or mechanical device." },
  { id: 59, word: "mailbox", pics: ["mail","box"], cat: "Things", question: "What word do these pictograms form?", options: ["mailbox","toolbox","sandbox","matchbox"], answer: "mailbox", explanation: "A mailbox is a box where incoming mail is delivered." },
  { id: 60, word: "toothbrush", pics: ["tooth","brush"], cat: "Things", question: "What word do these pictograms form?", options: ["toothbrush","hairbrush","paintbrush","toothpaste"], answer: "toothbrush", explanation: "A toothbrush is a brush used for cleaning teeth." },
  { id: 61, word: "cornbread", pics: ["corn","cake"], cat: "Food", question: "What word do these pictograms form?", options: ["cornbread","shortbread","gingerbread","flatbread"], answer: "cornbread", explanation: "Cornbread is bread made from cornmeal." },
  { id: 62, word: "cowbell", pics: ["cow","bell"], cat: "Things", question: "What word do these pictograms form?", options: ["cowbell","doorbell","dumbbell","bluebell"], answer: "cowbell", explanation: "A cowbell is a bell hung around a cow's neck so its location can be heard." },
  { id: 63, word: "sunhat", pics: ["sun","hat"], cat: "Things", question: "What word do these pictograms form?", options: ["sunhat","cowboy","tophat","helmet"], answer: "sunhat", explanation: "A sunhat is a hat designed to shade the face and head from the sun." },
  { id: 64, word: "heartbeat", pics: ["heart","drum"], cat: "Nature", question: "What word do these pictograms form?", options: ["heartbeat","heartburn","heartwood","heartland"], answer: "heartbeat", explanation: "A heartbeat is the regular pulsing movement of the heart." },
  { id: 65, word: "keystone", pics: ["key","stone"], cat: "Things", question: "What word do these pictograms form?", options: ["keystone","moonstone","sandstone","cobblestone"], answer: "keystone", explanation: "A keystone is the central stone at the top of an arch that holds the other stones in place." },
  { id: 66, word: "footnote", pics: ["foot","note"], cat: "Things", question: "What word do these pictograms form?", options: ["footnote","keynote","banknote","footstep"], answer: "footnote", explanation: "A footnote is a note printed at the bottom of a page giving extra information." },
  { id: 67, word: "backbone", pics: ["back","bone"], cat: "Nature", question: "What word do these pictograms form?", options: ["backbone","wishbone","jawbone","tailbone"], answer: "backbone", explanation: "The backbone is the spine, the column of bones supporting the body." },
  { id: 68, word: "horseback", pics: ["horse","back"], cat: "Things", question: "What word do these pictograms form?", options: ["horseback","horseshoe","drawback","fallback"], answer: "horseback", explanation: "Horseback means on the back of a horse, as in horseback riding." },
  { id: 69, word: "eyedrop", pics: ["eye","drop"], cat: "Things", question: "What word do these pictograms form?", options: ["eyedrop","raindrop","snowdrop","teardrop"], answer: "eyedrop", explanation: "An eyedrop is a drop of liquid medicine put into the eye." },
  { id: 70, word: "handbell", pics: ["hand","bell"], cat: "Things", question: "What word do these pictograms form?", options: ["handbell","doorbell","cowbell","dumbbell"], answer: "handbell", explanation: "A handbell is a bell designed to be rung by hand." },
  { id: 71, word: "sunbeam", pics: ["sun","lightning"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunbeam","moonbeam","sunburn","sunlight"], answer: "sunbeam", explanation: "A sunbeam is a ray of sunlight shining down from the sky." },
  { id: 72, word: "sunburn", pics: ["sun","flame"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunburn","sunbeam","sunrise","sunset"], answer: "sunburn", explanation: "Sunburn is redness and pain of the skin caused by too much sun exposure." },
  { id: 73, word: "bookcase", pics: ["book","box"], cat: "Things", question: "What word do these pictograms form?", options: ["bookcase","bookworm","suitcase","briefcase"], answer: "bookcase", explanation: "A bookcase is a piece of furniture with shelves for holding books." },
  { id: 74, word: "rainbird", pics: ["raincloud","bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["rainbird","bluebird","songbird","blackbird"], answer: "rainbird", explanation: "A rainbird is a bird believed to sing before rain; it can also refer to certain cuckoo species." },
  { id: 75, word: "starboard", pics: ["star","board"], cat: "Things", question: "What word do these pictograms form?", options: ["starboard","surfboard","keyboard","cardboard"], answer: "starboard", explanation: "Starboard is the right-hand side of a ship or aircraft when facing forward." },
  { id: 76, word: "horsefly", pics: ["horse","bug"], cat: "Nature", question: "What word do these pictograms form?", options: ["horsefly","housefly","firefly","butterfly"], answer: "horsefly", explanation: "A horsefly is a large biting fly that often feeds on the blood of horses." },
  { id: 77, word: "snowbird", pics: ["snowflake","bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["snowbird","bluebird","songbird","hummingbird"], answer: "snowbird", explanation: "A snowbird is a person who moves to a warmer place during winter, or a type of bird seen in snow." },
  { id: 78, word: "keynote", pics: ["key","note"], cat: "Things", question: "What word do these pictograms form?", options: ["keynote","footnote","banknote","denote"], answer: "keynote", explanation: "A keynote is the main idea or central theme of a speech or event." },
  { id: 79, word: "bagpipe", pics: ["bag","note"], cat: "Things", question: "What word do these pictograms form?", options: ["bagpipe","windpipe","drainpipe","tailpipe"], answer: "bagpipe", explanation: "A bagpipe is a musical instrument with pipes and a bag that the player squeezes." },
  { id: 80, word: "eyeglass", pics: ["eye","glasses"], cat: "Things", question: "What word do these pictograms form?", options: ["eyeglass","sunglass","hourglass","spyglass"], answer: "eyeglass", explanation: "An eyeglass is a lens for correcting vision, or a single lens worn in front of the eye." },
  { id: 81, word: "moonflower", pics: ["moon","flower"], cat: "Nature", question: "What word do these pictograms form?", options: ["moonflower","sunflower","wallflower","wildflower"], answer: "moonflower", explanation: "A moonflower is a plant with flowers that open in the evening." },
  { id: 82, word: "firebird", pics: ["flame","bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["firebird","snowbird","bluebird","songbird"], answer: "firebird", explanation: "A firebird is a mythical bird associated with fire, appearing in many folk tales." },
  { id: 83, word: "cornfield", pics: ["corn","dunes"], cat: "Nature", question: "What word do these pictograms form?", options: ["cornfield","cornbread","battlefield","airfield"], answer: "cornfield", explanation: "A cornfield is a field where corn is grown." },
  { id: 84, word: "sunbird", pics: ["sun","bird"], cat: "Nature", question: "What word do these pictograms form?", options: ["sunbird","snowbird","songbird","firebird"], answer: "sunbird", explanation: "A sunbird is a small, brightly colored tropical bird that feeds on nectar." },
  { id: 85, word: "handbook", pics: ["hand","book"], cat: "Things", question: "What word do these pictograms form?", options: ["handbook","notebook","cookbook","textbook"], answer: "handbook", explanation: "A handbook is a small book giving useful facts or instructions." },
  { id: 86, word: "toothache", pics: ["tooth","crack"], cat: "Nature", question: "What word do these pictograms form?", options: ["toothache","headache","backache","earache"], answer: "toothache", explanation: "A toothache is pain in or around a tooth." },
  { id: 87, word: "heartwood", pics: ["heart","pine"], cat: "Nature", question: "What word do these pictograms form?", options: ["heartwood","hardwood","firewood","driftwood"], answer: "heartwood", explanation: "Heartwood is the dense inner part of a tree trunk." },
  { id: 88, word: "moonbeam", pics: ["moon","lightning"], cat: "Nature", question: "What word do these pictograms form?", options: ["moonbeam","sunbeam","moonlight","laserbeam"], answer: "moonbeam", explanation: "A moonbeam is a ray of light from the moon." },
  { id: 89, word: "backdrop", pics: ["back","drop"], cat: "Things", question: "What word do these pictograms form?", options: ["backdrop","raindrop","snowdrop","teardrop"], answer: "backdrop", explanation: "A backdrop is a painted background used on a stage, or the setting for an event." },
  { id: 90, word: "hatbox", pics: ["hat","box"], cat: "Things", question: "What word do these pictograms form?", options: ["hatbox","mailbox","toolbox","matchbox"], answer: "hatbox", explanation: "A hatbox is a box for storing or transporting a hat." },
  { id: 91, word: "footprint", pics: ["foot","paper"], cat: "Things", question: "What word do these pictograms form?", options: ["footprint","blueprint","handprint","newsprint"], answer: "footprint", explanation: "A footprint is an impression left by a foot on a surface." },
  { id: 92, word: "drumbeat", pics: ["drum","heart"], cat: "Things", question: "What word do these pictograms form?", options: ["drumbeat","heartbeat","backbeat","upbeat"], answer: "drumbeat", explanation: "A drumbeat is a stroke or rhythm made by a drum." },
  { id: 93, word: "bullseye", pics: ["cow","eye"], cat: "Things", question: "What word do these pictograms form?", options: ["bullseye","fisheye","hawkeye","buckeye"], answer: "bullseye", explanation: "A bullseye is the center of a target in archery or darts." },
  { id: 94, word: "starship", pics: ["star","boat"], cat: "Things", question: "What word do these pictograms form?", options: ["starship","warship","airship","flagship"], answer: "starship", explanation: "A starship is a spacecraft designed for travel between stars, often in science fiction." },
  { id: 95, word: "corncob", pics: ["corn","bone"], cat: "Food", question: "What word do these pictograms form?", options: ["corncob","cornbread","popcorn","cornmeal"], answer: "corncob", explanation: "A corncob is the central core of an ear of corn, where the kernels grow." },
  { id: 96, word: "notebook", pics: ["note","book"], cat: "Things", question: "What word do these pictograms form?", options: ["notebook","handbook","cookbook","yearbook"], answer: "notebook", explanation: "A notebook is a book of blank pages for writing notes." },
  { id: 97, word: "brainstorm", pics: ["bulb","raincloud"], cat: "Things", question: "What word do these pictograms form?", options: ["brainstorm","rainstorm","sandstorm","snowstorm"], answer: "brainstorm", explanation: "A brainstorm is a sudden good idea, or a group session for generating ideas." },
  { id: 98, word: "timekeeper", pics: ["clock","key"], cat: "Things", question: "What word do these pictograms form?", options: ["timekeeper","gatekeeper","shopkeeper","bookkeeper"], answer: "timekeeper", explanation: "A timekeeper is a person who records or keeps track of time." },
  { id: 99, word: "heartbreak", pics: ["heart","crack"], cat: "Nature", question: "What word do these pictograms form?", options: ["heartbreak","earthquake","outbreak","daybreak"], answer: "heartbreak", explanation: "Heartbreak is overwhelming sadness, especially from losing someone or something loved." },
  { id: 100, word: "handwheel", pics: ["hand","wheel"], cat: "Things", question: "What word do these pictograms form?", options: ["handwheel","cartwheel","pinwheel","flywheel"], answer: "handwheel", explanation: "A handwheel is a wheel operated by hand to control a machine or mechanism." },
];

const GENERATOR_POOL = LEGACY_LEVELS.filter(isSolvable);

function cloneCard(card: EmojiGuessCard): EmojiGuessLevel {
  const [first, second] = card.pics;
  return {
    word: card.word,
    pics: [first, second],
    cat: card.cat,
    question: card.question,
    options: [...card.options],
    answer: card.answer,
    explanation: card.explanation,
  };
}

/** Legacy endless generator (101+): deterministic pool pick per tier. */
export function generateLevel(levelNumber: number): EmojiGuessLevel {
  const n = Math.max(101, Math.floor(levelNumber));
  const tier = Math.max(1, n - CAMPAIGN_LEVELS);
  const pool = shuffleSeeded(GENERATOR_POOL, n * 2654435761);
  const pick = pool[(tier - 1) % pool.length] ?? GENERATOR_POOL[0];
  if (!pick) throw new Error("emoji-guess generator pool is empty");
  const base = cloneCard(pick);
  const options = shuffleSeeded(base.options, n * 1013904223 + 17);
  if (!options.includes(base.answer)) options[0] = base.answer;
  return { ...base, options: options.slice(0, 4) };
}

function difficultyFor(index: number): number {
  const card = LEGACY_LEVELS[index - 1];
  const length = card?.word.length ?? 8;
  const distinct = new Set(card?.word ?? "").size;
  return Math.max(1, Math.min(10, Math.round(length / 2 + distinct / 3)));
}

/** Legacy display label: campaign is n/100, endless restarts from 1. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}

export const emojiGuessCampaign: LevelCampaign<EmojiGuessLevel> = {
  gameId: "emoji-guess",
  levels: staticLevels("emoji-guess", LEGACY_LEVELS.map(cloneCard), { difficulty: difficultyFor }),
  generate(index) {
    return { id: `emoji-guess-${index}`, index, difficulty: 10, data: generateLevel(index) };
  },
};

export function levelConfig(index: number): EmojiGuessLevel {
  return getLevel(emojiGuessCampaign, index).data;
}
