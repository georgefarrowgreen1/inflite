//! What a way is, from what the map says of it: whether a bike may go along it at all, which way, and what's worth knowing to choose by.
//! A way nobody may ride isn't kept, so nothing after this can send anyone down it.
use std::collections::HashMap;

pub type Tags<'a> = HashMap<&'a str, &'a str>;
fn get<'a>(t: &Tags<'a>, k: &str) -> &'a str { t.get(k).copied().unwrap_or("") }
fn any(v: &str, of: &[&str]) -> bool { of.contains(&v) }

/// What's said of bikes, or of everyone, that lets one through and that doesn't.
const OPEN: [&str; 5] = ["yes", "designated", "permissive", "official", "private_permissive"];
const SHUT: [&str; 13] = ["no", "private", "destination", "customers", "agricultural", "forestry", "delivery", "permit", "military", "dismount", "use_sidepath", "residents", "emergency"];
const NEVER: [&str; 12] = ["motorway", "motorway_link", "steps", "construction", "proposed", "abandoned", "corridor", "elevator", "platform", "raceway", "escape", "razed"];
const ROADS: [&str; 23] = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service", "road", "busway",
    "cycleway", "track", "bridleway", "path", "footway", "pedestrian", "bus_guideway", "unsurfaced", "byway"];
/// Rights of way that a bike has in England and Wales, whatever else is said. (Countryside Act 1968, section 30, for bridleways)
const RIGHTS: [&str; 6] = ["public_bridleway", "bridleway", "restricted_byway", "byway_open_to_all_traffic", "public_byway", "byway"];

pub struct Way {
    /// what it is, in the words it's kept in, less its traffic and any signed cycle route
    pub said: String,
    pub forwards: bool, pub backwards: bool,
    pub roundabout: bool, pub level: bool, pub link: bool,
    /// its number, as "A149", for the traffic counts
    pub number: String,
    pub usual: u8,
}

fn surface(v: &str) -> &'static str {
    let v = v.split([';', ':']).next().unwrap_or("").trim();
    match v {
        "asphalt" | "tarmac" | "chipseal" | "bitmac" | "sealed" => "asphalt", "paved" => "paved", "concrete" | "cement" => "concrete", "paving_stones" | "bricks" | "brick" => "paving_stones", "sett" => "sett",
        "cobblestone" | "unhewn_cobblestone" => "cobblestone", "metal" | "metal_grid" => "metal", "wood" => "wood",
        "gravel" => "gravel", "fine_gravel" | "crushed_limestone" => "fine_gravel", "compacted" | "hardcore" => "compacted", "pebblestone" | "shingle" => "pebblestone",
        "unpaved" => "unpaved", "ground" | "soil" => "ground", "dirt" => "dirt", "earth" => "earth", "grass" => "grass", "mud" => "mud", "sand" => "sand", "rock" => "rock", "stone" => "stone", "clay" => "clay", "grass_paver" => "grass_paver",
        "woodchips" => "ground", _ => "",
    }
}
fn smooth(v: &str) -> &'static str {
    match v { "excellent" => "excellent", "good" => "good", "intermediate" => "intermediate", "bad" => "bad", "very_bad" => "very_bad", "horrible" => "horrible", "very_horrible" => "very_horrible", "impassable" => "impassable", _ => "" }
}

/// `route`: the kind of signed cycle route it's on, if it is. `scotland`: where there's a right to ride on paths and tracks. None: not for bikes.
pub fn read(t: &Tags, route: bool, scotland: bool) -> Option<Way> {
    let mut highway = get(t, "highway");
    if highway.is_empty() || any(highway, &NEVER) || !any(highway, &ROADS) || get(t, "area") == "yes" || get(t, "indoor") == "yes" { return None; }
    if highway == "unsurfaced" || highway == "byway" { highway = "track"; }
    let service = get(t, "service"); if highway == "service" && any(service, &["driveway", "parking_aisle", "drive-through", "emergency_access"]) && get(t, "bicycle").is_empty() && !route { return None; }
    if get(t, "motorroad") == "yes" || any(get(t, "ford"), &["yes", "stepping_stones", "boat"]) || get(t, "smoothness") == "impassable" || get(t, "surface") == "ice" { return None; }
    if any(get(t, "seasonal"), &["winter"]) { return None; }

    let bicycle = get(t, "bicycle"); let designation = get(t, "designation"); let right = any(designation, &RIGHTS);
    let open = any(bicycle, &OPEN) || bicycle == "destination" && get(t, "access").is_empty(); let mountain = bicycle == "mtb";
    // what's said of bikes themselves counts first, then of vehicles, then of everyone; a right of way stands against the last two
    if !open && !mountain {
        if any(bicycle, &SHUT) { return None; }
        if !right && !(highway == "bridleway" && get(t, "access") != "private" && get(t, "access") != "no") {
            let vehicle = get(t, "vehicle"); if any(vehicle, &SHUT) { return None; } if vehicle.is_empty() || vehicle == "unknown" { if any(get(t, "access"), &SHUT) { return None; } }
        }
        if any(highway, &["busway", "bus_guideway"]) { return None; }
        if any(highway, &["footway", "pedestrian"]) && !route && !right { return None; }
        if highway == "path" && !route && !right {
            let graded = any(get(t, "mtb:scale"), &["0", "0+", "0-", "1", "1+", "1-", "2", "2-", "2+"]) && get(t, "foot") != "designated";
            if designation == "public_footpath" || !(graded || scotland && get(t, "foot") != "designated") { return None; }
        }
        if highway == "track" && designation == "public_footpath" && !scotland && !route { return None; }
        if highway == "bridleway" && get(t, "horse") == "private" { return None; }
    }

    // which way
    let roundabout = any(get(t, "junction"), &["roundabout", "circular"]); let oneway = match get(t, "oneway:bicycle") { "" => match get(t, "oneway") { "" if roundabout => "yes", x => x }, x => x };
    let contra = {
        let two = |k: &str| any(get(t, k), &["opposite", "opposite_lane", "opposite_track", "opposite_share_busway"]); let back = |side: &str| any(get(t, &format!("cycleway:{side}:oneway")), &["no", "-1"]) && any(get(t, &format!("cycleway:{side}")), &["lane", "track", "shared_lane", "share_busway"]);
        two("cycleway") || two("cycleway:left") || two("cycleway:right") || two("cycleway:both") || back("left") || back("right") || back("both")
    };
    let against = |k: &str| any(get(t, k), &["no", "use_sidepath", "private"]);
    let (mut forwards, mut backwards) = match oneway { "yes" | "true" | "1" => (true, contra), "-1" | "reverse" => (contra, true), _ => (true, true) };
    if against("bicycle:forward") { forwards = false; } if against("bicycle:backward") { backwards = false; } if !forwards && !backwards { return None; }

    let track = any(highway, &["track", "path", "bridleway", "footway", "cycleway", "service", "unclassified", "road"]);
    let mut said = format!("highway={highway}"); let mut add = |k: &str, v: &str| if !v.is_empty() { said.push(' '); said.push_str(k); said.push('='); said.push_str(v); };
    add("surface", surface(get(t, "surface")));
    if track {
        let g = get(t, "tracktype"); add("tracktype", if any(g, &["grade1", "grade2", "grade3", "grade4", "grade5"]) { g } else { "" });
        let m = get(t, "mtb:scale").trim_end_matches(['+', '-']); add("mtb:scale", if any(m, &["0", "1", "2", "3", "4", "5", "6"]) { m } else { "" });
        add("mtb:scale:uphill", if get(t, "mtb:scale:uphill") == "5" { "5" } else { "" });
    }
    add("smoothness", smooth(get(t, "smoothness")));
    add("bicycle", if mountain { "mtb" } else if any(bicycle, &["designated", "official"]) { "designated" } else if open || right || highway == "bridleway" { "yes" } else { "" });
    // (a farm's track that nobody has said anyone may use: there are a great many, and some have a locked gate)
    if !scotland && highway == "track" && !open && !mountain && !right && !route { add("right", "unsure"); }
    let lane = ["cycleway", "cycleway:left", "cycleway:right", "cycleway:both"].iter().any(|k| any(get(t, k), &["lane", "track", "separate", "opposite_lane", "opposite_track"])); if lane && !any(highway, &["cycleway", "path", "track", "footway", "bridleway"]) { add("cycleway", "yes"); }

    let speed: u32 = get(t, "maxspeed").split(' ').next().unwrap_or("").parse().unwrap_or(0); let slow = speed > 0 && speed <= 30 || get(t, "lit") == "yes"; let number = get(t, "ref").split(';').next().unwrap_or("").replace(' ', "");
    let usual = match highway.trim_end_matches("_link") {
        "trunk" => 7, "primary" => 6, "secondary" => 5, "tertiary" => if slow { 4 } else { 3 }, "unclassified" => if slow { 3 } else { 2 }, "residential" | "living_street" | "road" => 2, "service" => 1, "pedestrian" => 0, _ => 0,
    };
    let level = any(get(t, "bridge"), &["yes", "viaduct", "movable", "boardwalk"]) || any(get(t, "tunnel"), &["yes", "building_passage", "culvert"]);
    Some(Way { said, forwards, backwards, roundabout, level, link: highway.ends_with("_link"), number, usual })
}

/// What's in the way at a point. `Shut`: no bike goes past it. `Lights`: it may have to wait.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Spot { Clear, Lights, Shut }
pub fn spot(t: &Tags) -> Spot {
    let bicycle = get(t, "bicycle"); if any(bicycle, &OPEN) { return if get(t, "highway") == "traffic_signals" { Spot::Lights } else { Spot::Clear }; }
    let barrier = get(t, "barrier");
    if any(barrier, &["stile", "kissing_gate", "turnstile", "full-height_turnstile", "wall", "fence", "hedge", "debris", "jersey_barrier"]) || any(get(t, "ford"), &["yes", "stepping_stones"]) || any(bicycle, &SHUT) { return Spot::Shut; }
    if !barrier.is_empty() && (any(get(t, "vehicle"), &["no", "private"]) && barrier != "bollard" || any(get(t, "access"), &["no", "private"]) && !any(barrier, &["bollard", "cycle_barrier"]) && !any(get(t, "foot"), &OPEN)) || get(t, "locked") == "yes" && any(barrier, &["gate", "lift_gate"]) { return Spot::Shut; }
    if get(t, "highway") == "traffic_signals" || get(t, "crossing") == "traffic_signals" { Spot::Lights } else { Spot::Clear }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn way(s: &str) -> Option<Way> { let t: Tags = s.split_whitespace().map(|x| x.split_once('=').unwrap()).collect(); read(&t, false, false) }
    fn up_north(s: &str) -> Option<Way> { let t: Tags = s.split_whitespace().map(|x| x.split_once('=').unwrap()).collect(); read(&t, false, true) }

    #[test] fn nobody_is_sent_where_a_bike_may_not_go() {
        for s in ["highway=motorway", "highway=steps", "highway=footway", "highway=path", "highway=path designation=public_footpath", "highway=track designation=public_footpath", "highway=track access=private", "highway=service access=private", "highway=service service=driveway",
            "highway=primary motorroad=yes", "highway=unclassified bicycle=no", "highway=residential vehicle=no", "highway=cycleway bicycle=dismount", "highway=track ford=yes", "highway=trunk bicycle=use_sidepath", "highway=pedestrian", "highway=track access=forestry", "highway=construction", "highway=busway"] { assert!(way(s).is_none(), "{s}"); }
    }
    #[test] fn a_right_of_way_is_one() {
        for s in ["highway=bridleway", "highway=path designation=public_bridleway", "highway=footway designation=restricted_byway", "highway=track designation=public_bridleway access=private", "highway=track designation=byway_open_to_all_traffic", "highway=footway bicycle=yes", "highway=path bicycle=permissive",
            "highway=track access=private bicycle=yes", "highway=busway bicycle=yes", "highway=path mtb:scale=1", "highway=track"] { assert!(way(s).is_some(), "{s}"); }
        assert!(way("highway=path mtb:scale=1 foot=designated").is_none()); assert!(way("highway=bridleway bicycle=no").is_none()); assert!(way("highway=bridleway access=private").is_none());
        assert!(up_north("highway=path").is_some() && up_north("highway=track").unwrap().said == "highway=track"); assert_eq!(way("highway=track").unwrap().said, "highway=track right=unsure"); assert_eq!(way("highway=bridleway").unwrap().said, "highway=bridleway bicycle=yes");
    }
    #[test] fn which_way_it_goes() {
        let ways = |s: &str| way(s).map(|w| (w.forwards, w.backwards));
        assert_eq!(ways("highway=residential"), Some((true, true))); assert_eq!(ways("highway=residential oneway=yes"), Some((true, false))); assert_eq!(ways("highway=residential oneway=-1"), Some((false, true)));
        assert_eq!(ways("highway=residential oneway=yes oneway:bicycle=no"), Some((true, true))); assert_eq!(ways("highway=residential oneway=yes cycleway=opposite_lane"), Some((true, true))); assert_eq!(ways("highway=residential oneway=yes cycleway:left=lane"), Some((true, false)));
        assert_eq!(ways("highway=primary junction=roundabout"), Some((true, false))); assert_eq!(ways("highway=residential bicycle:backward=no"), Some((true, false))); assert_eq!(ways("highway=residential oneway=yes cycleway:right=lane cycleway:right:oneway=-1"), Some((true, true)));
    }
    #[test] fn what_is_in_the_way() {
        let at = |s: &str| spot(&s.split_whitespace().map(|x| x.split_once('=').unwrap()).collect());
        assert_eq!(at("barrier=stile"), Spot::Shut); assert_eq!(at("barrier=gate"), Spot::Clear); assert_eq!(at("barrier=gate access=private"), Spot::Shut); assert_eq!(at("barrier=gate access=private bicycle=yes"), Spot::Clear); assert_eq!(at("barrier=bollard access=no"), Spot::Clear);
        assert_eq!(at("highway=traffic_signals"), Spot::Lights); assert_eq!(at("ford=yes"), Spot::Shut); assert_eq!(at("barrier=kissing_gate"), Spot::Shut); assert_eq!(at("highway=crossing"), Spot::Clear);
    }
}
