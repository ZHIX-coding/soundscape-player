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
 void main(){
 vec2 p=uv-.5;
 float phase=t*.32;
 vec2 q=p+.24*vec2(sin(4.*p.y+phase),cos(3.*p.x-phase*.83));
 q+=.13*vec2(cos(5.*q.y-phase*.7),sin(4.*q.x+phase));
 vec3 pigment=texture2D(sleeve,.5+q*.58).rgb;
 // A moving contour through the cover, with a narrow crest and a softer reverse side.
 float wave=p.y+.36*sin(p.x*3.8+phase*.8)+.12*sin(6.*q.x-phase*.65);
 float ridge=wave+.07*cos(q.y*6.+phase)+pulse*.026;
 float crest=exp(-abs(ridge)*14.);
 float sheen=exp(-abs(ridge+.13)*6.);
 vec3 edge=texture2D(sleeve,.5-q.yx*.55).rgb;
 float light=.24+.18*sin(5.*q.x-3.*q.y+phase)+.19*smoothstep(-.06,.22,ridge);
 vec3 ink=mix(vec3(.035,.026,.065),pigment*pigment,light);
 vec3 silk=mix(pigment,edge,.62)*(.56*crest+.34*sheen);
 gl_FragColor=vec4(ink+silk+.12*crest+.06*pigment,1.);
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
  const clock = gl.getUniformLocation(program, 't')
  const pulse = gl.getUniformLocation(program, 'pulse')
  const map = document.createElement('canvas')
  map.width = map.height = 8
  const ctx = map.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.filter = 'blur(0.55px)'
  return {
    upload(image) {
      try {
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
