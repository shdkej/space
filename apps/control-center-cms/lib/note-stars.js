// Coordinates are stable across filters. Each small cloud shares a note and heading.
export const regions = {
  Communication: ["#73c8ff", -175, -122], "Deep Knowledge": ["#b78bff", 25, -77],
  Fundamental: ["#55dbcf", -297, 25], Health: ["#f4b963", 190, 121],
  Human: ["#fa88b5", 141, -151], Idea: ["#998eff", -71, 34],
  Integration: ["#66a0ff", 95, 29], Meta: ["#f3a1eb", -111, 166],
};
function random(key) {
  let h=2166136261;
  for(const ch of key)h=Math.imul(h^ch.charCodeAt(0),16777619);
  return ()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return (h+.5)/4294967296};
}
function cloud(rng,width,height,tilt) {
  const radius=Math.sqrt(-2*Math.log(rng())), angle=2*Math.PI*rng();
  const x=width*radius*Math.cos(angle), y=height*radius*Math.sin(angle);
  return {x:x*Math.cos(tilt)-y*Math.sin(tilt), y:x*Math.sin(tilt)+y*Math.cos(tilt)};
}
export function starPositions(notes){
  const positions=new Map();
  for(const note of notes){
    const [,cx,cy]=regions[note.path.split("/")[0]];
    const rng=random(note.path), offset=cloud(rng,53,40,-.6);
    const hub={x:cx+offset.x,y:cy+offset.y};
    positions.set(note.path,hub);
    for(const [index,group] of note.groups.entries()){
      const groupRng=random(note.path+"#"+index), angle=groupRng()*Math.PI;
      const arm=cloud(groupRng,23,14,angle);
      for(const m of group.items){
        const offset=cloud(random(m.id),17,9,angle);
        positions.set(m.id,{x:hub.x+arm.x+offset.x,y:hub.y+arm.y+offset.y});
      }
    }
  }
  return positions;
}
