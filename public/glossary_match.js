// PhysProof Live — O(|text|) 256-Bucket Glossary Matcher (<= 4 KB Br-11, Zero Prose)
const C=['lean','epistemic','empirical','physics','os','silicon','observatory'];
const CS=new Set(['PMP','DRC','LVS','CSR','PPL3','PPLG','PPLS','MCP','CHSH','LEE','GUE','PEF','WARL','ASID','TOR','PTE','ECALL','UART0','GDSII','CIC','DPP','SLOCC','BBP','Qq','E3.5','E4','B3','W^X','!ND']);
const RAW=`lean4|Lean 4|Lean v4.37.0|Lean kernel
cic0|CIC_0|CIC₀|pure-CIC|Pure-CIC|Tier-0|zero-axiom|zero axioms
|propext|propositional extensionality
|Classical.choice|axiom of choice
|Quot.sound|quotient soundness
sorry|sorryAx|proof hole|sorry
|native_decide|ofReduceBool|!ND
|bv_decide|bit-blasting|LRAT
decide|kernel reduction
simp|simp_all|dsimp|simp
|omega|Presburger
linarith|nlinarith|linarith
ring|field_simp|norm_num|ring_nf
|aesop|Aesop
|grind
|IsDefEq|definitional equality
|noncomputable
heartbeats|maxHeartbeats|deterministic timeout|heartbeats
olean-cache|lake exe cache|Cache.Main|Cache.Requests|.olean|olean
lake|lakefile.toml|lake-manifest.json|lake build|lake env lean
|Mathlib4|mathlib4|Mathlib
|Batteries|batteries
|quote4|Qq
import-graph|importGraph|import-graph|import graph|ImportGraph
|ProofWidgets|proofwidgets
|Plausible|plausible
|LeanSearchClient
|lean4-cli
|TauCeti
|lean4export|proof closure|NDJSON closure
|nanoda_lib|kernel.wasm|independent kernel|independent verifier
|elaboration|elaborator|elab_ms
typeclass-synthesis|typeclass|failed to synthesize|maxSynthPendingDepth
|Curry-Howard|proof term|proof terms
tactics-core|positivity|gcongr|rcases|unsolved goals
|Expr DAG|expr_dag_nodes|proof mass|max_universe
lake-facet|:c.o|:exe|build facet
auto-implicit|autoImplicit|relaxedAutoImplicit
mathlib-linter|linter.style|unusedVariables|unusedSimpArgs|linter
vendored-slice|EllipticPdes|third-party-manifest|vendored

|assert_pure_kernel|pure-kernel guard|axiom guard
|transitive purity|transitively pure|kernel pure|pure kernel
|blast radius|debt hop|transitively tainted
escape-hatches|implemented_by|csimp|@[extern]|skipKernelTC|trustedArith|escape hatch|escape-hatch
headline-scope-ledger|HeadlineScopeLedger|scope grade|toy_model|conditional_on|statement_only|more_general
permanent-sorry-registry|PermanentSorryRegistry|permanent sorry|permanent gap|FORMALIZATION GAP
unused-phys-hyp|unusedPhysHyp|vacuous|vacuity
probe-degenerate|ProbeDegenerate|degenerate signal
|citation laundering|laundering flag
warrant-fidelity|StatementFidelity|warrant fidelity|statement fidelity
gate0-anti-goodhart|Gate-0|Gate 0|anti-Goodhart|RootGates|Goodhart
two-plane-arch|Plane C|Plane W|two-plane|Two-Plane
class-a-vs-c|Class A|Class C|PPLE v1|PPLE
pp-pillars|PP-0027|PP-0028|PP-0029|PP-0032|pillar module|pillar theorem
|custom axiom|custom axioms|LiveAxiomInventory
|constructivity|computable data|extract_class
|Epistemic Chronicle|audit catch|Chronicle
blind-lean-audit|/lean-audit|lean-audit
|formalization.yaml|references.bib
topo-depth-pagerank|topological depth|articulation point|PageRank|proof depth

e-tiers|E4 raw-data|E3.5|E×B|empirical tier|empirical grounding
b-tiers|B3 silicon|B3 bridge|bridge tier
hensen-bell|Hensen 2015|Bell test|CHSH|NIST Bell
ville-pef|Ville|PEF|Elkouss|supermartingale
dyadic-lb-int|DyadicLBInt|dyadic
|Causal Firewall|causal firewall
empirical-omnibus|Omnibus|Empirical Validation Omnibus
gross-vitells-lee|GrossVitellsLEE|look-elsewhere|DoubleMuon|LEE
pi-normality|Borel normality|irrationality measure|μ(π)|PiExponent|BBP
cosmology-distance-bridge|CosmologyDistanceBridge|ACT_DR6|BlackJAX|Malmquist
zenodo-qpu|Zenodo|ibm_fez|OSIRIS

landauer-principle|Landauer|k_B T ln 2|erasure
aqft-wightman|Wightman|Osterwalder|Haag-Kastler|HaagKastler|LCQFT|reflection positivity|HKClustering
spectral-gap|SpectralGapUndecidability|spectral gap
tomita-takesaki|Tomita|ModularTheory|modular theory
symplectic-integrators|symplectic|Verlet|Hamiltonian
lyapunov-crown|Lyapunov|SDP-CROWN|α-CROWN|CROWN|Q4.11|Duffing
diamond-sdp|DiamondSDP|diamond norm|dual-SDP
rh-quantum-chaos|RiemannHypothesis|Montgomery|GUE|SLOCC|quantum chaos
kerr-area|KerrAreaSpinBridge|Kerr area|Bekenstein|GW250114
holographic-entropy|HolographicEntropy|Bousso|Casini|MERA
causal-set-pregeometry|CausalSet|BenincasaDowker|SpinNetwork|Spinfoam|Regge
yang-mills-mass-gap|YangMillsMassGap|Yang-Mills|mass gap|Gribov
cpt-theorem|CPTTheorem|CPT theorem
wheeler-dewitt|WheelerDeWitt|Page-Wootters|Hartle-Hawking
hong-ou-mandel|HongOuMandel|SuperdenseCoding|HOM dip|antibunching
quantum-darwinism|QuantumDarwinism|SpectrumBroadcast|decoherence
computability-bb-ck|BusyBeaver|CookLevin|KolmogorovComplexity|Solomonoff|Kraft
constructor-theory|ConstructorTheory|ItFromBit|boolean hypercube
catalan-transcendence|Catalan constant|algebraic independence|Transcendence

|RV64GC|RV64IM|RV64M|RISC-V|custom-0
|Sv39|Sv39Mmu|ASID|PTE
|PMP|pmpcfg|NAPOT|TOR
|WARL|csrrwi
ecall-microkernel|ECALL|SYS_OTP_SEAL|zeroize|zeroization|UART0|Microkernel
|MAC61|wc_mac61|mulhu|Wegman|F_{2^61-1}|F_P61
charon-aeneas|Aeneas|Charon|os-aeneas
cegis-superopt|superopt|superoptimization|CEGIS
const-time|ConstTime|RtlConstTime|constant-time|early-exit
qemu-parity|QEMU|RustcValidation|riscv.wasm
|GPR scrub|scratch scrub|Domain A

|PhysProof-SoC|RtlIr|Verilog-2005|RefinementProof|SocCore
|Cmos0|CmosBridge|CmosMutants0|static CMOS
|Vault CE|W^X|VaultCe
|HW mutants|hardware mutants|mutants killed|mutant
yosys-lec|Yosys|Verilator|ECP5|equiv=pass
sky130a-gdsii|SKY130A|SKY130|LibreLane|GDSII|DRC|LVS
|soc.wasm|soc-wasm
silicon-scope-ledger|SiliconScopeLedger
custom0-lowering|Custom0Lowering|BootVerification|EmitMain

ppl3-binary|PPL3|PPLG|PPLS|physproof.bin|graph.bin
simd128-radix|SIMD128|log.wasm|physproof.wasm|tips.wasm
forever-log|LiveTraceRoom|TelemetryHub|forever log|append-only|CRC32
|Remote MCP|WebMCP|llms-full.txt|TDMRep|Content-Signal
|Colab Rig|Colab build|cpu-highram
map-elites-attest|MAP-Elites|Ed25519|physproof-forge
webgpu-dag|WebGPU|WGSL|CSR
csp-cold-boot|strict CSP|cold boot|Early Hints
|piso-audit|PisoAuditCli`;
export const GLOSSARY_MATCH_INDEX=[];
const BY_ID=new Map(),BY_A=new Map(),B=new Array(256);
const sw=(c)=>(c>47&&c<58)||(c>64&&c<91)||(c>96&&c<123)||c===95;
const sl=(s)=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
RAW.split('\n\n').forEach((grp,ci)=>{
  const cat=C[ci]||'lean';
  for(const ln of grp.split('\n')){
    if(!ln)continue;
    const parts=ln.split('|'),pats=parts.slice(1),id=parts[0]||sl(pats[0]||'');
    const e={id,term:pats[0]||id,cat};
    GLOSSARY_MATCH_INDEX.push(e);
    BY_ID.set(id,e);
    for(const p of pats){
      const low=p.toLowerCase();
      BY_A.set(low,e);
      if(p.length<2)continue;
      const b0=low.charCodeAt(0)&255;
      (B[b0]||(B[b0]=[])).push({p,l:low,n:p.length,cs:CS.has(p),s:sw(p.charCodeAt(0)),e:sw(p.charCodeAt(p.length-1)),x:e});
    }
  }
});
for(let i=0;i<256;i++)if(B[i])B[i].sort((a,b)=>b.n-a.n);
export function lookupGlossaryTerm(k){
  const q=String(k||'').trim().toLowerCase().replace(/^#?glossary\/?/,'');
  return q?BY_ID.get(q)||BY_A.get(q)||BY_ID.get(sl(q))||null:null;
}
export function matchGlossaryTermsInText(text,max=8,o){
  const s=String(text||''),n=s.length;
  if(n<2||max<=0)return[];
  const low=s.toLowerCase(),ml=o?.minLen||2,mg=o?.minGap||0,ex=o?.excludeIds,out=[],seen=new Set();
  let le=-1e9;
  for(let i=0;i<n;i++){
    if(mg&&i-le<mg)continue;
    const bk=B[low.charCodeAt(i)&255];
    if(!bk)continue;
    let m=null;
    for(let j=0;j<bk.length;j++){
      const t=bk[j],en=i+t.n;
      if(t.n<ml||en>n)continue;
      if(t.s&&i>0){const c=s.charCodeAt(i-1);if(sw(c)||c===46||c===47||c===45)continue;}
      if(t.e&&en<n){const c=s.charCodeAt(en);if(sw(c)||c===47||c===45)continue;}
      if(t.cs?!s.startsWith(t.p,i):!low.startsWith(t.l,i))continue;
      m=t;break;
    }
    if(!m)continue;
    const id=m.x.id;
    if(!seen.has(id)&&(!ex||!ex.has(id))){
      seen.add(id);
      out.push({start:i,end:i+m.n,text:s.slice(i,i+m.n),entry:m.x});
      le=i+m.n;
      if(out.length>=max)break;
    }
    i+=m.n-1;
  }
  return out;
}
