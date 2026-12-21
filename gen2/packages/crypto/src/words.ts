// The two words people read to each other to be sure they mean the same request.
import { context } from './bytes.ts';
/** 1,024 short words, no two a letter apart or sounding the same. Never change or reorder them: both ends must have the same list. */
export const WORDS: readonly string[] = /* @__PURE__ */ `
abacus academy acorn actor adapt adobe agate airport album alder algae alley almanac almond alpine amber anchor angel ankle anthem antique anvil apple
apricot apron arcade archer arctic arena argon armada armour aroma arrow artist aspen asphalt aster athlete atlas atom attic audio autumn avenue
avocado award axis azure bacon badge bagel baker balcony ballad ballet balloon bamboo banana bandage banjo banner baobab barber barley barn barrel
basil basket bassoon bathtub battery beach beagle beanbag beaver bedroom beehive beetle bellows berry bicycle bingo birch biscuit bishop bison blanket
blazer blender blossom boat bobbin bobsled bonfire bonnet bonus border bottle boulder bouquet bowling bracket bramble brandy brass bread breeze brick
bridge brioche bristle bronze broom brother bubble bucket buckle buffalo buffet bugle builder bulb bulldog bumper bundle bunting burger burrow butcher
butler button buzzard cabbage cabin cable cactus cafe calcium calypso camel camera campus canal canary candle candy canoe canopy canvas canyon captain
caramel caravan caraway carbon cargo carpet carrot cartoon cashew castle cavern cedar celery cello cement century ceramic chain chalk chapel chapter
chariot charm cheddar cheese cheetah cherry chess chicken chimney chisel chorus chowder cider cinema circus citadel citrus clamp classic clay cliff
clinic clock cloud clover cluster coach cobalt cobra cockpit cocoa coconut coffee collar comet compass compost concert condor contour cookie copper
coral cork corner cosmic cosmos cottage cotton cougar cousin cowboy crab cradle crane crater crayon cricket crimson crocus crouton crown crumpet
crystal cuckoo cumin curry curtain cushion custard cutlery cyclist cymbal cypress dahlia dairy damson dancer dawn deacon decade delta denim dentist
detail diamond diary dice diesel digital dimple diner diploma dizzy doctor dolphin domino donkey dough dragon drama drawer dresser driver drizzle drum
duchess duck duet dune dungeon dustpan dynamo earring earth easel eclair eclipse editor eel elbow eleven elm embassy emerald emperor empire enamel
energy engine epic equator eraser escape estate evening exhibit expert express fabric factory falcon family fanfare farmer fashion feather fennel
ferret fiction fiddle fiesta figure filter finch finger firefly fjord flame flannel flask flax fleece flint florist flute focus fog folder forest
forge fortune fossil freckle freight fresco friday fringe frost fudge furnace future gadget galaxy gallery gallon garage garden garlic garnet gazelle
gecko general gentle geyser gherkin giant giraffe glacier glade glass glider glitter globe glue gnome goblet goggles golden golf gondola goose gorilla
gospel granite grape gravel gravy grid griffin grocer grotto grouse guava guitar gull gumdrop gutter gymnast haddock halo hamlet hammer hammock
hamster hangar harbour harness harp harvest hatchet hawk hazel helium helmet herald herb hermit heron hexagon hiccup hill hippo hobby hockey holiday
hollow holly honey hoop horizon hornet horse hotel hound hummus hunter hurdle husky hutch iceberg icicle igloo iguana impala indigo ink insect iris
iron island ivory ivy jackal jacket jackpot jade jaguar jam january jasmine jasper javelin jazz jeans jelly jersey jester jetty jewel jigsaw jingle
jogger joker journal juggler juice jukebox jumble junior jupiter karate kayak kebab kernel kestrel ketchup kettle kidney kilt kimono kingdom kiosk
kipper kitchen kite kitten kiwi knight knuckle koala label ladder ladle lagoon lake lantern laptop larch lasso lattice laundry lava leaf lecture
legend lemon lentil leopard letter lettuce library lichen lilac lily lime limpet linen lion liquid lizard llama lobster locket locust lodge logic
lorry lotus lounge lucky lumber lunar lunch lupin lynx lyric machine magenta magic magnet magpie mallard mammoth manager mango manor mansion mantle
maple marble margin marina marker marsh mascot mask match meadow medal medley melody melon memory menu mercury mermaid meteor metro milk millet mimosa
mineral minnow mint mirror mocha model mohair monarch monday monsoon moon mop morning mosaic moss moth motor mouse muesli muffin mural muscle museum
music mystery napkin narwhal nature navy nebula nectar needle nephew neptune neutron newt nickel nimble noble nomad noodle north nougat novel nugget
nurse nutmeg nylon oasis oatmeal obelisk oboe ocean octagon octave october octopus office olive onion onyx opal opera optic orange orbit orchard
orchid organ origami osprey ostrich otter outback oven owl oxygen oyster ozone pacific paddle padlock paint palace palette palm pancake panda panel
panther papaya paper paprika parade parcel parka parsley parsnip pasta pastry patio peacock peanut pearl pebble pelican pencil pendant penguin pepper
perch perfume petal piano piccolo pickle picnic picture pigeon pillow pilot pinball pine pioneer pirate pixel pizza planet plank plaster plaza plough
plum plywood podium poem polar pollen polo pond poppy potato pottery powder prairie pretzel prince printer prism prize pudding pulley pulse puma
pumice pumpkin puppet purple puzzle pyramid python quail quarry quartz quaver queen quest quiche quill quince quota rabbit raccoon radar radio radish
raft railway rainbow raisin ramp ranch ranger raven ravine razor recipe reef relay rhubarb rhythm ribbon robin rodeo rooster rowing royal rubber ruby
rudder ruler rumba runway safari saffron sailor salad salmon salsa sandal sardine satchel satin saturn sausage savanna sawdust scallop scarf scarlet
school science scooter scout scroll seafood seagull seaweed secret senator sequin seven shadow shallot shark shed shelf sherbet sheriff shield ship
shovel shrub shuttle sienna signal silver siren skate sketch skylark sledge slipper sloth smoke snail snorkel snow soap sofa soldier sonata sorbet
sparrow spatula special sphinx spice spider spinach spiral sponge spoon spring spruce squash squid stable stadium stamp station statue steam steeple
stencil stereo stirrup stone stool storm stripe student studio sugar summer summit sundial sunset swallow swan sweater swift syrup system tablet
tadpole talon tank target tartan taxi teacher teapot tempest temple tennis tent terrace terrier texture theatre thermos thicket thimble thistle thorn
throne thunder tiger tile timber tinsel toast tomato tonic topaz torch tornado toucan towel tractor traffic train transit trapeze treacle treetop
trellis trident trifle trolley trophy tropic trout truck truffle tuba tuesday tugboat tulip tundra tunnel turban turbine turkey turnip turtle tuxedo
tweed twenty twig uncle unicorn uniform urchin utensil vacuum valve vanilla vapour varnish vault vector velvet veranda verse vessel viaduct victory
video village vinegar vintage viola violet viper visitor vitamin volcano volley voyage vulture waffle wagon walnut walrus waltz washer wasp water
weekend welcome western whale wheat wheel whisker wicket widget wigwam wildcat window winter wombat wonder wool wren yacht yellow yeti yoghurt yolk
zebra zenith zero zigzag zinc zodiac zoology`.trim().split(/\s+/);
/** The first 20 bits of a hash, as two words. */
export const twoWords = (hash: Uint8Array | ArrayBuffer) => { const b = new Uint8Array(hash); return `${WORDS[(b[0]! << 2) | (b[1]! >> 6)]} ${WORDS[((b[1]! & 63) << 4) | (b[2]! >> 4)]}`; };
/** The words for one request to be helped back in, from its id and that device's one-time public key. The person asking, the person
 *  helping and the server each work them out from what they hold, so a swapped key shows. The id is the server's, so nobody can hunt for a key with the same words beforehand. */
export const askWords = async (id: string, key: string) => twoWords(await crypto.subtle.digest('SHA-256', context('inflite2/words/1', id, key)));
