// Animate Rose's separate thigh/shin pieces with two-link IK. Units are model-local.
// Restore the Radio GLB's base pose before each sample. Sample 8 poses per
// beat: hook 16 beats, free/air/folk 8 beats. The rose stays in hand0.
export function dance(T, model, style, beat) {
  const free = style === 'free'
  beat %= style === 'hook' ? 16 : 8
  const joint = name => model.getObjectByName(name)
  const v = (...p) => new T.Vector3(...p)
  const { sin, cos, PI, sqrt, max, min } = Math
  const folk = style === 'folk'
  const pop = style === 'hook'
  // Eight counts of cheek sweeps, side steps and a reach, then the head tilt,
  // dip, hand to temple and high point. Mirror the lead to keep the rose free.
  // Wrist target (relative to the free shoulder), tilt, turn, crouch, foot spread.
  const poses = [
    [-.56,.02,.38, .08,-.3, .04,.28],
    [-.18,.19,.34,-.15,-.1,.00,.22],
    [ .19,.04,.47,-.28,.15,.06,.50],
    [ .48,-.1,.56,-.17,.23,.1,.37],
    [ .08,-.01,.91,.01,-.17,.08,.25],
    [-.32,.05,.41,.07,-.44,.04,.25],
    [ .03,.13,.36,.15,-.56,.04,.30],
    [-.13,-.16,.92,.05,-.35,.16,.34],
    [ .16,-.83,.08,-.13,.05,.07,.34],
    [ .32,-.8,-.21,.15,.32,.02,.48],
    [-.28,-.8,.25,.24,.06,.38,.51],
    [-.04,.34,.24,-.29,-.11,.2,.51],
    [-.02,.33,.24,-.24,-.04,.13,.51],
    [ .07,.34,.25,-.13,.05,.1,.50],
    [ .17,-.49,.64,.07,-.34,.12,.28],
    [ .14,.89,.22,.13,-.28,.05,.22],
  ]
  const a = Math.floor(beat), mix = .5 - .5*cos(PI*(beat-a))
  const [tx,ty,tz,tilt,turn,dip,spread] = poses[a].map((x,i)=>x+(poses[(a+1)%16][i]-x)*mix)
  const phase = PI * beat
  const step = sin(phase), sway = sin(phase * .5), pulse = step * step
  const flourish = .5 - .5 * cos(phase * .25)
  const low = folk ? .5 - .5 * cos(phase * .5) : 0
  const lean = folk ? .18 * step : pop ? .14 * step : free ? .22 * sway : .065 * sway
  const hips = joint('hips')
  const yaw = folk ? .5 + .17 * sway : pop ? turn : -.14 + .25 * sway
  hips.rotation.set(0, yaw, -.23 * lean)
  hips.position.set(3.142 + lean, 2.235 - .58 * low - (pop ? .105*pulse+dip : free ? .13*pulse : .07*pulse), 3.28 - .28 * low)
  const yAxis = v(0,1,0)
  function limb(name, a, b) {
    const bone = joint(name)
    bone.position.copy(a).lerp(b, .5)
    bone.quaternion.setFromUnitVectors(yAxis, a.clone().sub(b).normalize())
  }
  for (const i of [0,1]) {
    const k = i ? 1 : -1
    const hip = v(.165*k,0,0).applyQuaternion(hips.quaternion).add(hips.position)
    const kick = folk ? max(0,k * step) ** 1.5 : 0
    const lift = pop || free ? max(0, -k * step) ** 2 : 0
    const foot = joint('ankle' + i)
    foot.position.set(3.142 + k * ((pop ? spread : .29) + kick*.17 + lift*.12) + .60*kick,
      .652 + (.77 + .23 * low)*kick + .21*lift,
      3.33 - .09*k + 1.155 * kick - .3*lift)
    foot.rotation.set(-1.04*kick + .49*lift, yaw*.58 + k*.18, 0)
    const ankle = v(0,.108,0).applyQuaternion(foot.quaternion).add(foot.position)
    const axis = ankle.clone().sub(hip)
    const reach = axis.length()
    axis.normalize()
    const pole = v(.34*k + .33*low, 0, 1)
    pole.addScaledVector(axis, -axis.dot(pole)).normalize()
    const knee = hip.clone().lerp(ankle,.5).addScaledVector(pole,sqrt(max(0,.785**2-(reach/2)**2)))
    limb('thigh'+i,hip,knee)
    limb('calf'+i,knee,ankle)
  }
  joint('spine').rotation.set(.04 + .14 * low, -.42*yaw, .48*lean)
  joint('chest').rotation.set(-.05, .12*step, .05*step)
  joint('neck').rotation.set(.05 + .09*pulse, -.34*yaw, .07*sway)
  joint('shoulder0').rotateZ(-.13 * step - .11 * low - (folk ? .52 : .07))
  if (folk) {
    joint('shoulder0').rotateY(-.49)
    joint('shoulder1').rotation.set(-.19,.04,1.36 + .78*low + .15*step)
    joint('elbow1').rotation.set(-.28,0,.31+.48*sway)
  } else if (free) {
    // Bring the free hand to the chest, then frame the cheek and open out.
    joint('shoulder1').rotation.set(-.72, -.26, .45 + 1.34*flourish + .18*step)
    joint('elbow1').rotation.set(-1.71 + 1.18*flourish, .14, -1.26 + 2.44*flourish + .32*sway)
    joint('hand1').rotation.z = .46*step
    joint('shoulder0').rotateZ(-.34*flourish)
    joint('neck').rotateZ(.12 * step)
  } else if (pop) {
    const target = v(tx,ty,tz), direction = target.clone().normalize()
    const pole = v(.81,-.6,.09)
    pole.addScaledVector(direction,-direction.dot(pole)).normalize()
    const run = (.51**2 - .46**2 + target.lengthSq())/(2*target.length())
    const bend = direction.clone().multiplyScalar(run).addScaledVector(pole,sqrt(max(0,.51**2-run**2)))
    const upper = joint('shoulder1'), lower = joint('elbow1')
    const down = v(0,-1,0)
    upper.quaternion.setFromUnitVectors(down,bend.clone().normalize())
    lower.quaternion.setFromUnitVectors(down,target.clone().sub(bend).normalize())
    lower.quaternion.premultiply(upper.quaternion.clone().invert())
    joint('hand1').rotation.z = .3*step
    joint('shoulder0').rotateY(-.26)
    joint('shoulder0').rotateZ(-.27)
    joint('spine').rotateZ(tilt*.59)
    joint('spine').rotateX(dip*.68)
    joint('neck').rotateZ(tilt)
    joint('neck').rotateY(-.35*turn)
  }
}
