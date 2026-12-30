import type { Stop } from './run.ts'
import { Pixels, type Point } from './pixels.ts'
import { Smooth } from './smooth.ts'

const cyan = '#61e4ff',
  red = '#ff8198',
  gold = '#ffdc7f',
  mint = '#75f7cc',
  white = '#eaf3ff'
type Lesson = { title: string; picture: string; idea: string; move: string }
const guide: Record<Stop, Lesson> = {
  ggh: {
    title: 'What is a jet?',
    picture:
      'A particle flies a short distance and then breaks into a spray of tracks. The offset is greatly enlarged.',
    idea: 'A Higgs particle can turn into a bottom quark and its antiparticle. Each makes a jet, a narrow spray of particles. We magnified the tiny distance a particle carrying a bottom quark can fly before it breaks up.',
    move: 'Follow the coloured lines back towards the crash. Our offset count estimates how many charged tracks would miss that point. More offsets are a useful clue. Tap two jets and check their mass.',
  },
  diphoton: {
    title: 'How can light have mass?',
    picture: 'Two photons from the first collision move apart. A second collision adds stray particles.',
    idea: 'Each particle of light has zero mass. A pair of them flying apart has a combined mass that depends on their energies and the angle between them. Two photons from one Higgs give about 125 GeV/c².',
    move: 'Turn on the filter to hide particles from a second collision nearby. We know which collision made each particle in this simulation. Real detectors have to work it out from measurements.',
  },
  gghh: {
    title: 'Why four jets?',
    picture: 'Two gluons meet. Two Higgs particles emerge and each produces two jets.',
    idea: 'A proton contains smaller particles including quarks and gluons. A gluon from each beam can collide to make two Higgs particles. Here each Higgs gives two bottom quarks, leaving four jets to match.',
    move: 'Try different pairings. A mass near 125 GeV/c² is promising. Our detector misses some particles and can pick up unrelated ones, so the right pair can give a different number.',
  },
  tevatron: {
    title: 'Which way do tracks bend?',
    picture: 'Oppositely charged muons bend in opposite directions in a magnetic field.',
    idea: 'A muon is a heavier cousin of an electron. A Z boson can produce a muon and its antimatter twin. Their opposite electric charges make their tracks bend in opposite directions.',
    move: 'Choose End-on and change the magnetic field to see how tracks bend. Tracks with a large sideways kick barely turn. Try a positive and a negative track and look for a pair mass near 91 GeV/c².',
  },
  eic: {
    title: 'What is inside a proton?',
    picture: 'An electron hits a particle inside a proton and changes direction.',
    idea: 'An electron beam probes a proton a little like a flashlight. Measure the electron as it comes out. Its energy and direction tell us about the tiny object it hit.',
    move: 'Look for a negative track with a large sideways kick. Measurements can shift, so check the particle in Inspect. We use its energy and direction to estimate a momentum fraction called Bjorken x.',
  },
  instanton: {
    title: 'What is antimatter?',
    picture: 'An expanding burst of tracks includes a proton and an antiproton of equal mass.',
    idea: 'An antiproton has the mass of a proton and the opposite charge. Look for an equal-mass pair, one positive and one negative. Here the number beside each track is its own mass in GeV/c².',
    move: 'This simulation explores one idea for producing many particles in a single collision, called a QCD instanton. It is a hypothetical event. The pair you are finding is quite common on its own.',
  },
}

/** Schematics stay separate from the event display. All dimensions,
 * bending and displacements here are exaggerated to make the idea visible. */
function illustrate(stop: Stop) {
  const canvas = document.getElementById('diagram') as HTMLCanvasElement
  const smooth = document.documentElement.dataset.graphics === 'smooth'
  canvas.width = smooth ? 840 : 210
  canvas.height = smooth ? 264 : 66
  const context = canvas.getContext('2d')!
  const p = smooth ? new Smooth(context, 210, 66) : new Pixels(context)
  const c = p.ctx
  const ray = (from: Point, to: Point, color: string) => {
    p.line(from, to, color)
    p.rect(to[0] - 1, to[1] - 1, 3, 3, color)
    p.glow(...to, 6, color, 0.6)
  }
  const lab = (x: number, y: number, text: string, color = white) => {
    c.font = smooth ? '600 8px system-ui, sans-serif' : '13px "Jersey 10", monospace'
    c.fillStyle = color
    c.fillText(text, x, y)
  }
  const flash = (x: number, y: number) => {
    p.glow(x, y, 10, gold, 0.8)
    p.rect(x - 1, y - 4, 3, 9, gold)
    p.rect(x - 4, y - 1, 9, 3, gold)
    p.rect(x - 1, y - 1, 3, 3, white)
  }
  p.rect(0, 0, p.w, p.h, '#071021')
  for (let i = 0; i < p.w; i += 6) for (let j = 0; j < p.h; j += 6) p.rect(i, j, 1, 1, '#253857')
  if (stop === 'ggh') {
    const end: Point = [94, 33]
    p.line([28, 33], end, gold, 3)
    ray(end, [166, 10], cyan)
    ray(end, [178, 24], red)
    ray(end, [175, 44], gold)
    ray(end, [159, 56], cyan)
    p.line([30, 54], end, '#62a1bf', 3)
    flash(28, 33)
    flash(...end)
    lab(7, 22, 'Collision')
    lab(58, 50, 'Short flight', gold)
    lab(114, 15, 'One jet', cyan)
  } else if (stop === 'diphoton') {
    const a: Point = [78, 35],
      b: Point = [139, 35]
    p.line([2, 35], [208, 35], '#436080', 3)
    ray(a, [36, 10], gold)
    ray(a, [115, 54], gold)
    ray(b, [163, 13], red)
    ray(b, [179, 46], cyan)
    ray(b, [154, 51], red)
    flash(...a)
    flash(...b)
    lab(6, 56, 'Higgs decay', gold)
    lab(82, 15, 'Pile-up', red)
  } else if (stop === 'gghh') {
    p.line([20, 13], [71, 33], gold)
    p.line([20, 52], [71, 33], gold)
    for (const dir of [-1, 1]) {
      const h: Point = [115, 33 + dir * 15]
      p.line([71, 33], h, mint)
      p.rect(h[0] - 2, h[1] - 2, 5, 5, mint)
      lab(h[0] - 27, h[1] + dir * 9 + 3, 'Higgs', mint)
      for (const delta of [-11, 11]) ray(h, [169, h[1] + delta], cyan)
    }
    flash(71, 33)
    lab(3, 36, 'Gluons', gold)
    lab(178, 36, 'Jets', cyan)
  } else if (stop === 'tevatron') {
    for (const sign of [-1, 1]) {
      const color = sign === 1 ? cyan : red
      for (let x = 0; x < 115; x++) p.rect(x + 37, 32 + sign * x * x * 0.002, 1, 1, color)
    }
    flash(37, 32)
    lab(16, 18, 'Z boson')
    lab(155, 15, 'Muon −', red)
    lab(155, 58, 'Muon +', cyan)
  } else if (stop === 'eic') {
    p.line([7, 40], [202, 40], '#436080', 2)
    ray([8, 40], [95, 40], red)
    ray([95, 40], [135, 9], red)
    p.glow(95, 40, 15, cyan, 0.7)
    for (const xy of [
      [89, 44],
      [97, 35],
      [100, 45],
    ])
      p.rect(xy[0], xy[1], 3, 3, mint)
    flash(95, 40)
    lab(10, 31, 'Electron', red)
    lab(107, 55, 'Proton', mint)
    lab(140, 22, 'Deflection', red)
  } else {
    for (let i = 0; i < 38; i++)
      ray(
        [97, 33],
        [Math.round(97 + (28 + (i % 15)) * Math.cos(i)), Math.round(33 + (15 + (i % 13)) * Math.sin(i))],
        '#476284',
      )
    ray([97, 33], [51, 19], cyan)
    ray([97, 33], [144, 45], red)
    flash(97, 33)
    lab(3, 15, 'Proton +', cyan)
    lab(132, 60, 'Antiproton −', red)
  }
}

export function teach(stop: Stop) {
  const dialog = document.getElementById('lessonGuide') as HTMLDialogElement
  const card = guide[stop]
  document.getElementById('lessonTitle')!.textContent = card.title
  document.getElementById('diagram')!.setAttribute('aria-label', card.picture)
  document.getElementById('lessonIdea')!.textContent = card.idea
  document.getElementById('lessonMove')!.textContent = card.move
  document.getElementById('units')!.hidden = stop === 'instanton'
  illustrate(stop)
  dialog.showModal()
}
