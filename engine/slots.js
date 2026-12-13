// Six equally likely stops on each independently drawn reel. Only the center row pays.
const triples=[5,8,10,12,20,60]
const stakes=[10,25,50,100,250,500]
export default {
  act(ctx, action) {
    const rev=ctx.self.rev??0
    if(action?.type!=='spin'||!stakes.includes(action.stake)) throw Error('Choose a valid spin stake')
    if(action.rev!==rev) throw Error('Spin already played')
    const {stake}=action
    if(ctx.me.chips<stake) throw Error('Not enough chips')
    const symbols=[ctx.int(6),ctx.int(6),ctx.int(6)]
    const [a,b,c]=symbols
    const multiplier=a===b&&b===c ? triples[a] : (a===b||b===c||a===c ? 1 : 0)
    const payout=stake*multiplier
    ctx.take(stake)
    if(payout) ctx.pay(payout)
    ctx.self.rev=rev+1
    ctx.self.last={symbols,stake,multiplier,payout}
  },
  view({self}) {
    return {rev:self.rev??0,last:self.last??null}
  }
}
