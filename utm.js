/* Coordenadas UTM sobre el datum WGS84. Se guardan latitud y longitud (WGS84) y se muestran en UTM. */
window.UTM=(()=>{
const a=6378137,f=1/298.257223563,k0=.9996,n=f/(2-f),A=a/(1+n)*(1+n*n/4+n**4/64),R=Math.PI/180;
const AL=[n/2-2*n*n/3+5*n**3/16,13*n*n/48-3*n**3/5,61*n**3/240];
const BE=[n/2-2*n*n/3+37*n**3/96,n*n/48+n**3/15,17*n**3/480];
const DE=[2*n-2*n*n/3-2*n**3,7*n*n/3-8*n**3/5,56*n**3/15];
const huso=lon=>Math.min(60,Math.floor((lon+180)/6)+1);
const banda=lat=>'CDEFGHJKLMNPQRSTUVWX'[Math.max(0,Math.min(19,Math.floor((lat+80)/8)))];
/* lat, lon -> {h,b,e,n,sur}. h permite forzar un huso. */
function de(lat,lon,h){h=h||huso(lon);const p=lat*R,l=(lon-(h*6-183))*R,c=2*Math.sqrt(n)/(1+n),
 t=Math.sinh(Math.atanh(Math.sin(p))-c*Math.atanh(c*Math.sin(p))),x=Math.atan2(t,Math.cos(l)),y=Math.atanh(Math.sin(l)/Math.sqrt(1+t*t));
 let E=y,N=x;AL.forEach((v,i)=>{const j=2*(i+1);E+=v*Math.cos(j*x)*Math.sinh(j*y);N+=v*Math.sin(j*x)*Math.cosh(j*y)});
 return {h,b:banda(lat),e:500000+k0*A*E,n:(lat<0?1e7:0)+k0*A*N,sur:lat<0}}
/* huso, este, norte -> [lat, lon] */
function a_geo(h,e,nn,sur){const x=(nn-(sur?1e7:0))/(k0*A),y=(e-500000)/(k0*A);let xp=x,yp=y;
 BE.forEach((v,i)=>{const j=2*(i+1);xp-=v*Math.sin(j*x)*Math.cosh(j*y);yp-=v*Math.cos(j*x)*Math.sinh(j*y)});
 const q=Math.asin(Math.sin(xp)/Math.cosh(yp));let lat=q;DE.forEach((v,i)=>lat+=v*Math.sin(2*(i+1)*q));
 return [lat/R,h*6-183+Math.atan2(Math.sinh(yp),Math.cos(xp))/R]}
const txt=(lat,lon)=>{const u=de(lat,lon);return `${u.h}${u.b} ${Math.round(u.e)} E ${Math.round(u.n)} N`};
/* Acepta UTM ("19H 362180 E 6376950 N", "362180 6376950") o latitud, longitud pegadas desde Google Maps.
   Sin huso se asume 19 sur. La letra N o S indica hemisferio; las demás, la banda UTM. */
function lee(s){s=String(s??'').trim();
 let m=s.match(/^(?:(?:huso|zona)?\s*(\d{1,2})\s*([C-HJ-NP-X])?[\s,;]+)?(?:E\s*:?\s*)?(\d{6}(?:[.,]\d+)?)\s*(?:m\s*)?(?:E)?[\s,;\/]+(?:N\s*:?\s*)?(\d{7}(?:[.,]\d+)?)\s*(?:m\s*)?N?$/i);
 if(m){const h=+(m[1]||19),l=(m[2]||'H').toUpperCase(),sur=l=='S'||l<'N',v=x=>+x.replace(',','.');
  if(h<1||h>60||v(m[3])<100000||v(m[3])>900000)return null;const r=a_geo(h,v(m[3]),v(m[4]),sur);return Math.abs(r[0])<=84?r:null}
 m=s.match(/^(-?\d{1,2}\.\d+)\s*°?\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*°?$/)||s.match(/^(-?\d{1,2},\d+)\s*°?\s*[;\s]\s*(-?\d{1,3},\d+)\s*°?$/);
 if(!m)return null;const la=+m[1].replace(',','.'),lo=+m[2].replace(',','.');return Math.abs(la)<=84&&Math.abs(lo)<=180?[la,lo]:null}
/* Google Maps en vista satelital, con marcador */
const maps=(lat,lon)=>`https://www.google.com/maps/place/${lat.toFixed(6)},${lon.toFixed(6)}/@${lat.toFixed(6)},${lon.toFixed(6)},300m/data=!3m1!1e3`;
return {de,a_geo,txt,lee,maps,huso}})();
