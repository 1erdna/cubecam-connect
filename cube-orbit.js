// Original 1ERDNA Cube Lab mouse/touch orbit controls.
// Drag the 3D preview to inspect all six faces, using browser-native pointer events.
(() => {
  const cube = document.getElementById('scramble3D');
  const stage = cube?.parentElement;
  const mode = document.getElementById('scrambleViewMode');
  const reset = document.getElementById('resetCubeOrbit');
  const hint = document.getElementById('cubeOrbitHint');
  if (!cube || !stage || !mode) return;

  const HOME = { pitch: -26, yaw: -32 };
  let pitch = HOME.pitch;
  let yaw = HOME.yaw;
  let drag = null;

  function render() {
    cube.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`;
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let motion;
  function animateFrom(from, duration){
    motion?.cancel();
    if(reduced.matches || drag || mode.value!=='3d' || !cube.animate)return;
    motion=cube.animate([
      {transform:from},
      {transform:cube.style.transform}
    ],{duration,easing:'cubic-bezier(.22,.8,.22,1)'});
  }
  function reveal(){
    animateFrom('rotateX('+(pitch-24)+'deg) rotateY('+(yaw-95)+'deg) scale3d(.8,.8,.8)',580);
  }
  // Animate only after new stickers have been painted. Loading text is not a scramble.
  new MutationObserver(()=>{
    const text=document.getElementById('scramble').textContent.trim();
    if(/^[URFDLB]/.test(text) && !document.getElementById('laptop').classList.contains('inSolve'))reveal();
  }).observe(cube,{childList:true});
  function resetAngle() {
    const from='rotateX('+(HOME.pitch+(pitch-HOME.pitch)%360)+'deg) rotateY('+(HOME.yaw+(yaw-HOME.yaw)%360)+'deg)';
    pitch = HOME.pitch;
    yaw = HOME.yaw;
    render();
    animateFrom(from,360);
  }
  function syncMode() {
    const is3D = mode.value === '3d';
    reset?.classList.toggle('hidden', !is3D);
    hint?.classList.toggle('hidden', !is3D);
    if(is3D)reveal();
    if (!is3D) {
      motion?.cancel();
      drag = null;
      stage.classList.remove('orbitDragging');
    }
  }

  stage.addEventListener('pointerdown', event => {
    if (mode.value !== '3d' || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (drag) return;
    motion?.cancel();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try { stage.setPointerCapture(event.pointerId); } catch {}
    stage.classList.add('orbitDragging');
    event.preventDefault();
  });

  stage.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId || mode.value !== '3d') return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    yaw = (yaw + dx * 0.55) % 360;
    pitch = (pitch - dy * 0.55) % 360;
    render();
    event.preventDefault();
  });

  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    stage.classList.remove('orbitDragging');
    try {
      if (stage.hasPointerCapture?.(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    } catch {}
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stage.addEventListener(name, endDrag);
  }
  stage.addEventListener('dblclick', event => {
    if (mode.value !== '3d') return;
    resetAngle();
    event.preventDefault();
  });

  // Keyboard access: arrows rotate the cube and R/Home returns to default.
  stage.tabIndex = 0;
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', 'Interactive 3D scramble cube. Drag or use arrow keys to rotate all sides. Press R to reset.');
  stage.addEventListener('keydown', event => {
    if (mode.value !== '3d') return;
    const key = event.key;
    motion?.cancel();
    const from=cube.style.transform;
    if (key === 'ArrowLeft') yaw -= 15;
    else if (key === 'ArrowRight') yaw += 15;
    else if (key === 'ArrowUp') pitch -= 15;
    else if (key === 'ArrowDown') pitch += 15;
    else if (key.toLowerCase() === 'r' || key === 'Home') {resetAngle();event.preventDefault();return;}
    else return;
    render();
    animateFrom(from,160);
    event.preventDefault();
  });

  reset?.addEventListener('click', resetAngle);
  mode.addEventListener('change', syncMode);
  render();
  syncMode();
})();
