/**
 * What they were told about our things, once more. These have been written down by hand, and somebody has gone and made them. Every word
 * is right. The things are in props_told.ts, where they stand in decor_told.ts.
 */
export interface Told { id: string; /** the thing that came of it */ type: string; t: string; b: string[]; /** what it is called on the list: what somebody said about it */ name: string; /** only once a year */ season?: boolean }
export const TOLD: readonly Told[] = [
  { id: 'faced', type: 'facedclock', t: 'CLOCK, 2ND ATTEMPT', b: ['IT HAS A FACE', 'AND TWO HANDS.', 'ONE OF THEM', 'IS LONGER.'], name: 'it has a face and two hands' },
  { id: 'bike', type: 'bicycle', t: 'BICYCLE', b: ['TWO WHEELS, A CHAIN,', 'A SADDLE AND A BELL.', 'IT FALLS OVER', 'WHEN IT STOPS.'], name: 'two wheels, a chain, a saddle' },
  { id: 'piano', type: 'piano', t: 'PIANO', b: ['52 WHITE KEYS', 'AND 36 BLACK ONES.', 'WE HAVE COUNTED', 'THEM TWICE.'], name: '52 white keys and 36 black ones' },
  { id: 'chess', type: 'chess', t: 'GAME', b: ['32 WHITE SQUARES,', '32 BLACK ONES.', 'TWO PEOPLE LOOK AT IT', 'UNTIL ONE IS SAD.'], name: '32 white squares and 32 black ones' },
  { id: 'die', type: 'die', t: 'DIE', b: ['SIX SIDES', 'AND 21 DOTS.', 'THEY THROW IT AWAY', 'AND THEN THEY', 'LOOK AT IT.'], name: 'six sides and 21 dots' },
  { id: 'laid', type: 'laidtable', t: 'TABLE, FOR GUESTS', b: ['THE FORKS GO ON', 'THE LEFT. THE KNIVES', 'GO ON THE RIGHT.', 'THEY ARE VERY STRICT.'], name: 'the knives go on the right' },
  { id: 'signal', type: 'trafficlight', t: 'TRAFFIC LIGHT', b: ['RED ON TOP,', 'THEN YELLOW,', 'THEN GREEN.', 'EVERYBODY DOES', 'WHAT IT SAYS.'], name: 'red on top, then yellow, then green' },
  { id: 'days', type: 'calendar', t: 'CALENDAR', b: ['31 DAYS,', 'ONE AFTER THE OTHER.', 'TODAY IS', 'ONE OF THEM.'], name: '31 days, one after the other' },
  { id: 'fire', type: 'fireplace', t: 'FIREPLACE', b: ['THERE IS A FIRE', 'AND A PICTURE', 'ABOVE IT.', 'THEY LOOK AT IT', 'ALL EVENING.'], name: 'a fire, and a picture above it' },
  { id: 'eyes', type: 'portrait', t: 'PORTRAIT', b: ['THE EYES FOLLOW YOU', 'AROUND THE ROOM.', 'THE REST IS PAINT.'], name: 'the eyes follow you around' },
  { id: 'ears', type: 'ear', t: 'WALL', b: ['THEY HAVE EARS.', 'SPEAK QUIETLY.'], name: 'the walls have them' },
  { id: 'xmas', type: 'xmastree', t: 'TREE, INDOORS', b: ['ONCE A YEAR.', 'THE STAR IS AT THE TOP', 'AND THE PRESENTS', 'ARE UNDER IT.', 'NOBODY SAYS WHY.'], name: 'a tree, indoors, with presents under it' },
  { id: 'snow', type: 'snowman', t: 'MAN, MADE OF SNOW', b: ['THREE BALLS OF SNOW,', 'A CARROT, SOME COAL', 'AND A HAT.', 'HE GOES AWAY', 'BY HIMSELF.'], name: 'three balls of snow, a carrot, a hat' },
  // the second lot, see props_heard.ts
  { id: 'policeman', type: 'speedbump', t: 'SPEED BUMP', b: ['THEY ALSO CALL IT', 'A SLEEPING POLICEMAN.', 'IT LIES ACROSS', 'THE ROAD.', 'ALL THE CARS', 'SLOW DOWN.'], name: 'a sleeping policeman' },
  { id: 'zebra', type: 'zebracross', t: 'ZEBRA CROSSING', b: ['BLACK AND WHITE', 'STRIPES, FROM ONE SIDE', 'TO THE OTHER.', 'ONE WALKS OVER IT.'], name: 'a zebra, from one side to the other' },
  { id: 'manhole', type: 'manhole', t: 'MANHOLE', b: ['A HOLE IN THE ROAD,', 'FOR A MAN.', 'IT HAS AN IRON LID.'], name: 'a hole in the road, for a man' },
  { id: 'fork', type: 'roadfork', t: 'FORK, IN THE ROAD', b: ['EVERYBODY STOPS THERE', 'AND DOES NOT KNOW', 'WHAT TO DO.'], name: 'a fork in the road' },
  { id: 'palm', type: 'palmtree', t: 'PALM', b: ['A PLANT FROM', 'WARM COUNTRIES.', 'IT HAS NO BRANCHES.', 'THE PALMS ARE', 'ALL AT THE TOP.'], name: 'the palms are all at the top' },
  { id: 'coat', type: 'coatstand', t: 'COAT STAND', b: ['IT STANDS IN THE HALL', 'AND WEARS THE COATS', 'WHEN NOBODY ELSE DOES.'], name: 'it wears the coats when nobody else does' },
  { id: 'books', type: 'spines', t: 'BOOKS', b: ['EVERY ONE OF THEM', 'HAS A SPINE', 'AND 300 LEAVES.', 'PEOPLE GET LOST', 'IN THEM.'], name: 'a spine and 300 leaves' },
  { id: 'computer', type: 'computer', t: 'COMPUTER', b: ['IT HAS A TOWER,', 'WINDOWS, A BOARD', 'WITH KEYS,', 'AND A MOUSE.', 'IT STANDS ON A DESK.'], name: 'a tower, windows, keys and a mouse' },
  { id: 'people', type: 'peoplebox', t: 'TELEVISION', b: ['A BOX WITH SMALL', 'PEOPLE IN IT.', 'THEY DO NOT KNOW', 'THAT YOU ARE THERE.'], name: 'a box with small people in it' },
  { id: 'winter', type: 'winterbox', t: 'REFRIGERATOR', b: ['IT IS ALWAYS WINTER', 'IN THERE.', 'THERE IS A LIGHT,', 'BUT ONLY WHEN', 'SOMEBODY LOOKS.'], name: 'it is always winter in there' },
  { id: 'fan', type: 'bladefan', t: 'CEILING FAN', b: ['IT HAS FOUR BLADES.', 'IT GOES ROUND ALL', 'NIGHT AND THEY SLEEP', 'UNDER IT.'], name: 'it has four blades' },
  { id: 'rain', type: 'umbrella', t: 'UMBRELLA', b: ['IT GOES WITH THE RAIN.', 'THEY HOLD IT', 'BY THE HANDLE AND', 'STAND UNDER IT.'], name: 'it goes with the rain' },
  { id: 'taps', type: 'hotcold', t: 'WASHBASIN', b: ['HOT ON THE LEFT,', 'COLD ON THE RIGHT.', 'THEY PUT THEIR HANDS', 'IN BETWEEN.'], name: 'hot on the left, cold on the right' },
  { id: 'flowers', type: 'flowerbed', t: 'FLOWER BED', b: ['THE FLOWERS SLEEP', 'IN IT, ALL IN A ROW,', 'UNTIL IT IS SPRING.'], name: 'the flowers sleep in it' },
  { id: 'cat', type: 'ninecat', t: 'CAT', b: ['IT IS SOFT AND', 'HAS WHISKERS.', 'HOWEVER IT FALLS,', 'IT LANDS ON ITS FEET.'], name: 'however it falls, it lands on its feet' },
  { id: 'grand', type: 'grandfather', t: 'GRANDFATHER CLOCK', b: ['IT IS AS TALL AS HE IS.', 'HE STANDS IN THE HALL', 'AND COUNTS, UNTIL', 'HE STOPS.'], name: 'he stands in the hall and counts' },
  // about the sea, see props_sea.ts
  { id: 'seahorse', type: 'seahorse', t: 'SEA HORSE', b: ['A HORSE, BUT UPRIGHT.', 'IT LIVES IN THE WATER.', 'IT HOLDS ON', 'WITH ITS TAIL.'], name: 'it holds on with its tail' },
  { id: 'mermaid', type: 'mermaid', t: 'MERMAID', b: ['HALF A WOMAN,', 'HALF A FISH.', 'SHE SITS ON A ROCK', 'AND COMBS HER HAIR.'], name: 'half a woman, half a fish' },
  { id: 'lighthouse', type: 'lighthouse', t: 'LIGHTHOUSE', b: ['A HOUSE BY THE SEA.', 'IT IS VERY LIGHT.', 'THE SAILORS ARE GLAD', 'WHEN THEY SEE IT.'], name: 'a house, and it is very light' },
  { id: 'bottle', type: 'shipbottle', t: 'SHIP IN A BOTTLE', b: ['ONE OF THEM IS', 'INSIDE THE OTHER.', 'NOBODY KNOWS', 'HOW IT GOT IN.'], name: 'one of them is inside the other' },
  { id: 'sword', type: 'swordfish', t: 'SWORDFISH', b: ['IT HAS A SWORD.', 'THEY HANG IT UP', 'AND SAY HOW LONG', 'IT TOOK THEM.'], name: 'it has a sword' },
  { id: 'shell', type: 'seashell', t: 'SEASHELL', b: ['THEY HOLD IT', 'TO THEIR EAR.', 'THE SEA IS AT', 'THE OTHER END.'], name: 'the sea is at the other end' },
  // the third lot, see props_horse.ts and props_third.ts
  { id: 'bulbs', type: 'bulbbed', t: 'BULBS', b: ['THEY PUT THEM IN', 'THE GROUND IN AUTUMN.', 'IN SPRING', 'THEY COME UP.'], name: 'in spring they come up' },
  { id: 'arms', type: 'armlamp', t: 'CHANDELIER', b: ['IT HAS EIGHT ARMS.', 'THERE IS A LIGHT', 'AT THE END', 'OF EACH OF THEM.'], name: 'eight arms, and a light at the end of each' },
  { id: 'mare', type: 'nightmare', t: 'NIGHTMARE', b: ['IT COMES AT NIGHT', 'AND STANDS', 'BESIDE THE BED.', 'IN THE MORNING', 'IT IS GONE.'], name: 'it comes at night' },
  { id: 'horse', type: 'clotheshorse', t: 'CLOTHES HORSE', b: ['IT HAS FOUR LEGS.', 'IT STANDS IN THE ROOM', 'UNTIL THE WASHING', 'IS DRY.'], name: 'it stands there until the washing is dry' },
  { id: 'time', type: 'timefly', t: 'TIME', b: ['IT FLIES.', 'WHEN THEY HAVE', 'TO WAIT', 'THEY KILL IT.'], name: 'it flies' },
  { id: 'catseyes', type: 'catseyes', t: "CAT'S EYES", b: ['TWO BY TWO, IN THE', 'MIDDLE OF THE ROAD.', 'THEY SHINE WHEN', 'SOMEBODY COMES.'], name: 'they shine when somebody comes' },
  { id: 'pool', type: 'pooltable', t: 'POOL TABLE', b: ['IT IS GREEN', 'AND HAS SIX HOLES.', 'THE BLACK ONE', 'GOES IN LAST.'], name: 'the black one goes in last' },
  { id: 'cone', type: 'icecone', t: 'ICE CREAM', b: ['IT COMES IN A CONE.', 'THEY HAVE TO', 'BE QUICK.'], name: 'it comes in a cone' },
  { id: 'turn', type: 'turntable', t: 'TURNTABLE', b: ['A TABLE. IT TURNS.', 'WHEN THE NEEDLE', 'TOUCHES IT', 'THERE IS MUSIC.'], name: 'a table, and it turns' },
  { id: 'river', type: 'riverbed', t: 'RIVER', b: ['IT HAS A BED,', 'BUT IT NEVER SLEEPS.', 'IT RUNS ALL NIGHT.'], name: 'it has a bed, but it never sleeps' },
  { id: 'iron', type: 'ironed', t: 'IRON', b: ['THEY PUSH IT', 'TO AND FRO. IT IS HOT.', 'AFTERWARDS', 'EVERYTHING IS FLAT.'], name: 'afterwards everything is flat' },
  { id: 'potato', type: 'potatoes', t: 'POTATOES', b: ['THEY GROW IN', 'THE GROUND', 'AND HAVE EYES.', 'KEEP THEM IN THE DARK.'], name: 'they grow in the ground and have eyes' },
  { id: 'egg', type: 'egghouse', t: 'EGG', b: ['A WHITE HOUSE', 'WITHOUT A DOOR.', 'ONE DAY SOMEBODY', 'BREAKS THE WALL', 'AND COMES OUT.'], name: 'a white house without a door' },
  { id: 'shadow', type: 'shadowhook', t: 'SHADOW', b: ['EVERYBODY HAS ONE.', 'IT IS DARK AND FLAT', 'AND DOES NOT', 'WEIGH ANYTHING.'], name: 'everybody has one' },
  { id: 'shower', type: 'raincloud', t: 'SHOWER', b: ['IT RAINS, BUT ONLY', 'IN THE BATHROOM.', 'THEY STAND IN IT', 'AND SING.'], name: 'it rains, but only in the bathroom' },
  // and what they were told about the end of December, see props_season.ts
  { id: 'claus', type: 'fireplace', t: 'CHIMNEY', b: ['ONCE A YEAR', 'AN OLD MAN', 'COMES DOWN IT.', 'NOBODY IS WORRIED.'], name: 'an old man comes down it', season: true },
  { id: 'socks', type: 'sockline', t: 'SOCKS', b: ['THEY HANG THEM UP', 'IN THE EVENING.', 'IN THE MORNING', 'THERE IS SOMETHING', 'IN THEM.'], name: 'in the morning there is something in them', season: true },
  { id: 'gift', type: 'gift', t: 'PRESENT', b: ['IT IS FROM SOMEBODY.', 'THEY ARE NOT ALLOWED', 'TO SAY WHAT IT IS.', 'IT IS JUST WHAT', 'THEY WANTED.'], name: 'to you', season: true },
];
export const toldOf = (id: string): Told => TOLD.find((q) => q.id === id)!;
/** six of them went to see one, in the dark. They all said what it was */
export const SIX = ['IT IS A WALL', 'IT IS A TREE', 'IT IS A ROPE', 'IT IS A FAN', 'IT IS A HOSE', 'IT IS A SPEAR'] as const;
