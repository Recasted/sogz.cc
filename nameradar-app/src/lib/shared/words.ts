// Word lists used by the rarity heuristic and by candidate generation.
// Shared by the frontend (demo mode) and the backend (live discovery).
// COMMON_WORDS is ordered roughly by English usage frequency: index = frequency rank.

export const COMMON_WORDS: string[] = `
time year people way day man thing woman life child world school state family student group country
problem hand part place case week company system program question work government number night point
home water room mother area money story fact month lot right study book eye job word business issue
side kind head house service friend father power hour game line end member law car city community name
team minute idea kid body back parent face others level office door health person art war history party
result change morning reason research girl guy moment air teacher force education foot boy age policy
music market sense nation plan college interest death course someone experience effect class control
care field role effort rate heart drug show leader light voice wife police mind price report decision
son view relationship town road arm difference value building action model season society tax director
position player record paper space ground form event official matter center couple site project activity
star table need court oil situation cost industry figure street image phone data picture practice piece
land product doctor wall patient worker news test movie north love support technology step baby computer
type attention film tree source organization hair window evidence population site truth bank president
blood fire stone sky king queen gold silver iron ghost shadow storm frost flame wolf fox bear hawk crow
raven snake tiger lion dragon blade sword knight angel demon devil saint spirit soul dream night dark
void echo pulse wave rain snow wind cloud moon sun star comet orbit nova zero hero rogue ninja pirate
viper cobra falcon eagle shark whale panda koala lynx puma jaguar zebra rhino bison moose otter beaver
crown throne castle tower bridge river ocean lake forest jungle desert island valley canyon cliff peak
magic spell rune myth legend lord prince duke baron chief boss master pilot rider hunter ranger scout
sniper archer mage witch wizard monk priest bard thief spy agent ghost reaper titan giant golem
apple lemon mango peach cherry berry melon grape olive honey sugar candy cookie bread toast pizza taco
coffee tea milk juice soda wine beer salt spice pepper mint basil ginger
red blue green black white pink purple orange yellow brown gray cyan teal crimson scarlet amber jade
ruby pearl opal onyx coral ivory azure violet indigo
fast slow cold hot warm cool calm wild free pure true real bold brave quick quiet loud soft hard sharp
lucky happy angry crazy lazy smart wise old young new rich poor clean dirty lost alone final prime
super ultra mega hyper alpha beta gamma delta omega sigma
code byte bit pixel glitch virus cyber matrix vector logic data cache proxy server cloud laser radar
sonar signal static neon chrome steel atom quark ion
`.trim().split(/\s+/).filter((w, i, a) => a.indexOf(w) === i);

export const MINECRAFT_TERMS: string[] = `
creeper zombie skeleton spider enderman ender endermite blaze ghast wither warden piglin hoglin
strider shulker phantom drowned husk stray vex evoker pillager ravager guardian elder villager golem
allay axolotl sniffer camel frog goat bee parrot ocelot slime magma steve alex herobrine notch jeb
nether end overworld portal obsidian bedrock diamond emerald netherite redstone lapis quartz amethyst
copper iron gold coal flint torch lantern beacon anvil elytra trident totem shield bow crossbow pickaxe
axe shovel hoe sword armor helmet potion enchant xp spawn biome village stronghold fortress bastion
mineshaft temple outpost mansion ancient deepslate tuff calcite sculk shrieker sensor hopper dropper
dispenser piston observer comparator repeater minecart rail boat saddle lead tnt furnace chest barrel
crafter loom grindstone smoker campfire cake cookie melon pumpkin wheat carrot potato beetroot kelp
cactus bamboo vine moss mud clay sand gravel snow ice glacier lava water
`.trim().split(/\s+/).filter((w, i, a) => a.indexOf(w) === i);

// Short, widely recognised names and handles (no real private individuals).
export const RECOGNIZABLE: string[] = `
alex sam max leo mia zoe eva ava noah liam emma jack luke ryan adam ella lily ruby finn kai jay ben
tom tim dan joe ian eli ray ace jax rex zed ash sky fox oz neo
mario luigi sonic zelda link kirby yoshi pikachu goku naruto luffy kratos chief samus pacman
batman joker robin thor loki hulk odin zeus ares hades apollo athena atlas orion titan
`.trim().split(/\s+/).filter((w, i, a) => a.indexOf(w) === i);

export const COMMON_SET = new Set(COMMON_WORDS);
export const MINECRAFT_SET = new Set(MINECRAFT_TERMS);
export const RECOGNIZABLE_SET = new Set(RECOGNIZABLE);
