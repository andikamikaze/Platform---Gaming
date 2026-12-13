/*
 * Campaign data for guess-who. Levels 1-100 are the handcrafted animal cases
 * ported verbatim from Gaming/guess-who.js; 101+ is the legacy endless
 * generator backed by the same cases plus the extra rule pool.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type GuessWhoCase, clampLevel, createSeededRandom, shuffle } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/guess-who.js (100 handcrafted animal cases). */
const LEGACY_LEVELS: readonly GuessWhoCase[] = [
  {
    "answer": "Cat",
    "clues": [
      "I am a common pet that likes to nap.",
      "I say meow and chase mice.",
      "I have whiskers and soft fur."
    ],
    "options": [
      "Cat",
      "Dog",
      "Rabbit",
      "Duck"
    ]
  },
  {
    "answer": "Dog",
    "clues": [
      "I am a pet that loves to play fetch.",
      "I wag my tail when I am happy.",
      "I bark to say hello."
    ],
    "options": [
      "Dog",
      "Cat",
      "Goat",
      "Horse"
    ]
  },
  {
    "answer": "Cow",
    "clues": [
      "I live on a farm and eat grass.",
      "People get milk from me.",
      "I say moo."
    ],
    "options": [
      "Cow",
      "Pig",
      "Sheep",
      "Horse"
    ]
  },
  {
    "answer": "Duck",
    "clues": [
      "I am a bird that loves water.",
      "I have webbed feet for swimming.",
      "I say quack."
    ],
    "options": [
      "Duck",
      "Chicken",
      "Goose",
      "Turkey"
    ]
  },
  {
    "answer": "Fish",
    "clues": [
      "I live in water all the time.",
      "I use fins and a tail to swim.",
      "I breathe through gills."
    ],
    "options": [
      "Fish",
      "Frog",
      "Turtle",
      "Crab"
    ]
  },
  {
    "answer": "Bird",
    "clues": [
      "I have feathers and a beak.",
      "Most of us can fly in the sky.",
      "I hatch from an egg."
    ],
    "options": [
      "Bird",
      "Bat",
      "Bee",
      "Butterfly"
    ]
  },
  {
    "answer": "Horse",
    "clues": [
      "People can ride on my back.",
      "I have a mane and a long tail.",
      "I say neigh."
    ],
    "options": [
      "Horse",
      "Cow",
      "Donkey",
      "Zebra"
    ]
  },
  {
    "answer": "Chicken",
    "clues": [
      "I am a farm bird that cannot fly far.",
      "I lay eggs for people to eat.",
      "I say cluck-cluck."
    ],
    "options": [
      "Chicken",
      "Duck",
      "Parrot",
      "Owl"
    ]
  },
  {
    "answer": "Frog",
    "clues": [
      "I can live on land and in water.",
      "I jump with my strong back legs.",
      "I say ribbit."
    ],
    "options": [
      "Frog",
      "Fish",
      "Lizard",
      "Turtle"
    ]
  },
  {
    "answer": "Rabbit",
    "clues": [
      "I have long ears and a fluffy tail.",
      "I love to eat carrots and hop around.",
      "I am also called a bunny."
    ],
    "options": [
      "Rabbit",
      "Mouse",
      "Deer",
      "Cat"
    ]
  },
  {
    "answer": "Elephant",
    "clues": [
      "I am the largest animal on land.",
      "I drink with my long trunk.",
      "My big ears flap to keep me cool."
    ],
    "options": [
      "Elephant",
      "Hippo",
      "Rhino",
      "Giraffe"
    ]
  },
  {
    "answer": "Lion",
    "clues": [
      "I am a big wild cat.",
      "The male has a thick mane.",
      "People call me the king of the jungle."
    ],
    "options": [
      "Lion",
      "Tiger",
      "Bear",
      "Leopard"
    ]
  },
  {
    "answer": "Monkey",
    "clues": [
      "I love to climb trees.",
      "I use my hands and tail to swing.",
      "I like to eat bananas."
    ],
    "options": [
      "Monkey",
      "Gorilla",
      "Koala",
      "Sloth"
    ]
  },
  {
    "answer": "Turtle",
    "clues": [
      "I carry my home on my back.",
      "I move very slowly.",
      "I have a hard shell."
    ],
    "options": [
      "Turtle",
      "Snail",
      "Crab",
      "Frog"
    ]
  },
  {
    "answer": "Snake",
    "clues": [
      "I have no legs.",
      "I slither on the ground.",
      "Some of us make a hissing sound."
    ],
    "options": [
      "Snake",
      "Worm",
      "Lizard",
      "Eel"
    ]
  },
  {
    "answer": "Bee",
    "clues": [
      "I am a small insect that can fly.",
      "I make sweet honey.",
      "I can sting when scared."
    ],
    "options": [
      "Bee",
      "Ant",
      "Butterfly",
      "Fly"
    ]
  },
  {
    "answer": "Butterfly",
    "clues": [
      "I start life as a caterpillar.",
      "I have colorful wings.",
      "I fly from flower to flower."
    ],
    "options": [
      "Butterfly",
      "Bee",
      "Dragonfly",
      "Moth"
    ]
  },
  {
    "answer": "Pig",
    "clues": [
      "I live on a farm and like mud.",
      "I have a curly tail and a flat snout.",
      "I say oink."
    ],
    "options": [
      "Pig",
      "Cow",
      "Goat",
      "Sheep"
    ]
  },
  {
    "answer": "Sheep",
    "clues": [
      "I live on a farm in a flock.",
      "My woolly coat gives us warm clothes.",
      "I say baa."
    ],
    "options": [
      "Sheep",
      "Goat",
      "Cow",
      "Llama"
    ]
  },
  {
    "answer": "Mouse",
    "clues": [
      "I am a very small animal.",
      "I have big round ears and a thin tail.",
      "I love cheese and squeak."
    ],
    "options": [
      "Mouse",
      "Rat",
      "Hamster",
      "Rabbit"
    ]
  },
  {
    "answer": "Penguin",
    "clues": [
      "I am a bird, but I cannot fly.",
      "My feathers look like a black-and-white tuxedo.",
      "I waddle across the ice of Antarctica."
    ],
    "options": [
      "Penguin",
      "Puffin",
      "Seal",
      "Duck"
    ]
  },
  {
    "answer": "Giraffe",
    "clues": [
      "I am the tallest animal in the world.",
      "My neck is long but has only 7 bones.",
      "I snack on leaves at the top of trees."
    ],
    "options": [
      "Giraffe",
      "Camel",
      "Horse",
      "Deer"
    ]
  },
  {
    "answer": "Dolphin",
    "clues": [
      "I live in the sea, yet I am not a fish.",
      "I am playful and love to surf the waves.",
      "I breathe air through a blowhole on my head."
    ],
    "options": [
      "Dolphin",
      "Shark",
      "Whale",
      "Seal"
    ]
  },
  {
    "answer": "Bear",
    "clues": [
      "I am big, furry, and very strong.",
      "I love honey and fish.",
      "Some of us sleep through the winter."
    ],
    "options": [
      "Bear",
      "Lion",
      "Wolf",
      "Gorilla"
    ]
  },
  {
    "answer": "Zebra",
    "clues": [
      "I look like a horse with a pattern.",
      "My coat has black and white stripes.",
      "I live in Africa."
    ],
    "options": [
      "Zebra",
      "Horse",
      "Donkey",
      "Giraffe"
    ]
  },
  {
    "answer": "Kangaroo",
    "clues": [
      "I carry my baby in a pouch.",
      "I move by hopping, not walking.",
      "I come from Australia."
    ],
    "options": [
      "Kangaroo",
      "Rabbit",
      "Deer",
      "Koala"
    ]
  },
  {
    "answer": "Owl",
    "clues": [
      "I hunt when the sun goes down.",
      "My head turns almost all the way around.",
      "My silent wings swoop on mice at night."
    ],
    "options": [
      "Owl",
      "Eagle",
      "Bat",
      "Hawk"
    ]
  },
  {
    "answer": "Shark",
    "clues": [
      "I am a big fish with sharp teeth.",
      "I have fins and a strong tail.",
      "I am a top hunter in the ocean."
    ],
    "options": [
      "Shark",
      "Dolphin",
      "Whale",
      "Crocodile"
    ]
  },
  {
    "answer": "Crocodile",
    "clues": [
      "I am a big reptile with tough skin.",
      "I wait quietly in rivers and swamps.",
      "I have a long snout full of sharp teeth."
    ],
    "options": [
      "Crocodile",
      "Alligator",
      "Lizard",
      "Snake"
    ]
  },
  {
    "answer": "Parrot",
    "clues": [
      "I am a colorful bird.",
      "I can copy human words.",
      "I have a curved beak."
    ],
    "options": [
      "Parrot",
      "Owl",
      "Eagle",
      "Flamingo"
    ]
  },
  {
    "answer": "Camel",
    "clues": [
      "I store fat in my hump, not water.",
      "I can close my nostrils in a sandstorm.",
      "I am called the ship of the desert."
    ],
    "options": [
      "Camel",
      "Horse",
      "Donkey",
      "Llama"
    ]
  },
  {
    "answer": "Octopus",
    "clues": [
      "I have eight arms and no bones.",
      "When scared, I shoot a cloud of ink.",
      "I can change color to hide."
    ],
    "options": [
      "Octopus",
      "Squid",
      "Jellyfish",
      "Starfish"
    ]
  },
  {
    "answer": "Bat",
    "clues": [
      "I am the only mammal that can truly fly.",
      "I sleep hanging upside down.",
      "I find my way in the dark using echoes."
    ],
    "options": [
      "Bat",
      "Owl",
      "Eagle",
      "Butterfly"
    ]
  },
  {
    "answer": "Cheetah",
    "clues": [
      "I am the fastest runner on land.",
      "My golden coat is covered in spots.",
      "I sprint across the African savanna."
    ],
    "options": [
      "Cheetah",
      "Leopard",
      "Tiger",
      "Lion"
    ]
  },
  {
    "answer": "Whale",
    "clues": [
      "I am the largest animal on Earth.",
      "I live in the ocean but breathe air.",
      "I sing songs underwater."
    ],
    "options": [
      "Whale",
      "Shark",
      "Dolphin",
      "Seal"
    ]
  },
  {
    "answer": "Panda",
    "clues": [
      "I am a black-and-white bear.",
      "I spend most of my day eating bamboo.",
      "I live in the mountains of China."
    ],
    "options": [
      "Panda",
      "Polar Bear",
      "Koala",
      "Raccoon"
    ]
  },
  {
    "answer": "Fox",
    "clues": [
      "I am a clever animal with a bushy tail.",
      "I am related to dogs and wolves.",
      "I am known for being sly."
    ],
    "options": [
      "Fox",
      "Wolf",
      "Dog",
      "Cat"
    ]
  },
  {
    "answer": "Wolf",
    "clues": [
      "I live and hunt in a pack.",
      "I howl at the moon in stories.",
      "I am a wild relative of the dog."
    ],
    "options": [
      "Wolf",
      "Fox",
      "Dog",
      "Coyote"
    ]
  },
  {
    "answer": "Deer",
    "clues": [
      "I am a gentle forest animal.",
      "Males grow antlers on their heads.",
      "I can run fast and leap high."
    ],
    "options": [
      "Deer",
      "Horse",
      "Goat",
      "Moose"
    ]
  },
  {
    "answer": "Squirrel",
    "clues": [
      "I am a small animal that climbs trees.",
      "I have a big bushy tail.",
      "I collect nuts and hide them."
    ],
    "options": [
      "Squirrel",
      "Mouse",
      "Chipmunk",
      "Rabbit"
    ]
  },
  {
    "answer": "Tiger",
    "clues": [
      "I am a big cat with a striped coat.",
      "I am a powerful hunter.",
      "I live in parts of Asia."
    ],
    "options": [
      "Tiger",
      "Lion",
      "Cheetah",
      "Leopard"
    ]
  },
  {
    "answer": "Hippo",
    "clues": [
      "I am a huge animal that loves water.",
      "I have a big mouth and thick skin.",
      "I spend hot days in rivers in Africa."
    ],
    "options": [
      "Hippo",
      "Elephant",
      "Rhino",
      "Walrus"
    ]
  },
  {
    "answer": "Rhino",
    "clues": [
      "I am a large, heavy animal with thick skin.",
      "I have one or two horns on my nose.",
      "I often live in grasslands."
    ],
    "options": [
      "Rhino",
      "Hippo",
      "Elephant",
      "Buffalo"
    ]
  },
  {
    "answer": "Flamingo",
    "clues": [
      "I am a tall bird with long legs.",
      "My feathers can be pink.",
      "I often stand on one leg."
    ],
    "options": [
      "Flamingo",
      "Stork",
      "Crane",
      "Parrot"
    ]
  },
  {
    "answer": "Peacock",
    "clues": [
      "I am a bird famous for my tail.",
      "I spread colorful feathers like a fan.",
      "The male is much more colorful than the female."
    ],
    "options": [
      "Peacock",
      "Parrot",
      "Turkey",
      "Flamingo"
    ]
  },
  {
    "answer": "Eagle",
    "clues": [
      "I am a large bird of prey.",
      "I have sharp talons and great eyesight.",
      "I build nests high on cliffs or trees."
    ],
    "options": [
      "Eagle",
      "Owl",
      "Hawk",
      "Vulture"
    ]
  },
  {
    "answer": "Seal",
    "clues": [
      "I live near the ocean and love to swim.",
      "I have flippers instead of legs.",
      "I bark and clap my flippers in shows."
    ],
    "options": [
      "Seal",
      "Walrus",
      "Dolphin",
      "Penguin"
    ]
  },
  {
    "answer": "Crab",
    "clues": [
      "I walk sideways on the beach.",
      "I have a hard shell and two claws.",
      "I live in the ocean or on shore."
    ],
    "options": [
      "Crab",
      "Lobster",
      "Spider",
      "Turtle"
    ]
  },
  {
    "answer": "Jellyfish",
    "clues": [
      "I am a soft sea animal with no bones.",
      "I have long tentacles that can sting.",
      "I float and pulse through the water."
    ],
    "options": [
      "Jellyfish",
      "Octopus",
      "Squid",
      "Starfish"
    ]
  },
  {
    "answer": "Starfish",
    "clues": [
      "I live on the ocean floor.",
      "I usually have five arms.",
      "My shape looks like a star."
    ],
    "options": [
      "Starfish",
      "Jellyfish",
      "Crab",
      "Octopus"
    ]
  },
  {
    "answer": "Koala",
    "clues": [
      "I am a sleepy animal that hugs trees.",
      "I eat eucalyptus leaves.",
      "I carry my baby in a pouch in Australia."
    ],
    "options": [
      "Koala",
      "Panda",
      "Sloth",
      "Kangaroo"
    ]
  },
  {
    "answer": "Sloth",
    "clues": [
      "I move very, very slowly.",
      "I hang upside down from tree branches.",
      "I live in rainforests of Central and South America."
    ],
    "options": [
      "Sloth",
      "Koala",
      "Monkey",
      "Bat"
    ]
  },
  {
    "answer": "Gorilla",
    "clues": [
      "I am the largest kind of ape.",
      "I am strong but mostly gentle.",
      "I live in forests in Africa."
    ],
    "options": [
      "Gorilla",
      "Monkey",
      "Bear",
      "Chimpanzee"
    ]
  },
  {
    "answer": "Hedgehog",
    "clues": [
      "I am small and covered in spines.",
      "I roll into a ball when scared.",
      "I come out at night to look for food."
    ],
    "options": [
      "Hedgehog",
      "Porcupine",
      "Mouse",
      "Armadillo"
    ]
  },
  {
    "answer": "Raccoon",
    "clues": [
      "I have a black mask around my eyes.",
      "I have a striped, bushy tail.",
      "I often wash my food in water."
    ],
    "options": [
      "Raccoon",
      "Panda",
      "Fox",
      "Badger"
    ]
  },
  {
    "answer": "Hamster",
    "clues": [
      "I am a tiny pet that fits in your hand.",
      "I store food in my cheeks.",
      "I like to run on a wheel."
    ],
    "options": [
      "Hamster",
      "Mouse",
      "Guinea Pig",
      "Rabbit"
    ]
  },
  {
    "answer": "Goat",
    "clues": [
      "I am a farm animal with horns.",
      "I like to climb and nibble on plants.",
      "I can make a bleating sound."
    ],
    "options": [
      "Goat",
      "Sheep",
      "Deer",
      "Cow"
    ]
  },
  {
    "answer": "Donkey",
    "clues": [
      "I look like a small horse with long ears.",
      "I am known for being stubborn.",
      "I make a loud braying sound."
    ],
    "options": [
      "Donkey",
      "Horse",
      "Zebra",
      "Mule"
    ]
  },
  {
    "answer": "Turkey",
    "clues": [
      "I am a large farm bird.",
      "I make a gobbling sound.",
      "People often eat me on special holidays."
    ],
    "options": [
      "Turkey",
      "Chicken",
      "Peacock",
      "Goose"
    ]
  },
  {
    "answer": "Goose",
    "clues": [
      "I am a bird that likes water and grass.",
      "I have a long neck and webbed feet.",
      "I can honk loudly."
    ],
    "options": [
      "Goose",
      "Duck",
      "Swan",
      "Chicken"
    ]
  },
  {
    "answer": "Ant",
    "clues": [
      "I am a tiny insect that lives in a colony.",
      "I can carry food much heavier than me.",
      "I work together with many others in a nest."
    ],
    "options": [
      "Ant",
      "Bee",
      "Beetle",
      "Spider"
    ]
  },
  {
    "answer": "Spider",
    "clues": [
      "I have eight legs.",
      "I spin webs to catch food.",
      "I am not an insect."
    ],
    "options": [
      "Spider",
      "Ant",
      "Crab",
      "Scorpion"
    ]
  },
  {
    "answer": "Snail",
    "clues": [
      "I move very slowly and leave a slimy trail.",
      "I carry a spiral shell on my back.",
      "I have soft body and tiny feelers."
    ],
    "options": [
      "Snail",
      "Turtle",
      "Slug",
      "Worm"
    ]
  },
  {
    "answer": "Ladybug",
    "clues": [
      "I am a small, round beetle.",
      "My wings are often red with black spots.",
      "Gardeners like me because I eat pests."
    ],
    "options": [
      "Ladybug",
      "Bee",
      "Butterfly",
      "Ant"
    ]
  },
  {
    "answer": "Dragonfly",
    "clues": [
      "I am an insect with four clear wings.",
      "I fly fast near ponds and streams.",
      "I have a long, thin body."
    ],
    "options": [
      "Dragonfly",
      "Butterfly",
      "Bee",
      "Mosquito"
    ]
  },
  {
    "answer": "Lizard",
    "clues": [
      "I am a reptile with four legs and a tail.",
      "I like to bask in the sun.",
      "Some of us can drop our tail to escape."
    ],
    "options": [
      "Lizard",
      "Snake",
      "Frog",
      "Crocodile"
    ]
  },
  {
    "answer": "Chameleon",
    "clues": [
      "I am a lizard that can change color.",
      "My eyes can move in different directions.",
      "I catch insects with a long sticky tongue."
    ],
    "options": [
      "Chameleon",
      "Lizard",
      "Frog",
      "Gecko"
    ]
  },
  {
    "answer": "Seahorse",
    "clues": [
      "I am a tiny sea creature with a curled tail.",
      "My head looks like a horse's head.",
      "The father carries the babies."
    ],
    "options": [
      "Seahorse",
      "Fish",
      "Jellyfish",
      "Starfish"
    ]
  },
  {
    "answer": "Lobster",
    "clues": [
      "I live on the ocean floor.",
      "I have big claws and a hard shell.",
      "I look like a large sea insect."
    ],
    "options": [
      "Lobster",
      "Crab",
      "Shrimp",
      "Octopus"
    ]
  },
  {
    "answer": "Stingray",
    "clues": [
      "I am a flat sea animal.",
      "I glide through the water like a flying carpet.",
      "I have a tail that can sting."
    ],
    "options": [
      "Stingray",
      "Shark",
      "Jellyfish",
      "Dolphin"
    ]
  },
  {
    "answer": "Polar Bear",
    "clues": [
      "I am a large bear with white fur.",
      "I live in the cold Arctic.",
      "I am a strong swimmer and hunt on ice."
    ],
    "options": [
      "Polar Bear",
      "Panda",
      "Brown Bear",
      "Wolf"
    ]
  },
  {
    "answer": "Walrus",
    "clues": [
      "I am a large sea mammal with tusks.",
      "I have whiskers and thick blubber.",
      "I rest on ice in the Arctic."
    ],
    "options": [
      "Walrus",
      "Seal",
      "Hippo",
      "Manatee"
    ]
  },
  {
    "answer": "Reindeer",
    "clues": [
      "I am a deer that lives in cold places.",
      "Both males and females can grow antlers.",
      "I am famous for pulling a sleigh in stories."
    ],
    "options": [
      "Reindeer",
      "Moose",
      "Deer",
      "Elk"
    ]
  },
  {
    "answer": "Moose",
    "clues": [
      "I am the largest member of the deer family.",
      "I have huge flat antlers.",
      "I live in northern forests."
    ],
    "options": [
      "Moose",
      "Deer",
      "Reindeer",
      "Elk"
    ]
  },
  {
    "answer": "Arctic Fox",
    "clues": [
      "I am a small fox built for cold weather.",
      "My fur turns white in winter.",
      "I live in the Arctic."
    ],
    "options": [
      "Arctic Fox",
      "Wolf",
      "Polar Bear",
      "Rabbit"
    ]
  },
  {
    "answer": "Leopard",
    "clues": [
      "I am a spotted big cat.",
      "I am a strong climber and often rest in trees.",
      "I am quieter and more solitary than lions."
    ],
    "options": [
      "Leopard",
      "Cheetah",
      "Tiger",
      "Jaguar"
    ]
  },
  {
    "answer": "Hyena",
    "clues": [
      "I am known for a laugh-like sound.",
      "I live in groups in Africa.",
      "I am both a hunter and a scavenger."
    ],
    "options": [
      "Hyena",
      "Wolf",
      "Jackal",
      "Dog"
    ]
  },
  {
    "answer": "Buffalo",
    "clues": [
      "I am a large, heavy animal with curved horns.",
      "I often live in herds.",
      "I graze on grass in Africa or Asia."
    ],
    "options": [
      "Buffalo",
      "Cow",
      "Rhino",
      "Yak"
    ]
  },
  {
    "answer": "Ostrich",
    "clues": [
      "I am the largest bird in the world.",
      "I cannot fly, but I run very fast.",
      "I have a long neck and long legs."
    ],
    "options": [
      "Ostrich",
      "Emu",
      "Flamingo",
      "Penguin"
    ]
  },
  {
    "answer": "Meerkat",
    "clues": [
      "I am a small animal that stands upright to look around.",
      "I live in groups in the desert.",
      "I am related to mongooses."
    ],
    "options": [
      "Meerkat",
      "Squirrel",
      "Prairie Dog",
      "Raccoon"
    ]
  },
  {
    "answer": "Orangutan",
    "clues": [
      "I am a great ape with long reddish hair.",
      "I spend much of my life in trees.",
      "My name means person of the forest."
    ],
    "options": [
      "Orangutan",
      "Gorilla",
      "Chimpanzee",
      "Monkey"
    ]
  },
  {
    "answer": "Chimpanzee",
    "clues": [
      "I am an intelligent ape that uses tools.",
      "I live in social groups in African forests.",
      "I am one of humans' closest relatives."
    ],
    "options": [
      "Chimpanzee",
      "Gorilla",
      "Orangutan",
      "Monkey"
    ]
  },
  {
    "answer": "Platypus",
    "clues": [
      "I am a mammal that lays eggs.",
      "I have a duck-like bill and webbed feet.",
      "I live in rivers in Australia."
    ],
    "options": [
      "Platypus",
      "Beaver",
      "Otter",
      "Duck"
    ]
  },
  {
    "answer": "Echidna",
    "clues": [
      "I am a spiny mammal that lays eggs.",
      "I eat ants and termites with a long tongue.",
      "I live in Australia and New Guinea."
    ],
    "options": [
      "Echidna",
      "Hedgehog",
      "Porcupine",
      "Armadillo"
    ]
  },
  {
    "answer": "Armadillo",
    "clues": [
      "I am covered in hard, bony plates.",
      "I can roll or curl to protect myself.",
      "I dig burrows and eat insects."
    ],
    "options": [
      "Armadillo",
      "Hedgehog",
      "Turtle",
      "Pangolin"
    ]
  },
  {
    "answer": "Otter",
    "clues": [
      "I am a playful mammal that loves water.",
      "I often float on my back while eating.",
      "I have thick fur that keeps me warm."
    ],
    "options": [
      "Otter",
      "Beaver",
      "Seal",
      "Weasel"
    ]
  },
  {
    "answer": "Beaver",
    "clues": [
      "I build dams with sticks and mud.",
      "I have big front teeth for chewing wood.",
      "My flat tail helps me swim."
    ],
    "options": [
      "Beaver",
      "Otter",
      "Rat",
      "Platypus"
    ]
  },
  {
    "answer": "Porcupine",
    "clues": [
      "I am covered in sharp quills.",
      "I raise my quills when I feel threatened.",
      "I am a slow-moving rodent."
    ],
    "options": [
      "Porcupine",
      "Hedgehog",
      "Echidna",
      "Armadillo"
    ]
  },
  {
    "answer": "Hummingbird",
    "clues": [
      "I am a tiny bird that can hover in place.",
      "My wings beat very fast.",
      "I drink nectar from flowers."
    ],
    "options": [
      "Hummingbird",
      "Sparrow",
      "Butterfly",
      "Bee"
    ]
  },
  {
    "answer": "Woodpecker",
    "clues": [
      "I peck at tree trunks with my strong beak.",
      "I look for insects under bark.",
      "My drumming sound can be heard in forests."
    ],
    "options": [
      "Woodpecker",
      "Parrot",
      "Eagle",
      "Owl"
    ]
  },
  {
    "answer": "Pelican",
    "clues": [
      "I am a large water bird.",
      "I have a big throat pouch for catching fish.",
      "You often see me near coasts and lakes."
    ],
    "options": [
      "Pelican",
      "Flamingo",
      "Seagull",
      "Swan"
    ]
  },
  {
    "answer": "Swan",
    "clues": [
      "I am a graceful water bird with a long neck.",
      "I am often white and glide on lakes.",
      "My babies are called cygnets."
    ],
    "options": [
      "Swan",
      "Goose",
      "Duck",
      "Pelican"
    ]
  },
  {
    "answer": "Toucan",
    "clues": [
      "I am a tropical bird with a huge colorful beak.",
      "I live in rainforests.",
      "My beak looks heavy but is actually light."
    ],
    "options": [
      "Toucan",
      "Parrot",
      "Pelican",
      "Hornbill"
    ]
  },
  {
    "answer": "Komodo Dragon",
    "clues": [
      "I am the largest living lizard.",
      "I have a powerful bite and a forked tongue.",
      "I live on a few islands in Indonesia."
    ],
    "options": [
      "Komodo Dragon",
      "Crocodile",
      "Iguana",
      "Monitor Lizard"
    ]
  },
  {
    "answer": "Narwhal",
    "clues": [
      "I am a sea mammal related to whales.",
      "Males have a long spiral tusk.",
      "I live in cold Arctic waters."
    ],
    "options": [
      "Narwhal",
      "Whale",
      "Dolphin",
      "Swordfish"
    ]
  },
  {
    "answer": "Manta Ray",
    "clues": [
      "I am a huge, gentle sea animal with wing-like fins.",
      "I filter tiny food from the water.",
      "I glide gracefully through the ocean."
    ],
    "options": [
      "Manta Ray",
      "Stingray",
      "Shark",
      "Whale"
    ]
  },
  {
    "answer": "Axolotl",
    "clues": [
      "I am an amphibian that keeps my frilly gills.",
      "I can regrow lost body parts.",
      "I am native to lakes near Mexico City."
    ],
    "options": [
      "Axolotl",
      "Salamander",
      "Frog",
      "Newt"
    ]
  },
  {
    "answer": "Pangolin",
    "clues": [
      "I am covered in overlapping scales.",
      "I curl into a ball when threatened.",
      "I eat ants and termites with a long tongue."
    ],
    "options": [
      "Pangolin",
      "Armadillo",
      "Anteater",
      "Echidna"
    ]
  },
  {
    "answer": "Okapi",
    "clues": [
      "I look like a mix of a giraffe and a zebra.",
      "I have a long tongue and striped legs.",
      "I live in forests of Central Africa."
    ],
    "options": [
      "Okapi",
      "Zebra",
      "Giraffe",
      "Deer"
    ]
  },
  {
    "answer": "Tarsier",
    "clues": [
      "I am a tiny primate with huge eyes.",
      "I am active at night and can leap far.",
      "I live in Southeast Asian forests."
    ],
    "options": [
      "Tarsier",
      "Lemur",
      "Monkey",
      "Owl"
    ]
  }
];

/* Extra animals the legacy endless generator can draw from after level 100. */
const RULE_POOL: readonly GuessWhoCase[] = [
  {
    "answer": "Tuna",
    "clues": [
      "I am a fast fish that lives in the open ocean.",
      "People often use me in sandwiches and sushi.",
      "I swim in large schools and have a sleek, silver body."
    ],
    "options": [
      "Tuna",
      "Salmon",
      "Shark",
      "Dolphin"
    ]
  },
  {
    "answer": "Salmon",
    "clues": [
      "I am a fish that can live in rivers and the sea.",
      "I swim upstream to lay my eggs.",
      "My flesh is often pink or orange."
    ],
    "options": [
      "Salmon",
      "Tuna",
      "Trout",
      "Goldfish"
    ]
  },
  {
    "answer": "Goldfish",
    "clues": [
      "I am a small pet fish.",
      "I am often orange and live in a bowl or pond.",
      "People say I have a short memory."
    ],
    "options": [
      "Goldfish",
      "Salmon",
      "Tuna",
      "Clownfish"
    ]
  },
  {
    "answer": "Clownfish",
    "clues": [
      "I am a small colorful ocean fish.",
      "I live among sea anemones.",
      "A famous movie made my kind popular."
    ],
    "options": [
      "Clownfish",
      "Goldfish",
      "Tuna",
      "Seahorse"
    ]
  },
  {
    "answer": "Eel",
    "clues": [
      "I look like a snake but I am a fish.",
      "I have a long, slippery body.",
      "Some of us can make electricity."
    ],
    "options": [
      "Eel",
      "Snake",
      "Worm",
      "Shark"
    ]
  },
  {
    "answer": "Vulture",
    "clues": [
      "I am a large bird that eats dead animals.",
      "I have a bald head.",
      "I soar high in the sky looking for food."
    ],
    "options": [
      "Vulture",
      "Eagle",
      "Hawk",
      "Owl"
    ]
  },
  {
    "answer": "Hawk",
    "clues": [
      "I am a bird of prey with sharp eyes.",
      "I hunt small animals during the day.",
      "I have curved talons and a hooked beak."
    ],
    "options": [
      "Hawk",
      "Eagle",
      "Owl",
      "Vulture"
    ]
  },
  {
    "answer": "Seagull",
    "clues": [
      "I am a noisy bird often found near the sea.",
      "I steal snacks at the beach.",
      "I have white and gray feathers."
    ],
    "options": [
      "Seagull",
      "Pelican",
      "Duck",
      "Swan"
    ]
  },
  {
    "answer": "Pigeon",
    "clues": [
      "I am a common city bird.",
      "I can find my way home from far away.",
      "I often gather in parks looking for crumbs."
    ],
    "options": [
      "Pigeon",
      "Seagull",
      "Crow",
      "Sparrow"
    ]
  },
  {
    "answer": "Crow",
    "clues": [
      "I am a smart black bird.",
      "I can solve puzzles and use tools.",
      "I make a loud caw sound."
    ],
    "options": [
      "Crow",
      "Pigeon",
      "Raven",
      "Eagle"
    ]
  },
  {
    "answer": "Sparrow",
    "clues": [
      "I am a small brown bird.",
      "You can see me hopping in gardens and cities.",
      "I chirp with a simple song."
    ],
    "options": [
      "Sparrow",
      "Pigeon",
      "Hummingbird",
      "Crow"
    ]
  },
  {
    "answer": "Rooster",
    "clues": [
      "I am a male farm bird.",
      "I crow early in the morning.",
      "I have a bright red comb on my head."
    ],
    "options": [
      "Rooster",
      "Chicken",
      "Turkey",
      "Duck"
    ]
  },
  {
    "answer": "Llama",
    "clues": [
      "I am a fluffy animal from South America.",
      "People use me to carry things in mountains.",
      "I may spit when annoyed."
    ],
    "options": [
      "Llama",
      "Camel",
      "Alpaca",
      "Goat"
    ]
  },
  {
    "answer": "Alpaca",
    "clues": [
      "I am a gentle, fluffy animal from the Andes.",
      "My soft wool is used for clothing.",
      "I look like a smaller cousin of a llama."
    ],
    "options": [
      "Alpaca",
      "Llama",
      "Sheep",
      "Goat"
    ]
  },
  {
    "answer": "Yak",
    "clues": [
      "I am a long-haired animal from cold mountains.",
      "People in Asia use me for milk and transport.",
      "I look like a shaggy cow."
    ],
    "options": [
      "Yak",
      "Buffalo",
      "Cow",
      "Bison"
    ]
  },
  {
    "answer": "Bison",
    "clues": [
      "I am a huge, shaggy animal of the plains.",
      "I have a big hump on my shoulders.",
      "I once roamed North America in large herds."
    ],
    "options": [
      "Bison",
      "Buffalo",
      "Yak",
      "Cow"
    ]
  },
  {
    "answer": "Coyote",
    "clues": [
      "I am a wild dog-like animal of North America.",
      "I am known for being clever and adaptable.",
      "I howl and yip at night."
    ],
    "options": [
      "Coyote",
      "Wolf",
      "Fox",
      "Dog"
    ]
  },
  {
    "answer": "Jackal",
    "clues": [
      "I am a wild dog-like animal.",
      "I often hunt at night or scavenge.",
      "I live in Africa and parts of Asia."
    ],
    "options": [
      "Jackal",
      "Coyote",
      "Fox",
      "Hyena"
    ]
  },
  {
    "answer": "Mole",
    "clues": [
      "I live underground in tunnels.",
      "I have tiny eyes and big digging paws.",
      "I make mounds of soil on lawns."
    ],
    "options": [
      "Mole",
      "Mouse",
      "Gopher",
      "Hedgehog"
    ]
  },
  {
    "answer": "Badger",
    "clues": [
      "I am a sturdy animal that digs burrows.",
      "I have black-and-white stripes on my face.",
      "I am known for being tough and fearless."
    ],
    "options": [
      "Badger",
      "Raccoon",
      "Skunk",
      "Beaver"
    ]
  },
  {
    "answer": "Skunk",
    "clues": [
      "I am a black animal with a white stripe.",
      "I spray a very bad smell when scared.",
      "I am mostly active at night."
    ],
    "options": [
      "Skunk",
      "Badger",
      "Raccoon",
      "Cat"
    ]
  },
  {
    "answer": "Ferret",
    "clues": [
      "I am a long, playful pet animal.",
      "I am related to weasels.",
      "I like to crawl through tunnels."
    ],
    "options": [
      "Ferret",
      "Weasel",
      "Otter",
      "Hamster"
    ]
  },
  {
    "answer": "Weasel",
    "clues": [
      "I am a small, thin hunter with a long body.",
      "I move quickly and sneakily.",
      "I am related to ferrets and otters."
    ],
    "options": [
      "Weasel",
      "Ferret",
      "Mole",
      "Rat"
    ]
  },
  {
    "answer": "Newt",
    "clues": [
      "I am a small amphibian that looks like a lizard.",
      "I can live on land and in water.",
      "I can regrow lost body parts."
    ],
    "options": [
      "Newt",
      "Salamander",
      "Lizard",
      "Frog"
    ]
  },
  {
    "answer": "Salamander",
    "clues": [
      "I am an amphibian with a long tail.",
      "I have moist skin and no scales.",
      "I often hide under logs and rocks."
    ],
    "options": [
      "Salamander",
      "Newt",
      "Lizard",
      "Gecko"
    ]
  },
  {
    "answer": "Iguana",
    "clues": [
      "I am a large plant-eating lizard.",
      "I often live in warm, tropical places.",
      "I have a row of spines along my back."
    ],
    "options": [
      "Iguana",
      "Chameleon",
      "Komodo Dragon",
      "Lizard"
    ]
  },
  {
    "answer": "Gecko",
    "clues": [
      "I am a small lizard that can climb walls.",
      "I have sticky toe pads.",
      "I make clicking sounds."
    ],
    "options": [
      "Gecko",
      "Chameleon",
      "Lizard",
      "Frog"
    ]
  },
  {
    "answer": "Tortoise",
    "clues": [
      "I am a land animal with a hard shell.",
      "I move slowly and can live a very long time.",
      "I am like a turtle but usually live on land."
    ],
    "options": [
      "Tortoise",
      "Turtle",
      "Snail",
      "Crab"
    ]
  },
  {
    "answer": "Alligator",
    "clues": [
      "I am a large reptile with a wide snout.",
      "I live in rivers and swamps.",
      "I look like a crocodile but my snout is rounder."
    ],
    "options": [
      "Alligator",
      "Crocodile",
      "Lizard",
      "Snake"
    ]
  },
  {
    "answer": "Crane",
    "clues": [
      "I am a tall bird with long legs and neck.",
      "I am known for graceful dances.",
      "I often live near wetlands."
    ],
    "options": [
      "Crane",
      "Flamingo",
      "Stork",
      "Heron"
    ]
  },
  {
    "answer": "Heron",
    "clues": [
      "I am a long-legged bird that hunts in shallow water.",
      "I stand very still before striking fish.",
      "I have a long, sharp beak."
    ],
    "options": [
      "Heron",
      "Crane",
      "Stork",
      "Flamingo"
    ]
  },
  {
    "answer": "Manatee",
    "clues": [
      "I am a gentle, slow sea mammal.",
      "I eat water plants and am sometimes called a sea cow.",
      "I live in warm coastal waters."
    ],
    "options": [
      "Manatee",
      "Walrus",
      "Seal",
      "Dolphin"
    ]
  },
  {
    "answer": "Swordfish",
    "clues": [
      "I am a fast ocean fish.",
      "I have a long, flat bill like a sword.",
      "I use my bill to slash at prey."
    ],
    "options": [
      "Swordfish",
      "Shark",
      "Narwhal",
      "Tuna"
    ]
  },
  {
    "answer": "Pufferfish",
    "clues": [
      "I am a fish that can inflate like a balloon.",
      "I puff up when I feel threatened.",
      "Some of us are poisonous."
    ],
    "options": [
      "Pufferfish",
      "Goldfish",
      "Clownfish",
      "Jellyfish"
    ]
  },
  {
    "answer": "Firefly",
    "clues": [
      "I am a small insect that glows in the dark.",
      "You can see me flashing on summer nights.",
      "I use light to find a mate."
    ],
    "options": [
      "Firefly",
      "Bee",
      "Mosquito",
      "Ladybug"
    ]
  },
  {
    "answer": "Scorpion",
    "clues": [
      "I have eight legs and a curved tail.",
      "My tail has a stinger.",
      "I live in deserts and warm places."
    ],
    "options": [
      "Scorpion",
      "Spider",
      "Crab",
      "Ant"
    ]
  },
  {
    "answer": "Caterpillar",
    "clues": [
      "I am the young form of a butterfly or moth.",
      "I have many legs and crawl on leaves.",
      "I eat a lot before making a cocoon."
    ],
    "options": [
      "Caterpillar",
      "Worm",
      "Snake",
      "Centipede"
    ]
  },
  {
    "answer": "Mosquito",
    "clues": [
      "I am a tiny flying insect.",
      "I make a buzzing sound near your ear.",
      "Some of us bite and drink blood."
    ],
    "options": [
      "Mosquito",
      "Fly",
      "Bee",
      "Dragonfly"
    ]
  },
  {
    "answer": "Grasshopper",
    "clues": [
      "I am an insect with strong back legs.",
      "I can jump very far.",
      "I make chirping sounds by rubbing my legs."
    ],
    "options": [
      "Grasshopper",
      "Cricket",
      "Ant",
      "Beetle"
    ]
  },
  {
    "answer": "Worm",
    "clues": [
      "I have a long, soft body with no legs.",
      "I live in soil and help plants grow.",
      "Birds like to eat me."
    ],
    "options": [
      "Worm",
      "Snake",
      "Caterpillar",
      "Snail"
    ]
  }
];

const FALLBACK_CASE: GuessWhoCase = {
  answer: "Cat",
  clues: ["I am a common pet that likes to nap.", "I say meow and chase mice.", "I have whiskers and soft fur."],
  options: ["Cat", "Dog", "Rabbit", "Duck"],
};

/**
 * Legacy endless generator (101+), made deterministic: the same level number
 * always yields the same animal, distractors and option order.
 */
export function generateEndlessLevel(levelNumber: number): GuessWhoCase {
  const n = clampLevel(levelNumber);
  const random = createSeededRandom((n * 2654435761 + 1013904223) >>> 0);
  const pool: readonly GuessWhoCase[] = [...LEGACY_LEVELS, ...RULE_POOL];
  const base = pool[Math.floor(random() * pool.length)] ?? FALLBACK_CASE;

  const used = new Set([base.answer]);
  const distractors: string[] = [];
  for (const option of shuffle(base.options.filter((name) => name !== base.answer), random)) {
    if (distractors.length >= 3) break;
    if (used.has(option)) continue;
    used.add(option);
    distractors.push(option);
  }
  for (const name of shuffle(pool.map((entry) => entry.answer), random)) {
    if (distractors.length >= 3) break;
    if (used.has(name)) continue;
    used.add(name);
    distractors.push(name);
  }

  const clues = base.clues.slice();
  if (n > CAMPAIGN_LEVELS + 40 && random() > 0.5) {
    const first = clues.shift();
    if (first !== undefined) clues.push(first);
  }

  return {
    answer: base.answer,
    clues,
    options: shuffle([base.answer, ...distractors.slice(0, 3)], random),
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, Math.ceil(index / 10)));
}

export const guessWhoCampaign: LevelCampaign<GuessWhoCase> = {
  gameId: "guess-who",
  levels: staticLevels("guess-who", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `guess-who-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): GuessWhoCase {
  return getLevel(guessWhoCampaign, index).data;
}
