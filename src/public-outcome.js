// Support voluntarily public results without ever modifying an ACL. Only
// output handles derived from verified contract state go to the relayer.
import {AbiCoder,Contract,isHexString} from 'ethers'
const aclAddress='0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D'
const verifierAddress='0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A'
const abi=AbiCoder.defaultAbiCoder()
const counts={'Slots':3,'Roulette':1,'Blackjack':1,'Craps':2,'Baccarat':2,'Cipher Poker':1}

export function describeOutcome(game,values){
 const [a,b]=values
 const between=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
 if(values.length===counts[game]){
   if(game==='Slots'&&values.every(v=>between(v,0,3)))return values.map(v=>['Diamond','Star','Heart','Spade'][v]).join(' · ')
   if(game==='Roulette'&&between(a,0,36))return 'Pocket '+a
   if(game==='Blackjack'&&between(a,1,10))return 'Dealer '+(16+a)+(a>5?' · Bust':' · Safe')
   if(game==='Craps'&&values.every(v=>between(v,1,6)))return 'Dice '+a+' + '+b+' = '+(a+b)
   if(game==='Baccarat'&&values.every(v=>between(v,0,9)))return 'Player '+a+' · Banker '+b
   if(game==='Cipher Poker'&&between(a,0,2))return ['Hand void','Seat B wins','Seat A wins'][a]
 }
 throw Error('Invalid outcome for this game.')
}

export async function checkSignatures(provider,handles,encoded,proof){
 if(!handles?.length||handles.length>3||!handles.every(h=>isHexString(h,32))||
    !isHexString(encoded,32*handles.length)||!isHexString(proof,true)||proof.length>16386||proof.length<134)return false
 const kms=new Contract(verifierAddress,[
   'function verifyDecryptionEIP712KMSSignatures(bytes32[],bytes,bytes) returns(bool)'
 ],provider)
 try{return await kms.verifyDecryptionEIP712KMSSignatures.staticCall(handles,encoded,proof)}
 catch(error){if(error.code==='CALL_EXCEPTION')return false;throw error}
}

export async function publicOutcome(provider,play,getInstance){
 const {handles,name}=play
 if(!handles?.length||handles.length!==counts[name])return null
 const acl=new Contract(aclAddress,['function isAllowedForDecryption(bytes32) view returns(bool)'],provider)
 const allowed=await Promise.all(handles.map(h=>acl.isAllowedForDecryption(h)))
 if(!allowed.every(Boolean))return null
 const sdk=await getInstance()
 const {abiEncodedClearValues:encoded,decryptionProof}=await sdk.publicDecrypt(handles)
 if(!await checkSignatures(provider,handles,encoded,decryptionProof))throw Error('Zama rejected the result signature.')
 const types=handles.map(()=>'uint8')
 const values=abi.decode(types,encoded).map(Number)
 if(abi.encode(types,values)!==encoded.toLowerCase())throw Error('Invalid outcome encoding.')
 return describeOutcome(name,values)
}
