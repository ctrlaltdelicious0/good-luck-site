/* GOOD LUCK browser adaptation.
 * Original geometry, multilingual phrases, layout and green-glass shading:
 * JIN2 (@jin_22ee), 2026. Personal use; see licenses/JIN2-LICENSE.txt.
 * Browser renderer: WebGL 2, with the original phrase poster as fallback.
 */
(() => {
  'use strict';
  const data = window.CLOVER_ART;
  const canvas = document.getElementById('clover');
  const effects = document.getElementById('sparkles');
  const stage = document.querySelector('.artwork');
  const motion = document.getElementById('motion');
  const luck = document.getElementById('more-luck');
  const wish = document.getElementById('wish');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = effects.getContext('2d');
  const wishes = [
    'you’ve put in the work. now trust yourself.',
    'a little luck. a deep breath. you’ve got this, love.',
    'your effort matters. so do your breaks.',
    'whatever the result, i’m already proud of you.',
    'one question at a time. you know more than you think.'
  ];
  let message = 0;
  let paused = reduceMotion.matches;
  let renderer = null;
  let time = paused ? 5 : 0;
  let last = null;
  let frame = 0;
  let boost = 0;
  let ready = false;

  if (data) document.getElementById('clover-poster').src = data.fallback;
  function syncButton() {
    motion.setAttribute('aria-pressed', String(paused));
    motion.setAttribute('aria-label', paused ? 'Play clover animation' : 'Pause clover animation');
    motion.title = paused ? 'Play animation' : 'Pause animation';
  }
  syncButton();

  const vertex = `#version 300 es
    precision highp float;
    precision highp int;
    in vec3 aPosition;
    in vec2 aUv;
    uniform sampler2D uField;
    uniform float uAngle;
    uniform int uMaterial;
    out vec2 vUv;
    out vec2 vFieldUv;
    void main() {
      vec3 p = aPosition;
      vec2 uv = aUv;
      vFieldUv = p.xy / vec2(1080.0,960.0);
      if (uMaterial < 2) {
        vec4 field = texture(uField, vFieldUv);
        p.z = (field.r * 255.0 * 256.0 + field.g * 255.0) / 512.0;
        if (uMaterial == 1) { p.z = -p.z; uv.x = 1.0 - uv.x; }
      }
      float x = p.x - 540.0;
      float c = cos(uAngle), s = sin(uAngle);
      float sx = x*c + p.z*s;
      float depth = -x*s + p.z*c;
      gl_Position = vec4(sx / 420.0, (480.0-p.y) / 420.0, -depth / 1200.0, 1.0);
      vUv = uv;
    }
  `;
  const fragment = `#version 300 es
    precision highp float;
    precision highp int;
    uniform sampler2D uArtwork;
    uniform sampler2D uField;
    uniform sampler2D uNormals;
    uniform float uTime;
    uniform float uAngle;
    uniform float uBoost;
    uniform int uMaterial;
    in vec2 vUv;
    in vec2 vFieldUv;
    out vec4 outColor;
    void main() {
      vec4 field = texture(uField, vFieldUv);
      vec3 n;
      float edge;
      if (uMaterial < 2) {
        if (field.a < .5) discard;
        n = normalize(texture(uNormals,vFieldUv).rgb*2.0-1.0);
        if (uMaterial == 1) { n.x = -n.x; n.z = -n.z; }
        edge = field.b;
      } else {
        n = vec3(uMaterial == 2 ? -1.0 : 1.0, .12, 0.0);
        edge = 1.0;
      }
      float c = cos(uAngle), s = sin(uAngle);
      float nx = n.x*c+n.z*s;
      float nz = -n.x*s+n.z*c;
      if (nz < -.05) discard;
      float ry = uMaterial < 2 ? 2.0*nz*n.y : .25;
      float rx = 2.0*nz*nx;
      vec3 pale = vec3(150.0,222.0,168.0)/255.0;
      vec3 deep = vec3(58.0,156.0,86.0)/255.0;
      vec3 shineColor = vec3(245.0,255.0,248.0)/255.0;
      vec3 base = mix(pale,deep,edge);
      float shine = smoothstep(.42,.72,ry)*.75
        + exp(-pow((rx+.35)/.08,2.0))*smoothstep(-.1,.2,ry)*.5;
      vec3 color = base*(1.0-.6*shine) + shineColor*shine;
      vec4 art = texture(uArtwork,vUv);
      float reveal = smoothstep(0.0,.3,uTime-art.g*3.0);
      float coverage = art.r*step(art.b,reveal)*step(.001,reveal);
      float rim = clamp(1.0-abs(nz),0.0,1.0);
      float intensity = coverage*(.8+.7*rim);
      vec2 pixel = vFieldUv*vec2(1080.0,960.0);
      float pos = mod(uTime-3.0,4.0)/4.0*1900.0-300.0;
      float band = exp(-pow((pixel.x+pixel.y*.7-pos)/45.0,2.0))*step(3.0,uTime);
      vec3 light = color*intensity;
      light = light*(1.0+.9*band)
        + max(max(light.r,light.g),light.b)*band*vec3(.35,.6,.4);
      light *= 1.0+uBoost*.24;
      // Premultiplied transparent output; even blank face fragments write depth
      // so the back lettering does not show through the front's empty pixels.
      outColor = vec4(light,coverage);
    }
  `;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode clover artwork'));
      image.src = src;
    });
  }

  async function createRenderer() {
    if (!data) throw new Error('Clover artwork data is missing');
    const gl = canvas.getContext('webgl2', {
      alpha: true, antialias: true, premultipliedAlpha: true,
      powerPreference: 'low-power', preserveDrawingBuffer: true
    });
    if (!gl) throw new Error('WebGL 2 is unavailable');
    function shader(type, source) {
      const result = gl.createShader(type);
      gl.shaderSource(result, source);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(result));
      }
      return result;
    }
    const program = gl.createProgram();
    const vs = shader(gl.VERTEX_SHADER, vertex), fs = shader(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms = Object.fromEntries(['uField','uNormals','uArtwork','uTime','uAngle','uMaterial','uBoost']
      .map(name => [name, gl.getUniformLocation(program,name)]));
    const position = gl.getAttribLocation(program,'aPosition');
    const uv = gl.getAttribLocation(program,'aUv');

    function mesh(vertices, indices = null) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position,3,gl.FLOAT,false,20,0);
      gl.enableVertexAttribArray(uv);
      gl.vertexAttribPointer(uv,2,gl.FLOAT,false,20,12);
      if (indices) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      }
      return { vao, indexed: !!indices, count: indices ? indices.length : vertices.length/5 };
    }
    // 3px tessellation samples the original full-resolution height field. The
    // multilingual letters remain full resolution in the fragment shader.
    const step = 3, cols = 1080/step+1, rows = 960/step+1;
    const vertices = new Float32Array(cols*rows*5);
    for (let y=0; y<rows; y++) for (let x=0; x<cols; x++) {
      const i=(y*cols+x)*5;
      vertices.set([x*step,y*step,0,x*step/1080,y*step/960],i);
    }
    const indices = new Uint32Array((cols-1)*(rows-1)*6);
    let at=0;
    for (let y=0; y<rows-1; y++) for (let x=0; x<cols-1; x++) {
      const i=y*cols+x;
      indices.set([i,i+1,i+cols,i+1,i+cols+1,i+cols],at); at+=6;
    }
    const face = mesh(vertices,indices);
    const sideMeshes = data.sideMesh.map(base64 => {
      const bytes = Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
      return mesh(new Float32Array(bytes.buffer));
    });

    const sources = [data.field,data.normals,...data.faces,...data.sides];
    const images = await Promise.all(sources.map(loadImage));
    const textures = images.map((image,index)=> {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0+index);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,index===0?gl.NEAREST:gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,index===0?gl.NEAREST:gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      return texture;
    });
    gl.uniform1i(uniforms.uField,0);
    gl.uniform1i(uniforms.uNormals,1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.clearColor(0,0,0,0);

    function drawMesh(item,material) {
      gl.uniform1i(uniforms.uMaterial,material);
      gl.uniform1i(uniforms.uArtwork,material+2);
      gl.bindVertexArray(item.vao);
      if (item.indexed) gl.drawElements(gl.TRIANGLES,item.count,gl.UNSIGNED_INT,0);
      else gl.drawArrays(gl.TRIANGLES,0,item.count);
    }
    return {
      draw(t,extra) {
        const pixelRatio = Math.min(devicePixelRatio || 1,2);
        const size = Math.min(1080,Math.round(stage.getBoundingClientRect().width*pixelRatio));
        if (canvas.width!==size || canvas.height!==size) { canvas.width=size; canvas.height=size; }
        gl.viewport(0,0,size,size);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform1f(uniforms.uTime,t);
        gl.uniform1f(uniforms.uAngle,t/10*Math.PI*2);
        gl.uniform1f(uniforms.uBoost,extra);
        drawMesh(face,0); drawMesh(face,1);
        drawMesh(sideMeshes[0],2); drawMesh(sideMeshes[1],3);
      },
      gl,
      textures
    };
  }

  function drawSparkles(t,extra) {
    const size = canvas.width;
    if (effects.width!==size || effects.height!==size) { effects.width=size; effects.height=size; }
    ctx.clearRect(0,0,size,size);
    ctx.save();
    ctx.scale(size/840,size/840);
    // The seeded positions and motion come from the original GLINTS array.
    const fade = Math.max(0,Math.min(1,(t-2)/1.5));
    for (let i=0;i<data.glints.length;i++) {
      const [gx,gy,phase,sz] = data.glints[i];
      const x=80+gx*920-120;
      const y=((40+gy*880-t*(10+20*sz))%900+900)%900+20-60;
      const tw=Math.max(0,Math.sin(2*Math.PI*(t*.5+phase)))**3*fade;
      if (tw<.1) continue;
      const radius=1.5+7*sz*tw;
      ctx.strokeStyle=`rgba(173,222,151,${tw*(.38+extra*.35)})`;
      ctx.lineWidth=.7;
      ctx.beginPath();
      ctx.moveTo(x-radius,y); ctx.lineTo(x+radius,y);
      ctx.moveTo(x,y-radius); ctx.lineTo(x,y+radius);
      if (i%4===0) {
        ctx.moveTo(x-radius*.3,y-radius*.3); ctx.lineTo(x+radius*.3,y+radius*.3);
        ctx.moveTo(x-radius*.3,y+radius*.3); ctx.lineTo(x+radius*.3,y-radius*.3);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    if (!renderer) return;
    renderer.draw(time,boost);
    if (reduceMotion.matches && paused) ctx.clearRect(0,0,effects.width,effects.height);
    else drawSparkles(time,boost);
  }
  function tick(stamp) {
    frame=0;
    if (last===null) last=stamp;
    const delta=Math.min((stamp-last)/1000,.067);
    last=stamp;
    if (!paused) {
      time+=delta;
      boost=Math.max(0,boost-delta*.55);
      // Keep the introductory typing once; the completed clover keeps turning.
      if (time>100000) time-=99980;
      draw();
    }
    if (!paused && !document.hidden) frame=requestAnimationFrame(tick);
  }
  function schedule() {
    if (!frame && ready && !paused && !document.hidden) {
      last=null;
      frame=requestAnimationFrame(tick);
    }
  }
  function setPaused(value) {
    paused=value;
    if (paused && frame) { cancelAnimationFrame(frame); frame=0; }
    if (!paused && time<.1) time=.1;
    syncButton(); schedule();
  }
  motion.addEventListener('click',()=>setPaused(!paused));
  luck.addEventListener('click',()=> {
    message=(message+1)%wishes.length;
    wish.textContent=wishes[message];
    wish.classList.remove('changing');
    void wish.offsetWidth;
    wish.classList.add('changing');
    boost=1;
    if (!paused) time=0;
    else time=5;
    draw();
    schedule();
  });
  document.querySelector('.wordmark').addEventListener('click',event=> {
    event.preventDefault();
    window.scrollTo({top:0,behavior:reduceMotion.matches?'instant':'smooth'});
    message=0; wish.textContent=wishes[0];
    time=paused?5:0;
    draw(); schedule();
  });
  document.addEventListener('visibilitychange',()=> {
    if (document.hidden && frame) { cancelAnimationFrame(frame); frame=0; last=null; }
    else schedule();
  });
  reduceMotion.addEventListener('change',event=> {
    if (event.matches) { time=5; setPaused(true); draw(); }
  });
  new ResizeObserver(()=>draw()).observe(stage);
  canvas.addEventListener('webglcontextlost',event=> {
    event.preventDefault();
    setPaused(true); renderer=null;
    stage.classList.remove('live'); motion.disabled=true;
    ctx.clearRect(0,0,effects.width,effects.height);
  });

  window.GoodLuck = Object.freeze({
    get ready() { return ready; },
    get paused() { return paused; },
    get time() { return time; },
    get languages() { return data?.phrases || 0; },
    get renderer() { return renderer ? 'webgl2' : 'poster'; }
  });
  createRenderer().then(result=> {
    renderer=result; ready=true;
    draw(); stage.classList.add('live'); schedule();
  }).catch(error=> {
    // Keep the original text clover visible when GPU rendering is disabled.
    console.warn('Using the clover poster:',error.message);
    motion.disabled=true;
    ready=true;
  });
})();
