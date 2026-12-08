/*
 * Guess Who — educational singleplayer campaign game.
 * Deduce the hidden animal from progressive clues. Wrong guesses and extra
 * clues cost a life; solve the animal before running out of lives.
 *
 * Campaign: 100 handcrafted levels stored statically in this file.
 * Level 101+ continues as a deterministic endless generator from a rule pool.
 * Progress is versioned/reset so old random-session state does not leak in.
 *
 * The entire static shell (HUD, info, controls, overlays) comes from the
 * shared UI kit in JS/game-ui.js. This module only supplies data and gameplay.
 */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
import { iconSVG } from "../JS/icons.js";

const GAME_CSS = `
/* ---- guess-who (.gw-) ---- */
.game-app.gw{color:var(--gui-ink)}
.game-app.gw.game-fill>.gw-board[data-board]{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:72px 14px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:auto}
.game-app.gw.game-fill>.gw-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);overflow:hidden}
.game-app.gw [data-board] .gui-board-top{z-index:3}
.game-app.gw [data-board] .gui-ov{z-index:4}
.gw-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;width:100%;max-width:540px;min-width:0;margin:auto}
.gw-tile{flex:none;display:grid;place-items:center;width:120px;height:120px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface);color:var(--gui-accent);transition:border-color .16s,background .16s,color .16s}
.gw-tile svg{width:64px;height:64px}
.gw-tile.solved{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 16%,var(--gui-surface));color:var(--gui-green)}
.gw-clues{display:flex;flex-direction:column;gap:8px;width:100%;max-width:460px;min-height:96px}
.gw-clue{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font-size:14.5px;line-height:1.45;animation:gwIn .18s ease-out}
.gw-clue .gw-n{flex:0 0 22px;height:22px;display:grid;place-items:center;margin-top:1px;border-radius:999px;background:var(--gui-accent);color:var(--gui-on-primary);font-size:12px;font-weight:800}
.gw-opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;justify-content:center;width:100%;max-width:460px}
.gw-opt{min-height:56px;padding:12px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 16.5px/1.2 ui-sans-serif,system-ui,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:border-color .16s,background .16s}
.gw-opt:not(:disabled):hover{border-color:var(--gui-accent)}
.gw-opt.good{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 22%,var(--gui-surface));color:var(--gui-green)}
.gw-opt.bad{border-color:var(--gui-red);background:color-mix(in srgb,var(--gui-red) 22%,var(--gui-surface));color:var(--gui-red)}
.gw-opt:disabled{cursor:default;opacity:.9}
.gw-feedback{min-height:24px;color:var(--gui-ink);font:800 14px/1.4 ui-sans-serif,system-ui,sans-serif;text-align:center}
.gw-feedback.good{color:var(--gui-green)}
.gw-feedback.bad{color:var(--gui-red)}
@media (max-width:640px){.game-app.gw.game-fill>.gw-board[data-board]{padding-top:64px}}
@keyframes gwIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.gw-clue{animation:none}}
`;

export const META = {
    id: "guess-who",
    name: "Guess Who",
    category: "educational",
    catLabel: "Educational",
    desc: "Read the clues and name the hidden animal across 100 campaign levels, then endless 101+ cases.",
    bg: ["#ddd6fe", "#8b5cf6"],
};

const CAMPAIGN_LEVELS = 100;
const LIVES = 3;
const CAMPAIGN_KEY = "guessWhoCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_PROGRESS_KEYS = ["guessWhoBest", "guessWhoProgress", "guess-who-progress", "guessWhoCampaign_v0"];

/* ---------- handcrafted campaign: 100 animal cases ---------- */
/* Shape: { id, answer, clues:[3], options:[4] } (options include answer) */
const LEVELS = [
    { id: 1, answer: "Cat", clues: ["I am a common pet that likes to nap.", "I say meow and chase mice.", "I have whiskers and soft fur."], options: ["Cat", "Dog", "Rabbit", "Duck"] },
    { id: 2, answer: "Dog", clues: ["I am a pet that loves to play fetch.", "I wag my tail when I am happy.", "I bark to say hello."], options: ["Dog", "Cat", "Goat", "Horse"] },
    { id: 3, answer: "Cow", clues: ["I live on a farm and eat grass.", "People get milk from me.", "I say moo."], options: ["Cow", "Pig", "Sheep", "Horse"] },
    { id: 4, answer: "Duck", clues: ["I am a bird that loves water.", "I have webbed feet for swimming.", "I say quack."], options: ["Duck", "Chicken", "Goose", "Turkey"] },
    { id: 5, answer: "Fish", clues: ["I live in water all the time.", "I use fins and a tail to swim.", "I breathe through gills."], options: ["Fish", "Frog", "Turtle", "Crab"] },
    { id: 6, answer: "Bird", clues: ["I have feathers and a beak.", "Most of us can fly in the sky.", "I hatch from an egg."], options: ["Bird", "Bat", "Bee", "Butterfly"] },
    { id: 7, answer: "Horse", clues: ["People can ride on my back.", "I have a mane and a long tail.", "I say neigh."], options: ["Horse", "Cow", "Donkey", "Zebra"] },
    { id: 8, answer: "Chicken", clues: ["I am a farm bird that cannot fly far.", "I lay eggs for people to eat.", "I say cluck-cluck."], options: ["Chicken", "Duck", "Parrot", "Owl"] },
    { id: 9, answer: "Frog", clues: ["I can live on land and in water.", "I jump with my strong back legs.", "I say ribbit."], options: ["Frog", "Fish", "Lizard", "Turtle"] },
    { id: 10, answer: "Rabbit", clues: ["I have long ears and a fluffy tail.", "I love to eat carrots and hop around.", "I am also called a bunny."], options: ["Rabbit", "Mouse", "Deer", "Cat"] },
    { id: 11, answer: "Elephant", clues: ["I am the largest animal on land.", "I drink with my long trunk.", "My big ears flap to keep me cool."], options: ["Elephant", "Hippo", "Rhino", "Giraffe"] },
    { id: 12, answer: "Lion", clues: ["I am a big wild cat.", "The male has a thick mane.", "People call me the king of the jungle."], options: ["Lion", "Tiger", "Bear", "Leopard"] },
    { id: 13, answer: "Monkey", clues: ["I love to climb trees.", "I use my hands and tail to swing.", "I like to eat bananas."], options: ["Monkey", "Gorilla", "Koala", "Sloth"] },
    { id: 14, answer: "Turtle", clues: ["I carry my home on my back.", "I move very slowly.", "I have a hard shell."], options: ["Turtle", "Snail", "Crab", "Frog"] },
    { id: 15, answer: "Snake", clues: ["I have no legs.", "I slither on the ground.", "Some of us make a hissing sound."], options: ["Snake", "Worm", "Lizard", "Eel"] },
    { id: 16, answer: "Bee", clues: ["I am a small insect that can fly.", "I make sweet honey.", "I can sting when scared."], options: ["Bee", "Ant", "Butterfly", "Fly"] },
    { id: 17, answer: "Butterfly", clues: ["I start life as a caterpillar.", "I have colorful wings.", "I fly from flower to flower."], options: ["Butterfly", "Bee", "Dragonfly", "Moth"] },
    { id: 18, answer: "Pig", clues: ["I live on a farm and like mud.", "I have a curly tail and a flat snout.", "I say oink."], options: ["Pig", "Cow", "Goat", "Sheep"] },
    { id: 19, answer: "Sheep", clues: ["I live on a farm in a flock.", "My woolly coat gives us warm clothes.", "I say baa."], options: ["Sheep", "Goat", "Cow", "Llama"] },
    { id: 20, answer: "Mouse", clues: ["I am a very small animal.", "I have big round ears and a thin tail.", "I love cheese and squeak."], options: ["Mouse", "Rat", "Hamster", "Rabbit"] },
    { id: 21, answer: "Penguin", clues: ["I am a bird, but I cannot fly.", "My feathers look like a black-and-white tuxedo.", "I waddle across the ice of Antarctica."], options: ["Penguin", "Puffin", "Seal", "Duck"] },
    { id: 22, answer: "Giraffe", clues: ["I am the tallest animal in the world.", "My neck is long but has only 7 bones.", "I snack on leaves at the top of trees."], options: ["Giraffe", "Camel", "Horse", "Deer"] },
    { id: 23, answer: "Dolphin", clues: ["I live in the sea, yet I am not a fish.", "I am playful and love to surf the waves.", "I breathe air through a blowhole on my head."], options: ["Dolphin", "Shark", "Whale", "Seal"] },
    { id: 24, answer: "Bear", clues: ["I am big, furry, and very strong.", "I love honey and fish.", "Some of us sleep through the winter."], options: ["Bear", "Lion", "Wolf", "Gorilla"] },
    { id: 25, answer: "Zebra", clues: ["I look like a horse with a pattern.", "My coat has black and white stripes.", "I live in Africa."], options: ["Zebra", "Horse", "Donkey", "Giraffe"] },
    { id: 26, answer: "Kangaroo", clues: ["I carry my baby in a pouch.", "I move by hopping, not walking.", "I come from Australia."], options: ["Kangaroo", "Rabbit", "Deer", "Koala"] },
    { id: 27, answer: "Owl", clues: ["I hunt when the sun goes down.", "My head turns almost all the way around.", "My silent wings swoop on mice at night."], options: ["Owl", "Eagle", "Bat", "Hawk"] },
    { id: 28, answer: "Shark", clues: ["I am a big fish with sharp teeth.", "I have fins and a strong tail.", "I am a top hunter in the ocean."], options: ["Shark", "Dolphin", "Whale", "Crocodile"] },
    { id: 29, answer: "Crocodile", clues: ["I am a big reptile with tough skin.", "I wait quietly in rivers and swamps.", "I have a long snout full of sharp teeth."], options: ["Crocodile", "Alligator", "Lizard", "Snake"] },
    { id: 30, answer: "Parrot", clues: ["I am a colorful bird.", "I can copy human words.", "I have a curved beak."], options: ["Parrot", "Owl", "Eagle", "Flamingo"] },
    { id: 31, answer: "Camel", clues: ["I store fat in my hump, not water.", "I can close my nostrils in a sandstorm.", "I am called the ship of the desert."], options: ["Camel", "Horse", "Donkey", "Llama"] },
    { id: 32, answer: "Octopus", clues: ["I have eight arms and no bones.", "When scared, I shoot a cloud of ink.", "I can change color to hide."], options: ["Octopus", "Squid", "Jellyfish", "Starfish"] },
    { id: 33, answer: "Bat", clues: ["I am the only mammal that can truly fly.", "I sleep hanging upside down.", "I find my way in the dark using echoes."], options: ["Bat", "Owl", "Eagle", "Butterfly"] },
    { id: 34, answer: "Cheetah", clues: ["I am the fastest runner on land.", "My golden coat is covered in spots.", "I sprint across the African savanna."], options: ["Cheetah", "Leopard", "Tiger", "Lion"] },
    { id: 35, answer: "Whale", clues: ["I am the largest animal on Earth.", "I live in the ocean but breathe air.", "I sing songs underwater."], options: ["Whale", "Shark", "Dolphin", "Seal"] },
    { id: 36, answer: "Panda", clues: ["I am a black-and-white bear.", "I spend most of my day eating bamboo.", "I live in the mountains of China."], options: ["Panda", "Polar Bear", "Koala", "Raccoon"] },
    { id: 37, answer: "Fox", clues: ["I am a clever animal with a bushy tail.", "I am related to dogs and wolves.", "I am known for being sly."], options: ["Fox", "Wolf", "Dog", "Cat"] },
    { id: 38, answer: "Wolf", clues: ["I live and hunt in a pack.", "I howl at the moon in stories.", "I am a wild relative of the dog."], options: ["Wolf", "Fox", "Dog", "Coyote"] },
    { id: 39, answer: "Deer", clues: ["I am a gentle forest animal.", "Males grow antlers on their heads.", "I can run fast and leap high."], options: ["Deer", "Horse", "Goat", "Moose"] },
    { id: 40, answer: "Squirrel", clues: ["I am a small animal that climbs trees.", "I have a big bushy tail.", "I collect nuts and hide them."], options: ["Squirrel", "Mouse", "Chipmunk", "Rabbit"] },
    { id: 41, answer: "Tiger", clues: ["I am a big cat with a striped coat.", "I am a powerful hunter.", "I live in parts of Asia."], options: ["Tiger", "Lion", "Cheetah", "Leopard"] },
    { id: 42, answer: "Hippo", clues: ["I am a huge animal that loves water.", "I have a big mouth and thick skin.", "I spend hot days in rivers in Africa."], options: ["Hippo", "Elephant", "Rhino", "Walrus"] },
    { id: 43, answer: "Rhino", clues: ["I am a large, heavy animal with thick skin.", "I have one or two horns on my nose.", "I often live in grasslands."], options: ["Rhino", "Hippo", "Elephant", "Buffalo"] },
    { id: 44, answer: "Flamingo", clues: ["I am a tall bird with long legs.", "My feathers can be pink.", "I often stand on one leg."], options: ["Flamingo", "Stork", "Crane", "Parrot"] },
    { id: 45, answer: "Peacock", clues: ["I am a bird famous for my tail.", "I spread colorful feathers like a fan.", "The male is much more colorful than the female."], options: ["Peacock", "Parrot", "Turkey", "Flamingo"] },
    { id: 46, answer: "Eagle", clues: ["I am a large bird of prey.", "I have sharp talons and great eyesight.", "I build nests high on cliffs or trees."], options: ["Eagle", "Owl", "Hawk", "Vulture"] },
    { id: 47, answer: "Seal", clues: ["I live near the ocean and love to swim.", "I have flippers instead of legs.", "I bark and clap my flippers in shows."], options: ["Seal", "Walrus", "Dolphin", "Penguin"] },
    { id: 48, answer: "Crab", clues: ["I walk sideways on the beach.", "I have a hard shell and two claws.", "I live in the ocean or on shore."], options: ["Crab", "Lobster", "Spider", "Turtle"] },
    { id: 49, answer: "Jellyfish", clues: ["I am a soft sea animal with no bones.", "I have long tentacles that can sting.", "I float and pulse through the water."], options: ["Jellyfish", "Octopus", "Squid", "Starfish"] },
    { id: 50, answer: "Starfish", clues: ["I live on the ocean floor.", "I usually have five arms.", "My shape looks like a star."], options: ["Starfish", "Jellyfish", "Crab", "Octopus"] },
    { id: 51, answer: "Koala", clues: ["I am a sleepy animal that hugs trees.", "I eat eucalyptus leaves.", "I carry my baby in a pouch in Australia."], options: ["Koala", "Panda", "Sloth", "Kangaroo"] },
    { id: 52, answer: "Sloth", clues: ["I move very, very slowly.", "I hang upside down from tree branches.", "I live in rainforests of Central and South America."], options: ["Sloth", "Koala", "Monkey", "Bat"] },
    { id: 53, answer: "Gorilla", clues: ["I am the largest kind of ape.", "I am strong but mostly gentle.", "I live in forests in Africa."], options: ["Gorilla", "Monkey", "Bear", "Chimpanzee"] },
    { id: 54, answer: "Hedgehog", clues: ["I am small and covered in spines.", "I roll into a ball when scared.", "I come out at night to look for food."], options: ["Hedgehog", "Porcupine", "Mouse", "Armadillo"] },
    { id: 55, answer: "Raccoon", clues: ["I have a black mask around my eyes.", "I have a striped, bushy tail.", "I often wash my food in water."], options: ["Raccoon", "Panda", "Fox", "Badger"] },
    { id: 56, answer: "Hamster", clues: ["I am a tiny pet that fits in your hand.", "I store food in my cheeks.", "I like to run on a wheel."], options: ["Hamster", "Mouse", "Guinea Pig", "Rabbit"] },
    { id: 57, answer: "Goat", clues: ["I am a farm animal with horns.", "I like to climb and nibble on plants.", "I can make a bleating sound."], options: ["Goat", "Sheep", "Deer", "Cow"] },
    { id: 58, answer: "Donkey", clues: ["I look like a small horse with long ears.", "I am known for being stubborn.", "I make a loud braying sound."], options: ["Donkey", "Horse", "Zebra", "Mule"] },
    { id: 59, answer: "Turkey", clues: ["I am a large farm bird.", "I make a gobbling sound.", "People often eat me on special holidays."], options: ["Turkey", "Chicken", "Peacock", "Goose"] },
    { id: 60, answer: "Goose", clues: ["I am a bird that likes water and grass.", "I have a long neck and webbed feet.", "I can honk loudly."], options: ["Goose", "Duck", "Swan", "Chicken"] },
    { id: 61, answer: "Ant", clues: ["I am a tiny insect that lives in a colony.", "I can carry food much heavier than me.", "I work together with many others in a nest."], options: ["Ant", "Bee", "Beetle", "Spider"] },
    { id: 62, answer: "Spider", clues: ["I have eight legs.", "I spin webs to catch food.", "I am not an insect."], options: ["Spider", "Ant", "Crab", "Scorpion"] },
    { id: 63, answer: "Snail", clues: ["I move very slowly and leave a slimy trail.", "I carry a spiral shell on my back.", "I have soft body and tiny feelers."], options: ["Snail", "Turtle", "Slug", "Worm"] },
    { id: 64, answer: "Ladybug", clues: ["I am a small, round beetle.", "My wings are often red with black spots.", "Gardeners like me because I eat pests."], options: ["Ladybug", "Bee", "Butterfly", "Ant"] },
    { id: 65, answer: "Dragonfly", clues: ["I am an insect with four clear wings.", "I fly fast near ponds and streams.", "I have a long, thin body."], options: ["Dragonfly", "Butterfly", "Bee", "Mosquito"] },
    { id: 66, answer: "Lizard", clues: ["I am a reptile with four legs and a tail.", "I like to bask in the sun.", "Some of us can drop our tail to escape."], options: ["Lizard", "Snake", "Frog", "Crocodile"] },
    { id: 67, answer: "Chameleon", clues: ["I am a lizard that can change color.", "My eyes can move in different directions.", "I catch insects with a long sticky tongue."], options: ["Chameleon", "Lizard", "Frog", "Gecko"] },
    { id: 68, answer: "Seahorse", clues: ["I am a tiny sea creature with a curled tail.", "My head looks like a horse's head.", "The father carries the babies."], options: ["Seahorse", "Fish", "Jellyfish", "Starfish"] },
    { id: 69, answer: "Lobster", clues: ["I live on the ocean floor.", "I have big claws and a hard shell.", "I look like a large sea insect."], options: ["Lobster", "Crab", "Shrimp", "Octopus"] },
    { id: 70, answer: "Stingray", clues: ["I am a flat sea animal.", "I glide through the water like a flying carpet.", "I have a tail that can sting."], options: ["Stingray", "Shark", "Jellyfish", "Dolphin"] },
    { id: 71, answer: "Polar Bear", clues: ["I am a large bear with white fur.", "I live in the cold Arctic.", "I am a strong swimmer and hunt on ice."], options: ["Polar Bear", "Panda", "Brown Bear", "Wolf"] },
    { id: 72, answer: "Walrus", clues: ["I am a large sea mammal with tusks.", "I have whiskers and thick blubber.", "I rest on ice in the Arctic."], options: ["Walrus", "Seal", "Hippo", "Manatee"] },
    { id: 73, answer: "Reindeer", clues: ["I am a deer that lives in cold places.", "Both males and females can grow antlers.", "I am famous for pulling a sleigh in stories."], options: ["Reindeer", "Moose", "Deer", "Elk"] },
    { id: 74, answer: "Moose", clues: ["I am the largest member of the deer family.", "I have huge flat antlers.", "I live in northern forests."], options: ["Moose", "Deer", "Reindeer", "Elk"] },
    { id: 75, answer: "Arctic Fox", clues: ["I am a small fox built for cold weather.", "My fur turns white in winter.", "I live in the Arctic."], options: ["Arctic Fox", "Wolf", "Polar Bear", "Rabbit"] },
    { id: 76, answer: "Leopard", clues: ["I am a spotted big cat.", "I am a strong climber and often rest in trees.", "I am quieter and more solitary than lions."], options: ["Leopard", "Cheetah", "Tiger", "Jaguar"] },
    { id: 77, answer: "Hyena", clues: ["I am known for a laugh-like sound.", "I live in groups in Africa.", "I am both a hunter and a scavenger."], options: ["Hyena", "Wolf", "Jackal", "Dog"] },
    { id: 78, answer: "Buffalo", clues: ["I am a large, heavy animal with curved horns.", "I often live in herds.", "I graze on grass in Africa or Asia."], options: ["Buffalo", "Cow", "Rhino", "Yak"] },
    { id: 79, answer: "Ostrich", clues: ["I am the largest bird in the world.", "I cannot fly, but I run very fast.", "I have a long neck and long legs."], options: ["Ostrich", "Emu", "Flamingo", "Penguin"] },
    { id: 80, answer: "Meerkat", clues: ["I am a small animal that stands upright to look around.", "I live in groups in the desert.", "I am related to mongooses."], options: ["Meerkat", "Squirrel", "Prairie Dog", "Raccoon"] },
    { id: 81, answer: "Orangutan", clues: ["I am a great ape with long reddish hair.", "I spend much of my life in trees.", "My name means person of the forest."], options: ["Orangutan", "Gorilla", "Chimpanzee", "Monkey"] },
    { id: 82, answer: "Chimpanzee", clues: ["I am an intelligent ape that uses tools.", "I live in social groups in African forests.", "I am one of humans' closest relatives."], options: ["Chimpanzee", "Gorilla", "Orangutan", "Monkey"] },
    { id: 83, answer: "Platypus", clues: ["I am a mammal that lays eggs.", "I have a duck-like bill and webbed feet.", "I live in rivers in Australia."], options: ["Platypus", "Beaver", "Otter", "Duck"] },
    { id: 84, answer: "Echidna", clues: ["I am a spiny mammal that lays eggs.", "I eat ants and termites with a long tongue.", "I live in Australia and New Guinea."], options: ["Echidna", "Hedgehog", "Porcupine", "Armadillo"] },
    { id: 85, answer: "Armadillo", clues: ["I am covered in hard, bony plates.", "I can roll or curl to protect myself.", "I dig burrows and eat insects."], options: ["Armadillo", "Hedgehog", "Turtle", "Pangolin"] },
    { id: 86, answer: "Otter", clues: ["I am a playful mammal that loves water.", "I often float on my back while eating.", "I have thick fur that keeps me warm."], options: ["Otter", "Beaver", "Seal", "Weasel"] },
    { id: 87, answer: "Beaver", clues: ["I build dams with sticks and mud.", "I have big front teeth for chewing wood.", "My flat tail helps me swim."], options: ["Beaver", "Otter", "Rat", "Platypus"] },
    { id: 88, answer: "Porcupine", clues: ["I am covered in sharp quills.", "I raise my quills when I feel threatened.", "I am a slow-moving rodent."], options: ["Porcupine", "Hedgehog", "Echidna", "Armadillo"] },
    { id: 89, answer: "Hummingbird", clues: ["I am a tiny bird that can hover in place.", "My wings beat very fast.", "I drink nectar from flowers."], options: ["Hummingbird", "Sparrow", "Butterfly", "Bee"] },
    { id: 90, answer: "Woodpecker", clues: ["I peck at tree trunks with my strong beak.", "I look for insects under bark.", "My drumming sound can be heard in forests."], options: ["Woodpecker", "Parrot", "Eagle", "Owl"] },
    { id: 91, answer: "Pelican", clues: ["I am a large water bird.", "I have a big throat pouch for catching fish.", "You often see me near coasts and lakes."], options: ["Pelican", "Flamingo", "Seagull", "Swan"] },
    { id: 92, answer: "Swan", clues: ["I am a graceful water bird with a long neck.", "I am often white and glide on lakes.", "My babies are called cygnets."], options: ["Swan", "Goose", "Duck", "Pelican"] },
    { id: 93, answer: "Toucan", clues: ["I am a tropical bird with a huge colorful beak.", "I live in rainforests.", "My beak looks heavy but is actually light."], options: ["Toucan", "Parrot", "Pelican", "Hornbill"] },
    { id: 94, answer: "Komodo Dragon", clues: ["I am the largest living lizard.", "I have a powerful bite and a forked tongue.", "I live on a few islands in Indonesia."], options: ["Komodo Dragon", "Crocodile", "Iguana", "Monitor Lizard"] },
    { id: 95, answer: "Narwhal", clues: ["I am a sea mammal related to whales.", "Males have a long spiral tusk.", "I live in cold Arctic waters."], options: ["Narwhal", "Whale", "Dolphin", "Swordfish"] },
    { id: 96, answer: "Manta Ray", clues: ["I am a huge, gentle sea animal with wing-like fins.", "I filter tiny food from the water.", "I glide gracefully through the ocean."], options: ["Manta Ray", "Stingray", "Shark", "Whale"] },
    { id: 97, answer: "Axolotl", clues: ["I am an amphibian that keeps my frilly gills.", "I can regrow lost body parts.", "I am native to lakes near Mexico City."], options: ["Axolotl", "Salamander", "Frog", "Newt"] },
    { id: 98, answer: "Pangolin", clues: ["I am covered in overlapping scales.", "I curl into a ball when threatened.", "I eat ants and termites with a long tongue."], options: ["Pangolin", "Armadillo", "Anteater", "Echidna"] },
    { id: 99, answer: "Okapi", clues: ["I look like a mix of a giraffe and a zebra.", "I have a long tongue and striped legs.", "I live in forests of Central Africa."], options: ["Okapi", "Zebra", "Giraffe", "Deer"] },
    { id: 100, answer: "Tarsier", clues: ["I am a tiny primate with huge eyes.", "I am active at night and can leap far.", "I live in Southeast Asian forests."], options: ["Tarsier", "Lemur", "Monkey", "Owl"] },
];

/* ---------------- helpers ---------------- */
function shuffleFn(a) {
    const arr = a.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function makeRng(seed) {
    let t = (seed >>> 0) || 1;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), t | 1);
        r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function pick(arr, rng) {
    return arr[Math.floor(rng() * arr.length)];
}

function clampLevel(n) {
    const x = Math.floor(Number(n) || 1);
    return Math.max(1, x);
}

/* ---------------- endless generator (101+) ---------------- */
const RULE_POOL = [
    { answer: "Tuna", clues: ["I am a fast fish that lives in the open ocean.", "People often use me in sandwiches and sushi.", "I swim in large schools and have a sleek, silver body."], options: ["Tuna", "Salmon", "Shark", "Dolphin"] },
    { answer: "Salmon", clues: ["I am a fish that can live in rivers and the sea.", "I swim upstream to lay my eggs.", "My flesh is often pink or orange."], options: ["Salmon", "Tuna", "Trout", "Goldfish"] },
    { answer: "Goldfish", clues: ["I am a small pet fish.", "I am often orange and live in a bowl or pond.", "People say I have a short memory."], options: ["Goldfish", "Salmon", "Tuna", "Clownfish"] },
    { answer: "Clownfish", clues: ["I am a small colorful ocean fish.", "I live among sea anemones.", "A famous movie made my kind popular."], options: ["Clownfish", "Goldfish", "Tuna", "Seahorse"] },
    { answer: "Eel", clues: ["I look like a snake but I am a fish.", "I have a long, slippery body.", "Some of us can make electricity."], options: ["Eel", "Snake", "Worm", "Shark"] },
    { answer: "Vulture", clues: ["I am a large bird that eats dead animals.", "I have a bald head.", "I soar high in the sky looking for food."], options: ["Vulture", "Eagle", "Hawk", "Owl"] },
    { answer: "Hawk", clues: ["I am a bird of prey with sharp eyes.", "I hunt small animals during the day.", "I have curved talons and a hooked beak."], options: ["Hawk", "Eagle", "Owl", "Vulture"] },
    { answer: "Seagull", clues: ["I am a noisy bird often found near the sea.", "I steal snacks at the beach.", "I have white and gray feathers."], options: ["Seagull", "Pelican", "Duck", "Swan"] },
    { answer: "Pigeon", clues: ["I am a common city bird.", "I can find my way home from far away.", "I often gather in parks looking for crumbs."], options: ["Pigeon", "Seagull", "Crow", "Sparrow"] },
    { answer: "Crow", clues: ["I am a smart black bird.", "I can solve puzzles and use tools.", "I make a loud caw sound."], options: ["Crow", "Pigeon", "Raven", "Eagle"] },
    { answer: "Sparrow", clues: ["I am a small brown bird.", "You can see me hopping in gardens and cities.", "I chirp with a simple song."], options: ["Sparrow", "Pigeon", "Hummingbird", "Crow"] },
    { answer: "Rooster", clues: ["I am a male farm bird.", "I crow early in the morning.", "I have a bright red comb on my head."], options: ["Rooster", "Chicken", "Turkey", "Duck"] },
    { answer: "Llama", clues: ["I am a fluffy animal from South America.", "People use me to carry things in mountains.", "I may spit when annoyed."], options: ["Llama", "Camel", "Alpaca", "Goat"] },
    { answer: "Alpaca", clues: ["I am a gentle, fluffy animal from the Andes.", "My soft wool is used for clothing.", "I look like a smaller cousin of a llama."], options: ["Alpaca", "Llama", "Sheep", "Goat"] },
    { answer: "Yak", clues: ["I am a long-haired animal from cold mountains.", "People in Asia use me for milk and transport.", "I look like a shaggy cow."], options: ["Yak", "Buffalo", "Cow", "Bison"] },
    { answer: "Bison", clues: ["I am a huge, shaggy animal of the plains.", "I have a big hump on my shoulders.", "I once roamed North America in large herds."], options: ["Bison", "Buffalo", "Yak", "Cow"] },
    { answer: "Coyote", clues: ["I am a wild dog-like animal of North America.", "I am known for being clever and adaptable.", "I howl and yip at night."], options: ["Coyote", "Wolf", "Fox", "Dog"] },
    { answer: "Jackal", clues: ["I am a wild dog-like animal.", "I often hunt at night or scavenge.", "I live in Africa and parts of Asia."], options: ["Jackal", "Coyote", "Fox", "Hyena"] },
    { answer: "Mole", clues: ["I live underground in tunnels.", "I have tiny eyes and big digging paws.", "I make mounds of soil on lawns."], options: ["Mole", "Mouse", "Gopher", "Hedgehog"] },
    { answer: "Badger", clues: ["I am a sturdy animal that digs burrows.", "I have black-and-white stripes on my face.", "I am known for being tough and fearless."], options: ["Badger", "Raccoon", "Skunk", "Beaver"] },
    { answer: "Skunk", clues: ["I am a black animal with a white stripe.", "I spray a very bad smell when scared.", "I am mostly active at night."], options: ["Skunk", "Badger", "Raccoon", "Cat"] },
    { answer: "Ferret", clues: ["I am a long, playful pet animal.", "I am related to weasels.", "I like to crawl through tunnels."], options: ["Ferret", "Weasel", "Otter", "Hamster"] },
    { answer: "Weasel", clues: ["I am a small, thin hunter with a long body.", "I move quickly and sneakily.", "I am related to ferrets and otters."], options: ["Weasel", "Ferret", "Mole", "Rat"] },
    { answer: "Newt", clues: ["I am a small amphibian that looks like a lizard.", "I can live on land and in water.", "I can regrow lost body parts."], options: ["Newt", "Salamander", "Lizard", "Frog"] },
    { answer: "Salamander", clues: ["I am an amphibian with a long tail.", "I have moist skin and no scales.", "I often hide under logs and rocks."], options: ["Salamander", "Newt", "Lizard", "Gecko"] },
    { answer: "Iguana", clues: ["I am a large plant-eating lizard.", "I often live in warm, tropical places.", "I have a row of spines along my back."], options: ["Iguana", "Chameleon", "Komodo Dragon", "Lizard"] },
    { answer: "Gecko", clues: ["I am a small lizard that can climb walls.", "I have sticky toe pads.", "I make clicking sounds."], options: ["Gecko", "Chameleon", "Lizard", "Frog"] },
    { answer: "Tortoise", clues: ["I am a land animal with a hard shell.", "I move slowly and can live a very long time.", "I am like a turtle but usually live on land."], options: ["Tortoise", "Turtle", "Snail", "Crab"] },
    { answer: "Alligator", clues: ["I am a large reptile with a wide snout.", "I live in rivers and swamps.", "I look like a crocodile but my snout is rounder."], options: ["Alligator", "Crocodile", "Lizard", "Snake"] },
    { answer: "Crane", clues: ["I am a tall bird with long legs and neck.", "I am known for graceful dances.", "I often live near wetlands."], options: ["Crane", "Flamingo", "Stork", "Heron"] },
    { answer: "Heron", clues: ["I am a long-legged bird that hunts in shallow water.", "I stand very still before striking fish.", "I have a long, sharp beak."], options: ["Heron", "Crane", "Stork", "Flamingo"] },
    { answer: "Manatee", clues: ["I am a gentle, slow sea mammal.", "I eat water plants and am sometimes called a sea cow.", "I live in warm coastal waters."], options: ["Manatee", "Walrus", "Seal", "Dolphin"] },
    { answer: "Swordfish", clues: ["I am a fast ocean fish.", "I have a long, flat bill like a sword.", "I use my bill to slash at prey."], options: ["Swordfish", "Shark", "Narwhal", "Tuna"] },
    { answer: "Pufferfish", clues: ["I am a fish that can inflate like a balloon.", "I puff up when I feel threatened.", "Some of us are poisonous."], options: ["Pufferfish", "Goldfish", "Clownfish", "Jellyfish"] },
    { answer: "Firefly", clues: ["I am a small insect that glows in the dark.", "You can see me flashing on summer nights.", "I use light to find a mate."], options: ["Firefly", "Bee", "Mosquito", "Ladybug"] },
    { answer: "Scorpion", clues: ["I have eight legs and a curved tail.", "My tail has a stinger.", "I live in deserts and warm places."], options: ["Scorpion", "Spider", "Crab", "Ant"] },
    { answer: "Caterpillar", clues: ["I am the young form of a butterfly or moth.", "I have many legs and crawl on leaves.", "I eat a lot before making a cocoon."], options: ["Caterpillar", "Worm", "Snake", "Centipede"] },
    { answer: "Mosquito", clues: ["I am a tiny flying insect.", "I make a buzzing sound near your ear.", "Some of us bite and drink blood."], options: ["Mosquito", "Fly", "Bee", "Dragonfly"] },
    { answer: "Grasshopper", clues: ["I am an insect with strong back legs.", "I can jump very far.", "I make chirping sounds by rubbing my legs."], options: ["Grasshopper", "Cricket", "Ant", "Beetle"] },
    { answer: "Worm", clues: ["I have a long, soft body with no legs.", "I live in soil and help plants grow.", "Birds like to eat me."], options: ["Worm", "Snake", "Caterpillar", "Snail"] },
];

function generateEndlessLevel(levelNum) {
    const n = clampLevel(levelNum);
    const rng = makeRng((n * 2654435761 + 1013904223) >>> 0);
    const pool = LEVELS.concat(RULE_POOL);
    const idx = Math.floor(rng() * pool.length);
    const base = pool[idx];
    // Build 3 distractors: prefer options from same-ish pool entry, then fill.
    const used = new Set([base.answer]);
    const distractors = [];
    const baseOptions = shuffleFn(base.options.filter(o => o !== base.answer));
    for (let i = 0; i < baseOptions.length && distractors.length < 3; i++) {
        if (!used.has(baseOptions[i])) { used.add(baseOptions[i]); distractors.push(baseOptions[i]); }
    }
    // Fill from other pool answers if needed.
    const allNames = shuffleFn(pool.map(p => p.answer));
    for (let i = 0; i < allNames.length && distractors.length < 3; i++) {
        if (!used.has(allNames[i])) { used.add(allNames[i]); distractors.push(allNames[i]); }
    }
    // Slight deterministic clue rotation for variety on very high levels.
    const clues = base.clues.slice();
    if (n > CAMPAIGN_LEVELS + 40 && rng() > 0.5) {
        const first = clues.shift();
        clues.push(first);
    }
    const options = shuffleFn([base.answer].concat(distractors.slice(0, 3)));
    return { id: n, answer: base.answer, clues, options, source: "endless" };
}

function getLevel(levelNum) {
    const n = clampLevel(levelNum);
    if (n <= CAMPAIGN_LEVELS) {
        const raw = LEVELS[n - 1];
        return { id: raw.id, answer: raw.answer, clues: raw.clues.slice(), options: raw.options.slice(), source: "campaign" };
    }
    return generateEndlessLevel(n);
}

/* ---------------- progress (versioned, old state reset) ---------------- */
function defaultProgress() {
    return { schema: CAMPAIGN_SCHEMA, highestCleared: 0, currentLevel: 1, endlessBest: CAMPAIGN_LEVELS };
}

function loadProgress() {
    // Reset/version old progress: discard legacy keys.
    for (const k of LEGACY_PROGRESS_KEYS) {
        try { localStorage.removeItem(k); } catch (_) { /* ignore */ }
    }
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            const highestCleared = Math.max(0, Math.min(CAMPAIGN_LEVELS, Math.floor(Number(raw.highestCleared) || 0)));
            const endlessBest = Math.max(CAMPAIGN_LEVELS, Math.floor(Number(raw.endlessBest) || CAMPAIGN_LEVELS));
            const currentLevel = clampLevel(raw.currentLevel || (highestCleared >= CAMPAIGN_LEVELS ? CAMPAIGN_LEVELS + 1 : highestCleared + 1));
            return { schema: CAMPAIGN_SCHEMA, highestCleared, currentLevel, endlessBest };
        }
    } catch (_) { /* ignore */ }
    return defaultProgress();
}

function saveProgress(p) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schema: CAMPAIGN_SCHEMA,
            highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, Math.floor(Number(p.highestCleared) || 0))),
            currentLevel: clampLevel(p.currentLevel || 1),
            endlessBest: Math.max(CAMPAIGN_LEVELS, Math.floor(Number(p.endlessBest) || CAMPAIGN_LEVELS)),
        }));
    } catch (_) { /* ignore */ }
}

function pickRoundFromLevel(level) {
    // Level already contains answer/clues/options; just shuffle options for play.
    return {
        target: { name: level.answer, clues: level.clues.slice() },
        options: shuffleFn(level.options.slice()),
        levelId: level.id,
        source: level.source || "campaign",
    };
}

export const TEST = { CAMPAIGN_LEVELS, LIVES, LEVELS, RULE_POOL, getLevel, generateEndlessLevel, pickRoundFromLevel, shuffleFn, loadProgress, saveProgress, CAMPAIGN_KEY, CAMPAIGN_SCHEMA };

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"guess-who"), GAME_CSS);
    const { category = META.category, onExit = () => { } } = context;
    /* Singleplayer only: no mode switch, no room wiring and no AI/bot opponent. */

    /* ---------------- shell from the shared UI kit ---------------- */
    const ui = createGameShell(root, {
        prefix: "gw",
        category,
        hud: {
            values: { round: "1/" + CAMPAIGN_LEVELS, lives: String(LIVES) },
            hiddenChips: ["score", "time"],
        },
        info: [
            { key: "clue", label: "CLUE", value: "1/3" },
            { key: "status", label: "STATUS", value: "Ready" },
        ],
        controls: [
            { label: "More clues", icon: "lightbulb", attrs: ' data-act="more" data-more aria-label="Reveal the next clue" title="Reveal the next clue (M)"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const wrap = mk("div", { class: "gw-wrap" }, board);
                const tile = mk("div", { class: "gw-tile", "data-el": "tile" }, wrap);
                tile.innerHTML = iconSVG("search");
                return {
                    tile,
                    clues: mk("div", { class: "gw-clues", "data-el": "clues" }, wrap),
                    opts: mk("div", { class: "gw-opts", "data-el": "opts" }, wrap),
                    fb: mk("div", { class: "gw-feedback", "data-el": "fb", role: "status" }, wrap),
                };
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Goal",
                        paragraphs: [
                            "Name the hidden animal from the clues it leaves behind. Guess Who is singleplayer — there is no opponent, AI or bot.",
                        ],
                    },
                    {
                        title: "Desktop",
                        items: [
                            'Click an animal name or press <span class="gui-kbd">1</span>-<span class="gui-kbd">4</span> to guess.',
                            'Press <span class="gui-kbd">M</span> or use <b>More clues</b> to reveal another hint.',
                            '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause &middot; <span class="gui-kbd">R</span> restart level.',
                        ],
                    },
                    {
                        title: "Mobile",
                        items: [
                            "Tap a name to guess. Use More clues above the board and the HUD icons for help, cheats and pause.",
                        ],
                    },
                    {
                        title: "Rules",
                        items: [
                            "Each level shows one clue about a hidden animal and four possible names.",
                            "A wrong guess costs one life and unlocks another clue; you have " + LIVES + " lives per level.",
                            "Clear level 100 to unlock endless generated cases from level 101+.",
                        ],
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Start game", primaryAction: "start",
            },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheats-close",
                cardActions: [
                    { key: "cheat", value: "clue", label: "Reveal all clues", hint: "ROUND" },
                    { key: "cheat", value: "answer", label: "Mark the right answer", hint: "ROUND" },
                    { key: "cheat", value: "skip", label: "Solve this level", hint: "LEVEL" },
                    { key: "cheat", value: "life", label: "Restore one life", hint: "LEVEL" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            over: {
                title: '<span class="mgp-ov-title" data-ov="title" data-result>Game over</span>',
                body: '<p data-result-reason></p>',
                primary: "Play again", primaryAction: "start",
            },
        },
    });

    /* ---------------- refs ---------------- */
    const $ = (selector) => root.querySelector(selector);
    const { tile, clues, opts, fb } = ui;
    const moreBtn = $('[data-act="more"]');
    const ovTitle = $("[data-result]"),
        ovReason = $("[data-result-reason]");
    const cheatBtns = {
        clue: $('[data-cheat="clue"]'),
        answer: $('[data-cheat="answer"]'),
        skip: $('[data-cheat="skip"]'),
        life: $('[data-cheat="life"]'),
    };
    /* HUD buttons from the kit use data-ui-action; gameplay uses data-act. */
    root.querySelectorAll("[data-ui-action]").forEach((button) => {
        button.dataset.act = button.dataset.uiAction;
    });

    /* ---------------- state ---------------- */
    let progress = loadProgress();
    let started = false,
        over = false,
        paused = false,
        helpOpen = true, // How to play is always shown first on entry
        cheatOpen = false;
    let levelNum = clampLevel(progress.currentLevel || 1),
        lives = LIVES,
        clueCount = 1,
        lock = false,
        wonLevel = false;
    let cur = null;

    /* ---------------- timers (freezable) ---------------- */
    const timers = new Map();
    let timerSeq = 0;
    let wasFrozen = true;

    function armTimer(rec) {
        rec.startedAt = Date.now();
        rec.handle = setTimeout(() => {
            timers.delete(rec.id);
            rec.handle = 0;
            rec.fn();
        }, Math.max(0, rec.remaining));
    }
    function after(ms, fn) {
        const id = ++timerSeq;
        const rec = { id, fn, remaining: ms, startedAt: 0, handle: 0 };
        timers.set(id, rec);
        if (!frozen()) armTimer(rec);
    }
    function clearTimers() {
        for (const rec of timers.values()) if (rec.handle) clearTimeout(rec.handle);
        timers.clear();
    }
    function frozen() { return paused || helpOpen || cheatOpen; }
    /* Cheats panel freezes timers but must still allow its own buttons. */
    function inputLocked() { return paused || helpOpen; }
    function freezeTimers() {
        for (const rec of timers.values()) {
            if (!rec.handle) continue;
            clearTimeout(rec.handle);
            rec.handle = 0;
            rec.remaining = Math.max(0, rec.remaining - (Date.now() - rec.startedAt));
        }
    }
    function resumeTimers() {
        for (const rec of timers.values()) if (!rec.handle) armTimer(rec);
    }
    function syncFreeze() {
        const next = frozen();
        if (next === wasFrozen) return;
        wasFrozen = next;
        if (next) freezeTimers();
        else resumeTimers();
    }

    function levelLabel(n) {
        return n > CAMPAIGN_LEVELS ? "Endless " + n : n + "/" + CAMPAIGN_LEVELS;
    }

    function setPrimary(label) {
        const ov = ui.overlay("over");
        const btn = ov ? ov.querySelector('[data-act="start"]') : root.querySelector('[data-act="start"]');
        if (btn) btn.textContent = label;
    }

    /* ---------------- UI sync ---------------- */
    function syncUI() {
        ui.setChip("round", levelLabel(levelNum));
        ui.setChip("lives", String(lives));
        ui.setChip("clue", String(clueCount) + "/3");
        ui.setChip("status", frozen() ? "Paused" : !started ? "Ready" : over ? (wonLevel ? "Clear" : "Over") : "Playing");
        ui.setButton("pause", {
            label: paused ? "Resume" : "Pause",
            icon: paused ? "play" : "pause",
        });
        if (moreBtn) moreBtn.disabled = clueCount >= 3 || over || !started || frozen();
        const canCheat = started && !over && !inputLocked();
        for (const kind of Object.keys(cheatBtns)) {
            const btn = cheatBtns[kind];
            if (!btn) continue;
            btn.disabled = !canCheat
                || (kind === "clue" && clueCount >= 3)
                || ((kind === "answer" || kind === "skip") && (!cur || lock));
        }
        ui.overlay("over").hidden = !over || helpOpen || cheatOpen || paused;
        ui.overlay("cheat").hidden = !cheatOpen || helpOpen || paused;
        ui.overlay("pause").hidden = !paused || helpOpen || cheatOpen;
        ui.overlay("help").hidden = !helpOpen;
    }

    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        helpOpen = next;
        if (helpOpen) { cheatOpen = false; paused = false; }
        if (!helpOpen && !started) startLevel(levelNum);
        syncFreeze();
        syncUI();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) { helpOpen = false; paused = false; }
        syncFreeze();
        syncUI();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatOpen = false; }
        syncFreeze();
        syncUI();
    }

    /* ---------------- board rendering ---------------- */
    function addClue(index, text) {
        const row = ui.mk("div", { class: "gw-clue" }, clues);
        ui.mk("span", { class: "gw-n", text: String(index + 1) }, row);
        ui.mk("span", { text }, row);
    }

    function renderCase() {
        lock = false;
        cur = pickRoundFromLevel(getLevel(levelNum));
        clueCount = 1;
        tile.classList.remove("solved");
        clues.replaceChildren();
        addClue(0, cur.target.clues[0]);
        fb.textContent = "";
        fb.className = "gw-feedback";
        opts.replaceChildren();
        cur.options.forEach((name, index) => {
            ui.mk("button", {
                type: "button", class: "gw-opt", text: name,
                "data-opt": String(index),
            }, opts);
        });
        syncUI();
    }

    function revealClue() {
        if (clueCount >= 3 || over || !started || inputLocked() || !cur) return;
        addClue(clueCount, cur.target.clues[clueCount]);
        clueCount++;
        syncUI();
    }

    function persistProgressOnClear(clearedLevel) {
        const n = clampLevel(clearedLevel);
        if (n <= CAMPAIGN_LEVELS) {
            if (n > progress.highestCleared) progress.highestCleared = n;
            if (progress.highestCleared >= CAMPAIGN_LEVELS) {
                progress.currentLevel = Math.max(progress.currentLevel, CAMPAIGN_LEVELS + 1);
            } else {
                progress.currentLevel = Math.max(progress.currentLevel, progress.highestCleared + 1);
            }
        } else {
            if (progress.highestCleared < CAMPAIGN_LEVELS) progress.highestCleared = CAMPAIGN_LEVELS;
            if (n > progress.endlessBest) progress.endlessBest = n;
            progress.currentLevel = Math.max(progress.currentLevel, n + 1);
        }
        saveProgress(progress);
    }

    function winLevel() {
        over = true;
        wonLevel = true;
        const cleared = levelNum;
        persistProgressOnClear(cleared);
        const next = cleared + 1;
        ovTitle.textContent = cleared > CAMPAIGN_LEVELS ? "Endless case solved!" : "Level " + cleared + " clear!";
        ovTitle.className = "mgp-ov-title mgp-win";
        if (cleared === CAMPAIGN_LEVELS) {
            ovReason.textContent = "You cleared all 100 handcrafted levels. Level 101+ is endless mode — new cases keep coming!";
        } else if (cleared > CAMPAIGN_LEVELS) {
            ovReason.textContent = "You solved " + cur.target.name + ". Endless level " + cleared + " cleared. Keep going!";
        } else {
            ovReason.textContent = "It was a " + cur.target.name + "! Ready for level " + next + "?";
        }
        setPrimary(cleared >= CAMPAIGN_LEVELS ? "Next endless level" : "Next level");
        levelNum = next;
        progress.currentLevel = next;
        saveProgress(progress);
        syncUI();
    }

    function loseLevel() {
        over = true;
        wonLevel = false;
        ovTitle.textContent = "Out of lives";
        ovTitle.className = "mgp-ov-title mgp-lose";
        ovReason.textContent =
            "The animal was a " + cur.target.name + ". Level " + levelLabel(levelNum) + " not cleared — try again, detective.";
        setPrimary("Try again");
        progress.currentLevel = levelNum;
        saveProgress(progress);
        syncUI();
    }

    function guess(index) {
        if (lock || over || !started || inputLocked() || !cur) return;
        lock = true;
        const chosen = cur.options[index];
        const buttons = Array.from(opts.children);
        buttons.forEach((button) => { button.disabled = true; });
        const good = chosen === cur.target.name;
        if (buttons[index]) buttons[index].classList.add(good ? "good" : "bad");
        if (good) {
            tile.classList.add("solved");
            fb.textContent = "It was a " + cur.target.name + "!";
            fb.className = "gw-feedback good";
            syncUI();
            after(900, () => { if (!started || over) return; winLevel(); });
        } else {
            lives--;
            fb.textContent = "Not " + (/^[aeiou]/i.test(chosen) ? "an" : "a") + " " + chosen + "...";
            fb.className = "gw-feedback bad";
            if (lives <= 0) {
                syncUI();
                after(900, loseLevel);
                return;
            }
            revealClue();
            syncUI();
            after(900, () => {
                if (over || !started) return;
                lock = false;
                buttons.forEach((button) => { button.disabled = false; });
                if (buttons[index]) buttons[index].classList.remove("bad");
                syncUI();
            });
        }
    }

    /* ---------------- session flow ---------------- */
    function startLevel(n) {
        clearTimers();
        progress = loadProgress();
        levelNum = clampLevel(n || progress.currentLevel || 1);
        lives = LIVES;
        over = false;
        wonLevel = false;
        started = true;
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        ovReason.textContent = "";
        setPrimary("Start game");
        syncFreeze();
        renderCase();
    }

    function startFromOverlay() {
        if (helpOpen) { toggleHelp(false); return; }
        if (over) {
            // wonLevel means levelNum was already advanced; failed means retry same levelNum.
            startLevel(levelNum);
            return;
        }
        if (!started) startLevel(levelNum);
    }

    function runCheat(kind) {
        if (!started || over || inputLocked() || !cur) return;
        if (kind === "clue") {
            while (clueCount < 3) revealClue();
        } else if (kind === "answer") {
            const index = cur.options.indexOf(cur.target.name);
            if (index >= 0 && opts.children[index]) opts.children[index].classList.add("good");
        } else if (kind === "skip") {
            const index = cur.options.indexOf(cur.target.name);
            if (index >= 0) { lock = false; guess(index); }
        } else if (kind === "life") {
            lives = Math.min(LIVES + 2, lives + 1);
            syncUI();
        }
    }

    /* ---------------- events ---------------- */
    function handleClick(event) {
        const target = event.target;
        if (!target || !target.closest) return;
        if (target.closest("[data-exit]")) { onExit(); return; }
        if (target.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (target.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (target.closest("[data-resume]")) { togglePause(false); return; }
        const opt = target.closest("[data-opt]");
        if (opt) { guess(Number(opt.dataset.opt)); return; }
        const cheat = target.closest("[data-cheat]");
        if (cheat) { runCheat(cheat.dataset.cheat); return; }
        const action = target.closest("[data-act]");
        if (!action) return;
        switch (action.dataset.act) {
            case "help": toggleHelp(); break;
            case "cheats": toggleCheats(); break;
            case "pause": togglePause(); break;
            case "more": revealClue(); break;
            case "restart": startLevel(levelNum); break;
            case "start": startFromOverlay(); break;
            default: break;
        }
    }

    function onKey(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            return;
        }
        if (event.key === "h" || event.key === "H") { toggleHelp(); return; }
        if (helpOpen) return;
        if (event.key === "c" || event.key === "C") { toggleCheats(); return; }
        if (cheatOpen) return;
        if (event.key === "p" || event.key === "P") { togglePause(); return; }
        if (paused) return;
        if (event.key === "r" || event.key === "R") { startLevel(levelNum); return; }
        if (event.key >= "1" && event.key <= "4") guess(Number(event.key) - 1);
        else if (event.key === "m" || event.key === "M" || event.key === "?") revealClue();
        else if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            if (!started || over || helpOpen) startFromOverlay();
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    /* First thing after launch: the How to play modal. */
    renderCase();
    syncUI();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"guess-who"));
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            clearTimers();
        },
    };
}
