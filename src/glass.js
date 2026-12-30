// Cylindrical ridges bend a moving, cover-cropped texture. Keep the type on a separate plane.
const fragment = `
precision highp float;
uniform sampler2D art;
uniform vec2 crop;
uniform vec2 size;
uniform float clock;
uniform float ridges;
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  uv.y=1.-uv.y;
  float t=clock*.20;
  float lane=uv.x*ridges;
  float a=fract(lane)-.5;
  float id=floor(lane);
  float edge=smoothstep(.02,.52,abs(uv.x-.5));
  float strength=.14+.86*edge;
  float slope=sin(a*3.05);
  float wave=sin(id*.27+t+uv.y*2.)*.6+sin(id*.79-t*.8)*.25+sin(id*2.4)*.15;
  vec2 loc=(uv-.5)*(.86+.022*sin(t*.57));
  loc+=vec2(.026*sin(t*.72),.026*cos(t*.61));
  loc.x+=strength*(.78*slope/ridges+.009*wave);
  loc.y+=strength*(wave*.048+slope*.014*cos(t+id*.34));
  vec2 p=.5+loc*crop;
  vec2 blur=vec2(.003,.005)*crop;
  vec3 c=texture2D(art,p).rgb*.36;
  c+=.16*(texture2D(art,p+blur).rgb+texture2D(art,p-blur).rgb+
    texture2D(art,p+vec2(blur.x,-blur.y)).rgb+texture2D(art,p+vec2(-blur.x,blur.y)).rgb);
  float glint=pow(max(0.,cos((a+.31+.055*sin(t+uv.y*3.))*5.)),13.);
  float seam=smoothstep(.38,.5,abs(a));
  float light=.5+.5*sin(uv.x*7.+t-uv.y*4.);
  c*=1.-strength*(.16*seam+.09*slope);
  c+=vec3(.85,.94,1.)*glint*(.018+.084*light)*strength;
  c=mix(c,c*vec3(.90,.94,1.),.45*edge);
  float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);
  gl_FragColor=vec4(c+(grain-.5)*.026,1.);
}
`

export function glassRenderer(canvas, img) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
  })
  if (!gl) return null
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  const texture = gl.createTexture()
  const dispose = () => {
    gl.deleteBuffer(buffer)
    gl.deleteTexture(texture)
    gl.deleteProgram(program)
  }
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, 'attribute vec2 v; void main(){gl_Position=vec4(v,0.,1.);}')
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose()
    return null
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const v = gl.getAttribLocation(program, 'v')
  gl.enableVertexAttribArray(v)
  gl.vertexAttribPointer(v, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  try {
    // Soften lettering once, before the ridges are drawn, to keep glass edges sharp.
    const source = document.createElement('canvas')
    source.width = source.height = 512
    const ctx = source.getContext('2d')
    ctx.filter = 'blur(6.4px)'
    ctx.drawImage(img, -22, -22, 556, 556)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  } catch {
    dispose()
    return null
  }
  if (gl.getError() !== gl.NO_ERROR) {
    dispose()
    return null
  }
  const uniform = (name) => gl.getUniformLocation(program, name)
  const clock = uniform('clock'),
    size = uniform('size'),
    crop = uniform('crop'),
    ridges = uniform('ridges')
  return {
    dispose,
    resize(w, h) {
      const ratio = Math.min(1.25, 1440 / w, 1080 / h, Math.sqrt(1100000 / (w * h)))
      const width = Math.round(w * ratio),
        height = Math.round(h * ratio)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
      const aspect = w / h / (img.naturalWidth / img.naturalHeight)
      gl.uniform2f(size, canvas.width, canvas.height)
      gl.uniform2f(crop, Math.min(1, aspect), Math.min(1, 1 / aspect))
      gl.uniform1f(ridges, Math.max(22, Math.min(62, 37 * Math.sqrt(w / h))))
    },
    draw(time) {
      gl.uniform1f(clock, time)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
}
