import { createElement, Dices, CircleHelp, X, Users, LockKeyhole } from 'lucide'

const stakes = [10, 25, 50, 100, 250, 500]
const pipSets = ['5', '19', '159', '1379', '13579', '134679']
const faces = ['rotateY(0deg)', 'rotateY(90deg)', 'rotateX(90deg)', 'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)']
const icon = node => createElement(node).outerHTML
const nameOf = line => line === 'pass' ? 'Pass' : 'Don’t pass'
const fmt = n => n.toLocaleString('en-US')
const signed = n => n > 0 ? '+' + fmt(n) : n < 0 ? '−' + fmt(-n) : 'Push'

function die() {
  return `<div class="cr-toss"><div class="cr-cube">${faces.map((face,i) => `
    <div class="cr-face" style="transform:${face} translateZ(calc(var(--die) / 2 - .3px))">
      ${[...'123456789'].map(j => pipSets[i].includes(j) ? '<i></i>' : '<span></span>').join('')}
    </div>`).join('')}</div></div>`
}
const upright = ['rotateY(0deg)', 'rotateY(-90deg)', 'rotateX(-90deg)', 'rotateX(90deg)', 'rotateY(90deg)', 'rotateY(-180deg)']
const pose = (n, i) => `rotateZ(${i ? 10 : -14}deg) rotateX(-16deg) rotateY(${i ? -19 : 18}deg) ${upright[n-1]}`

function markup() {
  return `<div class="cr-table">
    <div class="cr-board">
      <div class="cr-board-top">
        <span class="cr-small cr-stage">Come out</span>
        <button type="button" class="cr-rules" data-cmd="rules">${icon(CircleHelp)} Rules</button>
      </div>
      <div class="cr-numbers" aria-label="Possible points">
        ${[4,5,6,8,9,10].map(n => `<div data-point="${n}">${n}</div>`).join('')}
      </div>
      <div class="cr-deck" aria-hidden="true">
        <div class="cr-bed">${die()}${die()}</div>
      </div>
      <div class="cr-text" aria-live="polite">
        <div class="cr-title"></div><div class="cr-score"></div>
      </div>
      <div class="cr-ticker">
        <div class="cr-tag">${icon(Users)} <span></span></div>
        <div class="cr-rail"></div>
      </div>
    </div>
    <div class="cr-controls">
      <div class="cr-row"><span class="cr-small">Line bet</span><span class="cr-line-info"></span></div>
      <div class="cr-lines">
        <button type="button" data-cmd="line" data-line="pass"><strong>Pass</strong><span>7 or 11</span></button>
        <button type="button" data-cmd="line" data-line="dont"><strong>Don’t pass</strong><span>2 or 3</span></button>
      </div>
      <div class="cr-chips">${stakes.map(n => `<button type="button" data-cmd="stake" data-n="${n}" aria-label="${n} chips"><span>${n}</span></button>`).join('')}</div>
      <div class="cr-field">
        <div class="cr-row"><span class="cr-small">Field</span><span>One roll · Optional</span></div>
        <div class="cr-pays">2, 3, 4, 9, 10, 11 or 12 wins</div>
        <div class="cr-extra">${[0,10,25,50,100].map(n => `<button type="button" data-cmd="field" data-n="${n}">${n ? '+'+n : 'Off'}</button>`).join('')}</div>
      </div>
      <button type="button" data-cmd="roll" class="cr-roll">${icon(Dices)}<span></span></button>
      <div class="cr-note"></div>
    </div>
    <div class="cr-guide" hidden>
      <div><button type="button" data-cmd="rules" aria-label="Close rules">${icon(X)}</button>
        <h3>How to play</h3>
        <p>Choose a line and a chip, then roll. Every player at the table throws their own dice. The bottom strip shows recent rolls from everyone.</p>
        <h4>First throw</h4>
        <p>Pass wins on 7 or 11 and loses on 2, 3 or 12. Don’t pass wins on 2 or 3, loses on 7 or 11 and returns your bet on 12.</p>
        <h4>Chase the point</h4>
        <p>Any other number becomes the point. Pass wins if you repeat it before 7. Don’t pass wins if 7 comes first. Keep rolling for free until one hits. A win returns your bet plus the same amount again.</p>
        <h4>Field bonus</h4>
        <p>An optional bet on just the next throw. Win your stake as profit for 3, 4, 9, 10 or 11, double for 2 and triple for 12. Every other total loses the field bet. It resets to Off each roll.</p>
        <button type="button" data-cmd="rules" class="cr-roll">Back to the table</button>
      </div>
    </div>
  </div>`
}

export default function mount(root, api) {
  root.innerHTML = markup()
  const q = s => root.querySelector(s)
  const all = s => [...root.querySelectorAll(s)]
  const guide = q('.cr-guide')
  const dice = all('.cr-cube')
  let state, line = 'pass', bet = 50, field = 0, pending = false, disposed = false, rolling = false
  let timers = [], animations = []
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function cancelAnimation() {
    timers.forEach(clearTimeout)
    timers = []
    animations.forEach(a => a.cancel())
    animations = []
    rolling = false
  }

  function drawControls() {
    const amount = (state.point ? 0 : bet) + field
    const short = amount > api.me().chips
    const locked = rolling || pending
    q('.cr-line-info').innerHTML = (state.point ? icon(LockKeyhole) : '') + fmt(bet) + ' chips'
    all('[data-cmd="line"]').forEach(b => {
      b.setAttribute('aria-pressed',b.dataset.line === line)
      b.disabled = locked || !!state.point
      const pass = b.dataset.line === 'pass'
      b.querySelector('span').textContent = state.point ? (pass ? state.point+' before 7' : '7 before '+state.point) : (pass ? '7 or 11' : '2 or 3')
    })
    all('[data-cmd="stake"],[data-cmd="field"]').forEach(b => {
      const unit = b.dataset.cmd === 'stake'
      b.setAttribute('aria-pressed',+b.dataset.n === (unit ? bet : field))
      b.disabled = locked || (unit && !!state.point)
    })
    q('.cr-roll').disabled = locked || short
    q('.cr-roll span').textContent = locked ? 'Rolling…' : short ? 'Not enough chips' : 'Roll dice' + (amount ? '  ·  ' + fmt(amount) : '')
    q('.cr-note').textContent = state.point ? 'Line locked until ' + state.point + ' or 7' : 'Line pays even money'
  }

  function render() {
    const {last, point, rail, seats} = state
    dice.forEach((cube,i) => cube.style.transform = pose((last?.dice || [5,2])[i],i))
    q('.cr-stage').textContent = point ? 'Point ' + point : 'Come out'
    all('[data-point]').forEach(n => n.classList.toggle('cr-lit',+n.dataset.point === point))
    const title = q('.cr-title')
    const score = q('.cr-score')
    title.dataset.result = !last || point ? 'open' : last.outcome
    if (!last) {
      title.textContent = 'Your throw'
      score.textContent = 'Pick a line and roll to start.'
    } else {
      const {sum, field:side, fieldPaid, linePaid, outcome} = last
      const name = nameOf(state.line)
      const result = {win: name+' wins', lose: name+' loses', push:'Push', open: last.oldPoint ? 'Point stays '+point : 'Point set'}[outcome]
      title.textContent = sum+'  ·  '+result
      const parts = [point ? 'Roll '+(state.line==='pass' ? point+' before 7' : '7 before '+point) : 'Line '+signed(linePaid-state.bet)]
      if(side) parts.push('Field '+signed(fieldPaid-side))
      if(!point && !side) parts.push('New throw ready')
      score.textContent = parts.join('  ·  ')
    }
    q('.cr-tag span').textContent = Math.max(1,seats)+' at table'
    const strip = q('.cr-rail')
    strip.replaceChildren()
    if (!rail.length) strip.textContent = 'No rolls yet'
    rail.forEach(({name,sum},i) => {
      const item = document.createElement('span')
      item.textContent = sum
      item.title = name+' rolled '+sum
      if (i===0) {
        const shooter = document.createElement('div')
        shooter.textContent = name
        strip.append(shooter)
      }
      strip.append(item)
    })
    drawControls()
  }

  function animate() {
    cancelAnimation()
    const duration = reduced ? 110 : 810
    rolling = true
    q('.cr-title').textContent = 'Rolling…'
    q('.cr-title').dataset.result = 'open'
    q('.cr-score').textContent = ''
    drawControls()
    if (!reduced) {
      dice.forEach((cube,i) => {
        const side = i ? 1 : -1
        const end = pose(state.last.dice[i],i)
        animations.push(cube.animate([
          {transform:cube.style.transform},
          {transform:`rotateZ(${side*185}deg) rotateX(370deg) rotateY(180deg) rotateX(0deg)`,offset:.45},
          {transform:`rotateZ(${side*360}deg) rotateX(700deg) rotateY(320deg) rotateX(0deg)`,offset:.77},
          {transform:`rotateZ(${side*360}deg) rotateX(720deg) rotateY(360deg) ${end}`}
        ],{duration:duration-40*i,easing:'ease-out',fill:'forwards'}))
        animations.push(cube.parentNode.animate([
          {transform:'translate(0,0)'},
          {transform:`translate(${side*42}%, -55%) scale(1.13)`,offset:.26},
          {transform:`translate(${side*20}%, 9%) scale(.97)`,offset:.57},
          {transform:`translate(${side*6}%, -13%)`,offset:.74},
          {transform:'translate(0,0)'}
        ],{duration:duration-40*i,easing:'ease-out',fill:'forwards'}))
      })
      timers.push(setTimeout(() => api.sound('step'), 310), setTimeout(() => api.sound('step'), 580))
    }
    timers.push(setTimeout(() => {
      cancelAnimation()
      render()
      const last = state.last
      if(last.outcome === 'win' || last.fieldPaid) api.sound('bell')
      else api.sound('step')
    },duration))
  }

  async function click(e) {
    const el = e.target.closest('[data-cmd]')
    if (!el || el.disabled || disposed) return
    const {cmd,n} = el.dataset
    if (cmd === 'rules') {
      guide.hidden = !guide.hidden
      if(!guide.hidden) {
        guide.scrollTop = 0
        q('.cr-guide button').focus({preventScroll:true})
      } else q('.cr-rules').focus({preventScroll:true})
      return
    }
    if (!state || rolling || pending || !guide.hidden) return
    if (cmd === 'stake' && !state.point) bet = +n
    if (cmd === 'field') field = +n
    if (cmd === 'line' && !state.point) line = el.dataset.line
    if (cmd === 'roll') {
      pending = true
      drawControls()
      api.sound('jump')
      const action = {type:'roll',rev:state.rev,field}
      if(!state.point) Object.assign(action,{line,bet})
      try { await api.send(action) }
      finally {
        pending = false
        if(!disposed) drawControls()
      }
    } else {
      api.sound('step')
      drawControls()
    }
  }
  root.addEventListener('click',click)
  return {
    update(view) {
      if (disposed) return
      const first = !state
      const changed = !first && state.rev !== view.rev
      state = view
      if(first || changed) {
        line = view.line
        bet = view.bet
        field = 0
      }
      if(changed && view.last) animate()
      else if(!rolling) render()
    },
    destroy() {
      disposed = true
      cancelAnimation()
      root.removeEventListener('click',click)
    }
  }
}
