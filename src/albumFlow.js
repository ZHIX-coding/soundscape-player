import { coverPalette } from './soundfield'
// Warp a softened copy of the sleeve. The CSS cover remains underneath on unsupported devices.
export function createFlow(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false })
  if (!gl) return null
  const program = gl.createProgram()
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(
    gl.VERTEX_SHADER,
    `attribute vec2 position;
 varying vec2 uv;
 void main(){ uv=position*.5+.5; gl_Position=vec4(position,0.,1.); }`,
  )
  attach(
    gl.FRAGMENT_SHADER,
    `precision mediump float;
 varying vec2 uv;
 uniform sampler2D sleeve;
 uniform float t, pulse;
 uniform vec3 base, shade, accent;
 float pool(vec2 p,vec2 center,vec2 radius){
   vec2 d=(p-center)/radius;
   return exp(-dot(d,d));
 }
 void main(){
   vec2 p=uv-.5;
   float a=t*.21;
   // Two independent currents fold the sampled artwork into soft bands.
   vec2 q=p+.16*vec2(sin(4.*p.y+a),cos(3.*p.x-a*.83));
   q+=.09*vec2(cos(6.*q.y-a*.7),sin(5.*q.x+a));
   vec3 dye=texture2D(sleeve,clamp(.5+q*.62,.02,.98)).rgb;
   float bend=q.y+.27*sin(4.*q.x+a*.69)+.028*pulse;
   float veil=smoothstep(-.28,.16,bend)*exp(-abs(bend-.12)*4.);
   float west=pool(q,vec2(-.32+.13*cos(a),.25),vec2(.48,.43));
   float east=pool(q,vec2(.42,.35*sin(.7*a)),vec2(.32,.5));
   float low=pool(p,vec2(-.12+.32*sin(a*.61),-.49),vec2(.56,.28));
   // Preserve chroma after tone mapping, especially on low-contrast sleeves.
   vec3 ink=vec3(.033,.033,.060)+dye*dye*.27;
   ink+=mix(base,dye,.23)*west*(.74+.14*pulse);
   ink+=mix(shade,accent,.27)*east*.62;
   ink+=accent*low*.5;
   ink+=mix(dye,accent,.55)*veil*(.28+.09*pulse);
   float fold=bend+.21+.09*sin(5.*q.x+a*.6);
   float rim=exp(-abs(fold)*12.)*(.52+.4*cos(5.*q.x+a));
   ink+=mix(accent,dye,.56)*rim*(.35+.12*pulse);
   ink+=mix(base,vec3(1.),.24)*exp(-abs(bend)*21.)*.21;
   vec3 film=ink/(1.+ink*.59);
   vec3 neutral=vec3(dot(film,vec3(.2126,.7152,.0722)));
   gl_FragColor=vec4(mix(neutral,film,1.24),1.);
 }`,
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const a = gl.getAttribLocation(program, 'position')
  gl.enableVertexAttribArray(a)
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const clock = gl.getUniformLocation(program, 't')
  const pulse = gl.getUniformLocation(program, 'pulse')
  const tones = ['base', 'shade', 'accent'].map((key) => gl.getUniformLocation(program, key))
  const map = document.createElement('canvas')
  map.width = map.height = 8
  const ctx = map.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.filter = 'blur(0.55px)'
  return {
    upload(image) {
      try {
        coverPalette(image).forEach((color, index) => {
          ctx.clearRect(0, 0, 8, 8)
          ctx.fillStyle = color
          ctx.fillRect(0, 0, 8, 8)
          const rgb = ctx.getImageData(4, 4, 1, 1).data
          gl.uniform3f(tones[index], rgb[0] / 255, rgb[1] / 255, rgb[2] / 255)
        })
        ctx.clearRect(0, 0, 8, 8)
        ctx.drawImage(image, -1, -1, 10, 10)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, map)
        return !gl.isContextLost()
      } catch {
        return false
      }
    },
    draw(time, energy) {
      gl.uniform1f(clock, time)
      gl.uniform1f(pulse, energy)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}
