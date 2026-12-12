// CHAPTER VII — HOMECOMING: the night sky over Halden (owner: L7).
// Low cloud ceiling, no stars, a sodium town-glow under the clouds. Finale uniforms: uFlesh turns the cloud deck into
// veined, pulsing skin; uTear rips a slit open above the tower and the slit is an eye that looks straight at you.
import * as THREE from 'three';

const NOISE = `
  float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hs(i),hs(i+vec2(1.0,0.0)),f.x), mix(hs(i+vec2(0.0,1.0)),hs(i+vec2(1.0,1.0)),f.x), f.y); }
  float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
`;

export function buildSky(camera, fogColor) {
  const far = camera?.far || 900;
  const R = Math.min(400, far * 0.45);
  const U = {
    uTime: { value: 0 }, uHorizon: { value: new THREE.Color(fogColor) }, uZenith: { value: new THREE.Color(0x05070a) },
    uGlow: { value: new THREE.Color(0xff8a32) }, uGlowAmt: { value: 0.25 }, uFlesh: { value: 0 }, uTear: { value: 0 }, uPulse: { value: 0 },
    uTearDir: { value: new THREE.Vector3(0, 0.62, -1).normalize() }, uLook: { value: new THREE.Vector2(0, 0) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uGlowAmt, uFlesh, uTear, uPulse; uniform vec3 uHorizon, uZenith, uGlow, uTearDir; uniform vec2 uLook;
      varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d=normalize(vDir); float h=d.y;
        vec3 col=mix(uHorizon, uZenith, smoothstep(-0.02, 0.55, h));
        // town light bouncing off the underside of the clouds
        float low=exp(-max(h,0.0)*5.0);
        col+=uGlow*uGlowAmt*low*0.07;
        // cloud deck
        vec2 p=d.xz/(max(h,0.0)+0.2);
        float n=fbm(p*0.8+vec2(uTime*0.006,uTime*0.003));
        float n2=fbm(p*2.4-vec2(uTime*0.011,-uTime*0.004));
        float cl=smoothstep(0.3,0.85,n*0.75+n2*0.4);
        vec3 cc=mix(uZenith*2.2+vec3(0.01,0.012,0.016), uHorizon*1.15+uGlow*uGlowAmt*0.03, smoothstep(0.5,0.0,h));
        float cm=smoothstep(-0.04,0.12,h);
        col=mix(col, cc, cl*0.9*cm);
        // skin: the cloud deck becomes veined flesh
        if(uFlesh>0.001){
          float v1=abs(fbm(p*1.6+vec2(7.0,uTime*0.01))-0.5);
          float v2=abs(fbm(p*4.1+3.0)-0.5);
          float vein=smoothstep(0.045,0.0,v1)+0.5*smoothstep(0.03,0.0,v2);
          vec3 sk=mix(vec3(0.06,0.006,0.01), vec3(0.28,0.045,0.045), n*n2*2.2);
          sk*=0.6+0.5*uPulse;
          sk+=vec3(0.55,0.04,0.035)*vein*(0.22+0.7*uPulse);
          sk+=vec3(0.25,0.03,0.02)*low*uPulse;
          col=mix(col, sk, uFlesh*smoothstep(-0.12,0.2,h));
        }
        // the tear (an eye)
        vec3 T=normalize(uTearDir);
        vec3 ax=normalize(cross(T, vec3(0.0,1.0,0.0)));
        vec3 ay=normalize(cross(ax, T));
        float fw=dot(d,T);
        if(uTear>0.001 && fw>0.2){
          float u=dot(d,ax)/fw, v=dot(d,ay)/fw;
          float L=0.95, uu=u/L;
          float rag=(fbm(vec2(u*9.0,1.3))-0.5)*0.07+(vn(vec2(u*40.0,4.0))-0.5)*0.025;
          float w=uTear*(0.34*max(0.0,1.0-uu*uu)+rag*max(0.0,1.0-uu*uu));
          float e=abs(v)-w;
          // stretched skin creases pulling toward the slit
          float crease=smoothstep(0.9,0.0,abs(v))*max(0.0,1.0-abs(uu)*0.8);
          float cr=abs(sin(v*48.0+fbm(vec2(u*3.0,v*6.0))*6.0));
          col=mix(col, col*0.6+vec3(0.25,0.02,0.02)*uPulse, uTear*crease*smoothstep(0.6,1.0,cr)*0.6);
          if(e<0.0){
            vec2 q=vec2(u,v)-uLook*0.12;
            float r=length(q);
            // sclera: wet, veined
            vec3 eye=mix(vec3(0.56,0.44,0.33), vec3(0.3,0.07,0.06), smoothstep(0.1,0.5,r));
            float sv=abs(fbm(q*9.0+2.0)-0.5);
            eye=mix(eye, vec3(0.55,0.03,0.03), smoothstep(0.05,0.0,sv)*0.8);
            // iris: fibrous amber-red
            float ir=0.21;
            float ang=atan(q.y,q.x);
            float fib=0.6+0.4*sin(ang*60.0+fbm(q*20.0)*5.0);
            vec3 iris=mix(vec3(0.85,0.35,0.06), vec3(0.3,0.02,0.02), smoothstep(0.02,ir,r))*fib;
            eye=mix(eye, iris, smoothstep(ir+0.01,ir-0.01,r));
            // pupil: a vertical slit that breathes with the pulse
            float pw=0.018+0.02*uPulse;
            float pupil=smoothstep(1.02,0.98,length(vec2(q.x/pw, q.y/0.17)));
            eye=mix(eye, vec3(0.0), pupil);
            eye+=vec3(1.0,0.9,0.85)*smoothstep(0.03,0.0,length(q-vec2(-0.07,0.07)))*0.6; // wet highlight
            // eyelid shadow at the rim
            eye*=smoothstep(0.0,0.05,-e)*0.75+0.25;
            col=mix(col, eye, smoothstep(0.0,-0.004,e));
          }
          // raw red rim
          col+=vec3(0.9,0.1,0.07)*smoothstep(0.03,0.0,abs(e))*uTear*(0.35+0.6*uPulse);
          col+=vec3(0.5,0.03,0.02)*smoothstep(0.25,0.0,max(e,0.0))*uTear*0.5*(0.6+0.4*uPulse);
        }
        col=mix(col, uHorizon, smoothstep(0.0,-0.1,h));
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 56, 28), mat);
  dome.frustumCulled = false; dome.renderOrder = -10; dome.name = 'l7_sky';
  return {
    mesh: dome, U, mat,
    update(dt, cam) { U.uTime.value += dt; if (cam) dome.position.copy(cam); },
  };
}

// Drizzle: short streaks falling in a box that follows the camera (one draw call).
export class Drizzle {
  constructor(n = 900) {
    this.n = n; this.span = 36; this.top = 18;
    const pos = new Float32Array(n * 6);
    this.p = [];
    for (let i = 0; i < n; i++) this.p.push({ x: (Math.random() - 0.5) * this.span, y: Math.random() * this.top, z: (Math.random() - 0.5) * this.span, s: 9 + Math.random() * 4 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.attr = g.attributes.position;
    this.mat = new THREE.LineBasicMaterial({ color: 0x6a7a90, transparent: true, opacity: 0.11, depthWrite: false, fog: true });
    this.mesh = new THREE.LineSegments(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.name = 'l7_drizzle';
    this.cx = 0; this.cz = 0; this.cy = 0;
  }
  update(dt, cam) {
    if (!cam) return;
    const a = this.attr.array, h = this.span / 2;
    for (let i = 0; i < this.n; i++) {
      const q = this.p[i];
      q.y -= q.s * dt; q.x += 0.8 * dt;
      if (q.y < -2) { q.y += this.top; }
      let x = q.x, z = q.z;
      x = ((x - cam.x + h) % this.span + this.span) % this.span - h + cam.x;
      z = ((z - cam.z + h) % this.span + this.span) % this.span - h + cam.z;
      const y = cam.y - 4 + q.y;
      const o = i * 6;
      a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = x - 0.05; a[o + 4] = y + 0.45; a[o + 5] = z;
    }
    this.attr.needsUpdate = true;
  }
}
