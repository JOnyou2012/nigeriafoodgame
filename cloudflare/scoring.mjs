// Boundary-inclusive polygon scoring, matching the original Shapely API.
const EPS = 1e-10;
function onSegment([x,y], [ax,ay], [bx,by]) {
  return Math.abs((x-ax)*(by-ay)-(y-ay)*(bx-ax)) <= EPS && x >= Math.min(ax,bx)-EPS && x <= Math.max(ax,bx)+EPS && y >= Math.min(ay,by)-EPS && y <= Math.max(ay,by)+EPS;
}
// 0 outside, 1 interior, 2 boundary.
function inRing(point, ring) {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[j],b=ring[i];
    if(onSegment(point,a,b)) return 2;
    if((a[1]>point[1]) !== (b[1]>point[1]) && point[0] < (b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
  }
  return inside ? 1 : 0;
}
function inPolygon(point, rings) {
  const outer=inRing(point,rings[0]);
  if(outer===0)return false;
  if(outer===2)return true;
  for(const hole of rings.slice(1)){const test=inRing(point,hole);if(test===2)return true;if(test===1)return false;}
  return true;
}
export function covers(geometry, longitude, latitude) {
  const polygons=geometry.type==='MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  return polygons.some(rings=>inPolygon([longitude,latitude],rings));
}
function ringCentroid(ring) {
  let area2=0,x=0,y=0;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[j],b=ring[i],cross=a[0]*b[1]-b[0]*a[1];
    area2+=cross;x+=(a[0]+b[0])*cross;y+=(a[1]+b[1])*cross;
  }
  if(Math.abs(area2)<EPS)throw new Error('State polygon has no area');
  return {area:Math.abs(area2)/2,x:x/(3*area2),y:y/(3*area2)};
}
export function centroid(geometry) {
  const polygons=geometry.type==='MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  let area=0,x=0,y=0;
  for(const rings of polygons)for(let i=0;i<rings.length;i++) {
    const c=ringCentroid(rings[i]),weight=c.area*(i===0?1:-1);
    area+=weight;x+=c.x*weight;y+=c.y*weight;
  }
  return {longitude:x/area,latitude:y/area};
}
export function haversine(lat1,lon1,lat2,lon2) {
  const rad=Math.PI/180,dlat=(lat2-lat1)*rad,dlon=(lon2-lon1)*rad;
  const a=Math.sin(dlat/2)**2+Math.cos(lat1*rad)*Math.cos(lat2*rad)*Math.sin(dlon/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(Math.min(1,a)),Math.sqrt(Math.max(0,1-a)));
}
// Python's round uses ties-to-even, unlike Math.round.
export function pythonRound(value) {
  const floor=Math.floor(value),frac=value-floor;
  return frac===.5 ? floor+(floor%2===0?0:1) : Math.round(value);
}
export function scoreGuess(features,acceptedIds,latitude,longitude) {
  const guessed=features.find(f=>covers(f.geometry,longitude,latitude));
  const accepted=acceptedIds.map(id=>features.find(f=>f.properties.id===id));
  const correct=accepted.some(f=>covers(f.geometry,longitude,latitude));
  const distance=Math.min(...accepted.map(f=>{const c=centroid(f.geometry);return haversine(latitude,longitude,c.latitude,c.longitude);}));
  const bonus=correct?500:0,proximity=Math.max(0,500-pythonRound(distance*2));
  return {guessed_state_id:guessed?.properties.id??null,guessed_state:guessed?.properties.name??null,accepted_state_ids:acceptedIds,accepted_states:accepted.map(f=>f.properties.name),is_correct:correct,distance_km:Number(distance.toFixed(1)),correctness_bonus:bonus,proximity_points:proximity,points_earned:Math.max(1,bonus+proximity)};
}
