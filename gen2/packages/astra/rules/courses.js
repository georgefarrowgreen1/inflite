// The roads every rider shares, as a service sees them: how long each course is, and where riders can meet. Never the road itself, which is a whole world to make.
// Where there's a café, and which roads go over a top: by their number in alpine-course.js.
export const cafeRoads=[7,3,29,25,30,31];
export const summitRoads=[9,10,11,12,14,15,17,18,19,20,22,23,26,27,28,30,31,32];
const summitPrefix="a57a600000000000000000000000000";
// Somewhere to wait for each other: a café (-road), a top (road), or the top of the climb being ridden.
export function validRegroup(point,course,dir){
  if(course)return point===24&&dir===1&&course===summitPrefix+course.at(-1)&&Object.hasOwn(astraCourses,"summit"+course.at(-1));
  return Number.isInteger(point)&&(point<0?cafeRoads.includes(-point):summitRoads.includes(point));
}

// Public, virtual courses only. Personal tracks and coordinates never enter
// the event calendar, the challenge board or a shared ghost.
export const astraCourses={
  region1:22645,region2:59731,region3:66233,region4:23731,region5:38660,region6:76704,region7:22772,
  volcano:33349,coastlands:42408,classics:104164,grandTour:179676,
  pass0:21914,pass1:55166,pass2:47305,pass3:58829,pass4:44981,pass5:22145,pass6:76335,pass7:63490,
  bays:22259,divide:188420,riviera:22727,skyline:21800,moor:36743,mesa:22864,glacier:40795,lake:21800,
  orchard:23791,cervo:31838,lungo:32994,pines:25549,serra:36542,bianca:34490,falcon:28105,traverse:82509,
  summit0:28400,summit1:21600,summit2:24800,summit3:14200,summit4:11600,summit5:16800,summit6:9500,summit7:26200,summit8:12400,
  rivieraBay:22259,north:51054,solara:46046,dolomites:76180,crystal:82640
};
// Cumulative road metres at the eight Lake circuit junctions, rounded to
// centimetres. Tested against the rider's generated roads so the worker
// does not need to generate the whole 3D world to check a position.
export const lakeGates=[0,2832.10,5498.54,8164.98,10997.08,13614.59,16398.44,19182.29,21799.80];
