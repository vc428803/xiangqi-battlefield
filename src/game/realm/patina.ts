import type {MeshStandardMaterial} from 'three'
// Fine directional grain across the assembled rock, timber and roof surfaces.
export const patina:MeshStandardMaterial['onBeforeCompile']=(s)=>{
 s.vertexShader='attribute float gilding; varying float gilt; varying vec3 realmP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrealmP=position; gilt=gilding;')
 s.fragmentShader='varying float gilt; varying vec3 realmP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 vec3 p=realmP;float bands=sin(dot(p,vec3(7.,27.,4.))+1.7*sin(p.x*7.+p.z*3.)+.8*sin(p.y*15.));
 float chips=fract(sin(dot(floor(p*85.),vec3(17.1,61.2,9.4)))*4137.1);
 float fissure=sin(p.y*6.+sin(p.z*3.+p.x*2.)*.9)+.45*sin(p.y*17.+p.z*2.);
 float fracture=smoothstep(.88,1.,sin(p.x*26.+p.z*13.+.8*sin(p.y*3.)));
 float cliff=smoothstep(.2,1.4,-p.y);
 diffuseColor.rgb*=.94+.056*bands+.09*chips+cliff*(.13*fissure-.10*fracture);

 `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.4,gilt);')
   .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.62,gilt);')
}
