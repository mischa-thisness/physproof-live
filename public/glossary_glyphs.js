// PhysProof Live — Strictly Lazy CSP-Safe Symbology Renderer (glossary_glyphs.js)
// Pure createElementNS DOM builder; lazy viewport mount; zero rAF, zero inline styles, 0 Hz default resting chrome.
const SVG_NS='http://www.w3.org/2000/svg';
const MOTION_KEY='ppl_gloss_motion_v1';
const VALID_MOTION=new Set(['off','hover','ambient']);
const VERBS=["static-0hz","step-reduce","seal-lock","verify-quorum","ratchet-click","flip-parity","scan-sweep","quench-decay"];
const HULLS={"lean":"M7.5 3.5H4a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h3.5M16.5 3.5H20a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-3.5","epistemic":"M7.2 3.8h9.6L21.5 12l-4.7 8.2H7.2L2.5 12z","empirical":"M7.5 3h9L21 7.5v9L16.5 21h-9L3 16.5v-9z","physics":12,"quantum-info":"M12 2.4L21.6 12 12 21.6 2.4 12z","os":"M4 3.5h12.5l3.5 3.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z","silicon":"M5 5h14v14H5zM9 2.5V5M15 2.5V5M9 19v2.5M15 19v2.5M2.5 9H5M2.5 15H5M19 9h2.5M19 15h2.5","metal":"M4 3.5h16v9.8c0 3.2-3.4 6.2-8 7.7-4.6-1.5-8-4.5-8-7.7z","forge":"M3 4.5h18l-2.6 15H5.6z","observatory":"M3 8V4.5A1.5 1.5 0 0 1 4.5 3H8M16 3h3.5A1.5 1.5 0 0 1 21 4.5V8M21 16v3.5a1.5 1.5 0 0 1-1.5 1.5H16M8 21H4.5A1.5 1.5 0 0 1 3 19.5V16"};
const RAW=`lean4:1;pM8 7v9.5|pM8 12h6.5~m|c16,12,1~mf
cic0:2;pM7.5 7.5h9l-3 4.5v3.5h-3v-3.5z|c12,17,1~mf
propext:5;pM7 10h10M7 14h10|pM12 7l2 3-2 3M12 17L10 14l2-3~m
classical-choice:1;c8,12,1.5~f|pM9 12h2l4-4M11.5 12l4 4~d|c16,8,1.5~mf|c16,16,1.5
quot-sound:2;c9,10,1.5|c9,14.5,1.5|pM11 10.5l4 1.5-4 1.5~m|c16,12,1.5~f
sorry:7;pM7 12h2M15 12h2|pM10.5 9.5a2 2 0 1 1 2 3.5c-.6.5-.9.5-.9 1.5~m|c12,16,1~f
native-decide:0;r7.5,8,9,8,1|pM9.5 10.5l2.5 1.5-2.5 1.5
bv-decide:0;r7.5,8,9,8,1|pM9.5 10.5v3M9.5 12h3.5
decide:1;pM7.5 12h5.5|pM11.5 9.5l2.5 2.5-2.5 2.5~m|c16,12,1.5~mf
simp:7;pM7 8.5l3 3.5-3 3.5|pM10.5 8.5l3 3.5-3 3.5~d|pM14 12h3~m|c17,12,1~f
omega:1;pM7.5 15.5H10a3.5 3.5 0 1 1 4 0h2.5|pM9 12h6.5~ms
linarith:4;pM7 16l9.5-7.5|pM7 11.5l9.5-4~ms|c12.5,11.5,1~f
ring:4;c10,12,3|c14,12,3~m
aesop:6;pM12 7v3M12 10L8.5 14M12 10l3.5 4|c12,7,1~f|c8.5,15,1.5|c15.5,15,1.5~mf
grind:4;c12,12,3.5~m|pM12 7v1.5M12 15.5v1.5M7 12h1.5M15.5 12h1.5M8.5 8.5l1 1M14.5 14.5l1 1~m
isdefeq:6;pM7.5 9.5h9M7.5 12h9M7.5 14.5h9~m
noncomputable:5;pM8 8l8.5 7.5|pM16 8l-3 3M11 13l-3 3~m
heartbeats:1;pM7 12.5h2l1.5-4 2 7 1.5-3h3~m|pM7 7.5h10~s
olean-cache:1;pM12 7l5 2.5-5 2.5-5-2.5z~m|pM7 12.5l5 2.5 5-2.5|pM7 15.5l5 2 5-2
lake:1;pM7 10.5q2.5-2 5 0t5 0|pM7 14q2.5-2 5 0t5 0~ms|pM12 7.5v2
mathlib4:1;r7,7.5,2.5,9,0.5|r10.5,7.5,2.5,9,0.5~m|pM14.5 8l2-.5 1 9-2.5
batteries:4;r7.5,9,8,6.5,1|pM16 11h1v2.5h-1|pM10 10.5v3M13 10.5v3~m
quote4:1;pM8.5 8.5v3c0 1.5-.6 2.5-1.5 3M11.5 8.5v3c0 1.5-.6 2.5-1.5 3|pM14 14.5h3M15.5 10.5l1.5-2~m
import-graph:1;c8,8.5,1.5|c16,8.5,1.5|c12,16,1.5~f|pM9 9.5l2 5M15 9.5l-2 5~ms
proofwidgets:6;r7,7.5,9.5,9,1|pM7 10h9.5|r9,12,6,3,0.5~m
plausible:4;r7.5,7.5,9,9,1.5|c10,10,1~f|c14,14,1~mf|c14,10,1~f
leansearchclient:6;c11,11,3.5|pM13.5 13.5l3 3|pM9.5 11h3~m
lean4-cli:1;r7,8,10.5,8.5,1|pM9 10l2 2-2 2|pM12 14h3~m
tauceti:4;c12,12,2~f|e12,12,5,2~m|c16.5,12,1~f
lean4export:1;r7.5,9.5,9,7,1|pM12 7v5M10 9.5L12 7l2 2.5~m|pM9.5 14h5
nanoda-lib:2;pM7.5 8h9l-2 8H9.5z|pM10 12l1.5 1.5 2.5-3~m
elaboration:1;pM7 9h3.5l2 3-2 3H7|pM13 9h3.5~d|pM13 12h4~m|pM13 15h2.5~d
typeclass-synthesis:4;pM7.5 8h3v3H7.5z|pM13.5 12.5h3v3h-3z|pM10.5 10h3v3~m
curry-howard:5;pM7.5 8v8M7.5 12h2.5|pM11 12h2~m|pM16.5 8v8M14 12h2.5
tactics-core:1;pM7 8.5h4M7 12h7M7 15.5h9.5~m|c16.5,15.5,1~f
expr-dag:1;c12,7.5,1.5~f|pM11 8.5l-3 4M13 8.5l3 4|pM8 12.5l4 3.5 4-3.5~m|c12,16,1.5
lake-facet:4;pM12 7l4.5 2.5v5L12 17.5 7.5 14.5v-5z|pM12 7v5m0 0l4.5-2.5M12 12L7.5 9.5~m
auto-implicit:6;pM9 8.5c-1.5 0-1.5 3.5-2.5 3.5 1 0 1 3.5 2.5 3.5|pM15 8.5c1.5 0 1.5 3.5 2.5 3.5-1 0-1 3.5-2.5 3.5|pM10.5 14l3-4~m
mathlib-linter:6;pM7 8h9.5M7 12h7M7 16h8|pM15.5 8v7.5~m
vendored-slice:2;r7,8,10,8.5,1|pM11 8v8.5~s|pM12.5 10.5h3M12.5 13.5h3~m
assert-pure-kernel:2;pM8 7v9.5M16 7v9.5|pM10 12l1.5 1.5 3-3.5~m
transitive-purity:1;c12,7.5,1.5~f|c12,12,1.5~f|c12,16.5,1.5~f|pM12 9v6~ms
blast-radius:6;c12,12,1.5~f|c12,12,3.5~ms|pM12 7v2M12 15v2M7 12h2M15 12h2
escape-hatches:0;r8,8,8,7.5,1|pM8 12h8M12 8v4
headline-scope-ledger:4;pM12 7v9.5M9 16.5h5.5|pM7.5 9.5h9~m|pM7.5 9.5l-1 3.5h2.5zM16.5 9.5l-1 3.5h2.5z~d
permanent-sorry-registry:7;r7.5,7,9,9.5,1|pM9 10h5.5M9 12.5h3|c14,14,1~mf
unused-phys-hyp:6;c12,12,4|pM9.5 12h4.5~s|pM12 7v2M12 15v2~m
probe-degenerate:1;pM7 12h3.5l1.5-4 1.5 8 1.5-4h2~m|c12,12,5~s
citation-laundering:0;pM7.5 9h5v6.5H7.5z|pM11 10.5h5v4.5
warrant-fidelity:2;pM7 9.5h9.5M7 14.5h6.5|pM13.5 14l1 1.5 2-3~m
gate0-anti-goodhart:4;r7.5,7.5,9,9,0.5|pM7.5 11.5h9~m|pM10.5 7.5v9M13.5 7.5v9
two-plane-arch:5;pM7 10h10M7 14h10|pM10 8v7.5M14 8v7.5~ms
class-a-vs-c:1;pM12 7v9.5|c9,12,1.5~f|pM15 10l2 2-2 2-2-2z~m
pp-pillars:4;pM7 8h10M7 16h10|pM9 8v8M12 8v8M15 8v8~m
custom-axiom:7;pM9 16.5V7.5|pM9 7.5l7 2.5L9 12.5~m
constructivity:5;pM7 12h9.5M12 7v9.5|c15,9,1.5~mf|r8,13.5,2.5,2.5,0.5
epistemic-chronicle:1;pM9.5 7.5v9|c9.5,8.5,1~f|c9.5,12,1~mf|pM12 8.5h4M12 12h3.5M12 15.5h4.5
blind-lean-audit:6;pM7 12q5-4 10.5 0-5 4-10.5 0z|pM8 16l7.5-7.5~m
formalization-yaml:1;r7.5,7,9,9.5,1|pM9.5 10h2M13 10h2M9.5 12h1.5M12 12h3M9.5 14.5h3~m
topo-depth-pagerank:4;c12,12,2.5~mf|c8,8.5,1|c16,8.5,1|pM9 9l2 1.5M15 9l-2 1.5M12 14.5v2.5
e-tiers:1;pM7 16h2.5v-2h2.5v-2h2.5V9h2~m|pM7 16.5h9.5
b-tiers:1;pM7.5 15.5h3v-3h3v-3h3|c9,14,1~f|c15,8,1~mf
hensen-bell:1;pM7.5 12h2.5M14 12h2.5|pM10 12l2-4 2 4M10 12l2 4 2-4~m|c12,12,1~f
ville-pef:4;pM7 15l2-2 1.5 1 2-3 1.5.8 2-4~m|pM7 10.5h10~s
dyadic-lb-int:1;pM7 12h9.5M7 9.5v5M12 9.5v5M17 9.5v5|pM9.5 10.5v3M14.5 10.5v3~m
causal-firewall:2;pM8 7.5l7.5 9M16 7.5l-7.5 9|pM7 12h10~m
empirical-omnibus:3;c9,9,1.5~fm|c15,9,1.5~mf|c9,15,1.5~mf|c15,15,1.5~f
gross-vitells-lee:6;pM7 15h2l1-2 1 2h1.5l1.5-6.5 1.5 6.5h1.5|pM7 11h10~ms
pi-normality:4;pM7.5 9.5h9M10 9.5v6M14 9.5v5c0 1 .6 1 1.5 1|c12,7.5,0.5~mf
cosmology-distance-bridge:4;pM7.5 15.5c2.5-1 5.5-4 8-8~m|c7.5,15.5,1~f|c15,7.5,1
zenodo-qpu:3;r8,8,8,8,1~m|c10.5,10.5,1~fm|c13.5,10.5,1~mf|pM10.5 10.5l3 3
landauer-principle:1;pM7 9h3.5L12 11l1.5-2h3.5M7 15h3.5L12 13l1.5 2h3.5|pM7 12h10~ms
aqft-wightman:4;pM12 7l5 5-5 5-5-5z|pM9.5 12h5~m|c12,9.5,1~f
spectral-gap:7;pM7.5 15.5h9M7.5 9.5h9|pM12 10.5v4~m|pM11 12L12 10.5l1 1
tomita-takesaki:5;pM9 7.5v9M15 7.5v9|pM9 10q3-2 6.5 0M15 14q-3 2-6.5 0~m
symplectic-integrators:4;e12,12,5,3~m|pM12 9l1.5-1M12 15l-1.5 1
lyapunov-crown:7;pM7.5 9c1 5.5 3 7.5 4.5 7.5s3.5-2 4.5-7.5|c12,13,1.5~mf
diamond-sdp:2;pM12 7.5l4.5 4.5-4.5 4.5-4.5-4.5z|pM10 12h4.5~m|c12,12,1~f
rh-quantum-chaos:6;pM12 7v10.5~s|c12,8.5,1~f|c12,12,1~mf|c12,15.5,1~f
kerr-area:4;c12,12,2.5~f|e12,12,5,2~m
holographic-entropy:1;pM7 8a6 6 0 0 0 9.5 0|pM9.5 10.5l2.5 6 2.5-6~m|c12,16,1~f
causal-set-pregeometry:3;c12,7.5,1~fm|c9,12,1~mf|c15,12,1~mf|pM11.5 8.5L9.5 11M12.5 8.5l2 3M9.5 13l2.5 3 2.5-3
yang-mills-mass-gap:4;r8.5,8.5,7.5,7.5,0.5|c8.5,8.5,1~f|c15.5,15.5,1~f|pM12 10v3.5M10 12h3.5~m
cpt-theorem:5;pM7.5 12h9M12 7.5v9|pM9 9l2 2M15 15l-2-2~m
wheeler-dewitt:5;pM8.5 8h7L12 12l3.5 4H8.5L12 12z~m|pM7.5 12h9~s
hong-ou-mandel:1;pM9 9l6.5 5.5M15 9l-6.5 5.5|pM10 12h4.5~m|c15,9,1~f
quantum-darwinism:3;c12,12,1.5~fm|pM12 10.5V7.5M10.5 13l-2 1.5M13.5 13l2 1.5~m|c12,7.5,1~m
computability-bb-ck:1;pM7 11.5h10.5M7 15h10.5M9.5 11.5v3.5M14.5 11.5v3.5|pM12 7.5l-1.5 2.5h3z~m
constructor-theory:4;c8.5,12,1.5|pM10.5 12h3M12.5 10.5L14 12l-1.5 1.5~m|r14.5,10.5,3,3,0.5~f
catalan-transcendence:4;pM7 12h10~s|pM7.5 12v-4M10 12v3M12.5 12v-2M15 12v1.5~m|c17,12,0.5~f
rv64gc:1;r7,9,3,5.5,0.5|r10.5,9,3,5.5,0.5~m|r14,9,3,5.5,0.5
sv39:1;r7,8,3.5,7.5,0.5|r14,8,3.5,7.5,0.5|pM10 10l3.5 3.5~ms
pmp:2;c12,12,4.5|c12,12,2~m|pM12 7.5v2.5
warl:4;r7,9,9.5,6.5,0.5|pM9 12h2.5M13 12h2~m|pM12 9v6.5
ecall-microkernel:1;pM7 12h9.5|pM12 16V9M10 11L12 9l2 2~m
mac61:2;pM9 11.5V9.5a3 3 0 0 1 6.5 0v2|r7.5,11.5,9,5,1|pM10.5 14h3~m
charon-aeneas:1;pM7.5 15.5l3-7h3~d|pM11.5 15.5l3-7h2.5~ms
cegis-superopt:4;pM7.5 15l2.5-5 2 3.5 3-5.5~m|pM7.5 16h9
const-time:0;pM7 10h10M7 14h10|pM9.5 10v3.5M14.5 10v3.5
qemu-parity:3;r7,8,4,7.5,0.5~m|r13,8,4,7.5,0.5~m|pM11 12h1.5~m
gpr-scrub:6;pM7.5 9h4M7.5 12h6M7.5 15h3|pM15 8l-2 8.5~m
physproof-soc:1;r7.5,7.5,9,9,0.5|pM7.5 12h9M12 7.5V12~m
cmos0:5;pM12 7.5v2m-2.5 0h5m-5 2.5h5m-2.5 0v4.5|c12,10.5,0.5~f|pM8 12h1.5m5 0h1.5~m
vault-ce:2;c12,12,4|pM12 10v2|c12,13.5,1~mf
hw-mutants:3;pM8.5 8.5h3a3.5 3.5 0 0 1 0 7h-3z~d|c10,10.5,1~mf|c10,13.5,1~mf|pM13.5 12l1 1.5 2-2.5~m
yosys-lec:3;pM7.5 10h3.5l-1 4.5H7.5z~m|pM13 10h3.5v4.5H14z~m|pM11 11h2.5M11 13h2.5~m
sky130a-gdsii:4;pM8 9h6v6H8z|pM10.5 8h6v6h-6z~m
soc-wasm:1;r8,8,8,8,1|pM10 12h1l.8-2 1 4 .8-2h1~m
ppl3-binary:6;r7.5,8,9,8,1|pM9.5 10.5h2M12.5 10.5h2M9.5 13.5h1.5M12 13.5h3~m
simd128-radix:1;pM7.5 9h9M7.5 11h7M7.5 13h8.5M7.5 15.5h5.5~m
forever-log:4;pM7.5 8h9M7.5 11h9M7.5 14h6|pM15 12v4M13.5 15l1.5 1.5 1.5-1.5~m
remote-mcp:1;pM9.5 8.5l-2.5 3.5 2.5 3.5M14.5 8.5l2.5 3.5-2.5 3.5|pM10.5 12h3~ms
colab-rig:4;pM8.5 14.5h7a2 2 0 0 0 .2-4.5 3 3 0 0 0-6-.7 2 2 0 0 0-1 5z|pM10 12.5h4~m
map-elites-attest:3;r7.5,8,4,4,0.5~fm|r12.5,8,4,4,0.5~m|r7.5,12.5,4,4,0.5|r12.5,12.5,4,4,0.5~m
webgpu-dag:6;pM7.5 10.5l4.5-3 4.5 3-4.5 3z|pM7.5 13.5l4.5 3 4.5-3~m
csp-cold-boot:6;pM12 7.5L8 9v3.5c0 2 2 3.5 4 4 2.5-.6 4-2 4-4V9z|pM12.5 10l-2 2.5h2l-.6 2 2-2.5H12z~m
piso-audit:6;pM9.5 8L8.5 16M14 8l-1 8.5|pM7.5 10.5h9M7 13.5h9~m
silicon-scope-ledger:2;r8,7.5,8.5,9,0.5|pM9.5 10h5M9.5 12h3.5M9.5 14.5h5~m
custom0-lowering:1;pM8 9h7.5M12 9v6M10 13L12 15l2-2~m
lean-module-system:2;r7,7.5,9.5,9,1|r9.5,10,5,4.5,0.5~m|pM12 7.5v2.5
zero-axiom-hygiene-linters:6;pM7.5 8h9M7.5 11.5h9M7.5 14.5h9|pM10 7v9.5~m|c15,11.5,1~f
f5x-premise-witnesses:2;pM7 12a5 5 0 1 1 9.5 0 5 5 0 1 1-9.5 0|pM10 12l1.5 1.5 3-3~m
degenerate-statements:7;pM7.5 8h9l-4.5 7.5z|pM12 10.5v2~m|c12,14,0.5~f
durhuus-frohlich-area-law:2;r7.5,8,9,7.5,0.5|pM7.5 10.5h9M7.5 13.5h9M10.5 8v7.5M13.5 8v7.5~ms
fms-mechanism:5;c12,12,4.5|c10,12,1.5~f|c14,12,1.5~m
singer-gribov-obstruction:4;e12,12,5,2.5|e12,12,2.5,5~m|pM10.5 10.5l3 3
peres-mermin-contextuality:5;pM9.5 9.5h5M9.5 12h5M9.5 14.5h5M9.5 9.5v5M12 9.5v5M14.5 9.5v5|c14.5,14.5,1~mf
robustness-of-magic:4;pM12 8l4 4-4 4-4-4z|c15,9,1~mf
pbr-theorem:5;c10.5,12,2.5|c13.5,12,2.5~m|pM12 10v3.5
variational-mdl-thermodynamics:7;pM7 8h9.5M7 16h9.5|pM9.5 16V10.5M12 16V9M14.5 16v-3~m
savi-mdl-e-process:4;pM7 15.5c2-.4 3.5-1.5 5-4s2.5-4 5-5~m|pM7 12h10~s
simplex-runtime-envelope:2;pM7.5 15l4.5-8 4.5 8z|c12,12.5,1.5~mf
prior-regime-firewall:2;pM12 7v9.5|pM7 10h3.5l-1.5-1.5M17 14h-3.5l1.5 1.5~m
e8-geck-compact-group:4;c12,12,4.5~m|pM12 7.5v9M7.5 12h9M8.5 8.5l6.5 6.5M15.5 8.5l-6.5 6.5
spin10-clifford-gut:5;pM12 7l5 5-5 5-5-5z|pM10 10h4v4h-4z~m
strong-kadison-kastler:4;pM7.5 8v7.5h1.5M16.5 8v7.5h-1.5|pM10.5 9.5v5M13.5 9.5v5~ms
operator-spectral-foundations:6;pM7 16h9.5|pM9 16V9.5M11 16v-4M13 16V8.5M15.5 16v-2.5~m
crouzeix-free-entropy-ii1:4;c12,12,4.5~s|pM9.5 13.5c1-4 4-4.5 5-2s-1 3.5-5 2z~m
cell-probe-thermodynamics:1;r7,10.5,3,5,0.5|r11,10.5,3,5,0.5~m|r14.5,10.5,3,5,0.5|pM12.5 7.5v2.5
bkt-universal-jump:5;pM9.5 12a2.5 2.5 0 1 1 0-.1M14.5 12a2.5 2.5 0 1 1 0-.1~m|pM9.5 9.5l1.5-1.5M14.5 14.5l-1.5 1.5
scale-to-conformal-4d:4;c12,12,5|c12,12,2~m|pM7 12h9.5M12 7v9.5~d
hasse-weil-conformal-gram:2;pM7.5 12c0-2.5 2-4 3-2s1.5 4.5 3 4.5 3-1.5 3-2.5~m|pM7.5 12c0 2.5 2 4 3 2
dupuis-renyi-pa:7;pM9 9h6l-2 6.5h-2.5z|pM10.5 11.5h3~m
holographic-qutrit-erasure:2;pM12 8l3.5 2.5-1.5 4H10l-1.5-4z|c12,12,1~mf
clean-room-e4-certs:2;pM8 7.5h6.5l2 2v7H8z|pM10 12l1.5 1.5 3-3~m
sharded-verification-roots:3;r7,7.5,4,4,0.5~m|r13,7.5,4,4,0.5~m|r7,13,4,4,0.5~m|r13,13,4,4,0.5
goe-rmt-wigner-surmise:4;pM7 15a5 5 0 0 1 9.5 0~m|pM7 15h10
kerr-cauchy-horizon-scc:7;c12,12,4.5|c12,12,2.5~ms|pM12 7.5l2.5 2.5
computable-blind-spot-restart:1;pM16 11a4 4 0 1 0-1 4~m|pM16 8v3h-3
companion-exponential-gauge:1;c12,8,1~f|c10,12,1~mf|c14,12,1~mf|pM7.5 16h2M11 16h2M14.5 16h2
piso-hash:2;pM9.5 7.5L8 16.5M14.5 7.5L13 16.5|pM7 10.5h9.5M7 14h9.5~m
dhr-superselection-voa:1;pM8 7.5c0 4.5 7.5 4.5 7.5 9~m|pM16 7.5c0 4.5-4 4.5-7.5 9~d
fock-ccr-car-reeh-schlieder:1;pM8 16h7.5M8 13h7.5M8 10h7.5|pM15 16V7.5l-1.5 1.5~m
time-decay-spectral-gap:7;pM7 8c1 5 3.5 7 9.5 7.5~m|pM7 8v7.5h9.5
complexity-unification-oaimath:2;r7,7.5,9.5,9,2|r9,9.5,5.5,5,1.5~m|c12,12,1~f
quantum-many-body-oaimath:4;pM9 12h6.5|c9,12,1~f|c12,12,1~m|c15,12,1~f
classical-pde-oaimath:1;pM7 9.5q2.5-2 5 0t5 0|pM7 12.5q2.5 2 5 0t5 0~ms|pM7 15.5q2.5-1.5 5 0t5 0~d
pcbm:6;r8,7.5,8,8.5,1|pM8 10.5h8M11 10.5v5.5~m
pca1-envelope:6;r7.5,8.5,9,7,0.5|pM7.5 8.5L12 12l4.5-3.5~m
vmp1-container:1;pM7.5 8h9v7.5H7.5z|pM9.5 10.5h5M9.5 13h3~ms
lrat-stage0:4;pM8.5 8v7.5M15.5 8v7.5|pM10 11.5l1.5 1.5 2.5-3~m
stage0-vcg:1;pM7.5 8h4v3h-4z|pM11.5 9.5h2.5l2 2.5~m|pM9.5 14h7
metal-4way-tcb:6;r7.5,7.5,9,8,0.5|pM7.5 11.5h9M12 7.5v8~m
metal-e0-e1:5;pM7.5 10h9|pM7.5 14h9~ms
q411-mac-tile:1;pM8 9.5l3 3M11.5 9.5l-3 3|pM13 12h3M15 10.5v3~m
pcc-wire-gate0:1;pM7 12h3M14 12H17~ms|pM10 8.5h3.5v7h-3.5z
q411-pcbm-compiler0:1;pM7.5 15l4-7.5 4 7.5z|pM11.5 11v2.5~m|c11.5,14,0.5~f
noetheron-bdag:1;c12,7.5,1~f|c9,13,1|c15,13,1|pM11.5 8.5L9.5 12M12.5 8.5l1.5 3.5~ms
buridan-metastability:4;pM7.5 15q4.5-8.5 9 0|c12,9.5,1.5~mf
metal-smt:1;c12,7.5,1~f|pM11 8.5L8.5 13.5M13 8.5l2.5 5~m|pM10 13.5l3.5-2.5~s
trace2fsm:4;c9,12,1.5|c15,12,1.5|pM10.5 10.5q1.5-1.5 3 0M13.5 13q-1.5 1.5-3 0~m
ct-mul-ctrl:0;pM8.5 9l5 5.5M13.5 9l-5 5.5|pM7.5 12h9~s
superopt-pqc:4;pM8 9h8.5M8 15h8.5M9.5 7.5v9M14.5 7.5v9|c12,12,1.5~mf
superopt-chacha-poly:4;pM9 10.5h3M10.5 9v3|pM13.5 10l2 2-2 2~m|pM9 14.5h7
sysframe-rom-splice:2;r7,8.5,3.5,7,0.5|r13,8.5,3.5,7,0.5|pM11 12h2.5~m
landauer-csrs:4;r7.5,8.5,9,7,0.5|pM9.5 13.5v-2.5M12 13.5v-3M14.5 13.5v-2~m
sail-lockstep:4;pM12 7.5v7.5l5-1.5z~m|pM7.5 15.5h9
non-lean-coanchors:3;pM12 9.5v2.5M9.5 14l2.5-2M14.5 14l-2.5-2~d|c12,8,1.5~m|c8.5,14.5,1.5~m|c15.5,14.5,1.5~m
pocklington-p61:2;pM12 7.5l4 2.5v4.5L12 16.5l-4-2.5V9.5z|c12,12,1.5~mf
zero-mathlib-diamond:6;pM12 7l5 5-5 5-5-5z|pM12 7v10.5~s|c12,12,1.5~mf
proof-gate-leanchecker:3;pM8 7.5v9M16 7.5v9|c10.5,9.5,1~mf|c12,12,1~mf|c13.5,14.5,1~mf
system-sim:4;c9,12,2|c15,12,2|pM9 10h5.5M15 14H9~m
bwrap-lake-sandbox:6;r7,7.5,9.5,9,1.5|pM10 10h3.5v3.5h-3.5z~m|pM12 7.5v1.5M12 15v1.5
tiny-tapeout-ppls:2;r8,8,7.5,7.5,0.5|pM8 10.5h2M8 13.5h2M13.5 10.5h2M13.5 13.5h2~m
immutable-paths-cone-pin:2;pM9 11.5V9.5a3 3 0 0 1 6.5 0v2|r8,11.5,8,5,1|c12,14,1~mf
ndjson-merkle-pin:2;c12,8,1.5~f|pM11 9L8.5 14M13 9l2.5 5|pM7.5 15h2M14.5 15h2~m
kernel-primitives-guard:1;pM8 9h3.5M9.5 7.5v3.5M13 13.5l3 3M16 13.5l-3 3~m|pM7 12h9.5~s
guard-mutation-ci:3;c12,12,4.5~d|c10,10,1~mf|c14,10,1~mf|pM10 13.5l1.5 1.5 3-3~m
spdx-cleanroom-firewall:6;pM12 7.5v9|r7.5,9,3,6.5,0.5|r14,9,3,6.5,0.5~m
spec-amendment-critic:6;r8,7.5,8.5,9,1|pM9.5 10.5h5M9.5 12.5h3|pM9.5 15l1.5-1.5 1.5 1.5~m
model-policy-floor:4;pM7 15h9.5|pM12 13V7.5M9.5 10L12 7.5l2.5 2.5~m
saturation-stopper:7;pM7 15c1.5-4 3.5-6.5 6-6.5h3.5~m|pM15.5 7v3.5
lifted-closed-loop-cert:6;r8,8.5,8.5,7,1.5|pM10 10.5h4v3h-4z~m|pM8 12h2M14 12h2
toploc-vs-pcc:1;pM7.5 10h4M7.5 14h4|pM14.5 8v7.5|c14.5,12,1.5~m
cic0-compiler:1;pM7.5 9l2.5 3-2.5 3|pM11 12h2~m|c15.5,12,2
forgesim-memory:4;pM8 10.5a4 4 0 0 1 7.5 0M16 13.5a4 4 0 0 1-7.5 0~m|pM15 9l1 1.5 1-1M9 15l-1-1.5-1 1
physproof-bench:6;pM12 7V12l4 3M12 12l-4 3|pM12 9l3 4.5H9z~m
landauer-fiber-cic0:1;c8.5,9,1~f|c8.5,15,1~f|pM9.5 9l5.5 3-5.5 3~m|c16,12,1~f
ym-lattice-gribov-cic0:4;c12,12,4.5|pM12 7.5L8.5 15M12 7.5l3.5 7~m|pM8.5 15h7
smeft-uv-occam:1;pM7 15l10-7.5|pM10 15l7-2.5~ms|c8.5,9.5,1~f
tauceti-pr-transpiler:1;pM7.5 10h9l-2-2M16.5 14H7.5l2 2~ms
quotient-dag-slicer:1;pM7.5 16l9-8~m|c9,9.5,1~f|c15,14.5,1
lane-b-cu-breakers:7;pM12.5 7.5L9 12.5h3l-.8 4 4-5.5h-3z~m|pM7 16h2M14.5 8h2
g1-human-turnstile:6;c12,8.5,1.5|pM9 15.5a3 3 0 0 1 6.5 0|pM7 16.5h10~m
ipm-boed-sbi:4;pM7 15.5c1.5 0 2.5-7 5-7s3.5 7 5 7~m|pM7 15.5h10
metrology-edag:1;c8,12,1~f|c15,8.5,1|c15,15.5,1|pM9.5 11.5l5-2.5M9.5 12.5l5 2.5~ms
units-hnf:1;pM9 8H7.5v8.5h1.5M15 8h1.5v8.5h-1.5|pM9.5 10l5 5M9.5 12.5h2~m
slean-repl-prober:1;pM7.5 9l2.5 3-2.5 3|c14.5,12,2~m|pM10.5 15h2
quantize-before-verify:1;pM7.5 15c1.5-3 3-5.5 6.5-7~d|pM7.5 15h2.5v-2.5h2.5v-2.5h2.5V8.5~m
pple-wire-format:1;r7,9,10,6.5,1|pM10.5 9v6.5M13.5 9v6.5~ms
autonomous-rsi-default-off:0;r7.5,9.5,9,5,2.5|c10,12,1.5~f
proves-target:2;c12,12,4.5|c12,12,2~m|c12,12,1~f
three-kernel-quorum:3;pM12 8l-3.5 6.5h7z~d|c12,8,1.5~m|c8.5,14.5,1.5~m|c15.5,14.5,1.5~m
slsa-in-toto:6;pM8.5 7.5h7v5c0 2-1.5 3.5-3.5 4.5-2-.8-3.5-2.5-3.5-4.5z|pM10.5 11.5l1 1.5 2.5-2.5~m
break-the-gate:1;pM7.5 8h4v7.5H7.5z|pM12.5 8h4v7.5h-4z~m|pM12 7l-1 5 1 5~s
lab-magic:6;r9,9,5.5,5.5,0.5|pM9 12h5.5~m|c12,10.5,1~f
lab-ym:6;r8,8,8,8,0.5|pM8 12h8M12 8v8~d|pM9.5 14.5q2.5-3.5 5 0~m
deploy-verify:1;pM12 7.5l3.5 9L12 14l-3.5 2.5z~m|pM12 10.5v2
gates-21-24:1;pM8 8v8.5M10.5 8v8.5M13.5 8v8.5M16 8v8.5|pM7 12h10~m
gate15-trust-parity:2;pM7.5 10h9M7.5 14h9|c9,10,1~f|c15,14,1~mf
sanctuary-docs-archive:6;pM6.5 12q5.5-4.5 11 0-5.5 4.5-11 0z|c12,12,2~mf
loaded-numbers-rule:1;r7,8,10,7.5,1|pM9 14v-3M11.5 14v-2M14.5 14v-4~m`;
const GLYPHS=Object.create(null);
for(const ln of RAW.split('\n')){
  const c=ln.indexOf(':'),s=ln.indexOf(';',c+1);
  GLYPHS[ln.slice(0,c)]=[Number(ln.slice(c+1,s)),ln.slice(s+1)];
}
export const GLYPH_COUNT=Object.keys(GLYPHS).length;
function svgEl(tag,attrs){
  const el=document.createElementNS(SVG_NS,tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
  return el;
}
function appendDsl(parent,spec,verb){
  if(!spec)return;
  const items=spec.split('|');
  let mOrd=0;
  for(let i=0;i<items.length;i++){
    const [body,fl='']=items[i].split('~');
    const t=body[0],rest=body.slice(1),cls=[];
    if(fl.includes('m')){cls.push('sg-mov');if(verb==='verify-quorum')cls.push('sg-d'+(mOrd++%3));}
    if(fl.includes('f'))cls.push('sg-dot');
    if(fl.includes('d'))cls.push('sg-dim');
    const attrs={};
    if(cls.length)attrs.class=cls.join(' ');
    if(fl.includes('s'))attrs['stroke-dasharray']='2.4 2.0';
    if(t==='p'){attrs.d=rest;parent.appendChild(svgEl('path',attrs));}
    else{
      const n=rest.split(',');
      if(t==='c'){attrs.cx=n[0];attrs.cy=n[1];attrs.r=n[2];parent.appendChild(svgEl('circle',attrs));}
      else if(t==='r'){attrs.x=n[0];attrs.y=n[1];attrs.width=n[2];attrs.height=n[3];attrs.rx=n[4];parent.appendChild(svgEl('rect',attrs));}
      else if(t==='e'){attrs.cx=n[0];attrs.cy=n[1];attrs.rx=n[2];attrs.ry=n[3];parent.appendChild(svgEl('ellipse',attrs));}
    }
  }
}
function appendTrustRing(svg,trust){
  if(!trust||trust==='concept')return;
  const g=svgEl('g',{class:'sg-ring'});
  if(trust==='cic0'){
    g.appendChild(svgEl('circle',{cx:18.5,cy:18.5,r:2.9,class:'sg-ko-rim sg-ring-cic0'}));
    g.appendChild(svgEl('circle',{cx:18.5,cy:18.5,r:1.1,class:'sg-ring-pearl'}));
  }else if(trust==='std3'){
    g.appendChild(svgEl('circle',{cx:18.5,cy:18.5,r:2.7,class:'sg-ko'}));
    g.appendChild(svgEl('circle',{cx:18.5,cy:18.5,r:1.9,class:'sg-ko-rim sg-ring-std3'}));
  }else if(trust==='b3-crown'){
    g.appendChild(svgEl('rect',{x:15.8,y:15.8,width:5.4,height:5.4,rx:0.6,class:'sg-ko-rim sg-ring-crown'}));
    g.appendChild(svgEl('rect',{x:17.5,y:17.5,width:2,height:2,class:'sg-ring-crown-core'}));
  }else if(trust==='frontier'){
    g.appendChild(svgEl('circle',{cx:18.5,cy:18.5,r:2.7,class:'sg-ko'}));
    g.appendChild(svgEl('path',{d:'M16.7 17.5a2.1 2.1 0 1 0 3.6 0',class:'sg-ring-front'}));
  }else if(trust==='empirical-c'){
    g.appendChild(svgEl('path',{d:'M18.5 15.8l2.7 2.7-2.7 2.7-2.7-2.7z',class:'sg-ko-rim sg-ring-emp'}));
  }else if(trust==='banned'){
    g.appendChild(svgEl('path',{d:'M5.5 18.5L18.5 5.5',class:'sg-ko-slash'}));
    g.appendChild(svgEl('path',{d:'M5.5 18.5L18.5 5.5',class:'sg-slash'}));
  }
  svg.appendChild(g);
}
export function createGlyphSvg(id,opts={}){
  const rec=GLYPHS[id];
  if(!rec)return null;
  const cat=opts.cat||'observatory';
  const trust=opts.trustRing||'concept';
  const verb=VERBS[rec[0]]||'static-0hz';
  const size=Number(opts.size||24);
  const svg=svgEl('svg',{
    class:`sg-glyph sg-cat-${cat} sg-trust-${trust} sg-v-${verb}`,
    viewBox:'0 0 24 24',
    width:size,
    height:size,
    'data-glyph-id':id,
    'data-size':size,
    role:opts.decorative?'presentation':'img',
  });
  if(opts.decorative)svg.setAttribute('aria-hidden','true');
  else svg.setAttribute('aria-label',opts.label||`${id} (${cat}, ${trust}, ${verb})`);
  const hullG=svgEl('g',{class:'sg-hull'});
  if(trust==='frontier')hullG.setAttribute('stroke-dasharray','3 2');
  hullG.appendChild(cat==='physics'?svgEl('circle',{cx:12,cy:12,r:9}):svgEl('path',{d:HULLS[cat]||HULLS.observatory}));
  svg.appendChild(hullG);
  const coreG=svgEl('g',{class:'sg-core'});
  appendDsl(coreG,rec[1],verb);
  svg.appendChild(coreG);
  appendTrustRing(svg,trust);
  return svg;
}
export function loadGlyphMotionMode(){
  try{const v=localStorage.getItem(MOTION_KEY);return VALID_MOTION.has(v)?v:'off';}catch(_){return'off';}
}
export function setGlyphMotionMode(root,mode){
  const next=VALID_MOTION.has(mode)?mode:'off';
  if(root)root.dataset.sgMotion=next;
  try{localStorage.setItem(MOTION_KEY,next);}catch(_){}
  return next;
}
export function mountGlossaryGlyphs(root,opts={}){
  if(!root||typeof document==='undefined')return{mounted:0,disconnect(){}};
  const size=Number(opts.size||24);
  const decorative=opts.decorative!==false;
  if(!root.dataset.sgMotion)root.dataset.sgMotion=opts.motion||loadGlyphMotionMode();
  const slots=root.querySelectorAll('.sg-slot[data-sg-id]');
  const mountSlot=(slot)=>{
    let svg=slot.firstElementChild;
    if(!svg){
      svg=createGlyphSvg(slot.dataset.sgId,{cat:slot.dataset.sgCat||'',trustRing:slot.dataset.sgRing||'',size,decorative});
      if(svg)slot.replaceChildren(svg);
    }
    return svg;
  };
  let obs=null,mounted=0;
  if(typeof IntersectionObserver!=='undefined'){
    obs=new IntersectionObserver((ents)=>{
      for(const en of ents){
        const slot=en.target;
        if(en.isIntersecting){
          const svg=mountSlot(slot);
          if(svg)svg.classList.add('is-inview');
        }else if(slot.firstElementChild){
          slot.firstElementChild.classList.remove('is-inview');
        }
      }
    },{root:opts.scrollRoot||null,rootMargin:'200px'});
    for(const slot of slots)obs.observe(slot);
    mounted=slots.length;
  }else{
    for(const slot of slots){
      const svg=mountSlot(slot);
      if(svg){svg.classList.add('is-inview');mounted++;}
    }
  }
  return{mounted,disconnect(){if(obs)obs.disconnect();}};
}
